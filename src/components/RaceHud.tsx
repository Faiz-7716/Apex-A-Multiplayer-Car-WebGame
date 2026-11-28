import { useMemo } from 'react';
import { CIRCUIT } from '../game/track';
import type { CameraMode, InputState, RaceHudSnapshot } from '../game/types';

interface RaceHudProps {
  hud: RaceHudSnapshot;
  muted: boolean;
  cameraMode: CameraMode;
  isMultiplayer?: boolean;
  roomCode?: string | null;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onPause: () => void;
  onRestart: () => void;
  onVirtualInput: (key: keyof InputState, pressed: boolean) => void;
}

export function formatRaceTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function getOrdinalSuffix(rank: number): string {
  if (rank === 1) return 'ST';
  if (rank === 2) return 'ND';
  if (rank === 3) return 'RD';
  return 'TH';
}

export function RaceHud({
  hud,
  muted,
  cameraMode,
  isMultiplayer = false,
  roomCode = null,
  onToggleMute,
  onToggleCamera,
  onPause,
  onRestart,
  onVirtualInput,
}: RaceHudProps) {
  // Precompute SVG path for the actual 3D track spline minimap
  const minimapData = useMemo(() => {
    const pad = 16;
    const w = 136;
    const h = 136;
    const spanX = Math.max(1, CIRCUIT.maxX - CIRCUIT.minX);
    const spanZ = Math.max(1, CIRCUIT.maxZ - CIRCUIT.minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const offsetX = (w - spanX * scale) * 0.5;
    const offsetZ = (h - spanZ * scale) * 0.5;

    const toSvg = (wx: number, wz: number) => ({
      sx: offsetX + (wx - CIRCUIT.minX) * scale,
      sy: offsetZ + (wz - CIRCUIT.minZ) * scale,
    });

    const pts: string[] = [];
    for (let i = 0; i < CIRCUIT.samples.length; i += 4) {
      const p = CIRCUIT.samples[i].position;
      const { sx, sy } = toSvg(p.x, p.z);
      pts.push(`${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`);
    }
    pts.push('Z');

    const startPt = toSvg(CIRCUIT.samples[0].position.x, CIRCUIT.samples[0].position.z);

    return {
      pathD: pts.join(' '),
      startPt,
      toSvg,
    };
  }, []);

  // SVG tachometer arc geometry
  const rpmClamped = Math.max(0, Math.min(1, hud.rpmRatio));
  const arcRadius = 56;
  const arcCircumference = Math.PI * arcRadius; // half-circle + sweep
  const sweepAngle = 210;
  const maxArcLen = (sweepAngle / 180) * arcCircumference;
  const filledArcLen = maxArcLen * rpmClamped;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-6">
      {/* Top Row: Left Telemetry + Center Countdown/Callout + Right Controls/Minimap */}
      <div className="relative flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Position, Lap & Lap Time */}
        <div
          className="px-3 py-2 sm:px-4 sm:py-3 rounded-lg border border-white/12 shadow-[0_8px_24px_rgba(0,0,0,0.45)] flex items-center gap-3 sm:gap-5 shrink-0"
          style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
        >
          <div>
            <div className="text-[10px] sm:text-[11px] uppercase tracking-widest text-slate-400 font-semibold">
              POS
            </div>
            <div className="font-display font-extrabold text-xl sm:text-3xl leading-none tabular-nums text-white mt-0.5">
              {hud.positionRank}
              <span className="text-xs sm:text-sm font-bold text-amber-400 ml-0.5">
                {getOrdinalSuffix(hud.positionRank)}
              </span>
              <span className="text-xs sm:text-sm font-medium text-slate-400 ml-0.5 sm:ml-1">
                /{hud.totalRacers}
              </span>
            </div>
          </div>

          <div className="w-px h-7 sm:h-9 bg-white/12" aria-hidden="true" />

          <div>
            <div className="text-[10px] sm:text-[11px] uppercase tracking-widest text-slate-400 font-semibold">
              LAP
            </div>
            <div className="font-display font-extrabold text-xl sm:text-3xl leading-none tabular-nums text-white mt-0.5">
              {hud.lap}
              <span className="text-xs sm:text-sm font-medium text-slate-400 ml-0.5 sm:ml-1">
                /{hud.totalLaps}
              </span>
            </div>
          </div>

          <div className="hidden sm:block w-px h-9 bg-white/12" aria-hidden="true" />

          <div className="hidden sm:block">
            <div className="text-[11px] uppercase tracking-widest text-slate-400 font-semibold">
              TIME
            </div>
            <div className="font-display font-bold text-xl leading-none tabular-nums text-slate-100 mt-1">
              {formatRaceTime(hud.currentLapTime)}
            </div>
            {hud.bestLapTime !== null && (
              <div className="text-[11px] tabular-nums text-emerald-400 mt-0.5">
                BEST {formatRaceTime(hud.bestLapTime)}
              </div>
            )}
          </div>
        </div>

        {/* Top-Center: Countdown Lights / Race Callout (below top row on narrow mobile) */}
        <div className="absolute left-1/2 -translate-x-1/2 top-16 sm:static sm:translate-x-0 flex flex-col items-center pt-1">
          {hud.countdownValue > 0 && (
            <div
              className="px-5 py-2.5 sm:px-6 sm:py-3 rounded-lg border border-white/15 shadow-[0_10px_30px_rgba(0,0,0,0.55)] text-center"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.88)' }}
            >
              <div className="flex items-center justify-center gap-2.5 mb-1">
                {[3, 2, 1].map((n) => (
                  <span
                    key={n}
                    className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full border border-white/20 ${
                      hud.countdownValue <= n
                        ? 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.9)]'
                        : 'bg-slate-800'
                    }`}
                  />
                ))}
              </div>
              <div className="font-display font-extrabold text-2xl sm:text-3xl tabular-nums text-white">
                {hud.countdownValue}
              </div>
            </div>
          )}

          {hud.countdownValue === 0 && (
            <div
              className="px-7 py-2.5 rounded-lg border border-emerald-400/50 shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.88)' }}
            >
              <div className="font-display font-extrabold text-3xl tracking-wider text-emerald-400">
                GO!
              </div>
            </div>
          )}

          {hud.countdownValue < 0 && hud.calloutText && (
            <div
              className="px-5 py-1.5 rounded-lg border border-amber-400/40 shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.86)' }}
            >
              <span className="font-display font-bold text-lg tracking-wider text-amber-300 whitespace-nowrap">
                {hud.calloutText}
              </span>
            </div>
          )}
        </div>

        {/* Top-Right: Utility Controls + Track Minimap */}
        <div className="flex flex-col items-end gap-3 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            {isMultiplayer && roomCode && (
              <div
                className="hidden sm:flex h-10 px-3 rounded-lg border border-amber-400/35 items-center gap-2 text-xs font-display font-bold tracking-widest text-amber-300"
                style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>{roomCode}</span>
              </div>
            )}

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleCamera();
              }}
              aria-label={`Switch camera view (currently ${cameraMode})`}
              title="Toggle Camera (C)"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-white/15 flex items-center justify-center text-slate-200 hover:text-white hover:border-white/40 transition-colors cursor-pointer"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              title="Toggle Audio (M)"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-white/15 flex items-center justify-center text-slate-200 hover:text-white hover:border-white/40 transition-colors cursor-pointer"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
            >
              {muted ? (
                <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5 text-rose-400" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              )}
            </button>

            {!isMultiplayer && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                aria-label="Restart race"
                title="Restart Race (R)"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-white/15 flex items-center justify-center text-slate-200 hover:text-white hover:border-white/40 transition-colors cursor-pointer"
                style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause race"
              title="Pause (Esc / P)"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-white/15 flex items-center justify-center text-slate-200 hover:text-white hover:border-white/40 transition-colors cursor-pointer"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            </button>
          </div>

          {/* Live Circuit Minimap */}
          <div
            className="hidden sm:block rounded-lg border border-white/12 p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
            style={{ backgroundColor: 'rgba(13, 17, 23, 0.82)' }}
          >
            <svg width="136" height="136" viewBox="0 0 136 136" aria-hidden="true">
              <path
                d={minimapData.pathD}
                fill="none"
                stroke="#334155"
                strokeWidth="7"
                strokeLinejoin="round"
              />
              <path
                d={minimapData.pathD}
                fill="none"
                stroke="#94a3b8"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle
                cx={minimapData.startPt.sx}
                cy={minimapData.startPt.sy}
                r="3.5"
                fill="#f8fafc"
              />
              {hud.minimapRacers.map((r) => {
                const { sx, sy } = minimapData.toSvg(r.x, r.z);
                return (
                  <circle
                    key={r.id}
                    cx={sx}
                    cy={sy}
                    r={r.isPlayer ? 5 : 3.5}
                    fill={r.isPlayer ? '#fbbf24' : r.color}
                    stroke="#090d14"
                    strokeWidth="1.5"
                  />
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Bottom Row: Mobile Compact Telemetry + Touch Pad / Desktop Tachometer */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-2.5 sm:gap-4">
        {/* Mobile Compact Telemetry Strip (above touch buttons on < md) */}
        <div
          className="flex md:hidden items-center justify-between px-3 py-2 rounded-lg border border-white/12 shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
          style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
        >
          <div className="flex items-baseline gap-1.5">
            <span className="font-display font-extrabold text-2xl tabular-nums text-white" data-testid="speed-readout-mobile">
              {hud.speedKmh}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-slate-400">KM/H</span>
            <span className="text-xs font-display font-bold text-amber-400 ml-2">G{hud.gear}</span>
          </div>
          <div className="flex items-center gap-2 w-28">
            <span className="text-[10px] uppercase tracking-wider text-slate-400">NOS</span>
            <div className="h-2 flex-1 rounded-sm bg-slate-800 overflow-hidden border border-white/10">
              <div
                className={`h-full ${hud.nitroActive ? 'bg-cyan-300' : 'bg-sky-500'}`}
                style={{ width: `${hud.nitro}%` }}
              />
            </div>
          </div>
        </div>

        {/* Mobile Touch Controls Row */}
        <div className="flex md:hidden items-center justify-between gap-2 pointer-events-auto">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Steer Left"
              onPointerDown={() => onVirtualInput('steerLeft', true)}
              onPointerUp={() => onVirtualInput('steerLeft', false)}
              onPointerCancel={() => onVirtualInput('steerLeft', false)}
              onPointerLeave={() => onVirtualInput('steerLeft', false)}
              className="w-13 h-13 rounded-lg border border-white/20 text-white font-display font-bold text-lg flex items-center justify-center"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.82)' }}
            >
              ◀
            </button>
            <button
              type="button"
              aria-label="Steer Right"
              onPointerDown={() => onVirtualInput('steerRight', true)}
              onPointerUp={() => onVirtualInput('steerRight', false)}
              onPointerCancel={() => onVirtualInput('steerRight', false)}
              onPointerLeave={() => onVirtualInput('steerRight', false)}
              className="w-13 h-13 rounded-lg border border-white/20 text-white font-display font-bold text-lg flex items-center justify-center"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.82)' }}
            >
              ▶
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Nitro Boost"
              onPointerDown={() => onVirtualInput('nitro', true)}
              onPointerUp={() => onVirtualInput('nitro', false)}
              onPointerCancel={() => onVirtualInput('nitro', false)}
              className="w-12 h-13 rounded-lg border border-cyan-400/40 text-cyan-300 font-display font-bold text-xs flex items-center justify-center"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.82)' }}
            >
              NOS
            </button>
            <button
              type="button"
              aria-label="Brake"
              onPointerDown={() => onVirtualInput('brake', true)}
              onPointerUp={() => onVirtualInput('brake', false)}
              onPointerCancel={() => onVirtualInput('brake', false)}
              className="w-12 h-13 rounded-lg border border-rose-400/40 text-rose-300 font-display font-bold text-xs flex items-center justify-center"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.82)' }}
            >
              BRK
            </button>
            <button
              type="button"
              aria-label="Accelerate"
              onPointerDown={() => onVirtualInput('throttle', true)}
              onPointerUp={() => onVirtualInput('throttle', false)}
              onPointerCancel={() => onVirtualInput('throttle', false)}
              className="w-16 h-13 rounded-lg border border-emerald-400/50 text-emerald-300 font-display font-bold text-sm flex items-center justify-center"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.86)' }}
            >
              GAS
            </button>
          </div>
        </div>

        {/* Desktop Drift Indicator */}
        <div className="hidden md:block text-xs text-slate-300/80 pb-1">
          {hud.drifting && (
            <span className="font-display font-bold text-amber-300 tracking-wider">
              DRIFT CHARGE {Math.round(hud.driftChargeRatio * 100)}%
            </span>
          )}
        </div>

        {/* Desktop Bottom-Right Speedometer + Tachometer + Nitro Cluster */}
        <div
          className="hidden md:flex px-4 py-3 rounded-lg border border-white/12 shadow-[0_10px_28px_rgba(0,0,0,0.5)] items-center gap-4"
          style={{ backgroundColor: 'rgba(13, 17, 23, 0.86)' }}
        >
          {/* Nitro Bar */}
          <div className="w-28">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-widest mb-1.5">
              <span className={hud.nitroActive ? 'text-cyan-300 font-bold' : 'text-slate-400 font-semibold'}>
                NITRO
              </span>
              <span className="font-display font-bold tabular-nums text-slate-200">
                {hud.nitro}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-sm bg-slate-800 overflow-hidden border border-white/10">
              <div
                className={`h-full transition-[width] duration-75 ${
                  hud.nitroActive ? 'bg-cyan-300' : 'bg-sky-500'
                }`}
                style={{ width: `${hud.nitro}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2">
              <span>GEAR</span>
              <span className="font-display font-bold text-amber-400 tabular-nums">
                G{hud.gear}
              </span>
            </div>
          </div>

          {/* SVG Tachometer Arc + Speed */}
          <div className="relative w-[132px] h-[94px] flex items-center justify-center">
            <svg viewBox="0 0 140 105" className="w-full h-full" aria-hidden="true">
              <circle
                cx="70"
                cy="66"
                r={arcRadius}
                fill="none"
                stroke="#1e293b"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${maxArcLen} ${arcCircumference * 2}`}
                transform="rotate(165 70 66)"
              />
              <circle
                cx="70"
                cy="66"
                r={arcRadius}
                fill="none"
                stroke={hud.nitroActive || hud.boostActive ? '#38bdf8' : rpmClamped > 0.82 ? '#ef4444' : '#f59e0b'}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${filledArcLen} ${arcCircumference * 2}`}
                transform="rotate(165 70 66)"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-end pb-1">
              <div
                className="font-display font-extrabold text-3xl leading-none tabular-nums text-white"
                data-testid="speed-readout"
              >
                {hud.speedKmh}
              </div>
              <div className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold mt-0.5">
                KM/H
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
