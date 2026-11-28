import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BARRIER_HALF_WIDTH,
  CIRCUIT,
  ROAD_HALF_WIDTH,
  SAMPLE_COUNT,
  getGroundHeightAt,
  isPointNearTrack,
} from './track';

function createAsphaltTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  // Base weathered slate asphalt
  ctx.fillStyle = '#2b2e36';
  ctx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle aggregate grain
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 34 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);

    const bv = 95 + Math.floor(Math.random() * 70);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  // Crisp edge lines (left & right shoulder stripes)
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(18, 0, 10, size);
  ctx.fillRect(size - 28, 0, 10, size);

  // Dashed center lane line
  ctx.fillStyle = '#f59e0b';
  for (let y = 16; y < size; y += 64) {
    ctx.fillRect(size / 2 - 4, y, 8, 34);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 70);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 70);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

function createCurbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 128, 64, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 140);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCheckeredBannerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 512, 128);

  const sq = 32;
  for (let x = 0; x < 512; x += sq) {
    for (let y = 0; y < 128; y += sq) {
      if ((x / sq + y / sq) % 2 === 0) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x, y, sq, sq);
      }
    }
  }
  // Crimson racing stripe border top/bottom
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 116, 512, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createTerrainTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#a87c56';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const warm = Math.random() > 0.5;
    ctx.fillStyle = warm ? 'rgba(194, 134, 86, 0.28)' : 'rgba(110, 92, 68, 0.25)';
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildRibbonGeometry(
  innerOffset: number,
  outerOffset: number,
  yOffset: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const sample = CIRCUIT.samples[i % SAMPLE_COUNT];
    const v = i / SAMPLE_COUNT;
    const x0 = sample.position.x + sample.right.x * innerOffset;
    const z0 = sample.position.z + sample.right.z * innerOffset;
    const x1 = sample.position.x + sample.right.x * outerOffset;
    const z1 = sample.position.z + sample.right.z * outerOffset;
    const y = sample.position.y + yOffset;

    positions.push(x0, y, z0, x1, y, z1);
    uvs.push(0, v, 1, v);

    if (i < SAMPLE_COUNT) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildGuardrailGeometry(offset: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const railHeight = 0.85;
  const railBottom = 0.22;

  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const sample = CIRCUIT.samples[i % SAMPLE_COUNT];
    const x = sample.position.x + sample.right.x * offset;
    const z = sample.position.z + sample.right.z * offset;
    const y = sample.position.y;

    positions.push(x, y + railBottom, z, x, y + railHeight, z);

    if (i < SAMPLE_COUNT) {
      const base = i * 2;
      indices.push(base, base + 2, base + 1);
      indices.push(base + 1, base + 2, base + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface ParticleSystemHandle {
  spawnBurst: (x: number, y: number, z: number, count: number, colorHex: number, speedScale: number) => void;
  update: (dt: number) => void;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

function createPooledParticles(scene: THREE.Scene): ParticleSystemHandle {
  const MAX_PARTICLES = 160;
  const geo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const instanced = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
  instanced.frustumCulled = false;

  const pool: ParticleSlot[] = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < MAX_PARTICLES; i++) {
    pool.push({
      active: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.5,
      scale: 0,
      color: new THREE.Color(0xffffff),
    });
    dummy.position.set(0, -50, 0);
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    instanced.setMatrixAt(i, dummy.matrix);
    instanced.setColorAt(i, pool[i].color);
  }
  instanced.instanceMatrix.needsUpdate = true;
  if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
  scene.add(instanced);

  let cursor = 0;

  return {
    spawnBurst(x, y, z, count, colorHex, speedScale) {
      for (let i = 0; i < count; i++) {
        const slot = pool[cursor];
        cursor = (cursor + 1) % MAX_PARTICLES;
        slot.active = true;
        slot.x = x + (Math.random() - 0.5) * 0.9;
        slot.y = y + 0.15 + Math.random() * 0.35;
        slot.z = z + (Math.random() - 0.5) * 0.9;
        slot.vx = (Math.random() - 0.5) * 5.5 * speedScale;
        slot.vy = (1.5 + Math.random() * 3.8) * speedScale;
        slot.vz = (Math.random() - 0.5) * 5.5 * speedScale;
        slot.maxLife = 0.28 + Math.random() * 0.28;
        slot.life = slot.maxLife;
        slot.scale = 0.7 + Math.random() * 0.7;
        slot.color.setHex(colorHex);
        instanced.setColorAt(cursor === 0 ? MAX_PARTICLES - 1 : cursor - 1, slot.color);
      }
      if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
    },
    update(dt) {
      let dirty = false;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = pool[i];
        if (!p.active) continue;
        dirty = true;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          dummy.position.set(0, -50, 0);
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          instanced.setMatrixAt(i, dummy.matrix);
          continue;
        }
        p.vy -= 9.8 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const s = p.scale * (p.life / p.maxLife);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.life * 6, p.life * 4, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        instanced.setMatrixAt(i, dummy.matrix);
      }
      if (dirty) {
        instanced.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

export interface WorldObjects {
  sunLight: THREE.DirectionalLight;
  particles: ParticleSystemHandle;
  gantryLights: THREE.Mesh[];
}

export function buildRaceWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): WorldObjects {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // 1. Studio Environment Reflections on every device
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  // 2. Golden-hour atmospheric Sky + Fog continuity
  const sky = new Sky();
  sky.scale.setScalar(4500);
  scene.add(sky);
  const skyUniforms = sky.material.uniforms;
  skyUniforms['turbidity'].value = 6.5;
  skyUniforms['rayleigh'].value = 2.1;
  skyUniforms['mieCoefficient'].value = 0.005;
  skyUniforms['mieDirectionalG'].value = 0.82;

  const sunVec = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 19); // warm late afternoon sun angle
  const theta = THREE.MathUtils.degToRad(140);
  sunVec.setFromSphericalCoords(1, phi, theta);
  skyUniforms['sunPosition'].value.copy(sunVec);

  const horizonColor = new THREE.Color(0xdcc2a4);
  scene.fog = new THREE.FogExp2(horizonColor.getHex(), 0.0018);

  // 3. Warm/Cool 3-Point Outdoor Lighting Rig (<= 1 shadow caster)
  const hemiLight = new THREE.HemisphereLight(0x9ac6eb, 0x8b5e3c, 0.72);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sunLight.position.set(sunVec.x * 160, sunVec.y * 160, sunVec.z * 160);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.set(1024, 1024);
    const d = 65;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 300;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  // 4. Rolling Canyon Terrain Plane extending far to horizon (depressed cleanly beneath roadbed)
  const terrainGeo = new THREE.PlaneGeometry(1600, 1600, 128, 128);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i) - 100;
    const z = posAttr.getZ(i);
    posAttr.setX(i, x);
    const h = getGroundHeightAt(x, z);
    // Use generous 24m clearance around centerline so coarse terrain triangles never poke through roadbed
    const nearRoad = isPointNearTrack(x, z, 22);
    posAttr.setY(i, nearRoad ? h - 1.6 : h - 0.15);
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createTerrainTexture(maxAniso),
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 4b. Gravel / Sandstone Shoulder Embankment flanking the roadbed down into terrain
  const embankmentMat = new THREE.MeshStandardMaterial({
    color: 0x8c6d52,
    roughness: 0.94,
    metalness: 0.02,
  });
  const leftShoulder = new THREE.Mesh(
    buildRibbonGeometry(-BARRIER_HALF_WIDTH - 14, -ROAD_HALF_WIDTH - 1.2, -0.02),
    embankmentMat
  );
  const rightShoulder = new THREE.Mesh(
    buildRibbonGeometry(ROAD_HALF_WIDTH + 1.2, BARRIER_HALF_WIDTH + 14, -0.02),
    embankmentMat
  );
  leftShoulder.receiveShadow = true;
  rightShoulder.receiveShadow = true;
  scene.add(leftShoulder, rightShoulder);

  // 5. Road Ribbon Surface (+0.05 Y offset above roadbed)
  const { map: asphaltMap, bumpMap: asphaltBump } = createAsphaltTexture(maxAniso);
  const roadGeo = buildRibbonGeometry(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.05);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: asphaltMap,
    bumpMap: asphaltBump,
    bumpScale: 0.04,
    roughness: 0.72,
    metalness: 0.05,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  // 6. Red/Ivory Rumble Curbs along both road edges (+0.08 Y)
  const curbTex = createCurbTexture(maxAniso);
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: curbTex,
    roughness: 0.65,
    metalness: 0.05,
  });
  const leftCurb = new THREE.Mesh(
    buildRibbonGeometry(-ROAD_HALF_WIDTH - 1.5, -ROAD_HALF_WIDTH + 0.1, 0.08),
    curbMat
  );
  const rightCurb = new THREE.Mesh(
    buildRibbonGeometry(ROAD_HALF_WIDTH - 0.1, ROAD_HALF_WIDTH + 1.5, 0.08),
    curbMat
  );
  leftCurb.receiveShadow = true;
  rightCurb.receiveShadow = true;
  scene.add(leftCurb, rightCurb);

  // 7. Sleek Metallic Highway Guardrails
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.32,
    metalness: 0.78,
    side: THREE.DoubleSide,
  });
  scene.add(
    new THREE.Mesh(buildGuardrailGeometry(-BARRIER_HALF_WIDTH), railMat),
    new THREE.Mesh(buildGuardrailGeometry(BARRIER_HALF_WIDTH), railMat)
  );

  // Guardrail posts (InstancedMesh)
  const postCount = 120;
  const postGeo = new THREE.BoxGeometry(0.18, 0.95, 0.18);
  const postInst = new THREE.InstancedMesh(postGeo, railMat, postCount * 2);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < postCount; i++) {
    const sample = CIRCUIT.samples[Math.floor((i / postCount) * SAMPLE_COUNT)];
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? -1 : 1;
      dummy.position.set(
        sample.position.x + sample.right.x * sign * BARRIER_HALF_WIDTH,
        sample.position.y + 0.45,
        sample.position.z + sample.right.z * sign * BARRIER_HALF_WIDTH
      );
      dummy.rotation.y = Math.atan2(sample.tangent.x, sample.tangent.z);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      postInst.setMatrixAt(i * 2 + side, dummy.matrix);
    }
  }
  postInst.instanceMatrix.needsUpdate = true;
  postInst.computeBoundingSphere();
  scene.add(postInst);

  // 8. Start/Finish Overhead Gantry Arch & Checkered Line
  const sfSample = CIRCUIT.samples[0];
  const sfGroup = new THREE.Group();
  sfGroup.position.set(sfSample.position.x, sfSample.position.y, sfSample.position.z);
  sfGroup.rotation.y = Math.atan2(sfSample.tangent.x, sfSample.tangent.z);

  const checkerTex = createCheckeredBannerTexture(maxAniso);
  const sfLineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: checkerTex,
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const sfLine = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 3.2), sfLineMat);
  sfLine.rotation.x = -Math.PI / 2;
  sfLine.position.y = 0.085;
  sfGroup.add(sfLine);

  const gantryMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.34,
  });
  const pillarGeo = new THREE.BoxGeometry(0.95, 8.2, 0.95);
  const pL = new THREE.Mesh(pillarGeo, gantryMat);
  pL.position.set(-ROAD_HALF_WIDTH - 1.2, 4.1, 0);
  pL.castShadow = true;
  const pR = new THREE.Mesh(pillarGeo, gantryMat);
  pR.position.set(ROAD_HALF_WIDTH + 1.2, 4.1, 0);
  pR.castShadow = true;

  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 3.4, 1.5, 1.1), gantryMat);
  crossBeam.position.set(0, 7.8, 0);
  crossBeam.castShadow = true;

  const bannerMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 1.85, 1.2),
    new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.45, side: THREE.DoubleSide })
  );
  bannerMesh.position.set(0, 7.8, 0.58);
  const bannerBack = bannerMesh.clone();
  bannerBack.position.set(0, 7.8, -0.58);
  sfGroup.add(pL, pR, crossBeam, bannerMesh, bannerBack);

  // Starting light pods on gantry
  const gantryLights: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const lightMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      emissive: 0xef4444,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.25, 16), lightMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set((i - 1) * 1.4, 6.75, 0.45);
    sfGroup.add(pod);
    gantryLights.push(pod);
  }
  scene.add(sfGroup);

  // 9. Trackside Tiered Grandstands near Start/Finish straight
  const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.2 });
  const tierMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65, metalness: 0.15 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.25 });
  for (const offsetZ of [22, -26]) {
    const stand = new THREE.Group();
    for (let t = 0; t < 4; t++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9 + t * 0.9, 20), t % 2 === 0 ? standMat : tierMat);
      step.position.set(t * 1.45, (0.9 + t * 0.9) * 0.5, 0);
      step.castShadow = true;
      stand.add(step);
    }
    const colGeo = new THREE.BoxGeometry(0.35, 6.2, 0.35);
    const colA = new THREE.Mesh(colGeo, standMat);
    colA.position.set(4.5, 3.1, -8.5);
    const colB = new THREE.Mesh(colGeo, standMat);
    colB.position.set(4.5, 3.1, 8.5);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.32, 21), roofMat);
    roof.position.set(2.4, 6.3, 0);
    roof.rotation.z = -0.14;
    stand.add(colA, colB, roof);
    stand.position.set(sfSample.position.x + 19, sfSample.position.y - 0.1, sfSample.position.z + offsetZ);
    scene.add(stand);
  }

  // 10. Glowing Boost Pads on Road Surface
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (const pad of CIRCUIT.boostPads) {
    const idx = Math.floor((pad.s / CIRCUIT.totalLength) * SAMPLE_COUNT) % SAMPLE_COUNT;
    const sample = CIRCUIT.samples[idx];
    const padMesh = new THREE.Mesh(new THREE.PlaneGeometry(pad.width, pad.length), padMat);
    padMesh.position.set(
      sample.position.x + sample.right.x * pad.lateralOffset,
      sample.position.y + 0.09,
      sample.position.z + sample.right.z * pad.lateralOffset
    );
    padMesh.rotation.order = 'YXZ';
    padMesh.rotation.y = Math.atan2(sample.tangent.x, sample.tangent.z);
    padMesh.rotation.x = -Math.PI / 2;
    scene.add(padMesh);
  }

  // 11. Instanced Red-Rock Canyon Formations & Cypress Pines around track
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.04,
  });
  const rockCount = 110;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = !isSoftwareGl;
  rocks.receiveShadow = true;

  const treeTrunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 3.2, 7);
  const treeFoliageGeo = new THREE.ConeGeometry(2.1, 6.8, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const treeCount = 130;
  const trunks = new THREE.InstancedMesh(treeTrunkGeo, trunkMat, treeCount);
  const foliages = new THREE.InstancedMesh(treeFoliageGeo, foliageMat, treeCount);
  foliages.castShadow = !isSoftwareGl;

  // Deterministic pseudo-random placement so track vistas look crafted & consistent
  let seed = 4217;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const rockColor = new THREE.Color();
  let placedRocks = 0;
  for (let attempt = 0; attempt < 400 && placedRocks < rockCount; attempt++) {
    const sample = CIRCUIT.samples[Math.floor(rand() * SAMPLE_COUNT)];
    const side = rand() > 0.5 ? 1 : -1;
    const dist = BARRIER_HALF_WIDTH + 10 + rand() * 58;
    const rx = sample.position.x + sample.right.x * side * dist;
    const rz = sample.position.z + sample.right.z * side * dist;
    if (isPointNearTrack(rx, rz, 6)) continue;

    const ry = getGroundHeightAt(rx, rz);
    const sXZ = 3.2 + rand() * 7.5;
    const sY = 4.5 + rand() * 14.0;
    dummy.position.set(rx, ry + sY * 0.35, rz);
    dummy.rotation.set(rand() * 0.25, rand() * Math.PI * 2, rand() * 0.25);
    dummy.scale.set(sXZ, sY, sXZ * (0.8 + rand() * 0.4));
    dummy.updateMatrix();
    rocks.setMatrixAt(placedRocks, dummy.matrix);

    // Warm sandstone & ochre variation
    rockColor.setHSL(0.06 + rand() * 0.04, 0.42 + rand() * 0.16, 0.42 + rand() * 0.16);
    rocks.setColorAt(placedRocks, rockColor);
    placedRocks++;
  }
  rocks.count = placedRocks;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere();
  scene.add(rocks);

  const leafColor = new THREE.Color();
  let placedTrees = 0;
  for (let attempt = 0; attempt < 450 && placedTrees < treeCount; attempt++) {
    const sample = CIRCUIT.samples[Math.floor(rand() * SAMPLE_COUNT)];
    const side = rand() > 0.5 ? 1 : -1;
    const dist = BARRIER_HALF_WIDTH + 5 + rand() * 34;
    const tx = sample.position.x + sample.right.x * side * dist;
    const tz = sample.position.z + sample.right.z * side * dist;
    if (isPointNearTrack(tx, tz, 3.5)) continue;

    const ty = getGroundHeightAt(tx, tz);
    const scale = 0.85 + rand() * 0.45;
    dummy.position.set(tx, ty + 1.5 * scale, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(placedTrees, dummy.matrix);

    dummy.position.set(tx, ty + 5.2 * scale, tz);
    dummy.updateMatrix();
    foliages.setMatrixAt(placedTrees, dummy.matrix);

    leafColor.setHSL(0.28 + rand() * 0.06, 0.38 + rand() * 0.14, 0.24 + rand() * 0.12);
    foliages.setColorAt(placedTrees, leafColor);
    placedTrees++;
  }
  trunks.count = placedTrees;
  foliages.count = placedTrees;
  trunks.instanceMatrix.needsUpdate = true;
  foliages.instanceMatrix.needsUpdate = true;
  if (foliages.instanceColor) foliages.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  foliages.computeBoundingSphere();
  scene.add(trunks, foliages);

  // 12. Distant Canyon Mesa Ring framing horizon vista
  const mesaMat = new THREE.MeshStandardMaterial({ color: 0x9c6848, roughness: 0.95 });
  const mesaGeo = new THREE.CylinderGeometry(24, 38, 42, 7);
  const mesaInst = new THREE.InstancedMesh(mesaGeo, mesaMat, 16);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const rad = 320 + (i % 3) * 45;
    dummy.position.set(-100 + Math.cos(ang) * rad, 14, Math.sin(ang) * rad);
    dummy.rotation.set(0, ang + i, 0);
    dummy.scale.set(1 + (i % 2) * 0.6, 0.8 + (i % 3) * 0.4, 1.2);
    dummy.updateMatrix();
    mesaInst.setMatrixAt(i, dummy.matrix);
  }
  mesaInst.instanceMatrix.needsUpdate = true;
  mesaInst.computeBoundingSphere();
  scene.add(mesaInst);

  // 13. Pooled Zero-GC Particles
  const particles = createPooledParticles(scene);

  return {
    sunLight,
    particles,
    gantryLights,
  };
}
