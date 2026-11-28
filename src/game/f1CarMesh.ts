import * as THREE from 'three';
import { getSharedCarAssets, type CarVisualRig } from './carMesh';
import type { CarLivery } from './types';

let sharedF1MonocoqueGeo: THREE.BufferGeometry | null = null;
let sharedF1SidepodGeoR: THREE.BufferGeometry | null = null;
let sharedF1SidepodGeoL: THREE.BufferGeometry | null = null;
let sharedF1FloorGeo: THREE.BufferGeometry | null = null;
let sharedF1SharkFinGeo: THREE.BufferGeometry | null = null;
let sharedF1HeadrestGeo: THREE.BufferGeometry | null = null;
let sharedF1HaloArchGeo: THREE.BufferGeometry | null = null;
let sharedF1HaloStrutGeo: THREE.BufferGeometry | null = null;
let sharedF1FrontMainGeo: THREE.BufferGeometry | null = null;
let sharedF1FrontFlap1Geo: THREE.BufferGeometry | null = null;
let sharedF1FrontFlap2Geo: THREE.BufferGeometry | null = null;
let sharedF1FrontFlap3Geo: THREE.BufferGeometry | null = null;
let sharedF1FrontEndplateGeoR: THREE.BufferGeometry | null = null;
let sharedF1FrontEndplateGeoL: THREE.BufferGeometry | null = null;
let sharedF1BeamWingGeo: THREE.BufferGeometry | null = null;
let sharedF1RearMainGeo: THREE.BufferGeometry | null = null;
let sharedF1RearDrsGeo: THREE.BufferGeometry | null = null;
let sharedF1RearEndplateGeo: THREE.BufferGeometry | null = null;
let sharedF1SwanPylonGeo: THREE.BufferGeometry | null = null;
let sharedF1NoseStripeGeo: THREE.BufferGeometry | null = null;
let sharedF1SidepodStripeGeoR: THREE.BufferGeometry | null = null;
let sharedF1SidepodStripeGeoL: THREE.BufferGeometry | null = null;
let sharedF1FrontTireGeo: THREE.BufferGeometry | null = null;
let sharedF1RearTireGeo: THREE.BufferGeometry | null = null;
let sharedF1FrontCoverGeo: THREE.BufferGeometry | null = null;
let sharedF1RearCoverGeo: THREE.BufferGeometry | null = null;
let sharedF1FrontStripeRingGeo: THREE.BufferGeometry | null = null;
let sharedF1RearStripeRingGeo: THREE.BufferGeometry | null = null;

interface F1Station {
  z: number;
  halfWBottom: number;
  halfWMid: number;
  halfWTop: number;
  yBottom: number;
  yMid: number;
  yTop: number;
}

const F1_MONOCOQUE_STATIONS: F1Station[] = [
  // Rear gearbox crash structure
  { z: -1.94, halfWBottom: 0.13, halfWMid: 0.16, halfWTop: 0.10, yBottom: 0.22, yMid: 0.41, yTop: 0.54 },
  { z: -1.52, halfWBottom: 0.17, halfWMid: 0.22, halfWTop: 0.14, yBottom: 0.18, yMid: 0.50, yTop: 0.68 },
  // Engine cover spine tapering down from roll hoop
  { z: -1.00, halfWBottom: 0.23, halfWMid: 0.31, halfWTop: 0.19, yBottom: 0.16, yMid: 0.60, yTop: 0.86 },
  // Roll-hoop airbox crest
  { z: -0.40, halfWBottom: 0.28, halfWMid: 0.35, halfWTop: 0.21, yBottom: 0.15, yMid: 0.67, yTop: 1.07 },
  // Cockpit rear headrest shoulder
  { z: -0.18, halfWBottom: 0.30, halfWMid: 0.36, halfWTop: 0.28, yBottom: 0.14, yMid: 0.66, yTop: 0.74 },
  // Cockpit flank
  { z: 0.26, halfWBottom: 0.31, halfWMid: 0.36, halfWTop: 0.30, yBottom: 0.14, yMid: 0.61, yTop: 0.65 },
  // Forward bulkhead & Halo mount
  { z: 0.64, halfWBottom: 0.29, halfWMid: 0.34, halfWTop: 0.27, yBottom: 0.15, yMid: 0.58, yTop: 0.67 },
  // Front suspension bulkhead
  { z: 1.22, halfWBottom: 0.24, halfWMid: 0.28, halfWTop: 0.22, yBottom: 0.17, yMid: 0.50, yTop: 0.58 },
  // Tapered aero nosecone
  { z: 1.72, halfWBottom: 0.18, halfWMid: 0.22, halfWTop: 0.16, yBottom: 0.19, yMid: 0.38, yTop: 0.45 },
  { z: 2.14, halfWBottom: 0.14, halfWMid: 0.16, halfWTop: 0.11, yBottom: 0.21, yMid: 0.29, yTop: 0.34 },
  // Nosecone tip meeting front wing
  { z: 2.42, halfWBottom: 0.10, halfWMid: 0.11, halfWTop: 0.075, yBottom: 0.22, yMid: 0.26, yTop: 0.285 },
];

function buildF1MonocoqueGeometry(): THREE.BufferGeometry {
  const stations = F1_MONOCOQUE_STATIONS;
  const ringPoints = 8;
  const positions: number[] = [];
  const indices: number[] = [];

  for (const s of stations) {
    const pts: Array<[number, number]> = [
      [0, s.yBottom],
      [s.halfWBottom, s.yBottom + 0.03],
      [s.halfWMid, s.yMid],
      [s.halfWTop, s.yTop - 0.025],
      [0, s.yTop],
      [-s.halfWTop, s.yTop - 0.025],
      [-s.halfWMid, s.yMid],
      [-s.halfWBottom, s.yBottom + 0.03],
    ];
    for (const [px, py] of pts) {
      positions.push(px, py, s.z);
    }
  }

  for (let i = 0; i < stations.length - 1; i++) {
    const aBase = i * ringPoints;
    const bBase = (i + 1) * ringPoints;
    for (let j = 0; j < ringPoints; j++) {
      const jNext = (j + 1) % ringPoints;
      indices.push(aBase + j, aBase + jNext, bBase + j);
      indices.push(aBase + jNext, bBase + jNext, bBase + j);
    }
  }

  const rearCenterIdx = positions.length / 3;
  const rear = stations[0];
  positions.push(0, (rear.yBottom + rear.yTop) * 0.5, rear.z);
  for (let j = 0; j < ringPoints; j++) {
    indices.push(rearCenterIdx, (j + 1) % ringPoints, j);
  }

  const frontCenterIdx = positions.length / 3;
  const front = stations[stations.length - 1];
  const frontBase = (stations.length - 1) * ringPoints;
  positions.push(0, (front.yBottom + front.yTop) * 0.5, front.z);
  for (let j = 0; j < ringPoints; j++) {
    indices.push(frontCenterIdx, frontBase + j, frontBase + ((j + 1) % ringPoints));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Undercut downwash F1 sidepod lofted on one side (side = +1 right, -1 left).
 */
function buildF1SidepodGeometry(side: 1 | -1): THREE.BufferGeometry {
  interface SidepodStation {
    z: number;
    innerX: number;
    outerX: number;
    undercutX: number;
    yBottom: number;
    yShoulder: number;
    yTop: number;
  }

  const stations: SidepodStation[] = [
    // Coca-cola bottle tail taper into rear suspension
    { z: -1.36, innerX: 0.14, outerX: 0.28, undercutX: 0.19, yBottom: 0.17, yShoulder: 0.34, yTop: 0.44 },
    { z: -0.96, innerX: 0.20, outerX: 0.50, undercutX: 0.32, yBottom: 0.16, yShoulder: 0.41, yTop: 0.52 },
    { z: -0.52, innerX: 0.26, outerX: 0.69, undercutX: 0.44, yBottom: 0.16, yShoulder: 0.48, yTop: 0.60 },
    { z: -0.04, innerX: 0.30, outerX: 0.80, undercutX: 0.52, yBottom: 0.18, yShoulder: 0.54, yTop: 0.65 },
    { z: 0.34, innerX: 0.30, outerX: 0.82, undercutX: 0.56, yBottom: 0.24, yShoulder: 0.57, yTop: 0.66 },
    // Forward radiator inlet overbite lip
    { z: 0.56, innerX: 0.30, outerX: 0.77, undercutX: 0.64, yBottom: 0.34, yShoulder: 0.57, yTop: 0.65 },
  ];

  const ringPoints = 6;
  const positions: number[] = [];
  const indices: number[] = [];

  for (const s of stations) {
    // Ordered so (a0, a1, b0) produces outward normals when side === +1
    const rawPts: Array<[number, number]> = [
      [side * s.innerX, s.yBottom],
      [side * s.undercutX, s.yBottom + 0.04],
      [side * s.outerX, s.yShoulder],
      [side * (s.outerX * 0.86), s.yTop],
      [side * s.innerX, s.yTop - 0.01],
      [side * s.innerX, (s.yBottom + s.yTop) * 0.5],
    ];
    for (const [px, py] of rawPts) {
      positions.push(px, py, s.z);
    }
  }

  for (let i = 0; i < stations.length - 1; i++) {
    const aBase = i * ringPoints;
    const bBase = (i + 1) * ringPoints;
    for (let j = 0; j < ringPoints; j++) {
      const jNext = (j + 1) % ringPoints;
      if (side === 1) {
        indices.push(aBase + j, aBase + jNext, bBase + j);
        indices.push(aBase + jNext, bBase + jNext, bBase + j);
      } else {
        indices.push(aBase + j, bBase + j, aBase + jNext);
        indices.push(aBase + jNext, bBase + j, bBase + jNext);
      }
    }
  }

  // Cap front & rear
  const rearCenterIdx = positions.length / 3;
  const rSt = stations[0];
  positions.push(side * (rSt.innerX + rSt.outerX) * 0.5, (rSt.yBottom + rSt.yTop) * 0.5, rSt.z);
  for (let j = 0; j < ringPoints; j++) {
    const jNext = (j + 1) % ringPoints;
    if (side === 1) indices.push(rearCenterIdx, jNext, j);
    else indices.push(rearCenterIdx, j, jNext);
  }

  const frontCenterIdx = positions.length / 3;
  const fSt = stations[stations.length - 1];
  const fBase = (stations.length - 1) * ringPoints;
  positions.push(side * (fSt.innerX + fSt.outerX) * 0.5, (fSt.yBottom + fSt.yTop) * 0.5, fSt.z);
  for (let j = 0; j < ringPoints; j++) {
    const jNext = (j + 1) % ringPoints;
    if (side === 1) indices.push(frontCenterIdx, fBase + j, fBase + jNext);
    else indices.push(frontCenterIdx, fBase + jNext, fBase + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Ground-effect Venturi floor with front bargeboard wings and rear wheel cutouts.
 * Drawn in (x, z) then rotateX(Math.PI / 2) so shape Y -> +Z.
 */
function buildF1FloorGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.72);
  s.lineTo(0.46, 0.70);
  s.lineTo(0.86, 0.44);
  s.lineTo(0.89, -0.82);
  // Notch around rear wheels (z ~ -1.42)
  s.lineTo(0.62, -0.98);
  s.lineTo(0.60, -1.82);
  s.lineTo(0.48, -2.02);
  s.lineTo(-0.48, -2.02);
  s.lineTo(-0.60, -1.82);
  s.lineTo(-0.62, -0.98);
  s.lineTo(-0.89, -0.82);
  s.lineTo(-0.86, 0.44);
  s.lineTo(-0.46, 0.70);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    steps: 1,
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.145, 0);
  geo.computeVertexNormals();
  return geo;
}

function buildF1SharkFinGeometry(): THREE.BufferGeometry {
  const fin = new THREE.Shape();
  fin.moveTo(-0.40, 1.05);
  fin.lineTo(-0.88, 0.99);
  fin.lineTo(-1.58, 0.78);
  fin.lineTo(-1.66, 0.62);
  fin.lineTo(-0.40, 0.72);
  fin.closePath();

  const geo = new THREE.ExtrudeGeometry(fin, {
    steps: 1,
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -0.013);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildF1SidepodStripeGeometry(side: 1 | -1): THREE.BufferGeometry {
  const pts: Array<{ z: number; x: number; y: number }> = [
    { z: -1.16, x: side * 0.34, y: 0.42 },
    { z: -0.78, x: side * 0.56, y: 0.49 },
    { z: -0.34, x: side * 0.73, y: 0.55 },
    { z: 0.14, x: side * 0.80, y: 0.58 },
    { z: 0.48, x: side * 0.76, y: 0.59 },
  ];
  const positions: number[] = [];
  const indices: number[] = [];
  const ringPts = 4;
  const h = 0.024;
  const w = 0.022;

  for (const p of pts) {
    positions.push(
      p.x - side * w, p.y - h, p.z,
      p.x + side * w, p.y - h * 0.4, p.z,
      p.x + side * w * 0.7, p.y + h, p.z,
      p.x - side * w, p.y + h * 0.6, p.z
    );
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * ringPts;
    const b = (i + 1) * ringPts;
    for (let j = 0; j < ringPts; j++) {
      const jNext = (j + 1) % ringPts;
      if (side === 1) {
        indices.push(a + j, a + jNext, b + j);
        indices.push(a + jNext, b + jNext, b + j);
      } else {
        indices.push(a + j, b + j, a + jNext);
        indices.push(a + jNext, b + j, b + jNext);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildF1HeadrestGeometry(): THREE.BufferGeometry {
  const collar = new THREE.Shape();
  collar.moveTo(-0.27, 0.18);
  collar.lineTo(-0.27, -0.22);
  collar.quadraticCurveTo(0, -0.32, 0.27, -0.22);
  collar.lineTo(0.27, 0.18);
  collar.lineTo(0.19, 0.18);
  collar.lineTo(0.18, -0.16);
  collar.quadraticCurveTo(0, -0.22, -0.18, -0.16);
  collar.lineTo(-0.19, 0.18);
  collar.closePath();

  const geo = new THREE.ExtrudeGeometry(collar, {
    steps: 1,
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.72, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Swept & cambered F1 wing airfoil lofted along X (-halfSpan .. +halfSpan).
 */
function buildSweptF1AirfoilGeometry(options: {
  halfSpan: number;
  chordCenter: number;
  chordTip: number;
  sweepBackAtTip: number;
  gullDropCenter: number;
  thickness: number;
  camber: number;
  pitchRad?: number;
}): THREE.BufferGeometry {
  const {
    halfSpan,
    chordCenter,
    chordTip,
    sweepBackAtTip,
    gullDropCenter,
    thickness,
    camber,
    pitchRad = 0,
  } = options;

  const spanSteps = 12;
  const ringPoints = 6;
  const positions: number[] = [];
  const indices: number[] = [];
  const cosP = Math.cos(pitchRad);
  const sinP = Math.sin(pitchRad);

  for (let i = 0; i <= spanSteps; i++) {
    const sNorm = i / spanSteps;
    const x = -halfSpan + sNorm * halfSpan * 2;
    const u = Math.abs(x) / halfSpan;
    const chord = chordCenter + (chordTip - chordCenter) * u;
    const zShift = -sweepBackAtTip * (u * u);
    const yShift = -gullDropCenter * (1 - u * u);

    // Closed cambered airfoil loop in (z, y)
    const localProfile: Array<[number, number]> = [
      [chord * 0.5, 0.0], // 0: leading edge
      [chord * 0.16, camber + thickness * 0.55], // 1: upper front
      [-chord * 0.22, camber * 0.8 + thickness * 0.36], // 2: upper aft
      [-chord * 0.5, camber * 0.25], // 3: trailing edge
      [-chord * 0.16, -thickness * 0.28], // 4: lower aft
      [chord * 0.20, -thickness * 0.34], // 5: lower front
    ];

    for (const [lz, ly] of localProfile) {
      const rz = lz * cosP - ly * sinP + zShift;
      const ry = lz * sinP + ly * cosP + yShift;
      positions.push(x, ry, rz);
    }
  }

  for (let i = 0; i < spanSteps; i++) {
    const aBase = i * ringPoints;
    const bBase = (i + 1) * ringPoints;
    for (let j = 0; j < ringPoints; j++) {
      const jNext = (j + 1) % ringPoints;
      indices.push(aBase + j, bBase + j, aBase + jNext);
      indices.push(aBase + jNext, bBase + j, bBase + jNext);
    }
  }

  // Left cap (normal -X)
  const leftCenterIdx = positions.length / 3;
  positions.push(-halfSpan, -gullDropCenter * 0.0, -sweepBackAtTip);
  for (let j = 0; j < ringPoints; j++) {
    indices.push(leftCenterIdx, j, (j + 1) % ringPoints);
  }

  // Right cap (normal +X)
  const rightCenterIdx = positions.length / 3;
  const rBase = spanSteps * ringPoints;
  positions.push(halfSpan, -gullDropCenter * 0.0, -sweepBackAtTip);
  for (let j = 0; j < ringPoints; j++) {
    indices.push(rightCenterIdx, rBase + ((j + 1) % ringPoints), rBase + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildF1FrontEndplateGeometry(side: 1 | -1): THREE.BufferGeometry {
  const plate = new THREE.Shape();
  plate.moveTo(-0.18, -0.05);
  plate.lineTo(0.25, -0.06);
  plate.quadraticCurveTo(0.29, 0.07, 0.14, 0.21);
  plate.lineTo(-0.17, 0.26);
  plate.quadraticCurveTo(-0.20, 0.10, -0.18, -0.05);

  const geo = new THREE.ExtrudeGeometry(plate, {
    steps: 1,
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.013);
  geo.rotateY(-Math.PI / 2);
  geo.rotateZ(side * 0.12);
  geo.computeVertexNormals();
  return geo;
}

function buildF1RearEndplateGeometry(): THREE.BufferGeometry {
  const plate = new THREE.Shape();
  plate.moveTo(-0.25, -0.38);
  plate.lineTo(0.12, -0.38);
  plate.lineTo(0.24, 0.10);
  plate.lineTo(0.18, 0.27);
  plate.lineTo(-0.22, 0.29);
  plate.quadraticCurveTo(-0.27, 0.11, -0.25, -0.38);

  const geo = new THREE.ExtrudeGeometry(plate, {
    steps: 1,
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.014);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildF1SwanPylonGeometry(): THREE.BufferGeometry {
  const p = new THREE.Shape();
  p.moveTo(0.32, -0.44);
  p.lineTo(0.42, -0.44);
  p.quadraticCurveTo(0.18, 0.04, 0.04, 0.12);
  p.lineTo(-0.10, 0.12);
  p.lineTo(-0.08, 0.02);
  p.quadraticCurveTo(0.12, -0.04, 0.32, -0.44);

  const geo = new THREE.ExtrudeGeometry(p, {
    steps: 1,
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -0.014);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildF1NoseStripeGeometry(): THREE.BufferGeometry {
  const stations = F1_MONOCOQUE_STATIONS.slice(5); // From forward bulkhead (z=0.26) to nose tip (z=2.42)
  const positions: number[] = [];
  const indices: number[] = [];
  const ringPts = 4;

  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const hw = Math.max(0.03, s.halfWTop * 0.42);
    const yBase = s.yTop - 0.002;
    const yTop = s.yTop + 0.014;
    positions.push(
      -hw, yBase, s.z,
      hw, yBase, s.z,
      hw * 0.88, yTop, s.z,
      -hw * 0.88, yTop, s.z
    );
  }

  for (let i = 0; i < stations.length - 1; i++) {
    const a = i * ringPts;
    const b = (i + 1) * ringPts;
    for (let j = 0; j < ringPts; j++) {
      const jNext = (j + 1) % ringPts;
      indices.push(a + j, a + jNext, b + j);
      indices.push(a + jNext, b + jNext, b + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildF1SlickTireGeometry(radius: number, width: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const rInner = radius * 0.60;
  const pts = [
    new THREE.Vector2(rInner, -hw * 0.90),
    new THREE.Vector2(radius * 0.88, -hw),
    new THREE.Vector2(radius * 0.985, -hw * 0.82),
    new THREE.Vector2(radius, -hw * 0.48),
    new THREE.Vector2(radius, hw * 0.48),
    new THREE.Vector2(radius * 0.985, hw * 0.82),
    new THREE.Vector2(radius * 0.88, hw),
    new THREE.Vector2(rInner, hw * 0.90),
  ];
  const geo = new THREE.LatheGeometry(pts, 26);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildF1AeroWheelCoverGeometry(radius: number, width: number): THREE.BufferGeometry {
  const hw = width * 0.48;
  const rRim = radius * 0.62;
  const pts = [
    new THREE.Vector2(rRim * 0.55, -hw * 0.72),
    new THREE.Vector2(rRim, -hw * 0.92),
    new THREE.Vector2(rRim, hw * 0.94),
    new THREE.Vector2(rRim * 0.78, hw * 0.88),
    new THREE.Vector2(rRim * 0.34, hw * 0.72),
    new THREE.Vector2(0.05, hw * 0.74),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function ensureSharedF1Geometries(): void {
  if (!sharedF1MonocoqueGeo) sharedF1MonocoqueGeo = buildF1MonocoqueGeometry();
  if (!sharedF1SidepodGeoR) sharedF1SidepodGeoR = buildF1SidepodGeometry(1);
  if (!sharedF1SidepodGeoL) sharedF1SidepodGeoL = buildF1SidepodGeometry(-1);
  if (!sharedF1FloorGeo) sharedF1FloorGeo = buildF1FloorGeometry();
  if (!sharedF1SharkFinGeo) sharedF1SharkFinGeo = buildF1SharkFinGeometry();
  if (!sharedF1HeadrestGeo) sharedF1HeadrestGeo = buildF1HeadrestGeometry();

  if (!sharedF1HaloArchGeo) {
    const haloCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.27, 0.73, -0.25),
      new THREE.Vector3(-0.30, 0.81, 0.08),
      new THREE.Vector3(0, 0.86, 0.43),
      new THREE.Vector3(0.30, 0.81, 0.08),
      new THREE.Vector3(0.27, 0.73, -0.25),
    ]);
    sharedF1HaloArchGeo = new THREE.TubeGeometry(haloCurve, 20, 0.031, 10, false);
  }
  if (!sharedF1HaloStrutGeo) {
    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.86, 0.43),
      new THREE.Vector3(0, 0.77, 0.51),
      new THREE.Vector3(0, 0.65, 0.58),
    ]);
    sharedF1HaloStrutGeo = new THREE.TubeGeometry(strutCurve, 10, 0.028, 10, false);
  }

  if (!sharedF1FrontMainGeo) {
    sharedF1FrontMainGeo = buildSweptF1AirfoilGeometry({
      halfSpan: 0.96,
      chordCenter: 0.24,
      chordTip: 0.20,
      sweepBackAtTip: 0.16,
      gullDropCenter: 0.035,
      thickness: 0.028,
      camber: 0.015,
      pitchRad: 0.06,
    });
  }
  if (!sharedF1FrontFlap1Geo) {
    sharedF1FrontFlap1Geo = buildSweptF1AirfoilGeometry({
      halfSpan: 0.95,
      chordCenter: 0.14,
      chordTip: 0.12,
      sweepBackAtTip: 0.16,
      gullDropCenter: 0.025,
      thickness: 0.022,
      camber: 0.012,
      pitchRad: 0.18,
    });
  }
  if (!sharedF1FrontFlap2Geo) {
    sharedF1FrontFlap2Geo = buildSweptF1AirfoilGeometry({
      halfSpan: 0.94,
      chordCenter: 0.12,
      chordTip: 0.11,
      sweepBackAtTip: 0.15,
      gullDropCenter: 0.015,
      thickness: 0.02,
      camber: 0.01,
      pitchRad: 0.28,
    });
  }
  if (!sharedF1FrontFlap3Geo) {
    sharedF1FrontFlap3Geo = buildSweptF1AirfoilGeometry({
      halfSpan: 0.93,
      chordCenter: 0.11,
      chordTip: 0.10,
      sweepBackAtTip: 0.14,
      gullDropCenter: 0.008,
      thickness: 0.018,
      camber: 0.009,
      pitchRad: 0.36,
    });
  }

  if (!sharedF1FrontEndplateGeoR) sharedF1FrontEndplateGeoR = buildF1FrontEndplateGeometry(1);
  if (!sharedF1FrontEndplateGeoL) sharedF1FrontEndplateGeoL = buildF1FrontEndplateGeometry(-1);

  if (!sharedF1BeamWingGeo) {
    sharedF1BeamWingGeo = buildSweptF1AirfoilGeometry({
      halfSpan: 0.46,
      chordCenter: 0.22,
      chordTip: 0.19,
      sweepBackAtTip: 0.04,
      gullDropCenter: 0,
      thickness: 0.024,
      camber: -0.016,
      pitchRad: 0.22,
    });
  }
  if (!sharedF1RearMainGeo) {
    sharedF1RearMainGeo = buildSweptF1AirfoilGeometry({
      halfSpan: 0.61,
      chordCenter: 0.30,
      chordTip: 0.24,
      sweepBackAtTip: 0.04,
      gullDropCenter: 0.03,
      thickness: 0.032,
      camber: -0.028,
      pitchRad: 0.18,
    });
  }
  if (!sharedF1RearDrsGeo) {
    sharedF1RearDrsGeo = buildSweptF1AirfoilGeometry({
      halfSpan: 0.60,
      chordCenter: 0.17,
      chordTip: 0.14,
      sweepBackAtTip: 0.03,
      gullDropCenter: 0.015,
      thickness: 0.022,
      camber: -0.014,
      pitchRad: 0.44,
    });
  }

  if (!sharedF1RearEndplateGeo) sharedF1RearEndplateGeo = buildF1RearEndplateGeometry();
  if (!sharedF1SwanPylonGeo) sharedF1SwanPylonGeo = buildF1SwanPylonGeometry();
  if (!sharedF1NoseStripeGeo) sharedF1NoseStripeGeo = buildF1NoseStripeGeometry();
  if (!sharedF1SidepodStripeGeoR) sharedF1SidepodStripeGeoR = buildF1SidepodStripeGeometry(1);
  if (!sharedF1SidepodStripeGeoL) sharedF1SidepodStripeGeoL = buildF1SidepodStripeGeometry(-1);

  if (!sharedF1FrontTireGeo) sharedF1FrontTireGeo = buildF1SlickTireGeometry(0.39, 0.36);
  if (!sharedF1RearTireGeo) sharedF1RearTireGeo = buildF1SlickTireGeometry(0.405, 0.44);
  if (!sharedF1FrontCoverGeo) sharedF1FrontCoverGeo = buildF1AeroWheelCoverGeometry(0.39, 0.36);
  if (!sharedF1RearCoverGeo) sharedF1RearCoverGeo = buildF1AeroWheelCoverGeometry(0.405, 0.44);

  if (!sharedF1FrontStripeRingGeo) {
    sharedF1FrontStripeRingGeo = new THREE.TorusGeometry(0.285, 0.012, 8, 28);
    sharedF1FrontStripeRingGeo.rotateY(Math.PI / 2);
  }
  if (!sharedF1RearStripeRingGeo) {
    sharedF1RearStripeRingGeo = new THREE.TorusGeometry(0.298, 0.013, 8, 28);
    sharedF1RearStripeRingGeo.rotateY(Math.PI / 2);
  }
}

function createWishboneStrut(
  p1: [number, number, number],
  p2: [number, number, number],
  radius: number,
  material: THREE.Material
): THREE.Mesh {
  const a = new THREE.Vector3(p1[0], p1[1], p1[2]);
  const b = new THREE.Vector3(p2[0], p2[1], p2[2]);
  const delta = new THREE.Vector3().subVectors(b, a);
  const len = delta.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(a).addScaledVector(delta, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  mesh.scale.set(1.35, 1, 0.65); // Flattened aerodynamic wishbone profile
  return mesh;
}

function buildF1WheelAssembly(
  isLeft: boolean,
  isRear: boolean,
  stripeMaterial: THREE.MeshStandardMaterial,
  accentMaterial: THREE.MeshStandardMaterial,
  brakeGlowMat: THREE.MeshStandardMaterial
): { assembly: THREE.Group; spinGroup: THREE.Group } {
  const assets = getSharedCarAssets();
  const radius = isRear ? 0.405 : 0.39;
  const width = isRear ? 0.44 : 0.36;
  const tireGeo = isRear ? sharedF1RearTireGeo! : sharedF1FrontTireGeo!;
  const coverGeo = isRear ? sharedF1RearCoverGeo! : sharedF1FrontCoverGeo!;
  const ringGeo = isRear ? sharedF1RearStripeRingGeo! : sharedF1FrontStripeRingGeo!;

  const assembly = new THREE.Group();
  const spinGroup = new THREE.Group();
  assembly.add(spinGroup);

  // Satin Pirelli-style F1 Slick Tire
  const tireMesh = new THREE.Mesh(tireGeo, assets.tireMat);
  tireMesh.castShadow = true;
  spinGroup.add(tireMesh);

  // Colored Sidewall Compound Ring (rotates visibly with wheel)
  const sidewallRing = new THREE.Mesh(ringGeo, stripeMaterial);
  sidewallRing.position.x = isLeft ? -(width * 0.475) : width * 0.475;
  spinGroup.add(sidewallRing);

  // Aero Wheel Cover Disc
  const coverMesh = new THREE.Mesh(coverGeo, assets.carbonMat);
  if (isLeft) coverMesh.rotation.y = Math.PI;
  spinGroup.add(coverMesh);

  // 6 Subtle Radial Turbofan Wheel Strakes on outer aero cover (shows wheel rotation cleanly)
  const outerX = isLeft ? -(width * 0.455) : width * 0.455;
  const vaneGeo = new THREE.BoxGeometry(0.018, radius * 0.36, 0.018);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const midR = radius * 0.34;
    const vane = new THREE.Mesh(vaneGeo, assets.rimMat);
    vane.position.set(outerX, Math.cos(ang) * midR, Math.sin(ang) * midR);
    vane.rotation.x = -ang + 0.35;
    spinGroup.add(vane);
  }

  // Anodized Center Lock Wheel Nut
  const nutGeo = new THREE.CylinderGeometry(0.052, 0.062, 0.055, 6);
  nutGeo.rotateZ(Math.PI / 2);
  const nutMesh = new THREE.Mesh(nutGeo, accentMaterial);
  nutMesh.position.x = isLeft ? -(width * 0.47) : width * 0.47;
  spinGroup.add(nutMesh);

  // Glowing Carbon-Ceramic Brake Rotor
  const rotorGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.036, 18);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorMesh = new THREE.Mesh(rotorGeo, brakeGlowMat);
  rotorMesh.position.x = isLeft ? width * 0.14 : -width * 0.14;
  spinGroup.add(rotorMesh);

  // Stationary Carbon Brake Duct Scoop & Caliper
  const ductMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.24, 0.08, 14, 1, false, -0.7, Math.PI * 1.4),
    assets.carbonMat
  );
  ductMesh.rotation.z = Math.PI / 2;
  ductMesh.position.x = isLeft ? width * 0.36 : -width * 0.36;
  assembly.add(ductMesh);

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.14, 0.095), assets.caliperMat);
  caliper.position.set(isLeft ? width * 0.14 : -width * 0.14, 0.04, -0.14);
  assembly.add(caliper);

  return { assembly, spinGroup };
}

export function createF1CarVisualRig(livery: CarLivery): CarVisualRig {
  const assets = getSharedCarAssets();
  ensureSharedF1Geometries();

  const root = new THREE.Group();
  const chassisPivot = new THREE.Group();
  root.add(chassisPivot);

  // 1. Grounded Contact Shadow
  const shadowGeo = new THREE.PlaneGeometry(3.4, 5.9);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: assets.contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.82,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  // Materials matching livery
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.primaryHex),
    metalness: 0.56,
    roughness: 0.20,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const stripeMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livery.stripeHex),
    metalness: 0.25,
    roughness: 0.30,
  });
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livery.primaryHex),
    metalness: 0.82,
    roughness: 0.22,
  });
  const taillightMaterial = new THREE.MeshStandardMaterial({
    color: 0xff1e2d,
    emissive: 0xff1e2d,
    emissiveIntensity: 1.8,
    roughness: 0.16,
  });

  // 2. Primary Silhouette: Monocoque Survival Cell + Needle Nosecone + Undercut Sidepods
  const monocoqueMesh = new THREE.Mesh(sharedF1MonocoqueGeo!, bodyMaterial);
  monocoqueMesh.castShadow = true;
  monocoqueMesh.receiveShadow = true;
  chassisPivot.add(monocoqueMesh);

  const sidepodR = new THREE.Mesh(sharedF1SidepodGeoR!, bodyMaterial);
  sidepodR.castShadow = true;
  sidepodR.receiveShadow = true;
  const sidepodL = new THREE.Mesh(sharedF1SidepodGeoL!, bodyMaterial);
  sidepodL.castShadow = true;
  sidepodL.receiveShadow = true;
  chassisPivot.add(sidepodR, sidepodL);

  // Sidepod Radiator Intakes & Cooling Gill Louvers + Contoured Sidepod Trim
  const sidepodStripeR = new THREE.Mesh(sharedF1SidepodStripeGeoR!, stripeMaterial);
  const sidepodStripeL = new THREE.Mesh(sharedF1SidepodStripeGeoL!, stripeMaterial);
  chassisPivot.add(sidepodStripeR, sidepodStripeL);

  for (const side of [-1, 1] as const) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.20, 0.10), assets.grilleMat);
    intake.position.set(side * 0.53, 0.48, 0.51);
    intake.rotation.y = side * -0.10;
    chassisPivot.add(intake);

    for (let g = 0; g < 5; g++) {
      const gill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.015, 0.045), assets.grilleMat);
      gill.position.set(side * (0.48 - g * 0.025), 0.615 - g * 0.018, -0.08 - g * 0.13);
      gill.rotation.y = side * 0.28;
      chassisPivot.add(gill);
    }
  }

  // Sculpted Nosecone Stripe & Front Nose Camera Pods
  const noseStripe = new THREE.Mesh(sharedF1NoseStripeGeo!, stripeMaterial);
  chassisPivot.add(noseStripe);

  for (const side of [-1, 1] as const) {
    const camPod = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.085), assets.carbonMat);
    camPod.position.set(side * 0.19, 0.39, 1.88);
    chassisPivot.add(camPod);
  }

  // 3. Ground-Effect Venturi Floor, Floor Fences & 7-Strake Rear Diffuser
  const floorMesh = new THREE.Mesh(sharedF1FloorGeo!, assets.carbonMat);
  floorMesh.castShadow = true;
  floorMesh.receiveShadow = true;
  chassisPivot.add(floorMesh);

  for (const side of [-1, 1] as const) {
    const edgeWing = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, 1.24), stripeMaterial);
    edgeWing.position.set(side * 0.875, 0.145, -0.22);
    chassisPivot.add(edgeWing);

    const venturiFence = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.18, 0.34), assets.carbonMat);
    venturiFence.position.set(side * 0.52, 0.22, 0.60);
    venturiFence.rotation.y = side * 0.16;
    chassisPivot.add(venturiFence);
  }

  // Rear Venturi Diffuser + Strakes
  const diffuserRamp = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 0.44), assets.carbonMat);
  diffuserRamp.position.set(0, 0.23, -2.06);
  diffuserRamp.rotation.x = 0.32;
  chassisPivot.add(diffuserRamp);

  for (const dx of [-0.42, -0.26, -0.10, 0.10, 0.26, 0.42]) {
    const strake = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.16, 0.38), assets.carbonMat);
    strake.position.set(dx, 0.20, -2.10);
    chassisPivot.add(strake);
  }

  // 4. Open Cockpit Recess, Padded Headrest, Driver Helmet, Steering Wheel, Airbox & Shark Fin + Halo
  const cockpitWell = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.72), assets.grilleMat);
  cockpitWell.position.set(0, 0.57, 0.08);
  chassisPivot.add(cockpitWell);

  const headrest = new THREE.Mesh(sharedF1HeadrestGeo!, assets.grilleMat);
  chassisPivot.add(headrest);

  // F1 Driver Helmet + Glossy Visor
  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(0, 0.77, -0.06);
  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.148, 18, 14), stripeMaterial);
  helmetShell.scale.set(0.95, 1.0, 1.15);
  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.150, 0.150, 0.084, 16, 1, false, -0.95, 1.9),
    assets.glassMat
  );
  visor.position.set(0, 0.01, 0.028);
  const helmetFin = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.05, 0.14), bodyMaterial);
  helmetFin.position.set(0, 0.138, -0.04);
  helmetGroup.add(helmetShell, visor, helmetFin);
  chassisPivot.add(helmetGroup);

  // F1 Carbon Steering Wheel + Shift LED Bar
  const steeringWheel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.03), assets.carbonMat);
  steeringWheel.position.set(0, 0.62, 0.33);
  steeringWheel.rotation.x = -0.35;
  const shiftLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.018, 0.034), assets.headlightMat);
  shiftLed.position.set(0, 0.665, 0.315);
  chassisPivot.add(steeringWheel, shiftLed);

  // Roll Hoop Airbox Intake + Dorsal Shark Fin + Broadcast T-Cam
  const airboxIntake = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.10), assets.grilleMat);
  airboxIntake.position.set(0, 0.96, -0.38);
  chassisPivot.add(airboxIntake);

  const sharkFin = new THREE.Mesh(sharedF1SharkFinGeo!, bodyMaterial);
  sharkFin.castShadow = true;
  chassisPivot.add(sharkFin);

  const tCamStem = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.09, 0.09), assets.carbonMat);
  tCamStem.position.set(0, 1.11, -0.36);
  const tCamBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.032, 0.065), accentMaterial);
  tCamBar.position.set(0, 1.16, -0.36);
  chassisPivot.add(tCamStem, tCamBar);

  // Titanium / Carbon Halo Cockpit Protection
  const haloArch = new THREE.Mesh(sharedF1HaloArchGeo!, assets.carbonMat);
  haloArch.castShadow = true;
  const haloStrut = new THREE.Mesh(sharedF1HaloStrutGeo!, assets.carbonMat);
  haloStrut.castShadow = true;
  chassisPivot.add(haloArch, haloStrut);

  // 5. Twin-Stay Aero Side Mirrors
  for (const side of [-1, 1] as const) {
    const mirrorStay = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.045), assets.carbonMat);
    mirrorStay.position.set(side * 0.50, 0.68, 0.35);
    mirrorStay.rotation.z = side * 0.25;
    const mirrorPod = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.065, 0.10), bodyMaterial);
    mirrorPod.position.set(side * 0.61, 0.72, 0.35);
    mirrorPod.rotation.y = side * -0.15;
    chassisPivot.add(mirrorStay, mirrorPod);
  }

  // 6. 4-Element Swept Ground-Effect Front Wing + Endplates + Nose Mounts (clear of front tires z <= 1.91)
  const frontWingMain = new THREE.Mesh(sharedF1FrontMainGeo!, assets.carbonMat);
  frontWingMain.position.set(0, 0.145, 2.38);
  frontWingMain.castShadow = true;
  const frontWingFlap1 = new THREE.Mesh(sharedF1FrontFlap1Geo!, bodyMaterial);
  frontWingFlap1.position.set(0, 0.182, 2.24);
  frontWingFlap1.castShadow = true;
  const frontWingFlap2 = new THREE.Mesh(sharedF1FrontFlap2Geo!, bodyMaterial);
  frontWingFlap2.position.set(0, 0.218, 2.13);
  frontWingFlap2.castShadow = true;
  const frontWingFlap3 = new THREE.Mesh(sharedF1FrontFlap3Geo!, stripeMaterial);
  frontWingFlap3.position.set(0, 0.255, 2.04);
  chassisPivot.add(frontWingMain, frontWingFlap1, frontWingFlap2, frontWingFlap3);

  for (const side of [-1, 1] as const) {
    const nosePylon = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.20), assets.carbonMat);
    nosePylon.position.set(side * 0.075, 0.205, 2.31);
    chassisPivot.add(nosePylon);

    const endplate = new THREE.Mesh(
      side === 1 ? sharedF1FrontEndplateGeoR! : sharedF1FrontEndplateGeoL!,
      bodyMaterial
    );
    endplate.position.set(side * 0.96, 0.19, 2.15);
    endplate.castShadow = true;
    chassisPivot.add(endplate);

    const endplateTip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.38), stripeMaterial);
    endplateTip.position.set(side * 0.985, 0.155, 2.16);
    chassisPivot.add(endplateTip);
  }

  // 7. Twin-Plane Swan-Neck Rear Wing + Beam Wing + Active DRS Flap
  const beamWing = new THREE.Mesh(sharedF1BeamWingGeo!, assets.carbonMat);
  beamWing.position.set(0, 0.54, -2.14);
  chassisPivot.add(beamWing);

  const rearMainplane = new THREE.Mesh(sharedF1RearMainGeo!, assets.carbonMat);
  rearMainplane.position.set(0, 0.93, -2.12);
  rearMainplane.castShadow = true;
  chassisPivot.add(rearMainplane);

  const drsFlapPivot = new THREE.Group();
  drsFlapPivot.position.set(0, 1.07, -2.23);
  const rearDrsFlap = new THREE.Mesh(sharedF1RearDrsGeo!, stripeMaterial);
  rearDrsFlap.position.set(0, -0.015, 0.02);
  rearDrsFlap.castShadow = true;
  drsFlapPivot.add(rearDrsFlap);
  chassisPivot.add(drsFlapPivot);

  const drsActuator = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.12, 0.24), assets.carbonMat);
  drsActuator.position.set(0, 1.01, -2.12);
  chassisPivot.add(drsActuator);

  for (const side of [-1, 1] as const) {
    const pylon = new THREE.Mesh(sharedF1SwanPylonGeo!, assets.carbonMat);
    pylon.position.set(side * 0.15, 0.96, -2.12);
    chassisPivot.add(pylon);

    const endplate = new THREE.Mesh(sharedF1RearEndplateGeo!, assets.carbonMat);
    endplate.position.set(side * 0.62, 0.84, -2.12);
    endplate.castShadow = true;
    chassisPivot.add(endplate);

    // Signature vertical F1 rear wing endplate rain LED strips
    const endplateLed = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.26, 0.03), taillightMaterial);
    endplateLed.position.set(side * 0.62, 0.72, -2.35);
    chassisPivot.add(endplateLed);
  }

  // Central FIA Rain/ERS Strobe Light on Rear Crash Structure
  const fiaLightHousing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.08), assets.carbonMat);
  fiaLightHousing.position.set(0, 0.28, -2.26);
  const fiaLight = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.095, 0.04), taillightMaterial);
  fiaLight.position.set(0, 0.28, -2.30);
  chassisPivot.add(fiaLightHousing, fiaLight);

  // 8. Central F1 Exhaust Tailpipe + Twin Wastegates + Nitro Flame Cones
  const mainPipeGeo = new THREE.CylinderGeometry(0.062, 0.068, 0.26, 12);
  mainPipeGeo.rotateX(Math.PI / 2);
  const mainPipe = new THREE.Mesh(mainPipeGeo, assets.rimMat);
  mainPipe.position.set(0, 0.44, -2.02);
  chassisPivot.add(mainPipe);

  const wastePipeGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.20, 8);
  wastePipeGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1] as const) {
    const wg = new THREE.Mesh(wastePipeGeo, assets.rimMat);
    wg.position.set(side * 0.085, 0.41, -2.01);
    chassisPivot.add(wg);
  }

  const flameOuterGeo = new THREE.ConeGeometry(0.115, 0.96, 10);
  flameOuterGeo.rotateX(-Math.PI / 2);
  flameOuterGeo.translate(0, 0, -0.48);
  const flameCoreGeo = new THREE.ConeGeometry(0.058, 0.58, 8);
  flameCoreGeo.rotateX(-Math.PI / 2);
  flameCoreGeo.translate(0, 0, -0.29);

  const flameOuter = new THREE.Mesh(flameOuterGeo, assets.flameOuterMat);
  flameOuter.position.set(0, 0.44, -2.14);
  flameOuter.visible = false;
  const flameCore = new THREE.Mesh(flameCoreGeo, assets.flameCoreMat);
  flameCore.position.set(0, 0.44, -2.14);
  flameCore.visible = false;
  chassisPivot.add(flameOuter, flameCore);

  // 9. Exposed Carbon Multi-Wishbone Suspension Arms (Front & Rear)
  for (const side of [-1, 1] as const) {
    // Front wishbones & pushrod (chassis x=0.22 -> upright x=0.75, z=1.52)
    chassisPivot.add(
      createWishboneStrut([side * 0.20, 0.49, 1.66], [side * 0.75, 0.47, 1.52], 0.021, assets.carbonMat),
      createWishboneStrut([side * 0.22, 0.49, 1.28], [side * 0.75, 0.47, 1.52], 0.021, assets.carbonMat),
      createWishboneStrut([side * 0.20, 0.23, 1.68], [side * 0.75, 0.28, 1.52], 0.023, assets.carbonMat),
      createWishboneStrut([side * 0.22, 0.23, 1.24], [side * 0.75, 0.28, 1.52], 0.023, assets.carbonMat),
      createWishboneStrut([side * 0.22, 0.54, 1.38], [side * 0.75, 0.30, 1.52], 0.017, assets.carbonMat),
      createWishboneStrut([side * 0.20, 0.37, 1.60], [side * 0.75, 0.37, 1.59], 0.014, assets.carbonMat)
    );

    // Rear wishbones & half-shaft (gearbox x=0.16 -> upright x=0.74, z=-1.42)
    chassisPivot.add(
      createWishboneStrut([side * 0.16, 0.50, -1.24], [side * 0.74, 0.49, -1.42], 0.022, assets.carbonMat),
      createWishboneStrut([side * 0.14, 0.48, -1.72], [side * 0.74, 0.49, -1.42], 0.022, assets.carbonMat),
      createWishboneStrut([side * 0.16, 0.24, -1.20], [side * 0.74, 0.29, -1.42], 0.024, assets.carbonMat),
      createWishboneStrut([side * 0.14, 0.24, -1.76], [side * 0.74, 0.29, -1.42], 0.024, assets.carbonMat),
      createWishboneStrut([side * 0.15, 0.38, -1.42], [side * 0.74, 0.39, -1.42], 0.024, assets.rimMat)
    );
  }

  // 10. Four Open-Wheel F1 Slick Tires + Colored Compound Rings + Glowing Carbon Brakes
  const brakeGlowMaterials: THREE.MeshStandardMaterial[] = [];
  const createBrakeMat = () => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x525866,
      emissive: 0xff5a1f,
      emissiveIntensity: 0,
      roughness: 0.45,
      metalness: 0.75,
    });
    brakeGlowMaterials.push(mat);
    return mat;
  };

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-0.92, 0.39, 1.52);
  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(0.92, 0.39, 1.52);

  const wFL = buildF1WheelAssembly(true, false, stripeMaterial, accentMaterial, createBrakeMat());
  const wFR = buildF1WheelAssembly(false, false, stripeMaterial, accentMaterial, createBrakeMat());
  const wRL = buildF1WheelAssembly(true, true, stripeMaterial, accentMaterial, createBrakeMat());
  wRL.assembly.position.set(-0.94, 0.405, -1.42);
  const wRR = buildF1WheelAssembly(false, true, stripeMaterial, accentMaterial, createBrakeMat());
  wRR.assembly.position.set(0.94, 0.405, -1.42);

  frontLeftPivot.add(wFL.assembly);
  frontRightPivot.add(wFR.assembly);
  root.add(frontLeftPivot, frontRightPivot, wRL.assembly, wRR.assembly);

  return {
    carClass: 'f1',
    root,
    chassisPivot,
    bodyMaterial,
    stripeMaterial,
    accentMaterial,
    taillightMaterial,
    frontWheelPivots: [frontLeftPivot, frontRightPivot],
    wheelSpinGroups: [wFL.spinGroup, wFR.spinGroup, wRL.spinGroup, wRR.spinGroup],
    flameCones: [flameOuter, flameCore],
    drsFlapPivot,
    brakeGlowMaterials,
    shadowMaterial: shadowMat,
  };
}
