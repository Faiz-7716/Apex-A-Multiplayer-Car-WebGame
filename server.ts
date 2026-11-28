import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  createMultiplayerRaceState,
  stepMultiplayerSimulation,
} from './src/game/physics.ts';
import {
  PLAYER_LIVERIES,
  type CarClass,
  type CarLivery,
  type InputState,
  type LobbyMember,
  type LobbyRoomSnapshot,
  type MultiplayerStateMessage,
  type MultiplayerWireRacer,
  type RaceState,
  type SimEvent,
} from './src/game/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_ROOMS = 80;
const MAX_PLAYERS_PER_ROOM = 4;
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const NEUTRAL_INPUT: InputState = {
  throttle: false,
  brake: false,
  steerLeft: false,
  steerRight: false,
  drift: false,
  nitro: false,
};

interface ServerMember {
  id: string;
  name: string;
  carClass: CarClass;
  livery: CarLivery;
  ready: boolean;
  socket: WebSocket;
}

interface ServerRoom {
  code: string;
  hostId: string;
  status: 'lobby' | 'racing' | 'finished';
  fillWithAi: boolean;
  members: Map<string, ServerMember>;
  inputs: Map<string, InputState>;
  raceState: RaceState | null;
  pendingEvents: SimEvent[];
  simTimer: NodeJS.Timeout | null;
  lastStepMs: number;
  lastBroadcastMs: number;
}

const rooms = new Map<string, ServerRoom>();
const socketClientMap = new Map<WebSocket, { clientId: string; roomCode: string | null }>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 24; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function sanitizeDriverName(raw: unknown, fallback = 'Driver'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase();
  return /^[A-Z0-9]{4,8}$/.test(cleaned) ? cleaned : null;
}

function resolveLivery(rawId: unknown): CarLivery {
  if (typeof rawId === 'string') {
    const found = PLAYER_LIVERIES.find((l) => l.id === rawId);
    if (found) return found;
  }
  return PLAYER_LIVERIES[0];
}

function sanitizeCarClass(raw: unknown): CarClass {
  return raw === 'gt' ? 'gt' : 'f1';
}

function sanitizeInput(raw: unknown): InputState {
  if (!raw || typeof raw !== 'object') return { ...NEUTRAL_INPUT };
  const obj = raw as Record<string, unknown>;
  return {
    throttle: Boolean(obj.throttle),
    brake: Boolean(obj.brake),
    steerLeft: Boolean(obj.steerLeft),
    steerRight: Boolean(obj.steerRight),
    drift: Boolean(obj.drift),
    nitro: Boolean(obj.nitro),
  };
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function buildLobbySnapshot(room: ServerRoom): LobbyRoomSnapshot {
  const members: LobbyMember[] = Array.from(room.members.values()).map((m) => ({
    id: m.id,
    name: m.name,
    carClass: m.carClass,
    livery: m.livery,
    isHost: m.id === room.hostId,
    ready: m.ready,
  }));
  return {
    code: room.code,
    status: room.status,
    fillWithAi: room.fillWithAi,
    hostId: room.hostId,
    maxPlayers: MAX_PLAYERS_PER_ROOM,
    members,
  };
}

function broadcastLobby(room: ServerRoom): void {
  const snapshot = buildLobbySnapshot(room);
  for (const member of room.members.values()) {
    sendJson(member.socket, { type: 'room:state', room: snapshot });
  }
}

function serializeWireRacers(state: RaceState): MultiplayerWireRacer[] {
  return state.racers.map((r) => ({
    id: r.id,
    name: r.name,
    isHuman: r.isPlayer,
    carClass: r.carClass,
    livery: r.livery,
    x: r.x,
    y: r.y,
    z: r.z,
    heading: r.heading,
    vx: r.vx,
    vz: r.vz,
    speed: r.speed,
    steerAngle: r.steerAngle,
    bodyRoll: r.bodyRoll,
    bodyPitch: r.bodyPitch,
    drifting: r.drifting,
    driftDirection: r.driftDirection,
    driftCharge: r.driftCharge,
    boostTimer: r.boostTimer,
    nitro: r.nitro,
    nitroActive: r.nitroActive,
    trackS: r.trackS,
    lap: r.lap,
    positionRank: r.positionRank,
    finished: r.finished,
    finishTime: r.finishTime,
    bestLapTime: r.bestLapTime,
    currentLapStartTime: r.currentLapStartTime,
    topSpeedMps: r.topSpeedMps,
    hitFlashTimer: r.hitFlashTimer,
    wheelSpin: r.wheelSpin,
  }));
}

function broadcastRaceState(room: ServerRoom, events: SimEvent[]): void {
  if (!room.raceState) return;
  const msg: MultiplayerStateMessage = {
    type: 'race:state',
    t: Date.now(),
    phase: room.raceState.phase,
    countdownTimer: room.raceState.countdownTimer,
    raceTime: room.raceState.raceTime,
    totalLaps: room.raceState.totalLaps,
    racers: serializeWireRacers(room.raceState),
    events,
  };
  const encoded = JSON.stringify(msg);
  for (const member of room.members.values()) {
    if (member.socket.readyState === WebSocket.OPEN) {
      member.socket.send(encoded);
    }
  }
}

function stopRoomLoop(room: ServerRoom): void {
  if (room.simTimer) {
    clearInterval(room.simTimer);
    room.simTimer = null;
  }
}

function leaveCurrentRoom(ws: WebSocket): void {
  const meta = socketClientMap.get(ws);
  if (!meta || !meta.roomCode) return;

  const room = rooms.get(meta.roomCode);
  meta.roomCode = null;
  if (!room) return;

  room.members.delete(meta.clientId);
  room.inputs.delete(meta.clientId);

  if (room.raceState) {
    const racer = room.raceState.racers.find((r) => r.id === meta.clientId);
    if (racer) {
      // Hand disconnected human car over to AI so remaining players finish cleanly
      racer.isPlayer = false;
      racer.aiPolicy = 'apex_pacer';
    }
  }

  if (room.members.size === 0) {
    stopRoomLoop(room);
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === meta.clientId) {
    const nextHost = room.members.values().next().value;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.ready = true;
    }
  }

  broadcastLobby(room);
}

function startRoomRace(room: ServerRoom): void {
  stopRoomLoop(room);

  const participants = Array.from(room.members.values()).map((m) => ({
    id: m.id,
    name: m.name,
    carClass: m.carClass,
    livery: m.livery,
  }));

  room.status = 'racing';
  room.inputs.clear();
  for (const m of room.members.values()) {
    room.inputs.set(m.id, { ...NEUTRAL_INPUT });
  }
  room.raceState = createMultiplayerRaceState(participants, room.fillWithAi);
  room.pendingEvents = [];
  room.lastStepMs = Date.now();
  room.lastBroadcastMs = 0;

  const initialRacers = serializeWireRacers(room.raceState);
  for (const member of room.members.values()) {
    sendJson(member.socket, {
      type: 'race:started',
      room: buildLobbySnapshot(room),
      localRacerId: member.id,
      racers: initialRacers,
      totalLaps: room.raceState.totalLaps,
    });
  }

  room.simTimer = setInterval(() => {
    if (!room.raceState) return;
    const now = Date.now();
    const dt = Math.min(0.05, Math.max(0.005, (now - room.lastStepMs) / 1000));
    room.lastStepMs = now;

    const events = stepMultiplayerSimulation(room.raceState, room.inputs, dt);
    if (events.length > 0) {
      room.pendingEvents.push(...events);
    }

    const finishedNow = room.raceState.phase === 'gameover';
    if (finishedNow) {
      room.status = 'finished';
    }

    const shouldBroadcast =
      finishedNow ||
      room.pendingEvents.length > 0 ||
      now - room.lastBroadcastMs >= 48;

    if (shouldBroadcast) {
      const flushed = room.pendingEvents.splice(0, room.pendingEvents.length);
      broadcastRaceState(room, flushed);
      room.lastBroadcastMs = now;
    }

    if (finishedNow) {
      stopRoomLoop(room);
      broadcastLobby(room);
    }
  }, 33);
}

async function bootstrap(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

  httpServer.on('upgrade', (req, socket, head) => {
    const reqUrl = req.url ?? '/';
    const pathname = reqUrl.split('?')[0];
    if (pathname !== '/ws') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    const clientId = `p-${crypto.randomUUID().slice(0, 8)}`;
    socketClientMap.set(ws, { clientId, roomCode: null });
    sendJson(ws, { type: 'session:welcome', clientId });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(raw.toString());
        if (!parsed || typeof parsed !== 'object') return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      const meta = socketClientMap.get(ws);
      if (!meta) return;
      const type = msg.type;

      if (type === 'room:create') {
        if (rooms.size >= MAX_ROOMS) {
          sendJson(ws, { type: 'room:error', message: 'Server room capacity reached. Try again shortly.' });
          return;
        }
        leaveCurrentRoom(ws);
        const code = generateRoomCode();
        const name = sanitizeDriverName(msg.name, 'Host');
        const carClass = sanitizeCarClass(msg.carClass);
        const livery = resolveLivery(msg.liveryId);
        const fillWithAi = msg.fillWithAi !== false;

        const room: ServerRoom = {
          code,
          hostId: meta.clientId,
          status: 'lobby',
          fillWithAi,
          members: new Map(),
          inputs: new Map(),
          raceState: null,
          pendingEvents: [],
          simTimer: null,
          lastStepMs: 0,
          lastBroadcastMs: 0,
        };
        room.members.set(meta.clientId, {
          id: meta.clientId,
          name,
          carClass,
          livery,
          ready: true,
          socket: ws,
        });
        rooms.set(code, room);
        meta.roomCode = code;
        sendJson(ws, { type: 'room:joined', room: buildLobbySnapshot(room), clientId: meta.clientId });
        return;
      }

      if (type === 'room:join') {
        const code = sanitizeRoomCode(msg.code);
        if (!code) {
          sendJson(ws, { type: 'room:error', message: 'Enter a valid 4–8 character room code.' });
          return;
        }
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: `Room ${code} was not found.` });
          return;
        }
        if (room.status === 'racing') {
          sendJson(ws, { type: 'room:error', message: `Room ${code} is already racing.` });
          return;
        }
        if (room.members.size >= MAX_PLAYERS_PER_ROOM) {
          sendJson(ws, { type: 'room:error', message: `Room ${code} is full (4/4 drivers).` });
          return;
        }

        leaveCurrentRoom(ws);
        const name = sanitizeDriverName(msg.name, `Driver ${room.members.size + 1}`);
        const carClass = sanitizeCarClass(msg.carClass);
        const livery = resolveLivery(msg.liveryId);
        room.members.set(meta.clientId, {
          id: meta.clientId,
          name,
          carClass,
          livery,
          ready: true,
          socket: ws,
        });
        meta.roomCode = code;
        sendJson(ws, { type: 'room:joined', room: buildLobbySnapshot(room), clientId: meta.clientId });
        broadcastLobby(room);
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(ws);
        sendJson(ws, { type: 'room:left' });
        return;
      }

      const room = meta.roomCode ? rooms.get(meta.roomCode) : undefined;
      if (!room) return;
      const member = room.members.get(meta.clientId);
      if (!member) return;

      if (type === 'room:profile') {
        if (typeof msg.name === 'string') {
          member.name = sanitizeDriverName(msg.name, member.name);
        }
        if (typeof msg.carClass === 'string') {
          member.carClass = sanitizeCarClass(msg.carClass);
        }
        if (typeof msg.liveryId === 'string') {
          member.livery = resolveLivery(msg.liveryId);
        }
        if (typeof msg.ready === 'boolean') {
          member.ready = msg.ready;
        }
        broadcastLobby(room);
        return;
      }

      if (type === 'room:config') {
        if (room.hostId !== meta.clientId || room.status === 'racing') return;
        if (typeof msg.fillWithAi === 'boolean') {
          room.fillWithAi = msg.fillWithAi;
        }
        broadcastLobby(room);
        return;
      }

      if (type === 'room:start') {
        if (room.hostId !== meta.clientId) {
          sendJson(ws, { type: 'room:error', message: 'Only the host can start the race.' });
          return;
        }
        if (room.status === 'racing') return;
        startRoomRace(room);
        return;
      }

      if (type === 'room:return_lobby') {
        if (room.status === 'racing' && room.hostId !== meta.clientId) return;
        stopRoomLoop(room);
        room.status = 'lobby';
        room.raceState = null;
        room.pendingEvents = [];
        for (const m of room.members.values()) {
          m.ready = true;
        }
        const snap = buildLobbySnapshot(room);
        for (const m of room.members.values()) {
          sendJson(m.socket, { type: 'room:returned_lobby', room: snap });
        }
        return;
      }

      if (type === 'race:input') {
        if (room.status !== 'racing') return;
        room.inputs.set(meta.clientId, sanitizeInput(msg.input));
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(ws);
      socketClientMap.delete(ws);
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Apex Solstice server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
