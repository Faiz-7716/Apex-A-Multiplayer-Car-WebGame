export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type RaceMode = 'solo' | 'multiplayer';

export type CameraMode = 'chase' | 'hood';

export type CarClass = 'f1' | 'gt';

export type AiPolicy = 'apex_pacer' | 'slipstream_weaver' | 'aggressive_charger';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CarLivery {
  id: string;
  name: string;
  primaryHex: string;
  accentHex: string;
  stripeHex: string;
}

export const PLAYER_LIVERIES: CarLivery[] = [
  {
    id: 'crimson',
    name: 'Crimson Apex',
    primaryHex: '#dc2626',
    accentHex: '#18181b',
    stripeHex: '#f8fafc',
  },
  {
    id: 'cobalt',
    name: 'Cobalt GT',
    primaryHex: '#0284c7',
    accentHex: '#0f172a',
    stripeHex: '#38bdf8',
  },
  {
    id: 'solstice',
    name: 'Solstice Gold',
    primaryHex: '#d97706',
    accentHex: '#1c1917',
    stripeHex: '#fef3c7',
  },
];

export interface TrackSample {
  s: number;
  position: Vec3;
  tangent: Vec3;
  right: Vec3;
  curvature: number;
}

export interface BoostPad {
  id: number;
  s: number;
  lateralOffset: number;
  width: number;
  length: number;
}

export interface InputState {
  throttle: boolean;
  brake: boolean;
  steerLeft: boolean;
  steerRight: boolean;
  drift: boolean;
  nitro: boolean;
}

export interface RacerState {
  id: string;
  name: string;
  isPlayer: boolean;
  carClass: CarClass;
  livery: CarLivery;
  aiPolicy?: AiPolicy;
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 = +Z, PI = -Z; standard atan2(dx, dz)
  vx: number;
  vz: number;
  speed: number; // scalar forward/backward speed (m/s)
  steerAngle: number; // visual wheel angle (rad)
  bodyRoll: number; // chassis roll (rad)
  bodyPitch: number; // chassis pitch (rad)
  drifting: boolean;
  driftDirection: number; // -1 left, +1 right, 0 none
  driftCharge: number; // 0..1.5 seconds accumulated
  boostTimer: number; // active mini-turbo / boost pad timer (s)
  nitro: number; // 0..100
  nitroActive: boolean;
  trackS: number; // 0..trackLength
  lateralOffset: number; // signed distance from centerline (+ = right)
  lap: number; // 1-indexed during race
  sectorMask: number; // bitmask of checkpoints passed this lap (bits 0, 1, 2)
  totalProgress: number; // (lap - 1) * trackLength + trackS
  positionRank: number; // 1..4
  finished: boolean;
  finishTime: number;
  bestLapTime: number | null;
  currentLapStartTime: number;
  topSpeedMps: number;
  hitFlashTimer: number;
  wheelSpin: number;
  targetLaneOffset: number;
  laneTimer: number;
}

export interface SimEvent {
  type: 'collision' | 'boost_pad' | 'drift_release' | 'lap_complete' | 'race_finish' | 'countdown_tick';
  intensity: number; // 0..1
  racerId?: string;
  otherRacerId?: string;
  x?: number;
  y?: number;
  z?: number;
  value?: number;
}

export interface RaceState {
  phase: GamePhase;
  totalLaps: number;
  countdownTimer: number; // > 0 during 3-2-1-GO countdown
  lastCountdownInt: number;
  raceTime: number; // elapsed active race seconds
  racers: RacerState[];
  hitstopTimer: number;
  trauma: number; // 0..1 camera shake trauma
}

export interface RaceHudSnapshot {
  phase: GamePhase;
  countdownValue: number; // 3, 2, 1, 0 (GO), -1 (racing)
  speedKmh: number;
  rpmRatio: number; // 0..1
  gear: number; // 1..6
  nitro: number; // 0..100
  nitroActive: boolean;
  drifting: boolean;
  driftChargeRatio: number; // 0..1
  boostActive: boolean;
  lap: number;
  totalLaps: number;
  positionRank: number;
  totalRacers: number;
  raceTime: number;
  currentLapTime: number;
  bestLapTime: number | null;
  topSpeedKmh: number;
  minimapRacers: Array<{
    id: string;
    x: number;
    z: number;
    isPlayer: boolean;
    color: string;
  }>;
  calloutText: string | null;
}

export interface RaceResultSnapshot {
  positionRank: number;
  totalRacers: number;
  totalTime: number;
  bestLapTime: number | null;
  topSpeedKmh: number;
  standings: Array<{
    id: string;
    name: string;
    isPlayer: boolean;
    positionRank: number;
    finishTime: number;
    color: string;
  }>;
}

export interface LobbyMember {
  id: string;
  name: string;
  carClass: CarClass;
  livery: CarLivery;
  isHost: boolean;
  ready: boolean;
}

export interface LobbyRoomSnapshot {
  code: string;
  status: 'lobby' | 'racing' | 'finished';
  fillWithAi: boolean;
  hostId: string;
  maxPlayers: number;
  members: LobbyMember[];
}

export interface MultiplayerWireRacer {
  id: string;
  name: string;
  isHuman: boolean;
  carClass: CarClass;
  livery: CarLivery;
  x: number;
  y: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  speed: number;
  steerAngle: number;
  bodyRoll: number;
  bodyPitch: number;
  drifting: boolean;
  driftDirection: number;
  driftCharge: number;
  boostTimer: number;
  nitro: number;
  nitroActive: boolean;
  trackS: number;
  lap: number;
  positionRank: number;
  finished: boolean;
  finishTime: number;
  bestLapTime: number | null;
  currentLapStartTime: number;
  topSpeedMps: number;
  hitFlashTimer: number;
  wheelSpin: number;
}

export interface MultiplayerStateMessage {
  type: 'race:state';
  t: number;
  phase: GamePhase;
  countdownTimer: number;
  raceTime: number;
  totalLaps: number;
  racers: MultiplayerWireRacer[];
  events: SimEvent[];
}
