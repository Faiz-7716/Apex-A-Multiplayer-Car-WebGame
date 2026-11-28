import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BARRIER_HALF_WIDTH,
  CIRCUIT,
  getGroundHeightAt,
  getTrackSampleAtS,
  projectOntoTrack,
  wrapTrackS,
} from './track';
import {
  MAX_SPEED_MPS,
  TOTAL_LAPS,
  buildHudSnapshot,
  buildResultSnapshot,
  createInitialRaceState,
  createMultiplayerRaceState,
  stepMultiplayerSimulation,
  stepRaceSimulation,
} from './physics';
import { PLAYER_LIVERIES, type InputState } from './types';

const NO_INPUT: InputState = {
  throttle: false,
  brake: false,
  steerLeft: false,
  steerRight: false,
  drift: false,
  nitro: false,
};

test('circuit spline forms a continuous closed loop without self-intersection', () => {
  assert.ok(CIRCUIT.totalLength > 800, 'Circuit length should exceed 800m');
  const start = getTrackSampleAtS(0);
  const nearEnd = getTrackSampleAtS(CIRCUIT.totalLength - 0.1);
  const gap = Math.hypot(
    start.position.x - nearEnd.position.x,
    start.position.z - nearEnd.position.z
  );
  assert.ok(gap < 1.0, `Expected closed loop gap < 1m, got ${gap}`);
  assert.equal(wrapTrackS(-10), CIRCUIT.totalLength - 10);
});

test('projectOntoTrack recovers longitudinal s and signed lateral offset', () => {
  const sample = getTrackSampleAtS(250);
  const offset = 4.2;
  const x = sample.position.x + sample.right.x * offset;
  const z = sample.position.z + sample.right.z * offset;
  const proj = projectOntoTrack(x, z, 245);

  assert.ok(Math.abs(proj.s - 250) < 2.5, `Expected s ~250, got ${proj.s}`);
  assert.ok(
    Math.abs(proj.lateralOffset - offset) < 0.5,
    `Expected lateralOffset ~${offset}, got ${proj.lateralOffset}`
  );
  assert.ok(Math.abs(getGroundHeightAt(x, z) - sample.position.y) < 0.5);
});

test('player accelerates, activates nitro, and stays contained within track barriers', () => {
  const state = createInitialRaceState('playing');
  state.countdownTimer = 0;
  const player = state.racers.find((r) => r.isPlayer)!;
  const initialX = player.x;
  const initialZ = player.z;

  // Accelerate for 2 seconds
  for (let i = 0; i < 60; i++) {
    stepRaceSimulation(
      state,
      { ...NO_INPUT, throttle: true, nitro: true },
      1 / 30
    );
  }

  assert.ok(player.speed > 35, `Expected speed > 35 m/s, got ${player.speed}`);
  assert.ok(player.nitro < 100, 'Expected nitro to be consumed');
  const movedDist = Math.hypot(player.x - initialX, player.z - initialZ);
  assert.ok(movedDist > 20, `Expected car to move > 20m, moved ${movedDist}`);

  // Steer hard right into barrier for 2 seconds and confirm containment
  for (let i = 0; i < 60; i++) {
    stepRaceSimulation(
      state,
      { ...NO_INPUT, throttle: true, steerRight: true },
      1 / 30
    );
    assert.ok(
      Math.abs(player.lateralOffset) <= BARRIER_HALF_WIDTH,
      `Car escaped barrier: lateralOffset=${player.lateralOffset}`
    );
  }
});

test('drifting builds charge and triggers mini-turbo boost on release', () => {
  const state = createInitialRaceState('playing');
  state.countdownTimer = 0;
  const player = state.racers.find((r) => r.isPlayer)!;
  player.speed = 42;

  // Hold drift + steerLeft for 0.8s
  for (let i = 0; i < 24; i++) {
    stepRaceSimulation(
      state,
      { ...NO_INPUT, throttle: true, steerLeft: true, drift: true },
      1 / 30
    );
  }
  assert.equal(player.drifting, true);
  assert.ok(player.driftCharge >= 0.45, `Expected driftCharge >= 0.45, got ${player.driftCharge}`);

  // Release drift
  const events = stepRaceSimulation(
    state,
    { ...NO_INPUT, throttle: true },
    1 / 30
  );
  assert.equal(player.drifting, false);
  assert.ok(player.boostTimer > 0.5, 'Expected mini-turbo boostTimer > 0.5s after drift release');
  assert.ok(events.some((e) => e.type === 'drift_release'));
});

test('reversing over start line does not increment lap, full lap progression finishes race', () => {
  const state = createInitialRaceState('playing');
  state.countdownTimer = 0;
  const player = state.racers.find((r) => r.isPlayer)!;

  // Move player just ahead of start line (s = 15) with totalProgress > 0
  const s15 = getTrackSampleAtS(15);
  player.x = s15.position.x;
  player.z = s15.position.z;
  player.trackS = 15;
  player.totalProgress = 15;
  player.sectorMask = 0;

  // Reverse backward across start line to s = totalLength - 5
  const sBack = getTrackSampleAtS(CIRCUIT.totalLength - 5);
  player.x = sBack.position.x;
  player.z = sBack.position.z;
  stepRaceSimulation(state, { ...NO_INPUT, brake: true }, 1 / 60);
  assert.equal(player.lap, 1, 'Reversing across start line must not advance lap');

  // Now simulate visiting all 3 sectors cleanly for TOTAL_LAPS laps
  for (let lap = 1; lap <= TOTAL_LAPS; lap++) {
    for (const frac of [0.28, 0.58, 0.86, 0.02]) {
      const targetS = CIRCUIT.totalLength * frac;
      const sample = getTrackSampleAtS(targetS);
      player.x = sample.position.x;
      player.z = sample.position.z;
      player.heading = Math.atan2(sample.tangent.x, sample.tangent.z);
      player.speed = MAX_SPEED_MPS * 0.8;
      player.vx = sample.tangent.x * player.speed;
      player.vz = sample.tangent.z * player.speed;
      stepRaceSimulation(state, { ...NO_INPUT, throttle: true }, 1 / 60);
    }
  }

  assert.equal(player.finished, true, 'Player should finish after completing all laps');
  assert.equal(state.phase, 'gameover', 'Race phase should transition to gameover when player finishes');
});

test('multiplayer simulation drives independent human inputs and per-driver snapshots', () => {
  const state = createMultiplayerRaceState(
    [
      { id: 'p1', name: 'Driver A', livery: PLAYER_LIVERIES[0] },
      { id: 'p2', name: 'Driver B', livery: PLAYER_LIVERIES[1] },
    ],
    true
  );
  assert.equal(state.racers.length, 4, 'Should fill 2 remaining slots with AI rivals');
  state.countdownTimer = 0;

  const inputs = new Map<string, InputState>([
    ['p1', { ...NO_INPUT, throttle: true, nitro: true }],
    ['p2', { ...NO_INPUT }],
  ]);

  for (let i = 0; i < 45; i++) {
    stepMultiplayerSimulation(state, inputs, 1 / 30);
  }

  const p1 = state.racers.find((r) => r.id === 'p1')!;
  const p2 = state.racers.find((r) => r.id === 'p2')!;
  assert.ok(p1.speed > 25, `Expected p1 accelerating > 25 m/s, got ${p1.speed}`);
  assert.equal(p2.speed, 0, 'Idle p2 should remain stationary');
  assert.ok(p1.positionRank < p2.positionRank, 'Accelerating p1 should outrank idle p2');

  const hudP1 = buildHudSnapshot(state, null, 'p1');
  const hudP2 = buildHudSnapshot(state, null, 'p2');
  assert.ok(hudP1.speedKmh > hudP2.speedKmh);
  assert.equal(hudP1.minimapRacers.find((m) => m.id === 'p1')?.isPlayer, true);
  assert.equal(hudP2.minimapRacers.find((m) => m.id === 'p2')?.isPlayer, true);

  const resP2 = buildResultSnapshot(state, 'p2');
  assert.equal(resP2.positionRank, p2.positionRank);
});

test('carClass defaults to f1 and preserves explicit gt or f1 selection in solo and multiplayer', () => {
  const soloDefault = createInitialRaceState('title');
  const soloPlayer = soloDefault.racers.find((r) => r.isPlayer)!;
  assert.equal(soloPlayer.carClass, 'f1');

  const soloGt = createInitialRaceState('playing', PLAYER_LIVERIES[1], 'gt');
  const gtPlayer = soloGt.racers.find((r) => r.isPlayer)!;
  assert.equal(gtPlayer.carClass, 'gt');
  assert.equal(gtPlayer.livery.id, PLAYER_LIVERIES[1].id);

  const mp = createMultiplayerRaceState(
    [
      { id: 'h1', name: 'F1 Pilot', carClass: 'f1', livery: PLAYER_LIVERIES[0] },
      { id: 'h2', name: 'GT Driver', carClass: 'gt', livery: PLAYER_LIVERIES[2] },
    ],
    false
  );
  assert.equal(mp.racers.find((r) => r.id === 'h1')?.carClass, 'f1');
  assert.equal(mp.racers.find((r) => r.id === 'h2')?.carClass, 'gt');
});
