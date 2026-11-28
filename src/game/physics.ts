import {
  BARRIER_HALF_WIDTH,
  CIRCUIT,
  ROAD_HALF_WIDTH,
  getTrackSampleAtS,
  projectOntoTrack,
  wrapTrackS,
} from './track.ts';
import {
  PLAYER_LIVERIES,
  type AiPolicy,
  type CarClass,
  type CarLivery,
  type GamePhase,
  type InputState,
  type RaceHudSnapshot,
  type RaceResultSnapshot,
  type RaceState,
  type RacerState,
  type SimEvent,
} from './types.ts';

export const TOTAL_LAPS = 3;
export const MAX_SPEED_MPS = 58; // ~208 km/h base top speed
export const NITRO_BOOST_MPS = 17; // +~61 km/h nitro kick
export const PAD_BOOST_MPS = 14;
export const CAR_RADIUS = 1.65;

const AI_ROSTER: Array<{
  id: string;
  name: string;
  policy: AiPolicy;
  carClass: CarClass;
  livery: CarLivery;
}> = [
  {
    id: 'ai-1',
    name: 'V. Moreau',
    policy: 'apex_pacer',
    carClass: 'f1',
    livery: {
      id: 'emerald',
      name: 'Emerald Works',
      primaryHex: '#059669',
      accentHex: '#0f172a',
      stripeHex: '#a7f3d0',
    },
  },
  {
    id: 'ai-2',
    name: 'K. Takahashi',
    policy: 'slipstream_weaver',
    carClass: 'gt',
    livery: {
      id: 'ivory',
      name: 'Alpine Ivory',
      primaryHex: '#e2e8f0',
      accentHex: '#1e293b',
      stripeHex: '#f43f5e',
    },
  },
  {
    id: 'ai-3',
    name: 'M. Rossi',
    policy: 'aggressive_charger',
    carClass: 'f1',
    livery: {
      id: 'violet',
      name: 'Obsidian Plum',
      primaryHex: '#7c3aed',
      accentHex: '#09090b',
      stripeHex: '#fbbf24',
    },
  },
];

function createRacer(
  id: string,
  name: string,
  isPlayer: boolean,
  carClass: CarClass,
  livery: CarLivery,
  startS: number,
  lateralOffset: number,
  aiPolicy?: AiPolicy
): RacerState {
  const sample = getTrackSampleAtS(startS);
  const x = sample.position.x + sample.right.x * lateralOffset;
  const y = sample.position.y;
  const z = sample.position.z + sample.right.z * lateralOffset;
  const heading = Math.atan2(sample.tangent.x, sample.tangent.z);

  return {
    id,
    name,
    isPlayer,
    carClass,
    livery,
    aiPolicy,
    x,
    y,
    z,
    heading,
    vx: 0,
    vz: 0,
    speed: 0,
    steerAngle: 0,
    bodyRoll: 0,
    bodyPitch: 0,
    drifting: false,
    driftDirection: 0,
    driftCharge: 0,
    boostTimer: 0,
    nitro: 100,
    nitroActive: false,
    trackS: wrapTrackS(startS),
    lateralOffset,
    lap: 1,
    sectorMask: 0,
    totalProgress: 0,
    positionRank: 4,
    finished: false,
    finishTime: 0,
    bestLapTime: null,
    currentLapStartTime: 0,
    topSpeedMps: 0,
    hitFlashTimer: 0,
    wheelSpin: 0,
    targetLaneOffset: lateralOffset,
    laneTimer: 1.5,
  };
}

export function createInitialRaceState(
  phase: GamePhase,
  playerLivery: CarLivery = PLAYER_LIVERIES[0],
  playerCarClass: CarClass = 'f1'
): RaceState {
  const len = CIRCUIT.totalLength;
  // Staggered 2x2 grid just behind the start/finish line (s = len - offset)
  const racers: RacerState[] = [
    createRacer('ai-1', AI_ROSTER[0].name, false, AI_ROSTER[0].carClass, AI_ROSTER[0].livery, len - 8, -3.5, AI_ROSTER[0].policy),
    createRacer('ai-2', AI_ROSTER[1].name, false, AI_ROSTER[1].carClass, AI_ROSTER[1].livery, len - 14, 3.5, AI_ROSTER[1].policy),
    createRacer('ai-3', AI_ROSTER[2].name, false, AI_ROSTER[2].carClass, AI_ROSTER[2].livery, len - 20, -3.5, AI_ROSTER[2].policy),
    createRacer('player', 'You', true, playerCarClass, playerLivery, len - 26, 3.5),
  ];

  // Ensure initial totalProgress reflects grid order cleanly before crossing S/F
  for (let i = 0; i < racers.length; i++) {
    const r = racers[i];
    r.totalProgress = r.trackS - len;
    r.positionRank = i + 1;
  }

  return {
    phase,
    totalLaps: TOTAL_LAPS,
    countdownTimer: phase === 'playing' ? 3.2 : 0,
    lastCountdownInt: phase === 'playing' ? 4 : 0,
    raceTime: 0,
    racers,
    hitstopTimer: 0,
    trauma: 0,
  };
}

export interface MultiplayerParticipant {
  id: string;
  name: string;
  carClass?: CarClass;
  livery: CarLivery;
}

export function createMultiplayerRaceState(
  participants: MultiplayerParticipant[],
  fillWithAi = true
): RaceState {
  const len = CIRCUIT.totalLength;
  const maxGrid = 4;
  const humans = participants.slice(0, maxGrid);
  const racers: RacerState[] = [];

  // Place AI ahead or behind? Place AI in front grid slots when fewer than 4 humans,
  // and place human participants on the rear/staggered grid slots just like solo mode.
  const aiNeeded = fillWithAi ? Math.max(0, maxGrid - humans.length) : 0;
  const totalSlots = humans.length + aiNeeded;

  let slotIdx = 0;
  for (let i = 0; i < aiNeeded; i++) {
    const ai = AI_ROSTER[i % AI_ROSTER.length];
    const startOffset = 8 + slotIdx * 6;
    const lateral = slotIdx % 2 === 0 ? -3.5 : 3.5;
    racers.push(createRacer(ai.id, ai.name, false, ai.carClass, ai.livery, len - startOffset, lateral, ai.policy));
    slotIdx++;
  }

  for (const human of humans) {
    const startOffset = 8 + slotIdx * 6;
    const lateral = slotIdx % 2 === 0 ? -3.5 : 3.5;
    racers.push(createRacer(human.id, human.name, true, human.carClass ?? 'f1', human.livery, len - startOffset, lateral));
    slotIdx++;
  }

  for (let i = 0; i < totalSlots; i++) {
    const r = racers[i];
    r.totalProgress = r.trackS - len;
    r.positionRank = i + 1;
  }

  return {
    phase: 'playing',
    totalLaps: TOTAL_LAPS,
    countdownTimer: 3.2,
    lastCountdownInt: 4,
    raceTime: 0,
    racers,
    hitstopTimer: 0,
    trauma: 0,
  };
}

function normalizeAngle(a: number): number {
  let angle = a;
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function computeAiInput(
  racer: RacerState,
  allRacers: RacerState[],
  playerProgress: number,
  dt: number
): InputState {
  const lookAheadDist = 22 + racer.speed * 0.48;
  const aheadSample = getTrackSampleAtS(racer.trackS + lookAheadDist);
  const farSample = getTrackSampleAtS(racer.trackS + lookAheadDist * 1.85);
  const absCurvature = Math.max(Math.abs(aheadSample.curvature), Math.abs(farSample.curvature));

  racer.laneTimer -= dt;
  const policy = racer.aiPolicy ?? 'apex_pacer';

  if (policy === 'apex_pacer') {
    // Hug inside apex on curves, settle near -2.5..2.5 on straights
    if (absCurvature > 0.008) {
      racer.targetLaneOffset = aheadSample.curvature > 0 ? -5.0 : 5.0;
    } else if (racer.laneTimer <= 0) {
      racer.targetLaneOffset = -1.5;
      racer.laneTimer = 2.2;
    }
  } else if (policy === 'slipstream_weaver') {
    // Looks for car directly ahead and weaves to pass cleanly
    let blockingCar: RacerState | null = null;
    let closestGap = 32;
    for (const other of allRacers) {
      if (other.id === racer.id) continue;
      const gap = wrapTrackS(other.trackS - racer.trackS);
      if (gap > 2 && gap < closestGap && Math.abs(other.lateralOffset - racer.lateralOffset) < 4.5) {
        closestGap = gap;
        blockingCar = other;
      }
    }
    if (blockingCar) {
      racer.targetLaneOffset = blockingCar.lateralOffset >= 0 ? -5.2 : 5.2;
      racer.laneTimer = 1.0;
    } else if (racer.laneTimer <= 0) {
      racer.targetLaneOffset = Math.sin(racer.trackS * 0.025) * 3.5;
      racer.laneTimer = 1.4;
    }
  } else {
    // aggressive_charger: runs wider entry, dives hard, triggers nitro on straights
    if (absCurvature > 0.01) {
      racer.targetLaneOffset = aheadSample.curvature > 0 ? 4.2 : -4.2;
    } else if (racer.laneTimer <= 0) {
      racer.targetLaneOffset = (racer.trackS % 2 === 0 ? 1 : -1) * 2.8;
      racer.laneTimer = 1.6;
    }
  }

  const targetX = aheadSample.position.x + aheadSample.right.x * racer.targetLaneOffset;
  const targetZ = aheadSample.position.z + aheadSample.right.z * racer.targetLaneOffset;
  const desiredHeading = Math.atan2(targetX - racer.x, targetZ - racer.z);
  const angleErr = normalizeAngle(desiredHeading - racer.heading);

  const steerLeft = angleErr > 0.045;
  const steerRight = angleErr < -0.045;

  // Gentle rubber-banding so competition feels lively and fair
  const progressDiff = racer.totalProgress - playerProgress;
  let desiredCornerSpeed = MAX_SPEED_MPS * 0.94;
  if (absCurvature > 0.018) {
    desiredCornerSpeed = policy === 'aggressive_charger' ? 37 : 34;
  } else if (absCurvature > 0.01) {
    desiredCornerSpeed = 46;
  }

  if (progressDiff > 75) {
    desiredCornerSpeed *= 0.88;
  } else if (progressDiff < -65) {
    desiredCornerSpeed *= 1.06;
  }

  const throttle = racer.speed < desiredCornerSpeed;
  const brake = racer.speed > desiredCornerSpeed + 8;
  const drift = absCurvature > 0.019 && racer.speed > 34 && Math.abs(angleErr) > 0.22;
  const nitro =
    policy === 'aggressive_charger' &&
    absCurvature < 0.006 &&
    racer.nitro > 35 &&
    racer.speed > 32 &&
    progressDiff < 40;

  return {
    throttle,
    brake,
    steerLeft,
    steerRight,
    drift,
    nitro,
  };
}

function updateLapAndCheckpoints(
  racer: RacerState,
  prevS: number,
  newS: number,
  raceTime: number,
  totalLaps: number,
  events: SimEvent[]
): void {
  const len = CIRCUIT.totalLength;
  const sRatio = newS / len;

  // 3 sequential sectors: Sector 0 [0.20..0.42], Sector 1 [0.45..0.72], Sector 2 [0.74..0.95]
  if (sRatio >= 0.2 && sRatio <= 0.45) {
    racer.sectorMask |= 1;
  }
  if ((racer.sectorMask & 1) !== 0 && sRatio >= 0.45 && sRatio <= 0.74) {
    racer.sectorMask |= 2;
  }
  if ((racer.sectorMask & 3) === 3 && sRatio >= 0.74 && sRatio <= 0.98) {
    racer.sectorMask |= 4;
  }

  // Detect forward crossing over start/finish line (prevS near end, newS near start)
  const crossedForward = prevS > len * 0.75 && newS < len * 0.25;
  if (crossedForward) {
    // Initial start crossing from staggered grid (totalProgress < 0)
    if (racer.totalProgress < 0) {
      racer.totalProgress = newS;
      racer.currentLapStartTime = raceTime;
      return;
    }

    // Valid completed lap requires all 3 sectors visited
    if (racer.sectorMask === 7 && !racer.finished) {
      const lapDuration = raceTime - racer.currentLapStartTime;
      if (lapDuration > 5 && (racer.bestLapTime === null || lapDuration < racer.bestLapTime)) {
        racer.bestLapTime = lapDuration;
      }
      racer.currentLapStartTime = raceTime;
      racer.sectorMask = 0;

      if (racer.lap >= totalLaps) {
        racer.finished = true;
        racer.finishTime = raceTime;
        if (racer.isPlayer) {
          events.push({ type: 'race_finish', intensity: 1, racerId: racer.id, value: racer.positionRank });
        }
      } else {
        racer.lap += 1;
        if (racer.isPlayer) {
          events.push({ type: 'lap_complete', intensity: 0.8, racerId: racer.id, value: racer.lap });
        }
      }
    }
  }

  if (racer.finished) {
    racer.totalProgress = totalLaps * len + (len - racer.finishTime * 0.01);
  } else if (racer.totalProgress < 0 && newS > len * 0.5) {
    // Still behind start line on opening launch
    racer.totalProgress = newS - len;
  } else {
    // Handle slight overshoot before sector check or wrap safely
    const effectiveLap = racer.lap - 1;
    let progressS = newS;
    if (racer.sectorMask === 0 && newS > len * 0.75) {
      // Just barely behind S/F line after completing a lap boundary check
      progressS = newS - len;
    }
    racer.totalProgress = effectiveLap * len + progressS;
  }
}

function stepSingleRacer(
  racer: RacerState,
  input: InputState,
  dt: number,
  raceTime: number,
  totalLaps: number,
  events: SimEvent[]
): void {
  if (racer.hitFlashTimer > 0) {
    racer.hitFlashTimer = Math.max(0, racer.hitFlashTimer - dt);
  }
  if (racer.boostTimer > 0) {
    racer.boostTimer = Math.max(0, racer.boostTimer - dt);
  }

  // Nitro consumption & passive drift/race regen
  const canNitro = input.nitro && racer.nitro > 2 && input.throttle;
  racer.nitroActive = canNitro;
  if (canNitro) {
    racer.nitro = Math.max(0, racer.nitro - 28 * dt);
  } else {
    racer.nitro = Math.min(100, racer.nitro + 3.2 * dt);
  }

  const isOffTrack = Math.abs(racer.lateralOffset) > ROAD_HALF_WIDTH + 0.3;
  const surfaceFactor = isOffTrack ? 0.74 : 1.0;

  let maxAllowedSpeed = MAX_SPEED_MPS * surfaceFactor;
  if (!racer.isPlayer) {
    // Slight baseline tuning per AI policy
    if (racer.aiPolicy === 'aggressive_charger') maxAllowedSpeed *= 0.99;
    else if (racer.aiPolicy === 'apex_pacer') maxAllowedSpeed *= 0.96;
    else maxAllowedSpeed *= 0.95;
  }
  if (racer.nitroActive) {
    maxAllowedSpeed += NITRO_BOOST_MPS;
  }
  if (racer.boostTimer > 0) {
    maxAllowedSpeed += PAD_BOOST_MPS;
  }

  // Longitudinal acceleration / braking / drag
  const baseAccel = racer.nitroActive ? 42 : racer.boostTimer > 0 ? 38 : 26;
  if (input.throttle) {
    racer.speed += baseAccel * dt;
  } else if (input.brake) {
    if (racer.speed > 1.5) {
      racer.speed -= 42 * dt;
    } else {
      racer.speed -= 16 * dt;
    }
  } else {
    // Rolling resistance
    racer.speed *= Math.exp(-0.9 * dt);
  }

  // Speed cap & reverse cap
  if (racer.speed > maxAllowedSpeed) {
    racer.speed = maxAllowedSpeed + (racer.speed - maxAllowedSpeed) * Math.exp(-3.5 * dt);
  }
  if (racer.speed < -14) {
    racer.speed = -14;
  }
  if (racer.speed > racer.topSpeedMps) {
    racer.topSpeedMps = racer.speed;
  }

  // Steering & Drift mechanics
  const steerInput = (input.steerLeft ? 1 : 0) - (input.steerRight ? 1 : 0);
  const speedRatio = Math.min(1, Math.abs(racer.speed) / 22);
  const targetSteerAngle = steerInput * 0.45;
  racer.steerAngle += (targetSteerAngle - racer.steerAngle) * (1 - Math.exp(-12 * dt));

  const canDrift = input.drift && racer.speed > 20 && (steerInput !== 0 || racer.drifting);
  if (canDrift) {
    if (!racer.drifting) {
      racer.drifting = true;
      racer.driftDirection = steerInput !== 0 ? steerInput : 1;
    }
    racer.driftCharge = Math.min(1.5, racer.driftCharge + dt);
    racer.nitro = Math.min(100, racer.nitro + 9 * dt);
    const driftSteer = steerInput * 2.15 + racer.driftDirection * 0.55;
    racer.heading = normalizeAngle(racer.heading + driftSteer * speedRatio * dt);
  } else {
    if (racer.drifting) {
      // Release mini-turbo if charged >= 0.45s
      if (racer.driftCharge >= 0.45) {
        racer.boostTimer = Math.max(racer.boostTimer, 0.75 + racer.driftCharge * 0.4);
        if (racer.isPlayer) {
          events.push({
            type: 'drift_release',
            intensity: Math.min(1, racer.driftCharge),
            racerId: racer.id,
            x: racer.x,
            y: racer.y,
            z: racer.z,
          });
        }
      }
      racer.drifting = false;
      racer.driftDirection = 0;
      racer.driftCharge = 0;
    }
    const turnRate = 1.95 * (1 - Math.min(0.42, (Math.abs(racer.speed) / MAX_SPEED_MPS) * 0.42));
    const dirSign = racer.speed >= -0.2 ? 1 : -1;
    racer.heading = normalizeAngle(racer.heading + steerInput * turnRate * speedRatio * dirSign * dt);
  }

  // Compute desired forward velocity and blend lateral grip (lower grip during drift = satisfying slide)
  const fx = Math.sin(racer.heading);
  const fz = Math.cos(racer.heading);
  const targetVx = fx * racer.speed;
  const targetVz = fz * racer.speed;
  const lateralGrip = racer.drifting ? 4.2 : 10.5;
  const gripAlpha = 1 - Math.exp(-lateralGrip * dt);

  racer.vx += (targetVx - racer.vx) * gripAlpha;
  racer.vz += (targetVz - racer.vz) * gripAlpha;

  racer.x += racer.vx * dt;
  racer.z += racer.vz * dt;
  racer.wheelSpin += (racer.speed / 0.39) * dt;

  // Suspension body roll & pitch cues
  const targetRoll = -steerInput * speedRatio * (racer.drifting ? 0.085 : 0.045);
  const targetPitch = (input.throttle ? -0.025 : input.brake ? 0.035 : 0) * (racer.nitroActive ? 1.5 : 1);
  racer.bodyRoll += (targetRoll - racer.bodyRoll) * (1 - Math.exp(-10 * dt));
  racer.bodyPitch += (targetPitch - racer.bodyPitch) * (1 - Math.exp(-10 * dt));

  // Project onto track, enforce guardrail barriers, and snap Y smoothly
  const prevS = racer.trackS;
  const proj = projectOntoTrack(racer.x, racer.z, prevS);
  racer.trackS = proj.s;
  racer.lateralOffset = proj.lateralOffset;

  const maxWall = BARRIER_HALF_WIDTH - 1.3;
  if (Math.abs(proj.lateralOffset) > maxWall) {
    const sign = Math.sign(proj.lateralOffset);
    const excess = Math.abs(proj.lateralOffset) - maxWall;
    racer.x -= proj.sample.right.x * sign * excess;
    racer.z -= proj.sample.right.z * sign * excess;
    racer.lateralOffset = sign * maxWall;

    // Reflect normal velocity component & dampen speed slightly
    const vn = racer.vx * proj.sample.right.x + racer.vz * proj.sample.right.z;
    if (vn * sign > 0) {
      racer.vx -= proj.sample.right.x * vn * 1.35;
      racer.vz -= proj.sample.right.z * vn * 1.35;
      racer.speed *= 0.86;
      const hitIntensity = Math.min(1, Math.abs(vn) / 18);
      if (racer.isPlayer && hitIntensity > 0.15) {
        racer.hitFlashTimer = 0.06;
        events.push({
          type: 'collision',
          intensity: hitIntensity,
          racerId: racer.id,
          x: racer.x,
          y: racer.y,
          z: racer.z,
        });
      }
    }
    // Gently align heading back toward track tangent so cars never get stuck nose-first in walls
    const tangentHeading = Math.atan2(proj.sample.tangent.x, proj.sample.tangent.z);
    const diff = normalizeAngle(tangentHeading - racer.heading);
    racer.heading = normalizeAngle(racer.heading + diff * 0.25);
  }

  // Smooth ground height following
  racer.y += (proj.sample.position.y - racer.y) * (1 - Math.exp(-22 * dt));

  // Boost pad detection
  for (const pad of CIRCUIT.boostPads) {
    const ds = Math.abs(wrapTrackS(racer.trackS - pad.s + CIRCUIT.totalLength / 2) - CIRCUIT.totalLength / 2);
    if (ds < pad.length * 0.5 && Math.abs(racer.lateralOffset - pad.lateralOffset) < pad.width * 0.6) {
      if (racer.boostTimer < 0.85) {
        racer.boostTimer = 1.05;
        racer.nitro = Math.min(100, racer.nitro + 12);
        if (racer.isPlayer) {
          events.push({
            type: 'boost_pad',
            intensity: 0.75,
            racerId: racer.id,
            x: racer.x,
            y: racer.y,
            z: racer.z,
          });
        }
      }
    }
  }

  updateLapAndCheckpoints(racer, prevS, racer.trackS, raceTime, totalLaps, events);
}

function resolveCarCollisions(racers: RacerState[], events: SimEvent[]): void {
  const minDist = CAR_RADIUS * 2;
  const minDistSq = minDist * minDist;

  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 0.0001 && dSq < minDistSq) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        const overlap = (minDist - d) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const velAlongNormal = rvx * nx + rvz * nz;
        if (velAlongNormal < 0) {
          const impulse = -velAlongNormal * 0.75;
          a.vx -= nx * impulse;
          a.vz -= nz * impulse;
          b.vx += nx * impulse;
          b.vz += nz * impulse;

          const intensity = Math.min(1, Math.abs(velAlongNormal) / 16);
          if ((a.isPlayer || b.isPlayer) && intensity > 0.2) {
            a.hitFlashTimer = 0.06;
            b.hitFlashTimer = 0.06;
            events.push({
              type: 'collision',
              intensity,
              racerId: a.isPlayer ? a.id : b.id,
              otherRacerId: a.isPlayer && b.isPlayer ? b.id : undefined,
              x: (a.x + b.x) * 0.5,
              y: (a.y + b.y) * 0.5,
              z: (a.z + b.z) * 0.5,
            });
          }
        }
      }
    }
  }
}

export function stepRaceSimulation(
  state: RaceState,
  playerInput: InputState,
  rawDt: number
): SimEvent[] {
  const events: SimEvent[] = [];
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  if (state.trauma > 0) {
    state.trauma = Math.max(0, state.trauma - dt * 2.2);
  }

  // Title screen ambient showcase cruise
  if (state.phase === 'title') {
    state.raceTime += dt;
    for (const racer of state.racers) {
      const cruiseInput = computeAiInput(racer, state.racers, 0, dt);
      // Keep title cruise gentle and scenic
      cruiseInput.nitro = false;
      stepSingleRacer(racer, cruiseInput, dt, state.raceTime, 99, events);
    }
    resolveCarCollisions(state.racers, events);
    return events;
  }

  if (state.phase !== 'playing') {
    return events;
  }

  // Hitstop freeze for heavy collision feedback (shake & flash still tick in real dt)
  let simDt = dt;
  if (state.hitstopTimer > 0) {
    if (state.hitstopTimer >= dt) {
      state.hitstopTimer -= dt;
      for (const r of state.racers) {
        if (r.hitFlashTimer > 0) r.hitFlashTimer = Math.max(0, r.hitFlashTimer - dt);
      }
      return events;
    }
    simDt = dt - state.hitstopTimer;
    state.hitstopTimer = 0;
  }

  // Pre-race 3-2-1-GO countdown
  if (state.countdownTimer > 0) {
    state.countdownTimer = Math.max(0, state.countdownTimer - dt);
    const countInt = Math.ceil(state.countdownTimer);
    if (countInt !== state.lastCountdownInt) {
      state.lastCountdownInt = countInt;
      events.push({ type: 'countdown_tick', intensity: countInt === 0 ? 1 : 0.6, value: countInt });
    }
    return events;
  }

  state.raceTime += simDt;
  const player = state.racers.find((r) => r.isPlayer) ?? state.racers[0];

  for (const racer of state.racers) {
    const input = racer.isPlayer && !racer.finished
      ? playerInput
      : computeAiInput(racer, state.racers, player.totalProgress, simDt);
    stepSingleRacer(racer, input, simDt, state.raceTime, state.totalLaps, events);
  }

  resolveCarCollisions(state.racers, events);

  // Trigger camera trauma and brief hitstop on heavy player collisions
  for (const ev of events) {
    if (ev.type === 'collision' && ev.intensity > 0.3) {
      state.trauma = Math.min(1, state.trauma + ev.intensity * 0.5);
      if (ev.intensity > 0.78 && state.hitstopTimer <= 0) {
        state.hitstopTimer = 0.035;
      }
    } else if (ev.type === 'boost_pad' || ev.type === 'drift_release') {
      state.trauma = Math.min(1, state.trauma + 0.18);
    }
  }

  // Update race standings (1st..4th)
  const sorted = [...state.racers].sort((a, b) => b.totalProgress - a.totalProgress);
  sorted.forEach((r, idx) => {
    r.positionRank = idx + 1;
  });

  if (player.finished) {
    state.phase = 'gameover';
  }

  return events;
}

const NEUTRAL_INPUT: InputState = {
  throttle: false,
  brake: false,
  steerLeft: false,
  steerRight: false,
  drift: false,
  nitro: false,
};

export function stepMultiplayerSimulation(
  state: RaceState,
  inputsByRacerId: Map<string, InputState>,
  rawDt: number
): SimEvent[] {
  const events: SimEvent[] = [];
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  if (state.phase !== 'playing') {
    return events;
  }

  if (state.countdownTimer > 0) {
    state.countdownTimer = Math.max(0, state.countdownTimer - dt);
    const countInt = Math.ceil(state.countdownTimer);
    if (countInt !== state.lastCountdownInt) {
      state.lastCountdownInt = countInt;
      events.push({ type: 'countdown_tick', intensity: countInt === 0 ? 1 : 0.6, value: countInt });
    }
    return events;
  }

  state.raceTime += dt;
  const humanRacers = state.racers.filter((r) => r.isPlayer);
  const leadHumanProgress = humanRacers.reduce((max, r) => Math.max(max, r.totalProgress), -Infinity);
  const referenceProgress = Number.isFinite(leadHumanProgress) ? leadHumanProgress : 0;

  for (const racer of state.racers) {
    let input: InputState;
    if (racer.isPlayer && !racer.finished) {
      input = inputsByRacerId.get(racer.id) ?? NEUTRAL_INPUT;
    } else {
      input = computeAiInput(racer, state.racers, referenceProgress, dt);
    }
    stepSingleRacer(racer, input, dt, state.raceTime, state.totalLaps, events);
  }

  resolveCarCollisions(state.racers, events);

  const sorted = [...state.racers].sort((a, b) => b.totalProgress - a.totalProgress);
  sorted.forEach((r, idx) => {
    r.positionRank = idx + 1;
  });

  if (humanRacers.length > 0 && humanRacers.every((r) => r.finished)) {
    state.phase = 'gameover';
  }

  return events;
}

export function buildHudSnapshot(
  state: RaceState,
  calloutText: string | null,
  localRacerId = 'player'
): RaceHudSnapshot {
  const player =
    state.racers.find((r) => r.id === localRacerId) ??
    state.racers.find((r) => r.isPlayer) ??
    state.racers[0];
  const speedKmh = Math.round(Math.abs(player.speed) * 3.6);

  // Compute simulated 6-speed gearbox RPM ratio
  const gearThresholds = [0, 38, 72, 108, 145, 182, 260];
  let gear = 1;
  for (let g = 1; g <= 6; g++) {
    if (speedKmh >= gearThresholds[g - 1]) gear = g;
  }
  const low = gearThresholds[gear - 1];
  const high = gearThresholds[gear];
  const rpmRatio = Math.max(0.14, Math.min(1, 0.25 + ((speedKmh - low) / Math.max(1, high - low)) * 0.75));

  const countdownValue =
    state.countdownTimer > 0
      ? Math.ceil(state.countdownTimer)
      : state.raceTime < 0.85
      ? 0
      : -1;

  return {
    phase: state.phase,
    countdownValue,
    speedKmh,
    rpmRatio,
    gear,
    nitro: Math.round(player.nitro),
    nitroActive: player.nitroActive,
    drifting: player.drifting,
    driftChargeRatio: Math.min(1, player.driftCharge / 0.85),
    boostActive: player.boostTimer > 0,
    lap: player.lap,
    totalLaps: state.totalLaps,
    positionRank: player.positionRank,
    totalRacers: state.racers.length,
    raceTime: state.raceTime,
    currentLapTime: Math.max(0, state.raceTime - player.currentLapStartTime),
    bestLapTime: player.bestLapTime,
    topSpeedKmh: Math.round(player.topSpeedMps * 3.6),
    minimapRacers: state.racers.map((r) => ({
      id: r.id,
      x: r.x,
      z: r.z,
      isPlayer: r.id === player.id,
      color: r.livery.primaryHex,
    })),
    calloutText,
  };
}

export function buildResultSnapshot(
  state: RaceState,
  localRacerId = 'player'
): RaceResultSnapshot {
  const player =
    state.racers.find((r) => r.id === localRacerId) ??
    state.racers.find((r) => r.isPlayer) ??
    state.racers[0];
  const sorted = [...state.racers].sort((a, b) => a.positionRank - b.positionRank);

  return {
    positionRank: player.positionRank,
    totalRacers: state.racers.length,
    totalTime: player.finishTime > 0 ? player.finishTime : state.raceTime,
    bestLapTime: player.bestLapTime,
    topSpeedKmh: Math.round(player.topSpeedMps * 3.6),
    standings: sorted.map((r, idx) => ({
      id: r.id,
      name: r.name,
      isPlayer: r.id === player.id,
      positionRank: r.positionRank,
      finishTime:
        r.finishTime > 0
          ? r.finishTime
          : state.raceTime + (idx + 1) * 1.4,
      color: r.livery.primaryHex,
    })),
  };
}
