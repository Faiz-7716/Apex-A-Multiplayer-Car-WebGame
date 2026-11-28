import { Check, Copy, LogOut, Users } from 'lucide-react';
import { useState } from 'react';
import type { SocketConnectionStatus } from '../game/multiplayerClient';
import {
  PLAYER_LIVERIES,
  type CarClass,
  type CarLivery,
  type LobbyRoomSnapshot,
  type RaceMode,
} from '../game/types';

interface TitleOverlayProps {
  mode: RaceMode;
  selectedCarClass: CarClass;
  selectedLivery: CarLivery;
  driverName: string;
  joinCode: string;
  lobby: LobbyRoomSnapshot | null;
  localClientId: string | null;
  connectionStatus: SocketConnectionStatus;
  lobbyError: string | null;
  onModeChange: (mode: RaceMode) => void;
  onDriverNameChange: (name: string) => void;
  onJoinCodeChange: (code: string) => void;
  onSelectCarClass: (carClass: CarClass) => void;
  onSelectLivery: (livery: CarLivery) => void;
  onStartSoloRace: () => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onLeaveRoom: () => void;
  onToggleFillWithAi: (fill: boolean) => void;
  onStartMultiplayerRace: () => void;
}

export function TitleOverlay({
  mode,
  selectedCarClass,
  selectedLivery,
  driverName,
  joinCode,
  lobby,
  localClientId,
  connectionStatus,
  lobbyError,
  onModeChange,
  onDriverNameChange,
  onJoinCodeChange,
  onSelectCarClass,
  onSelectLivery,
  onStartSoloRace,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleFillWithAi,
  onStartMultiplayerRace,
}: TitleOverlayProps) {
  const [copied, setCopied] = useState(false);

  const isHost = Boolean(lobby && localClientId && lobby.hostId === localClientId);

  const handleCopyInvite = async () => {
    if (!lobby) return;
    const shareUrl = `${window.location.origin}/?room=${lobby.code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 sm:p-6 md:p-12 overflow-y-auto">
      {/* Left-side soft contrast gradient so typography reads cleanly over live 3D canyon vista */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 bg-gradient-to-r from-[#0b0e14]/90 via-[#0b0e14]/55 to-transparent"
      />

      <main className="max-w-xl my-auto pointer-events-auto">
        {/* Bespoke inline SVG Racing Title Lockup */}
        <svg
          viewBox="0 0 420 112"
          className="w-full max-w-[360px] sm:max-w-[390px] h-auto mb-2.5 drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)]"
          role="img"
          aria-label="Apex Solstice"
        >
          <defs>
            <linearGradient id="crestGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <path d="M8 28 L66 12 L56 26 L94 20 L80 34 L16 40 Z" fill="url(#crestGrad)" />
          <path d="M12 46 L72 40 L64 49 L18 53 Z" fill="#f8fafc" opacity="0.9" />
          <text
            x="104"
            y="45"
            fill="#f8fafc"
            fontFamily="Oxanium, sans-serif"
            fontWeight="800"
            fontSize="42"
            letterSpacing="2"
          >
            APEX
          </text>
          <text
            x="10"
            y="96"
            fill="#f8fafc"
            stroke="#090d14"
            strokeWidth="5"
            paintOrder="stroke fill"
            fontFamily="Oxanium, sans-serif"
            fontWeight="700"
            fontSize="46"
            letterSpacing="4"
          >
            SOLSTICE
          </text>
          <rect x="12" y="104" width="180" height="4" fill="#ef4444" />
          <rect x="198" y="104" width="60" height="4" fill="#f59e0b" />
        </svg>

        <p className="text-xs sm:text-sm text-slate-300 tracking-wide mb-5 flex items-center gap-2.5">
          <span>3 Laps</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span>Up to 4 Racers</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span>Coastal Canyon Circuit</span>
        </p>

        {/* Mode Switcher */}
        <div
          className="inline-flex rounded-lg border border-white/15 p-1 mb-5"
          style={{ backgroundColor: 'rgba(13, 17, 23, 0.9)' }}
          role="tablist"
          aria-label="Race mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'solo'}
            onClick={() => onModeChange('solo')}
            className={`px-4 h-9 rounded-md text-xs sm:text-sm font-display font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              mode === 'solo'
                ? 'bg-[#dc2626] text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Solo Circuit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'multiplayer'}
            onClick={() => onModeChange('multiplayer')}
            className={`px-4 h-9 rounded-md text-xs sm:text-sm font-display font-bold uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer ${
              mode === 'multiplayer'
                ? 'bg-[#dc2626] text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Multiplayer</span>
          </button>
        </div>

        {/* Vehicle Class Selector */}
        <div className="mb-4">
          <div className="text-xs uppercase tracking-widest text-slate-400 mb-2 font-medium">
            Vehicle Class — {selectedCarClass === 'f1' ? 'Formula F1' : 'GT Supercar'}
          </div>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {(
              [
                { id: 'f1', label: 'Formula F1' },
                { id: 'gt', label: 'GT Supercar' },
              ] as const
            ).map((opt) => {
              const active = selectedCarClass === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectCarClass(opt.id)}
                  aria-label={`Select ${opt.label} chassis`}
                  aria-pressed={active}
                  className={`h-10 px-4 rounded-lg border text-xs sm:text-sm font-display font-bold uppercase tracking-wider flex items-center gap-2 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                    active
                      ? 'bg-[#161b24] border-amber-400 text-white shadow-[0_4px_16px_rgba(0,0,0,0.45)]'
                      : 'bg-[#11151d]/90 border-white/15 text-slate-300 hover:border-white/35 hover:text-white'
                  }`}
                >
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Livery Selector */}
        <div className="mb-6">
          <div className="text-xs uppercase tracking-widest text-slate-400 mb-2 font-medium">
            Car Livery — {selectedLivery.name}
          </div>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {PLAYER_LIVERIES.map((livery) => {
              const active = livery.id === selectedLivery.id;
              return (
                <button
                  key={livery.id}
                  type="button"
                  onClick={() => onSelectLivery(livery)}
                  aria-label={`Select ${livery.name} livery`}
                  aria-pressed={active}
                  className={`h-10 sm:h-11 px-3.5 sm:px-4 rounded-lg border text-xs sm:text-sm font-medium flex items-center gap-2.5 transition-transform duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                    active
                      ? 'bg-[#161b24] border-amber-400 text-white shadow-[0_4px_16px_rgba(0,0,0,0.45)]'
                      : 'bg-[#11151d]/90 border-white/15 text-slate-300 hover:border-white/35 hover:text-white'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-white/30 shrink-0"
                    style={{ backgroundColor: livery.primaryHex }}
                  />
                  <span className="whitespace-nowrap">{livery.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {mode === 'solo' ? (
          <button
            type="button"
            data-start="true"
            onClick={onStartSoloRace}
            className="h-13 px-8 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] active:scale-[0.98] text-white font-display font-bold text-lg tracking-wider uppercase shadow-[0_8px_28px_rgba(220,38,38,0.42)] transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Start Race
          </button>
        ) : (
          <div
            className="rounded-xl border border-white/15 p-4 sm:p-5 shadow-[0_16px_40px_rgba(0,0,0,0.55)]"
            style={{ backgroundColor: 'rgba(13, 17, 23, 0.94)' }}
          >
            {!lobby ? (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="driver-name-input"
                    className="block text-[11px] uppercase tracking-widest text-slate-400 font-semibold mb-1.5"
                  >
                    Driver Name
                  </label>
                  <input
                    id="driver-name-input"
                    type="text"
                    maxLength={16}
                    value={driverName}
                    onChange={(e) => onDriverNameChange(e.target.value)}
                    placeholder="Enter driver name"
                    className="w-full h-10 px-3 rounded-lg bg-[#161c26] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                {lobbyError && (
                  <div
                    role="alert"
                    className="px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-950/60 text-xs text-rose-200"
                  >
                    {lobbyError}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                  <button
                    type="button"
                    onClick={onCreateRoom}
                    disabled={connectionStatus === 'connecting'}
                    className="h-11 px-5 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] disabled:opacity-60 text-white font-display font-bold text-sm tracking-wider uppercase transition-colors cursor-pointer shrink-0"
                  >
                    Create Room
                  </button>

                  <div className="flex-1 flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={8}
                      value={joinCode}
                      onChange={(e) => onJoinCodeChange(e.target.value.toUpperCase())}
                      placeholder="ROOM CODE"
                      aria-label="Room code"
                      className="flex-1 min-w-0 h-11 px-3 rounded-lg bg-[#161c26] border border-white/15 text-sm font-display font-bold tracking-widest uppercase text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={onJoinRoom}
                      disabled={!joinCode.trim() || connectionStatus === 'connecting'}
                      className="h-11 px-5 rounded-lg bg-[#1f2937] hover:bg-[#2a3647] disabled:opacity-50 border border-white/15 text-white font-display font-bold text-sm tracking-wider uppercase transition-colors cursor-pointer shrink-0"
                    >
                      Join
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div>
                    <div className="text-[11px] uppercase tracking-widest text-slate-400">
                      Online Room
                    </div>
                    <div
                      className="font-display font-extrabold text-2xl tracking-widest text-amber-400"
                      data-testid="room-code-display"
                    >
                      {lobby.code}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="h-9 px-3 rounded-lg bg-[#19212e] hover:bg-[#232e40] border border-white/15 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-300">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={onLeaveRoom}
                      aria-label="Leave room"
                      className="h-9 px-3 rounded-lg bg-transparent hover:bg-white/5 border border-white/15 text-xs font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Leave</span>
                    </button>
                  </div>
                </div>

                {lobbyError && (
                  <div
                    role="alert"
                    className="px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-950/60 text-xs text-rose-200"
                  >
                    {lobbyError}
                  </div>
                )}

                {/* Live Roster */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-widest text-slate-400">
                    <span>Connected Drivers</span>
                    <span className="tabular-nums">
                      {lobby.members.length}/{lobby.maxPlayers}
                    </span>
                  </div>
                  <div className="rounded-lg border border-white/10 overflow-hidden divide-y divide-white/8">
                    {lobby.members.map((member) => {
                      const isSelf = member.id === localClientId;
                      return (
                        <div
                          key={member.id}
                          className={`flex items-center justify-between px-3 py-2 text-sm ${
                            isSelf ? 'bg-amber-400/10 text-white' : 'bg-[#131922] text-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-xs border border-white/30 shrink-0"
                              style={{ backgroundColor: member.livery.primaryHex }}
                            />
                            <span className="font-medium truncate">{member.name}</span>
                            {isSelf && (
                              <span className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
                                You
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-display font-bold uppercase tracking-wider text-slate-400 shrink-0">
                            {member.carClass === 'gt' ? 'GT' : 'F1'} · {member.isHost ? 'Host' : 'Ready'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {isHost ? (
                  <div className="space-y-3 pt-1">
                    <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={lobby.fillWithAi}
                        onChange={(e) => onToggleFillWithAi(e.target.checked)}
                        className="w-4 h-4 accent-amber-400 rounded cursor-pointer"
                      />
                      <span>Fill open grid slots with AI rivals</span>
                    </label>
                    <button
                      type="button"
                      data-start-multiplayer="true"
                      onClick={onStartMultiplayerRace}
                      className="w-full h-11 px-6 rounded-lg bg-[#dc2626] hover:bg-[#ef4444] text-white font-display font-bold text-sm tracking-wider uppercase shadow-[0_6px_22px_rgba(220,38,38,0.4)] transition-colors cursor-pointer"
                    >
                      Start Online Race
                    </button>
                  </div>
                ) : (
                  <div className="py-2 text-center text-xs text-slate-300 font-medium">
                    Waiting for host to start the race...
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Single flat borderless control-hint line in bottom safe margin */}
      <footer className="text-xs sm:text-sm text-slate-300/90 tracking-wide mt-4">
        WASD / Arrows Drive · Space Drift · Shift Nitro · C Camera · Esc Pause
      </footer>
    </div>
  );
}
