import * as THREE from 'three';
import type { CarClass, CarLivery, RacerState } from './types';

export interface CarVisualRig {
  carClass: CarClass;
  root: THREE.Group;
  chassisPivot: THREE.Group;
  bodyMaterial: THREE.MeshPhysicalMaterial;
  stripeMaterial: THREE.MeshStandardMaterial;
  accentMaterial: THREE.MeshStandardMaterial;
  taillightMaterial: THREE.MeshStandardMaterial;
  frontWheelPivots: [THREE.Group, THREE.Group];
  wheelSpinGroups: THREE.Group[];
  flameCones: THREE.Mesh[];
  drsFlapPivot?: THREE.Group;
  brakeGlowMaterials?: THREE.MeshStandardMaterial[];
  shadowMaterial?: THREE.MeshBasicMaterial;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, 'rgba(4, 6, 10, 0.82)');
  grad.addColorStop(0.58, 'rgba(4, 6, 10, 0.42)');
  grad.addColorStop(1, 'rgba(4, 6, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCarbonWeaveTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#151820';
  ctx.fillRect(0, 0, size, size);

  const cell = 8;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const diag = ((x / cell + y / cell) % 2) === 0;
      ctx.fillStyle = diag ? '#222733' : '#101319';
      ctx.fillRect(x, y, cell - 1, cell - 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

let sharedContactShadowTex: THREE.CanvasTexture | null = null;
let sharedCarbonTex: THREE.CanvasTexture | null = null;
let sharedTireMat: THREE.MeshStandardMaterial | null = null;
let sharedRimMat: THREE.MeshStandardMaterial | null = null;
let sharedRotorMat: THREE.MeshStandardMaterial | null = null;
let sharedCaliperMat: THREE.MeshStandardMaterial | null = null;
let sharedCarbonMat: THREE.MeshStandardMaterial | null = null;
let sharedGrilleMat: THREE.MeshStandardMaterial | null = null;
let sharedGlassMat: THREE.MeshPhysicalMaterial | null = null;
let sharedHeadlightMat: THREE.MeshStandardMaterial | null = null;
let sharedFlameOuterMat: THREE.MeshBasicMaterial | null = null;
let sharedFlameCoreMat: THREE.MeshBasicMaterial | null = null;
let sharedFuselageGeo: THREE.BufferGeometry | null = null;
let sharedCanopyGeo: THREE.BufferGeometry | null = null;
let sharedArchFlareGeo: THREE.BufferGeometry | null = null;
let sharedAirfoilGeo: THREE.BufferGeometry | null = null;
let sharedEndplateGeo: THREE.BufferGeometry | null = null;
let sharedTireGeo: THREE.BufferGeometry | null = null;
let sharedRimBarrelGeo: THREE.BufferGeometry | null = null;

function ensureSharedCarAssets(): void {
  if (!sharedContactShadowTex) sharedContactShadowTex = createContactShadowTexture();
  if (!sharedCarbonTex) sharedCarbonTex = createCarbonWeaveTexture();

  if (!sharedTireMat) {
    sharedTireMat = new THREE.MeshStandardMaterial({
      color: 0x15171c,
      roughness: 0.86,
      metalness: 0.06,
    });
  }
  if (!sharedRimMat) {
    sharedRimMat = new THREE.MeshStandardMaterial({
      color: 0xdce1ea,
      roughness: 0.18,
      metalness: 0.92,
    });
  }
  if (!sharedRotorMat) {
    sharedRotorMat = new THREE.MeshStandardMaterial({
      color: 0x8e96a3,
      roughness: 0.35,
      metalness: 0.85,
    });
  }
  if (!sharedCaliperMat) {
    sharedCaliperMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.3,
      metalness: 0.4,
    });
  }
  if (!sharedCarbonMat) {
    sharedCarbonMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sharedCarbonTex,
      roughness: 0.42,
      metalness: 0.35,
    });
  }
  if (!sharedGrilleMat) {
    sharedGrilleMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e14,
      roughness: 0.78,
      metalness: 0.25,
    });
  }
  if (!sharedGlassMat) {
    sharedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x07101f,
      roughness: 0.06,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
  }
  if (!sharedHeadlightMat) {
    sharedHeadlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff5dc,
      emissiveIntensity: 2.2,
      roughness: 0.1,
    });
  }
  if (!sharedFlameOuterMat) {
    sharedFlameOuterMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
    });
  }
  if (!sharedFlameCoreMat) {
    sharedFlameCoreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.95,
    });
  }
}

export function getSharedCarAssets() {
  ensureSharedCarAssets();
  return {
    contactShadowTex: sharedContactShadowTex!,
    carbonTex: sharedCarbonTex!,
    tireMat: sharedTireMat!,
    rimMat: sharedRimMat!,
    rotorMat: sharedRotorMat!,
    caliperMat: sharedCaliperMat!,
    carbonMat: sharedCarbonMat!,
    grilleMat: sharedGrilleMat!,
    glassMat: sharedGlassMat!,
    headlightMat: sharedHeadlightMat!,
    flameOuterMat: sharedFlameOuterMat!,
    flameCoreMat: sharedFlameCoreMat!,
  };
}

let sharedHoodStripeGeo: THREE.BufferGeometry | null = null;
let sharedRearStripeGeo: THREE.BufferGeometry | null = null;

interface FuselageStation {
  z: number;
  halfWidth: number;
  bottomHalfWidth: number;
  topHalfWidth: number;
  yBottom: number;
  yBelt: number;
  yCenterDeck: number;
}

const FUSELAGE_STATIONS: FuselageStation[] = [
  // Rear tail & recessed fascia
  { z: -2.20, halfWidth: 0.90, bottomHalfWidth: 0.82, topHalfWidth: 0.80, yBottom: 0.28, yBelt: 0.78, yCenterDeck: 0.84 },
  { z: -2.02, halfWidth: 0.99, bottomHalfWidth: 0.89, topHalfWidth: 0.88, yBottom: 0.25, yBelt: 0.86, yCenterDeck: 0.90 },
  // Rear muscular wheel haunches (centered around rear axle z = -1.36)
  { z: -1.36, halfWidth: 1.06, bottomHalfWidth: 0.94, topHalfWidth: 0.94, yBottom: 0.23, yBelt: 0.92, yCenterDeck: 0.93 },
  { z: -0.85, halfWidth: 1.00, bottomHalfWidth: 0.90, topHalfWidth: 0.88, yBottom: 0.22, yBelt: 0.88, yCenterDeck: 0.91 },
  // Wasp-waist door tuck
  { z: -0.25, halfWidth: 0.94, bottomHalfWidth: 0.86, topHalfWidth: 0.83, yBottom: 0.21, yBelt: 0.83, yCenterDeck: 0.87 },
  { z: 0.55, halfWidth: 0.96, bottomHalfWidth: 0.87, topHalfWidth: 0.84, yBottom: 0.21, yBelt: 0.82, yCenterDeck: 0.84 },
  // Front fender crests over front axle (z = 1.38) with sculpted hood valley
  { z: 1.15, halfWidth: 1.02, bottomHalfWidth: 0.91, topHalfWidth: 0.90, yBottom: 0.22, yBelt: 0.85, yCenterDeck: 0.79 },
  { z: 1.40, halfWidth: 1.04, bottomHalfWidth: 0.91, topHalfWidth: 0.90, yBottom: 0.22, yBelt: 0.84, yCenterDeck: 0.73 },
  { z: 1.72, halfWidth: 0.98, bottomHalfWidth: 0.88, topHalfWidth: 0.83, yBottom: 0.23, yBelt: 0.72, yCenterDeck: 0.65 },
  // Low aero nosecone
  { z: 2.04, halfWidth: 0.88, bottomHalfWidth: 0.82, topHalfWidth: 0.70, yBottom: 0.24, yBelt: 0.55, yCenterDeck: 0.54 },
  { z: 2.25, halfWidth: 0.66, bottomHalfWidth: 0.68, topHalfWidth: 0.48, yBottom: 0.25, yBelt: 0.41, yCenterDeck: 0.43 },
];

function sampleCenterSpineY(z: number): number {
  if (z <= FUSELAGE_STATIONS[0].z) return FUSELAGE_STATIONS[0].yCenterDeck + 0.02;
  const last = FUSELAGE_STATIONS[FUSELAGE_STATIONS.length - 1];
  if (z >= last.z) return last.yCenterDeck + 0.02;
  for (let i = 0; i < FUSELAGE_STATIONS.length - 1; i++) {
    const a = FUSELAGE_STATIONS[i];
    const b = FUSELAGE_STATIONS[i + 1];
    if (z >= a.z && z <= b.z) {
      const t = (z - a.z) / (b.z - a.z);
      return (a.yCenterDeck + (b.yCenterDeck - a.yCenterDeck) * t) + 0.02;
    }
  }
  return 0.75;
}

/**
 * Contoured racing stripe ribbon lofted directly over the fuselage spine curve
 * so it follows the sculpted hood and rear deck without clipping.
 */
function buildContouredStripeGeometry(
  zStart: number,
  zEnd: number,
  halfWidthStart: number,
  halfWidthEnd: number,
  steps = 8
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const thickness = 0.016;
  const clearance = 0.008;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = zStart + (zEnd - zStart) * t;
    const hw = halfWidthStart + (halfWidthEnd - halfWidthStart) * t;
    const yBase = sampleCenterSpineY(z) + clearance;
    const yTop = yBase + thickness;
    // Slight crown matching center spine bevel
    const yEdge = yTop - 0.006;

    // 4-point ring (left bottom, right bottom, right top, left top)
    positions.push(
      -hw, yBase - 0.006, z,
      hw, yBase - 0.006, z,
      hw, yEdge, z,
      0, yTop, z,
      -hw, yEdge, z
    );
  }

  const ringPts = 5;
  for (let i = 0; i < steps; i++) {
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

/**
 * Lofted 3D GT Supercar Fuselage:
 * Smoothly interpolates cross-section stations from rear tail (-Z) to aero nose (+Z)
 * with wasp-waist side doors, flared front/rear haunches, beveled fenders, and sloped hood.
 */
function buildSculptedFuselageGeometry(): THREE.BufferGeometry {
  const stations = FUSELAGE_STATIONS;
  const ringPoints = 10;
  const positions: number[] = [];
  const indices: number[] = [];

  for (const s of stations) {
    const pts: Array<[number, number]> = [
      [0, s.yBottom], // 0: bottom center
      [s.bottomHalfWidth, s.yBottom + 0.03], // 1: right rocker bottom
      [s.halfWidth, (s.yBottom + s.yBelt) * 0.52], // 2: right mid flare
      [s.topHalfWidth, s.yBelt], // 3: right shoulder
      [s.topHalfWidth * 0.46, s.yCenterDeck], // 4: right deck crease
      [0, s.yCenterDeck + 0.02], // 5: top center spine
      [-s.topHalfWidth * 0.46, s.yCenterDeck], // 6: left deck crease
      [-s.topHalfWidth, s.yBelt], // 7: left shoulder
      [-s.halfWidth, (s.yBottom + s.yBelt) * 0.52], // 8: left mid flare
      [-s.bottomHalfWidth, s.yBottom + 0.03], // 9: left rocker bottom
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
      const a0 = aBase + j;
      const a1 = aBase + jNext;
      const b0 = bBase + j;
      const b1 = bBase + jNext;
      indices.push(a0, a1, b0);
      indices.push(a1, b1, b0);
    }
  }

  const rearCenterIdx = positions.length / 3;
  const rearSt = stations[0];
  positions.push(0, (rearSt.yBottom + rearSt.yBelt) * 0.5, rearSt.z);
  for (let j = 0; j < ringPoints; j++) {
    const jNext = (j + 1) % ringPoints;
    indices.push(rearCenterIdx, jNext, j);
  }

  const frontCenterIdx = positions.length / 3;
  const frontSt = stations[stations.length - 1];
  const frontBase = (stations.length - 1) * ringPoints;
  positions.push(0, (frontSt.yBottom + frontSt.yBelt) * 0.5, frontSt.z);
  for (let j = 0; j < ringPoints; j++) {
    const jNext = (j + 1) % ringPoints;
    indices.push(frontCenterIdx, frontBase + j, frontBase + jNext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth Teardrop Glass Canopy Loft:
 * Tapered upper greenhouse narrowing gracefully toward the roof and fastback tail.
 */
function buildTeardropCanopyGeometry(): THREE.BufferGeometry {
  interface CanopyStation {
    z: number;
    baseHalfW: number;
    roofHalfW: number;
    yBase: number;
    yTop: number;
  }

  const stations: CanopyStation[] = [
    { z: -1.42, baseHalfW: 0.62, roofHalfW: 0.38, yBase: 0.85, yTop: 0.94 },
    { z: -0.92, baseHalfW: 0.72, roofHalfW: 0.50, yBase: 0.85, yTop: 1.24 },
    { z: -0.35, baseHalfW: 0.74, roofHalfW: 0.54, yBase: 0.83, yTop: 1.33 },
    { z: 0.25, baseHalfW: 0.72, roofHalfW: 0.53, yBase: 0.81, yTop: 1.31 },
    { z: 0.78, baseHalfW: 0.67, roofHalfW: 0.46, yBase: 0.79, yTop: 1.02 },
    { z: 1.06, baseHalfW: 0.58, roofHalfW: 0.36, yBase: 0.78, yTop: 0.82 },
  ];

  const ringPoints = 6;
  const positions: number[] = [];
  const indices: number[] = [];

  for (const s of stations) {
    const pts: Array<[number, number]> = [
      [-s.baseHalfW, s.yBase],
      [s.baseHalfW, s.yBase],
      [s.roofHalfW, s.yTop - 0.03],
      [0, s.yTop],
      [-s.roofHalfW, s.yTop - 0.03],
      [-s.baseHalfW, s.yBase + 0.01],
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

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWheelArchFlareGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const outerR = 0.445;
  const innerR = 0.395;
  shape.absarc(0, 0, outerR, -0.05, Math.PI + 0.05, false);
  shape.absarc(0, 0, innerR, Math.PI + 0.05, -0.05, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.055);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildCamperedAirfoilGeometry(): THREE.BufferGeometry {
  const foil = new THREE.Shape();
  foil.moveTo(-0.20, 0.02);
  foil.quadraticCurveTo(0.0, -0.04, 0.22, 0.03);
  foil.quadraticCurveTo(0.02, 0.06, -0.20, 0.02);

  const geo = new THREE.ExtrudeGeometry(foil, {
    steps: 1,
    depth: 2.12,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -1.06);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildWingEndplateGeometry(): THREE.BufferGeometry {
  const plate = new THREE.Shape();
  plate.moveTo(-0.24, -0.10);
  plate.lineTo(0.24, -0.06);
  plate.lineTo(0.20, 0.14);
  plate.lineTo(-0.26, 0.18);
  plate.closePath();

  const geo = new THREE.ExtrudeGeometry(plate, {
    steps: 1,
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -0.0175);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildLatheTireGeometry(radius = 0.39, width = 0.33): THREE.BufferGeometry {
  const hw = width * 0.5;
  const rInner = radius * 0.64;
  const pts = [
    new THREE.Vector2(rInner, -hw * 0.92),
    new THREE.Vector2(radius * 0.86, -hw),
    new THREE.Vector2(radius * 0.98, -hw * 0.84),
    new THREE.Vector2(radius, -hw * 0.45),
    new THREE.Vector2(radius, hw * 0.45),
    new THREE.Vector2(radius * 0.98, hw * 0.84),
    new THREE.Vector2(radius * 0.86, hw),
    new THREE.Vector2(rInner, hw * 0.92),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildLatheRimBarrelGeometry(radius = 0.39, width = 0.33): THREE.BufferGeometry {
  const hw = width * 0.48;
  const rRim = radius * 0.66;
  const pts = [
    new THREE.Vector2(rRim * 0.72, -hw * 0.85),
    new THREE.Vector2(rRim, -hw),
    new THREE.Vector2(rRim, hw),
    new THREE.Vector2(rRim * 0.88, hw * 0.82),
    new THREE.Vector2(rRim * 0.3, hw * 0.45),
    new THREE.Vector2(0.05, hw * 0.45),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildSophisticatedWheel(
  isLeft: boolean,
  accentMaterial: THREE.MeshStandardMaterial
): { assembly: THREE.Group; spinGroup: THREE.Group } {
  if (!sharedTireGeo) sharedTireGeo = buildLatheTireGeometry(0.39, 0.33);
  if (!sharedRimBarrelGeo) sharedRimBarrelGeo = buildLatheRimBarrelGeometry(0.39, 0.33);

  const assembly = new THREE.Group();
  const spinGroup = new THREE.Group();
  assembly.add(spinGroup);

  const tireMesh = new THREE.Mesh(sharedTireGeo, sharedTireMat!);
  tireMesh.castShadow = true;
  spinGroup.add(tireMesh);

  const rimMesh = new THREE.Mesh(sharedRimBarrelGeo, sharedRimMat!);
  if (isLeft) rimMesh.rotation.y = Math.PI;
  spinGroup.add(rimMesh);

  // 5 Twin-Y Forged Spokes (10 thin angled metallic spokes)
  const outerFaceX = isLeft ? -0.12 : 0.12;
  const spokeGeo = new THREE.BoxGeometry(0.028, 0.23, 0.024);
  for (let i = 0; i < 5; i++) {
    const baseAngle = (i / 5) * Math.PI * 2;
    for (const split of [-0.16, 0.16]) {
      const spoke = new THREE.Mesh(spokeGeo, sharedRimMat!);
      const ang = baseAngle + split;
      const midR = 0.14;
      spoke.position.set(outerFaceX, Math.cos(ang) * midR, Math.sin(ang) * midR);
      spoke.rotation.x = -ang - split * 0.65;
      spinGroup.add(spoke);
    }
  }

  // Center lock hub cap in accent livery color
  const capGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.048, 12);
  capGeo.rotateZ(Math.PI / 2);
  const capMesh = new THREE.Mesh(capGeo, accentMaterial);
  capMesh.position.x = isLeft ? -0.145 : 0.145;
  spinGroup.add(capMesh);

  // Vented brake rotor disc (spins with wheel)
  const rotorGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.032, 18);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorMesh = new THREE.Mesh(rotorGeo, sharedRotorMat!);
  rotorMesh.position.x = isLeft ? -0.02 : 0.02;
  spinGroup.add(rotorMesh);

  // Stationary Brake Caliper (attached to non-spinning assembly!)
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.145, 0.10), sharedCaliperMat!);
  caliper.position.set(isLeft ? -0.035 : 0.035, 0.05, -0.145);
  assembly.add(caliper);

  return { assembly, spinGroup };
}

export function createCarVisualRig(livery: CarLivery): CarVisualRig {
  ensureSharedCarAssets();
  if (!sharedFuselageGeo) sharedFuselageGeo = buildSculptedFuselageGeometry();
  if (!sharedCanopyGeo) sharedCanopyGeo = buildTeardropCanopyGeometry();
  if (!sharedArchFlareGeo) sharedArchFlareGeo = buildWheelArchFlareGeometry();
  if (!sharedAirfoilGeo) sharedAirfoilGeo = buildCamperedAirfoilGeometry();
  if (!sharedEndplateGeo) sharedEndplateGeo = buildWingEndplateGeometry();
  if (!sharedHoodStripeGeo) sharedHoodStripeGeo = buildContouredStripeGeometry(1.04, 2.16, 0.16, 0.12, 10);
  if (!sharedRearStripeGeo) sharedRearStripeGeo = buildContouredStripeGeometry(-2.14, -1.86, 0.15, 0.16, 4);

  const root = new THREE.Group();
  const chassisPivot = new THREE.Group();
  root.add(chassisPivot);

  // 1. Contact shadow plane
  const shadowGeo = new THREE.PlaneGeometry(3.4, 5.6);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: sharedContactShadowTex!,
    transparent: true,
    depthWrite: false,
    opacity: 0.8,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  // 2. Primary Silhouette: Lofted Clearcoat GT Supercar Fuselage
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.primaryHex),
    metalness: 0.64,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
  });
  const fuselageMesh = new THREE.Mesh(sharedFuselageGeo, bodyMaterial);
  fuselageMesh.castShadow = true;
  fuselageMesh.receiveShadow = true;
  chassisPivot.add(fuselageMesh);

  // Flush Sculpted Wheel Arch Fender Flares + Tucked Inner Wheel Well Liners
  const wellMat = sharedGrilleMat!;
  const wheelArchCoords: Array<[number, number, number]> = [
    [-0.95, 0.39, 1.38],
    [0.95, 0.39, 1.38],
    [-0.99, 0.39, -1.36],
    [0.99, 0.39, -1.36],
  ];
  for (const [wx, wy, wz] of wheelArchCoords) {
    const flare = new THREE.Mesh(sharedArchFlareGeo, bodyMaterial);
    flare.position.set(wx, wy, wz);
    flare.castShadow = true;
    chassisPivot.add(flare);

    const liner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.405, 0.405, 0.30, 16, 1, false, 0, Math.PI),
      wellMat
    );
    liner.rotation.z = Math.PI / 2;
    liner.rotation.x = Math.PI / 2;
    liner.position.set(wx * 0.88, wy, wz);
    chassisPivot.add(liner);
  }

  // Side Intake Scoops behind doors (dark intake recess + carbon aero blade)
  for (const side of [-1, 1]) {
    const recess = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.56), sharedGrilleMat!);
    recess.position.set(side * 0.94, 0.54, -0.78);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.12), sharedCarbonMat!);
    blade.position.set(side * 1.01, 0.54, -0.96);
    blade.rotation.y = side * -0.18;
    chassisPivot.add(recess, blade);
  }

  // 3. Secondary Read: Teardrop Glass Canopy + Tapered Roof Cap + Roof Scoop + Rear Engine Louvers
  const canopyMesh = new THREE.Mesh(sharedCanopyGeo, sharedGlassMat!);
  canopyMesh.castShadow = true;
  chassisPivot.add(canopyMesh);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.72), bodyMaterial);
  roofCap.position.set(0, 1.315, -0.06);
  chassisPivot.add(roofCap);

  const roofScoop = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.46), sharedCarbonMat!);
  roofScoop.position.set(0, 1.365, -0.18);
  chassisPivot.add(roofScoop);

  // Rear engine-cover louvers (4 angled carbon slats)
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.028, 0.11), sharedCarbonMat!);
    slat.position.set(0, 0.955 - i * 0.018, -1.24 - i * 0.17);
    slat.rotation.x = -0.22;
    chassisPivot.add(slat);
  }

  // Hood aero extractor vents flanking the center stripe
  for (const side of [-1, 1]) {
    const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.24), sharedGrilleMat!);
    hoodVent.position.set(side * 0.32, 0.745, 1.36);
    hoodVent.rotation.x = 0.23;
    hoodVent.rotation.y = side * 0.08;
    chassisPivot.add(hoodVent);
  }

  // 4. Contoured Racing Stripes & Accent Material
  const stripeMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livery.stripeHex),
    metalness: 0.24,
    roughness: 0.32,
  });
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livery.primaryHex),
    metalness: 0.78,
    roughness: 0.24,
  });

  const hoodStripe = new THREE.Mesh(sharedHoodStripeGeo, stripeMaterial);
  const rearDeckStripe = new THREE.Mesh(sharedRearStripeGeo, stripeMaterial);
  const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.025, 0.74), stripeMaterial);
  roofStripe.position.set(0, 1.345, -0.06);
  chassisPivot.add(hoodStripe, rearDeckStripe, roofStripe);

  // 5. Carbon-Fiber Aero Package: Front Splitter + Canards, Side Skirts, Finned Rear Diffuser
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.06, 0.56), sharedCarbonMat!);
  splitter.position.set(0, 0.21, 2.04);
  chassisPivot.add(splitter);

  for (const side of [-1, 1]) {
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.28), sharedCarbonMat!);
    canard.position.set(side * 0.90, 0.34, 1.98);
    canard.rotation.z = side * 0.22;
    canard.rotation.y = side * -0.18;
    chassisPivot.add(canard);

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 1.96), sharedCarbonMat!);
    skirt.position.set(side * 0.92, 0.21, 0.02);
    chassisPivot.add(skirt);
  }

  // Front recessed radiator grille
  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 0.12), sharedGrilleMat!);
  frontGrille.position.set(0, 0.32, 2.21);
  chassisPivot.add(frontGrille);

  // Rear diffuser base + 4 vertical aero strakes
  const diffuserBase = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.14, 0.36), sharedCarbonMat!);
  diffuserBase.position.set(0, 0.24, -2.08);
  chassisPivot.add(diffuserBase);

  for (const fx of [-0.52, -0.18, 0.18, 0.52]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.32), sharedCarbonMat!);
    fin.position.set(fx, 0.23, -2.14);
    chassisPivot.add(fin);
  }

  // 6. Swan-Neck Cambered GT Rear Wing + Endplates
  const wingBlade = new THREE.Mesh(sharedAirfoilGeo, sharedCarbonMat!);
  wingBlade.position.set(0, 1.26, -2.02);
  wingBlade.rotation.x = 0.08;
  wingBlade.castShadow = true;
  chassisPivot.add(wingBlade);

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.46, 0.18), sharedCarbonMat!);
    pylon.position.set(side * 0.54, 1.04, -1.94);
    pylon.rotation.x = -0.22;
    const endplate = new THREE.Mesh(sharedEndplateGeo, sharedCarbonMat!);
    endplate.position.set(side * 1.06, 1.26, -2.02);
    chassisPivot.add(pylon, endplate);
  }

  // 7. Stalk-Mounted Aero Side Mirrors
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.05), sharedCarbonMat!);
    stalk.position.set(side * 0.84, 0.87, 0.58);
    stalk.rotation.z = side * 0.28;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.14), bodyMaterial);
    cap.position.set(side * 0.94, 0.91, 0.54);
    chassisPivot.add(stalk, cap);
  }

  // 8. Signature Headlight Pods (DRL blades) & Recessed LED Taillight Fascia
  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.14), sharedGrilleMat!);
    housing.position.set(side * 0.62, 0.53, 2.04);
    housing.rotation.y = side * -0.28;
    housing.rotation.x = 0.22;
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.06), sharedHeadlightMat!);
    drl.position.set(side * 0.62, 0.54, 2.09);
    drl.rotation.y = side * -0.28;
    drl.rotation.x = 0.22;
    chassisPivot.add(housing, drl);
  }

  const taillightMaterial = new THREE.MeshStandardMaterial({
    color: 0xff1e2d,
    emissive: 0xff1e2d,
    emissiveIntensity: 1.6,
    roughness: 0.16,
  });
  const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 0.06), sharedGrilleMat!);
  rearFascia.position.set(0, 0.64, -2.21);
  const tailBladeL = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.075, 0.06), taillightMaterial);
  tailBladeL.position.set(-0.54, 0.66, -2.23);
  const tailBladeR = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.075, 0.06), taillightMaterial);
  tailBladeR.position.set(0.54, 0.66, -2.23);
  const tailLightStrip = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.035, 0.05), taillightMaterial);
  tailLightStrip.position.set(0, 0.66, -2.23);
  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.04), taillightMaterial);
  rainLight.position.set(0, 0.30, -2.24);
  chassisPivot.add(rearFascia, tailBladeL, tailBladeR, tailLightStrip, rainLight);

  // 9. Quad Titanium Exhaust Tips + Twin Nitro Flame Cones (outer + inner core)
  const pipeGeo = new THREE.CylinderGeometry(0.065, 0.072, 0.22, 12);
  pipeGeo.rotateX(Math.PI / 2);
  const flameOuterGeo = new THREE.ConeGeometry(0.11, 0.92, 10);
  flameOuterGeo.rotateX(-Math.PI / 2);
  flameOuterGeo.translate(0, 0, -0.46);
  const flameCoreGeo = new THREE.ConeGeometry(0.055, 0.56, 8);
  flameCoreGeo.rotateX(-Math.PI / 2);
  flameCoreGeo.translate(0, 0, -0.28);

  const flameCones: THREE.Mesh[] = [];
  for (const px of [-0.46, -0.30, 0.30, 0.46]) {
    const pipe = new THREE.Mesh(pipeGeo, sharedRimMat!);
    pipe.position.set(px, 0.31, -2.22);
    chassisPivot.add(pipe);
  }
  for (const fx of [-0.38, 0.38]) {
    const outer = new THREE.Mesh(flameOuterGeo, sharedFlameOuterMat!);
    outer.position.set(fx, 0.31, -2.28);
    outer.visible = false;
    const core = new THREE.Mesh(flameCoreGeo, sharedFlameCoreMat!);
    core.position.set(fx, 0.31, -2.28);
    core.visible = false;
    chassisPivot.add(outer, core);
    flameCones.push(outer, core);
  }

  // 10. Four Lathe-Contoured Wheel & Brake Assemblies (flush GT fitment)
  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-0.92, 0.39, 1.38);
  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(0.92, 0.39, 1.38);

  const wFL = buildSophisticatedWheel(true, accentMaterial);
  const wFR = buildSophisticatedWheel(false, accentMaterial);
  const wRL = buildSophisticatedWheel(true, accentMaterial);
  wRL.assembly.position.set(-0.96, 0.39, -1.36);
  const wRR = buildSophisticatedWheel(false, accentMaterial);
  wRR.assembly.position.set(0.96, 0.39, -1.36);

  frontLeftPivot.add(wFL.assembly);
  frontRightPivot.add(wFR.assembly);
  root.add(frontLeftPivot, frontRightPivot, wRL.assembly, wRR.assembly);

  return {
    carClass: 'gt',
    root,
    chassisPivot,
    bodyMaterial,
    stripeMaterial,
    accentMaterial,
    taillightMaterial,
    frontWheelPivots: [frontLeftPivot, frontRightPivot],
    wheelSpinGroups: [wFL.spinGroup, wFR.spinGroup, wRL.spinGroup, wRR.spinGroup],
    flameCones,
    shadowMaterial: shadowMat,
  };
}

export function disposeCarVisualRig(rig: CarVisualRig): void {
  rig.bodyMaterial.dispose();
  rig.stripeMaterial.dispose();
  rig.accentMaterial.dispose();
  rig.taillightMaterial.dispose();
  rig.shadowMaterial?.dispose();
  if (rig.brakeGlowMaterials) {
    for (const mat of rig.brakeGlowMaterials) {
      mat.dispose();
    }
  }
}

export function applyLiveryToRig(rig: CarVisualRig, livery: CarLivery): void {
  rig.bodyMaterial.color.set(livery.primaryHex);
  rig.stripeMaterial.color.set(livery.stripeHex);
  rig.accentMaterial.color.set(livery.primaryHex);
}

export function syncCarVisualRig(
  rig: CarVisualRig,
  racer: RacerState,
  isBraking: boolean,
  elapsedTime: number
): void {
  rig.root.position.set(racer.x, racer.y, racer.z);
  rig.root.rotation.y = racer.heading;

  const driftVisualYaw = racer.drifting ? racer.driftDirection * 0.16 : 0;
  rig.chassisPivot.rotation.z = racer.bodyRoll;
  rig.chassisPivot.rotation.x = racer.bodyPitch;
  rig.chassisPivot.rotation.y = driftVisualYaw;

  rig.frontWheelPivots[0].rotation.y = racer.steerAngle;
  rig.frontWheelPivots[1].rotation.y = racer.steerAngle;
  for (const spinGroup of rig.wheelSpinGroups) {
    spinGroup.rotation.x = racer.wheelSpin;
  }

  rig.taillightMaterial.emissiveIntensity = isBraking ? 3.8 : 1.5;

  const showFlame = racer.nitroActive || racer.boostTimer > 0;
  const flamePulse = 0.85 + Math.sin(elapsedTime * 42) * 0.25;
  for (const flame of rig.flameCones) {
    flame.visible = showFlame;
    if (showFlame) {
      flame.scale.set(1, 1, racer.nitroActive ? 1.35 * flamePulse : 0.9 * flamePulse);
    }
  }

  if (rig.drsFlapPivot) {
    const targetDrs = showFlame ? -0.46 : 0;
    rig.drsFlapPivot.rotation.x += (targetDrs - rig.drsFlapPivot.rotation.x) * 0.28;
  }

  if (rig.brakeGlowMaterials) {
    const glowing = isBraking && Math.abs(racer.speed) > 8;
    const glowIntensity = glowing ? 1.85 : 0;
    for (const mat of rig.brakeGlowMaterials) {
      mat.emissiveIntensity = glowIntensity;
    }
  }

  if (racer.hitFlashTimer > 0) {
    rig.bodyMaterial.emissive.setHex(0xffffff);
    rig.bodyMaterial.emissiveIntensity = 0.55;
  } else {
    rig.bodyMaterial.emissive.setHex(0x000000);
    rig.bodyMaterial.emissiveIntensity = 0;
  }
}
