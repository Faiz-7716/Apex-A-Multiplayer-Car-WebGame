import { useCallback, useEffect, useRef, useState } from 'react';
import { RaceHud } from './components/RaceHud';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { RaceEngine } from './game/RaceEngine';
import {
  MultiplayerClient,
  type SocketConnectionStatus,
} from './game/multiplayerClient';
import {
  PLAYER_LIVERIES,
  type CameraMode,
  type CarClass,
  type CarLivery,
  type GamePhase,
  type InputState,
  type LobbyRoomSnapshot,
  type RaceHudSnapshot,
  type RaceMode,
  type RaceResultSnapshot,
} from './game/types';

function getInitialUrlParams(): { autostart: boolean; roomCode: string | null } {
  const params = new URLSearchParams(window.location.search);
  const rawRoom = params.get('room');
  const cleanedRoom = rawRoom ? rawRoom.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) : null;
  return {
    autostart: params.get('autostart') === '1',
    roomCode: cleanedRoom && cleanedRoom.length >= 4 ? cleanedRoom : null,
  };
}

function updateRoomUrlParam(code: string | null): void {
  const url = new URL(window.location.href);
  if (code) {
    url.searchParams.set('room', code);
  } else {
    url.searchParams.delete('room');
  }
  window.history.replaceState({}, '', url.toString());
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RaceEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);

  const urlParams = useRef(getInitialUrlParams()).current;
  const initialPhase: GamePhase = urlParams.autostart && !urlParams.roomCode ? 'playing' : 'title';

  const [phase, setPhase] = useState<GamePhase>(initialPhase);
  const [titleMode, setTitleMode] = useState<RaceMode>(urlParams.roomCode ? 'multiplayer' : 'solo');
  const [activeRaceMode, setActiveRaceMode] = useState<RaceMode>('solo');
  const [selectedCarClass, setSelectedCarClass] = useState<CarClass>('f1');
  const [selectedLivery, setSelectedLivery] = useState<CarLivery>(PLAYER_LIVERIES[0]);
  const [driverName, setDriverName] = useState<string>('Driver 01');
  const [joinCode, setJoinCode] = useState<string>(urlParams.roomCode ?? '');
  const [lobby, setLobby] = useState<LobbyRoomSnapshot | null>(null);
  const [localClientId, setLocalClientId] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<SocketConnectionStatus>('disconnected');
  const [lobbyError, setLobbyError] = useState<string | null>(null);

  const [muted, setMuted] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [contextLost, setContextLost] = useState(false);
  const [result, setResult] = useState<RaceResultSnapshot | null>(null);
  const [hud, setHud] = useState<RaceHudSnapshot>({
    phase: initialPhase,
    countdownValue: initialPhase === 'playing' ? 3 : -1,
    speedKmh: 0,
    rpmRatio: 0.15,
    gear: 1,
    nitro: 100,
    nitroActive: false,
    drifting: false,
    driftChargeRatio: 0,
    boostActive: false,
    lap: 1,
    totalLaps: 3,
    positionRank: 4,
    totalRacers: 4,
    raceTime: 0,
    currentLapTime: 0,
    bestLapTime: null,
    topSpeedKmh: 0,
    minimapRacers: [],
    calloutText: null,
  });

  useEffect(() => {
    const mpClient = new MultiplayerClient({
      onConnectionChange: (status, clientId) => {
        setConnectionStatus(status);
        setLocalClientId(clientId);
      },
      onLobbyUpdate: (room) => {
        setLobby(room);
        setLobbyError(null);
        updateRoomUrlParam(room ? room.code : null);
      },
      onRaceStarted: ({ room, localRacerId, racers, totalLaps }) => {
        setLobby(room);
        setLobbyError(null);
        setActiveRaceMode('multiplayer');
        setResult(null);
        engineRef.current?.enterMultiplayerRace(localRacerId, racers, totalLaps);
      },
      onRaceState: (msg) => {
        engineRef.current?.applyServerRaceState(msg);
      },
      onReturnedToLobby: (room) => {
        setLobby(room);
        setLobbyError(null);
        setActiveRaceMode('solo');
        setTitleMode('multiplayer');
        engineRef.current?.setTitleMode('multiplayer');
        engineRef.current?.returnToTitle();
      },
      onError: (message) => {
        setLobbyError(message);
      },
    });
    mpClientRef.current = mpClient;

    const container = mountRef.current;
    if (container) {
      const engine = new RaceEngine(container, initialPhase, {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onPhaseChange: (nextPhase, raceResult) => {
          setPhase(nextPhase);
          setResult(raceResult);
        },
        onContextLost: (lost) => setContextLost(lost),
        onMultiplayerInput: (input) => {
          mpClient.sendInput(input);
        },
      });
      engine.setTitleMode(urlParams.roomCode ? 'multiplayer' : 'solo');
      engineRef.current = engine;
    }

    if (urlParams.roomCode) {
      setDriverName('Driver 02');
      mpClient.joinRoom(urlParams.roomCode, 'Driver 02', PLAYER_LIVERIES[0].id, 'f1');
    }

    return () => {
      mpClient.dispose();
      mpClientRef.current = null;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
    // Mount WebGL canvas & WebSocket client once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleModeChange = useCallback((nextMode: RaceMode) => {
    setTitleMode(nextMode);
    setLobbyError(null);
    engineRef.current?.setTitleMode(nextMode);
    if (nextMode === 'multiplayer') {
      mpClientRef.current?.connect();
    }
  }, []);

  const handleDriverNameChange = useCallback((name: string) => {
    setDriverName(name);
    if (lobby) {
      mpClientRef.current?.updateProfile({ name });
    }
  }, [lobby]);

  const handleSelectCarClass = useCallback((carClass: CarClass) => {
    setSelectedCarClass(carClass);
    engineRef.current?.setPlayerCarClass(carClass);
    if (lobby) {
      mpClientRef.current?.updateProfile({ carClass });
    }
  }, [lobby]);

  const handleSelectLivery = useCallback((livery: CarLivery) => {
    setSelectedLivery(livery);
    engineRef.current?.setPlayerLivery(livery);
    if (lobby) {
      mpClientRef.current?.updateProfile({ liveryId: livery.id });
    }
  }, [lobby]);

  const handleStartSoloRace = useCallback(() => {
    setActiveRaceMode('solo');
    engineRef.current?.startRace();
  }, []);

  const handleCreateRoom = useCallback(() => {
    setLobbyError(null);
    mpClientRef.current?.createRoom(driverName, selectedLivery.id, true, selectedCarClass);
  }, [driverName, selectedLivery.id, selectedCarClass]);

  const handleJoinRoom = useCallback(() => {
    setLobbyError(null);
    mpClientRef.current?.joinRoom(joinCode, driverName, selectedLivery.id, selectedCarClass);
  }, [joinCode, driverName, selectedLivery.id, selectedCarClass]);

  const handleLeaveRoom = useCallback(() => {
    setLobbyError(null);
    mpClientRef.current?.leaveRoom();
    updateRoomUrlParam(null);
  }, []);

  const handleToggleFillWithAi = useCallback((fill: boolean) => {
    mpClientRef.current?.setFillWithAi(fill);
  }, []);

  const handleStartMultiplayerRace = useCallback(() => {
    setLobbyError(null);
    mpClientRef.current?.startMatch();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseRace();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeRace();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restartRace();
  }, []);

  const handleReturnToLobby = useCallback(() => {
    mpClientRef.current?.returnToLobby();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    if (activeRaceMode === 'multiplayer') {
      mpClientRef.current?.leaveRoom();
      updateRoomUrlParam(null);
      setActiveRaceMode('solo');
    }
    engineRef.current?.returnToTitle();
  }, [activeRaceMode]);

  const handleToggleMute = useCallback(() => {
    if (!engineRef.current) return;
    const isNowMuted = engineRef.current.toggleMute();
    setMuted(isNowMuted);
  }, []);

  const handleToggleCamera = useCallback(() => {
    if (!engineRef.current) return;
    const nextCam = engineRef.current.toggleCamera();
    setCameraMode(nextCam);
  }, []);

  const handleVirtualInput = useCallback((key: keyof InputState, pressed: boolean) => {
    engineRef.current?.setVirtualInput(key, pressed);
  }, []);

  const isMultiplayerRace = activeRaceMode === 'multiplayer';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0d1117]">
      {/* Isolated WebGL canvas mount node — never torn down on React HUD updates */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d1117] text-slate-200 p-6 text-center">
          <div>
            <h2 className="font-display font-bold text-2xl mb-2">
              Graphics Context Interrupted
            </h2>
            <p className="text-sm text-slate-400">
              Restoring 3D circuit renderer...
            </p>
          </div>
        </div>
      )}

      {phase === 'title' && (
        <TitleOverlay
          mode={titleMode}
          selectedCarClass={selectedCarClass}
          selectedLivery={selectedLivery}
          driverName={driverName}
          joinCode={joinCode}
          lobby={lobby}
          localClientId={localClientId}
          connectionStatus={connectionStatus}
          lobbyError={lobbyError}
          onModeChange={handleModeChange}
          onDriverNameChange={handleDriverNameChange}
          onJoinCodeChange={setJoinCode}
          onSelectCarClass={handleSelectCarClass}
          onSelectLivery={handleSelectLivery}
          onStartSoloRace={handleStartSoloRace}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onLeaveRoom={handleLeaveRoom}
          onToggleFillWithAi={handleToggleFillWithAi}
          onStartMultiplayerRace={handleStartMultiplayerRace}
        />
      )}

      {(phase === 'playing' || phase === 'paused') && (
        <RaceHud
          hud={hud}
          muted={muted}
          cameraMode={cameraMode}
          isMultiplayer={isMultiplayerRace}
          roomCode={lobby?.code ?? null}
          onToggleMute={handleToggleMute}
          onToggleCamera={handleToggleCamera}
          onPause={handlePause}
          onRestart={handleRestart}
          onVirtualInput={handleVirtualInput}
        />
      )}

      <StatusModal
        phase={phase}
        result={result}
        isMultiplayer={isMultiplayerRace}
        roomCode={lobby?.code ?? null}
        onResume={handleResume}
        onRestart={handleRestart}
        onReturnToLobby={isMultiplayerRace ? handleReturnToLobby : undefined}
        onReturnToTitle={handleReturnToTitle}
      />
    </div>
  );
}
