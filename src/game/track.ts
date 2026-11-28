import type { BoostPad, TrackSample, Vec3 } from './types';

export const ROAD_WIDTH = 20;
export const ROAD_HALF_WIDTH = ROAD_WIDTH / 2;
export const BARRIER_HALF_WIDTH = ROAD_HALF_WIDTH + 1.8;
export const SAMPLE_COUNT = 480;

// Closed-loop coastal canyon circuit control points (clockwise in X/Z plane, starting along -Z)
export const TRACK_CONTROL_POINTS: Vec3[] = [
  { x: 0, y: 0, z: 75 },
  { x: 0, y: 0, z: -70 },
  { x: -45, y: 2.2, z: -165 },
  { x: -145, y: 6.0, z: -180 },
  { x: -215, y: 4.0, z: -105 },
  { x: -175, y: 1.0, z: -20 },
  { x: -225, y: 0.2, z: 65 },
  { x: -170, y: 2.2, z: 160 },
  { x: -70, y: 5.0, z: 195 },
  { x: 20, y: 2.5, z: 160 },
];

function catmullRomValue(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleClosedSpline(points: Vec3[], u: number): Vec3 {
  const n = points.length;
  const wrappedU = ((u % 1) + 1) % 1;
  const scaled = wrappedU * n;
  const idx = Math.floor(scaled);
  const t = scaled - idx;

  const p0 = points[(idx - 1 + n) % n];
  const p1 = points[idx % n];
  const p2 = points[(idx + 1) % n];
  const p3 = points[(idx + 2) % n];

  return {
    x: catmullRomValue(p0.x, p1.x, p2.x, p3.x, t),
    y: catmullRomValue(p0.y, p1.y, p2.y, p3.y, t),
    z: catmullRomValue(p0.z, p1.z, p2.z, p3.z, t),
  };
}

export interface CircuitData {
  samples: TrackSample[];
  totalLength: number;
  boostPads: BoostPad[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function buildCircuit(): CircuitData {
  const rawCount = SAMPLE_COUNT * 4;
  const rawPositions: Vec3[] = [];
  const cumLengths: number[] = [0];
  let totalLength = 0;

  for (let i = 0; i <= rawCount; i++) {
    const pos = sampleClosedSpline(TRACK_CONTROL_POINTS, i / rawCount);
    rawPositions.push(pos);
    if (i > 0) {
      const prev = rawPositions[i - 1];
      const dx = pos.x - prev.x;
      const dy = pos.y - prev.y;
      const dz = pos.z - prev.z;
      totalLength += Math.hypot(dx, dy, dz);
      cumLengths.push(totalLength);
    }
  }

  // Re-sample uniformly by arc length
  const samples: TrackSample[] = [];
  let rawIdx = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const targetS = (i / SAMPLE_COUNT) * totalLength;
    while (rawIdx < rawCount - 1 && cumLengths[rawIdx + 1] < targetS) {
      rawIdx++;
    }
    const s0 = cumLengths[rawIdx];
    const s1 = cumLengths[rawIdx + 1];
    const alpha = s1 > s0 ? (targetS - s0) / (s1 - s0) : 0;
    const pA = rawPositions[rawIdx];
    const pB = rawPositions[rawIdx + 1];
    const position: Vec3 = {
      x: pA.x + (pB.x - pA.x) * alpha,
      y: pA.y + (pB.y - pA.y) * alpha,
      z: pA.z + (pB.z - pA.z) * alpha,
    };

    if (position.x < minX) minX = position.x;
    if (position.x > maxX) maxX = position.x;
    if (position.z < minZ) minZ = position.z;
    if (position.z > maxZ) maxZ = position.z;

    samples.push({
      s: targetS,
      position,
      tangent: { x: 0, y: 0, z: -1 },
      right: { x: 1, y: 0, z: 0 },
      curvature: 0,
    });
  }

  // Compute tangents, right vectors, and signed curvature
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT].position;
    const next = samples[(i + 1) % SAMPLE_COUNT].position;
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tz = next.z - prev.z;
    const len = Math.hypot(tx, ty, tz) || 1;
    const tangent: Vec3 = { x: tx / len, y: ty / len, z: tz / len };

    // Right vector in horizontal plane: tangent x up = (-tz, 0, tx) normalized
    const hLen = Math.hypot(tangent.x, tangent.z) || 1;
    const right: Vec3 = {
      x: -tangent.z / hLen,
      y: 0,
      z: tangent.x / hLen,
    };

    samples[i].tangent = tangent;
    samples[i].right = right;
  }

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prevT = samples[(i - 2 + SAMPLE_COUNT) % SAMPLE_COUNT].tangent;
    const nextT = samples[(i + 2) % SAMPLE_COUNT].tangent;
    const ds = (4 / SAMPLE_COUNT) * totalLength;
    const crossY = prevT.z * nextT.x - prevT.x * nextT.z;
    samples[i].curvature = crossY / Math.max(ds, 1);
  }

  // Place 5 boost pads strategically along straights & corner exits
  const boostPads: BoostPad[] = [
    { id: 0, s: totalLength * 0.08, lateralOffset: -3.2, width: 3.4, length: 9 },
    { id: 1, s: totalLength * 0.27, lateralOffset: 2.8, width: 3.4, length: 9 },
    { id: 2, s: totalLength * 0.49, lateralOffset: 0.0, width: 3.6, length: 9 },
    { id: 3, s: totalLength * 0.71, lateralOffset: -3.0, width: 3.4, length: 9 },
    { id: 4, s: totalLength * 0.89, lateralOffset: 2.6, width: 3.4, length: 9 },
  ];

  return {
    samples,
    totalLength,
    boostPads,
    minX,
    maxX,
    minZ,
    maxZ,
  };
}

export const CIRCUIT: CircuitData = buildCircuit();

export function wrapTrackS(s: number): number {
  const len = CIRCUIT.totalLength;
  return ((s % len) + len) % len;
}

export function getTrackSampleAtS(s: number): TrackSample {
  const wrapped = wrapTrackS(s);
  const floatIdx = (wrapped / CIRCUIT.totalLength) * SAMPLE_COUNT;
  const i0 = Math.floor(floatIdx) % SAMPLE_COUNT;
  const i1 = (i0 + 1) % SAMPLE_COUNT;
  const t = floatIdx - Math.floor(floatIdx);

  const a = CIRCUIT.samples[i0];
  const b = CIRCUIT.samples[i1];

  const position: Vec3 = {
    x: a.position.x + (b.position.x - a.position.x) * t,
    y: a.position.y + (b.position.y - a.position.y) * t,
    z: a.position.z + (b.position.z - a.position.z) * t,
  };

  const tx = a.tangent.x + (b.tangent.x - a.tangent.x) * t;
  const ty = a.tangent.y + (b.tangent.y - a.tangent.y) * t;
  const tz = a.tangent.z + (b.tangent.z - a.tangent.z) * t;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  const tangent: Vec3 = { x: tx / tLen, y: ty / tLen, z: tz / tLen };

  const hLen = Math.hypot(tangent.x, tangent.z) || 1;
  const right: Vec3 = {
    x: -tangent.z / hLen,
    y: 0,
    z: tangent.x / hLen,
  };

  return {
    s: wrapped,
    position,
    tangent,
    right,
    curvature: a.curvature + (b.curvature - a.curvature) * t,
  };
}

export interface TrackProjection {
  sample: TrackSample;
  s: number;
  lateralOffset: number;
  distSq: number;
}

export function projectOntoTrack(x: number, z: number, hintS?: number): TrackProjection {
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintS !== undefined) {
    const centerIdx = Math.floor((wrapTrackS(hintS) / CIRCUIT.totalLength) * SAMPLE_COUNT);
    const windowRadius = 24;
    for (let offset = -windowRadius; offset <= windowRadius; offset++) {
      const idx = (centerIdx + offset + SAMPLE_COUNT) % SAMPLE_COUNT;
      const p = CIRCUIT.samples[idx].position;
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
  }

  // Fallback global search if hint was far off or absent
  if (hintS === undefined || bestDistSq > 900) {
    bestDistSq = Infinity;
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const p = CIRCUIT.samples[i].position;
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
  }

  // Refine continuously between neighbors
  const prevIdx = (bestIdx - 1 + SAMPLE_COUNT) % SAMPLE_COUNT;
  const nextIdx = (bestIdx + 1) % SAMPLE_COUNT;
  const pPrev = CIRCUIT.samples[prevIdx].position;
  const pNext = CIRCUIT.samples[nextIdx].position;
  const segX = pNext.x - pPrev.x;
  const segZ = pNext.z - pPrev.z;
  const segLenSq = segX * segX + segZ * segZ || 1;
  const relX = x - pPrev.x;
  const relZ = z - pPrev.z;
  const u = Math.max(0, Math.min(1, (relX * segX + relZ * segZ) / segLenSq));

  const stepS = CIRCUIT.totalLength / SAMPLE_COUNT;
  const refinedS = wrapTrackS((bestIdx - 1 + u * 2) * stepS);
  const sample = getTrackSampleAtS(refinedS);

  const dx = x - sample.position.x;
  const dz = z - sample.position.z;
  const lateralOffset = dx * sample.right.x + dz * sample.right.z;

  return {
    sample,
    s: refinedS,
    lateralOffset,
    distSq: dx * dx + dz * dz,
  };
}

export function getGroundHeightAt(x: number, z: number): number {
  const proj = projectOntoTrack(x, z);
  const distFromEdge = Math.max(0, Math.abs(proj.lateralOffset) - BARRIER_HALF_WIDTH);
  if (distFromEdge <= 0) {
    return proj.sample.position.y;
  }
  // Gentle rolling canyon terrain rise outside the track corridor
  const hill =
    Math.sin(x * 0.032) * Math.cos(z * 0.028) * 3.5 +
    Math.sin(x * 0.015 + z * 0.018) * 4.5;
  const blend = Math.min(1, distFromEdge / 18);
  return proj.sample.position.y + blend * Math.max(-1.5, hill + distFromEdge * 0.08);
}

export function isPointNearTrack(x: number, z: number, margin: number): boolean {
  const proj = projectOntoTrack(x, z);
  return Math.abs(proj.lateralOffset) < BARRIER_HALF_WIDTH + margin;
}
