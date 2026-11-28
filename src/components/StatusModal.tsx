import type { GamePhase, RaceResultSnapshot } from '../game/types';
import { formatRaceTime } from './RaceHud';

interface StatusModalProps {
  phase: GamePhase;
  result: RaceResultSnapshot | null;
  isMultiplayer?: boolean;
  roomCode?: string | null;
  onResume: () => void;
  onRestart: () => void;
  onReturnToLobby?: () => void;
  onReturnToTitle: () => void;
}

function getPlacementLabel(rank: number): string {
  if (rank === 1) return '1st Place — Race Victory!';
  if (rank === 2) return '2nd Place — Podium Finish';
  if (rank === 3) return '3rd Place — Podium Finish';
  return `${rank}th Place — Race Complete`;
}

export function StatusModal({
  phase,
  result,
  isMultiplayer = false,
  roomCode = null,
  onResume,
  onRestart,
  onReturnToLobby,
  onReturnToTitle,
}: StatusModalProps) {
  if (phase !== 'paused' && phase !== 'gameover') {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 10, 15, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label={phase === 'paused' ? 'Race Paused' : 'Race Results'}
    >
      {phase === 'paused' ? (
        <div
          className="w-full max-w-md rounded-xl border border-white/15 p-7 shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
          style={{ backgroundColor: '#11161f' }}
        >
          <div className="text-xs uppercase tracking-widest text-amber-400 font-semibold mb-1">
            {isMultiplayer && roomCode ? `Online Race · Room ${roomCode}` : 'Apex Solstice'}
          </div>
          <h2 className="font-display font-bold text-3xl text-white mb-2">
            {isMultiplayer ? 'Race Menu' : 'Race Paused'}
          </h2>
          {isMultiplayer && (
            <p className="text-xs text-slate-400 mb-5">
              Live multiplayer race continues on track while this menu is open.
            </p>
          )}
          {!isMultiplayer && <div className="mb-4" />}

          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={onResume}
              autoFocus
              className="h-12 px-5 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] text-white font-display font-bold tracking-wider uppercase transition-colors cursor-pointer"
            >
              Resume Race
            </button>
            {!isMultiplayer && (
              <button
                type="button"
                onClick={onRestart}
                className="h-11 px-5 rounded-lg bg-[#1b2230] hover:bg-[#232c3d] border border-white/12 text-slate-100 font-medium transition-colors cursor-pointer"
              >
                Restart Race
              </button>
            )}
            <button
              type="button"
              onClick={onReturnToTitle}
              className="h-11 px-5 rounded-lg bg-transparent hover:bg-white/5 border border-white/12 text-slate-300 font-medium transition-colors cursor-pointer"
            >
              {isMultiplayer ? 'Leave Room' : 'Back to Title'}
            </button>
          </div>
        </div>
      ) : (
        <div
          className="w-full max-w-lg rounded-xl border border-white/15 p-7 shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
          style={{ backgroundColor: '#11161f' }}
        >
          <div className="text-xs uppercase tracking-widest text-amber-400 font-semibold mb-1">
            {isMultiplayer && roomCode ? `Checkered Flag · Room ${roomCode}` : 'Checkered Flag'}
          </div>
          <h2 className="font-display font-bold text-3xl text-white mb-6">
            {result ? getPlacementLabel(result.positionRank) : 'Race Complete'}
          </h2>

          {result && (
            <>
              <div className="grid grid-cols-3 gap-3 mb-6">
                <div className="p-3.5 rounded-lg bg-[#171e2b] border border-white/10">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Total Time
                  </div>
                  <div className="font-display font-bold text-xl tabular-nums text-white mt-1">
                    {formatRaceTime(result.totalTime)}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#171e2b] border border-white/10">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Best Lap
                  </div>
                  <div className="font-display font-bold text-xl tabular-nums text-emerald-400 mt-1">
                    {result.bestLapTime !== null
                      ? formatRaceTime(result.bestLapTime)
                      : '--:--.-'}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#171e2b] border border-white/10">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Top Speed
                  </div>
                  <div className="font-display font-bold text-xl tabular-nums text-amber-400 mt-1">
                    {result.topSpeedKmh} <span className="text-xs">KM/H</span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-white/10 overflow-hidden mb-6">
                {result.standings.map((row) => (
                  <div
                    key={row.id}
                    className={`flex items-center justify-between px-4 py-2.5 text-sm border-b last:border-b-0 border-white/8 ${
                      row.isPlayer ? 'bg-amber-400/10 text-white font-semibold' : 'text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-display font-bold w-5 tabular-nums text-amber-400">
                        {row.positionRank}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span>{row.name}</span>
                    </div>
                    <span className="font-display tabular-nums text-slate-300">
                      {formatRaceTime(row.finishTime)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="flex items-center gap-3">
            {isMultiplayer && onReturnToLobby ? (
              <button
                type="button"
                onClick={onReturnToLobby}
                autoFocus
                className="flex-1 h-12 px-5 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] text-white font-display font-bold tracking-wider uppercase transition-colors cursor-pointer"
              >
                Back to Lobby
              </button>
            ) : (
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                autoFocus
                className="flex-1 h-12 px-5 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] text-white font-display font-bold tracking-wider uppercase transition-colors cursor-pointer"
              >
                Race Again
              </button>
            )}
            <button
              type="button"
              onClick={onReturnToTitle}
              className="h-12 px-5 rounded-lg bg-[#1b2230] hover:bg-[#232c3d] border border-white/12 text-slate-200 font-medium transition-colors cursor-pointer"
            >
              Main Menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
