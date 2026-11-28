import * as THREE from 'three';
import { RaceAudioEngine } from './audio';
import {
  applyLiveryToRig,
  createCarVisualRig,
  disposeCarVisualRig,
  syncCarVisualRig,
  type CarVisualRig,
} from './carMesh';
import { createF1CarVisualRig } from './f1CarMesh';
import {
  MAX_SPEED_MPS,
  buildHudSnapshot,
  buildResultSnapshot,
  createInitialRaceState,
  stepRaceSimulation,
} from './physics';
import { getTrackSampleAtS } from './track';
import {
  PLAYER_LIVERIES,
  type CameraMode,
  type CarClass,
  type CarLivery,
  type GamePhase,
  type InputState,
  type MultiplayerStateMessage,
  type MultiplayerWireRacer,
  type RaceHudSnapshot,
  type RaceMode,
  type RaceResultSnapshot,
  type RaceState,
  type RacerState,
  type SimEvent,
} from './types';
import { buildRaceWorld, type WorldObjects } from './worldBuilder';

// Pre-allocated scratch vectors for zero-GC render loop
const _camDesiredPos = new THREE.Vector3();
const _camDesiredLook = new THREE.Vector3();
const _camCurLook = new THREE.Vector3();
const _forwardVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();

function shortestAngleDiff(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function detectSoftwareWebGL(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export interface RaceEngineCallbacks {
  onHudUpdate: (snapshot: RaceHudSnapshot) => void;
  onPhaseChange: (phase: GamePhase, result: RaceResultSnapshot | null) => void;
  onContextLost: (lost: boolean) => void;
  onMultiplayerInput?: (input: InputState) => void;
}

export class RaceEngine {
  private container: HTMLElement;
  private callbacks: RaceEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: WorldObjects;
  private audio = new RaceAudioEngine();
  private isSoftwareGl: boolean;

  private raceMode: RaceMode = 'solo';
  private titleMode: RaceMode = 'solo';
  private localRacerId = 'player';
  private localPaused = false;
  private serverTargets = new Map<string, MultiplayerWireRacer>();
  private serverEventsQueue: SimEvent[] = [];

  private state: RaceState;
  private playerCarClass: CarClass = 'f1';
  private playerLivery: CarLivery = PLAYER_LIVERIES[0];
  private carRigs = new Map<string, CarVisualRig>();
  private cameraMode: CameraMode = 'chase';

  private keysHeld = new Set<string>();
  private virtualInput: InputState = {
    throttle: false,
    brake: false,
    steerLeft: false,
    steerRight: false,
    drift: false,
    nitro: false,
  };

  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;
  private driftParticleAccum = 0;
  private calloutText: string | null = null;
  private calloutTimer = 0;
  private titleCamAngle = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialPhase: GamePhase,
    callbacks: RaceEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'race-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.25, 1600);
    this.world = buildRaceWorld(this.scene, this.renderer, this.isSoftwareGl);

    this.state = createInitialRaceState(initialPhase, this.playerLivery, this.playerCarClass);
    this.syncBodyState(initialPhase);
    this.syncCarRigsToState();
    this.resetCameraToPlayer();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.emitHudNow();
    if (initialPhase === 'playing') {
      this.callbacks.onPhaseChange('playing', null);
    }

    this.lastTimestamp = performance.now();
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private getLocalPlayer(): RacerState {
    return (
      this.state.racers.find((r) => r.id === this.localRacerId) ??
      this.state.racers.find((r) => r.isPlayer) ??
      this.state.racers[0]
    );
  }

  private syncCarRigsToState(): void {
    const activeIds = new Set(this.state.racers.map((r) => r.id));
    for (const [id, rig] of this.carRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        disposeCarVisualRig(rig);
        this.carRigs.delete(id);
      }
    }

    for (const racer of this.state.racers) {
      let rig = this.carRigs.get(racer.id);
      if (rig && rig.carClass !== racer.carClass) {
        this.scene.remove(rig.root);
        disposeCarVisualRig(rig);
        this.carRigs.delete(racer.id);
        rig = undefined;
      }
      if (!rig) {
        rig =
          racer.carClass === 'f1'
            ? createF1CarVisualRig(racer.livery)
            : createCarVisualRig(racer.livery);
        this.carRigs.set(racer.id, rig);
        this.scene.add(rig.root);
      } else {
        applyLiveryToRig(rig, racer.livery);
      }
      syncCarVisualRig(rig, racer, false, 0);
    }
  }

  private syncBodyState(phase: GamePhase): void {
    document.body.dataset.state = phase;
  }

  private resetCameraToPlayer(): void {
    const player = this.getLocalPlayer();
    if (this.state.phase === 'title') {
      const sample = getTrackSampleAtS(player.trackS);
      this.camera.position.set(
        player.x + sample.tangent.x * 6.8 + sample.right.x * 4.5,
        player.y + 2.05,
        player.z + sample.tangent.z * 6.8 + sample.right.z * 4.5
      );
      _camCurLook.set(
        player.x + sample.right.x * 1.45 + sample.tangent.x * 0.5,
        player.y + 0.72,
        player.z + sample.right.z * 1.45 + sample.tangent.z * 0.5
      );
      this.camera.lookAt(_camCurLook);
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
      return;
    }

    const fx = Math.sin(player.heading);
    const fz = Math.cos(player.heading);
    this.camera.position.set(player.x - fx * 9.5, player.y + 4.1, player.z - fz * 9.5);
    _camCurLook.set(player.x + fx * 6, player.y + 1.2, player.z + fz * 6);
    this.camera.lookAt(_camCurLook);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.render(this.scene, this.camera);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }

    const code = e.code;

    // Unlock audio on any user keypress
    this.audio.unlock();

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (this.state.phase === 'title') {
      if (
        (code === 'Enter' || code === 'Space') &&
        !e.repeat &&
        this.titleMode === 'solo' &&
        target?.tagName !== 'BUTTON'
      ) {
        this.startRace();
      }
      return;
    }

    if (!e.repeat) {
      const uiPhase = this.getUiPhase();
      if (code === 'Escape' || code === 'KeyP') {
        if (uiPhase === 'playing') {
          this.pauseRace();
          return;
        } else if (uiPhase === 'paused') {
          this.resumeRace();
          return;
        }
      }
      if (code === 'KeyM') {
        this.toggleMute();
        return;
      }
      if (code === 'KeyC' && uiPhase === 'playing') {
        this.toggleCamera();
        return;
      }
      if (
        this.raceMode === 'solo' &&
        code === 'KeyR' &&
        (uiPhase === 'playing' || uiPhase === 'paused')
      ) {
        this.restartRace();
        return;
      }
    }

    this.keysHeld.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keysHeld.clear();
    this.clearVirtualInput();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleBlur);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  public clearVirtualInput(): void {
    this.virtualInput.throttle = false;
    this.virtualInput.brake = false;
    this.virtualInput.steerLeft = false;
    this.virtualInput.steerRight = false;
    this.virtualInput.drift = false;
    this.virtualInput.nitro = false;
  }

  public setVirtualInput(key: keyof InputState, pressed: boolean): void {
    this.audio.unlock();
    this.virtualInput[key] = pressed;
  }

  private getUiPhase(): GamePhase {
    if (this.raceMode === 'multiplayer' && this.localPaused && this.state.phase === 'playing') {
      return 'paused';
    }
    if (this.raceMode === 'multiplayer' && this.getLocalPlayer().finished) {
      return 'gameover';
    }
    return this.state.phase;
  }

  public setTitleMode(mode: RaceMode): void {
    this.titleMode = mode;
  }

  public setPlayerCarClass(carClass: CarClass): void {
    this.playerCarClass = carClass;
    const player = this.getLocalPlayer();
    if (player) {
      player.carClass = carClass;
      this.syncCarRigsToState();
    }
  }

  public setPlayerLivery(livery: CarLivery): void {
    this.playerLivery = livery;
    const player = this.getLocalPlayer();
    if (player) {
      player.livery = livery;
      const rig = this.carRigs.get(player.id);
      if (rig) applyLiveryToRig(rig, livery);
    }
  }

  public startRace(): void {
    this.audio.unlock();
    this.keysHeld.clear();
    this.clearVirtualInput();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.raceMode = 'solo';
    this.localRacerId = 'player';
    this.localPaused = false;
    this.serverTargets.clear();
    this.serverEventsQueue = [];
    this.state = createInitialRaceState('playing', this.playerLivery, this.playerCarClass);
    this.syncCarRigsToState();
    this.calloutText = null;
    this.calloutTimer = 0;
    this.syncBodyState('playing');
    this.audio.setActive(true);
    this.resetCameraToPlayer();
    this.callbacks.onPhaseChange('playing', null);
    this.emitHudNow();
  }

  public enterMultiplayerRace(
    localRacerId: string,
    wireRacers: MultiplayerWireRacer[],
    totalLaps: number
  ): void {
    this.audio.unlock();
    this.keysHeld.clear();
    this.clearVirtualInput();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    this.raceMode = 'multiplayer';
    this.localRacerId = localRacerId;
    this.localPaused = false;
    this.serverTargets.clear();
    this.serverEventsQueue = [];

    const racers: RacerState[] = wireRacers.map((w) => {
      this.serverTargets.set(w.id, w);
      return {
        id: w.id,
        name: w.name,
        isPlayer: w.isHuman,
        carClass: w.carClass ?? 'f1',
        livery: w.livery,
        x: w.x,
        y: w.y,
        z: w.z,
        heading: w.heading,
        vx: w.vx,
        vz: w.vz,
        speed: w.speed,
        steerAngle: w.steerAngle,
        bodyRoll: w.bodyRoll,
        bodyPitch: w.bodyPitch,
        drifting: w.drifting,
        driftDirection: w.driftDirection,
        driftCharge: w.driftCharge,
        boostTimer: w.boostTimer,
        nitro: w.nitro,
        nitroActive: w.nitroActive,
        trackS: w.trackS,
        lateralOffset: 0,
        lap: w.lap,
        sectorMask: 0,
        totalProgress: 0,
        positionRank: w.positionRank,
        finished: w.finished,
        finishTime: w.finishTime,
        bestLapTime: w.bestLapTime,
        currentLapStartTime: w.currentLapStartTime,
        topSpeedMps: w.topSpeedMps,
        hitFlashTimer: w.hitFlashTimer,
        wheelSpin: w.wheelSpin,
        targetLaneOffset: 0,
        laneTimer: 0,
      };
    });

    this.state = {
      phase: 'playing',
      totalLaps,
      countdownTimer: 3.2,
      lastCountdownInt: 4,
      raceTime: 0,
      racers,
      hitstopTimer: 0,
      trauma: 0,
    };

    this.syncCarRigsToState();
    this.calloutText = null;
    this.calloutTimer = 0;
    this.syncBodyState('playing');
    this.audio.setActive(true);
    this.resetCameraToPlayer();
    this.callbacks.onPhaseChange('playing', null);
    this.emitHudNow();
  }

  public applyServerRaceState(msg: MultiplayerStateMessage): void {
    if (this.raceMode !== 'multiplayer') return;

    const prevUiPhase = this.getUiPhase();
    this.state.countdownTimer = msg.countdownTimer;
    this.state.raceTime = msg.raceTime;
    this.state.totalLaps = msg.totalLaps;

    const incomingIds = new Set(msg.racers.map((r) => r.id));
    for (const [id] of this.serverTargets) {
      if (!incomingIds.has(id)) {
        this.serverTargets.delete(id);
      }
    }

    for (const w of msg.racers) {
      this.serverTargets.set(w.id, w);
      const local = this.state.racers.find((r) => r.id === w.id);
      if (local) {
        // Snap telemetry/status immediately; spatial coords smoothly blend in tick()
        local.isPlayer = w.isHuman;
        local.lap = w.lap;
        local.positionRank = w.positionRank;
        local.finished = w.finished;
        local.finishTime = w.finishTime;
        local.bestLapTime = w.bestLapTime;
        local.currentLapStartTime = w.currentLapStartTime;
        local.topSpeedMps = w.topSpeedMps;
        local.nitro = w.nitro;
        local.nitroActive = w.nitroActive;
        local.drifting = w.drifting;
        local.driftDirection = w.driftDirection;
        local.driftCharge = w.driftCharge;
        local.boostTimer = w.boostTimer;
        local.hitFlashTimer = Math.max(local.hitFlashTimer, w.hitFlashTimer);
        local.trackS = w.trackS;

        const dist = Math.hypot(w.x - local.x, w.z - local.z);
        if (dist > 14) {
          local.x = w.x;
          local.y = w.y;
          local.z = w.z;
          local.heading = w.heading;
          local.vx = w.vx;
          local.vz = w.vz;
          local.speed = w.speed;
        }
      }
    }

    if (msg.phase === 'gameover') {
      this.state.phase = 'gameover';
    }

    if (msg.events && msg.events.length > 0) {
      this.serverEventsQueue.push(...msg.events);
    }

    const nextUiPhase = this.getUiPhase();
    if (prevUiPhase !== nextUiPhase && nextUiPhase === 'gameover') {
      this.localPaused = false;
      this.syncBodyState('gameover');
      this.audio.setActive(false);
      this.callbacks.onPhaseChange('gameover', buildResultSnapshot(this.state, this.localRacerId));
      this.emitHudNow();
    } else if (nextUiPhase === 'gameover' && msg.phase === 'gameover') {
      // Refresh final leaderboard once all other racers finish
      this.callbacks.onPhaseChange('gameover', buildResultSnapshot(this.state, this.localRacerId));
    }
  }

  public restartRace(): void {
    if (this.raceMode === 'multiplayer') return;
    this.startRace();
  }

  public pauseRace(): void {
    if (this.raceMode === 'multiplayer') {
      if (this.getUiPhase() !== 'playing') return;
      this.localPaused = true;
      this.keysHeld.clear();
      this.clearVirtualInput();
      this.syncBodyState('paused');
      this.callbacks.onPhaseChange('paused', null);
      this.emitHudNow();
      return;
    }

    if (this.state.phase !== 'playing') return;
    this.state.phase = 'paused';
    this.keysHeld.clear();
    this.clearVirtualInput();
    this.syncBodyState('paused');
    this.audio.setActive(false);
    this.callbacks.onPhaseChange('paused', null);
    this.emitHudNow();
  }

  public resumeRace(): void {
    if (this.raceMode === 'multiplayer') {
      if (!this.localPaused) return;
      this.localPaused = false;
      this.keysHeld.clear();
      this.clearVirtualInput();
      this.syncBodyState('playing');
      this.callbacks.onPhaseChange('playing', null);
      this.emitHudNow();
      return;
    }

    if (this.state.phase !== 'paused') return;
    this.state.phase = 'playing';
    this.keysHeld.clear();
    this.clearVirtualInput();
    this.syncBodyState('playing');
    this.audio.setActive(true);
    this.callbacks.onPhaseChange('playing', null);
    this.emitHudNow();
  }

  public returnToTitle(): void {
    this.keysHeld.clear();
    this.clearVirtualInput();
    this.raceMode = 'solo';
    this.localRacerId = 'player';
    this.localPaused = false;
    this.serverTargets.clear();
    this.serverEventsQueue = [];
    this.state = createInitialRaceState('title', this.playerLivery, this.playerCarClass);
    this.syncCarRigsToState();
    this.calloutText = null;
    this.calloutTimer = 0;
    this.syncBodyState('title');
    this.audio.setActive(false);
    this.resetCameraToPlayer();
    this.callbacks.onPhaseChange('title', null);
    this.emitHudNow();
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  public toggleCamera(): CameraMode {
    this.cameraMode = this.cameraMode === 'chase' ? 'hood' : 'chase';
    return this.cameraMode;
  }

  private getPlayerInput(): InputState {
    return {
      throttle:
        this.keysHeld.has('KeyW') ||
        this.keysHeld.has('ArrowUp') ||
        this.virtualInput.throttle,
      brake:
        this.keysHeld.has('KeyS') ||
        this.keysHeld.has('ArrowDown') ||
        this.virtualInput.brake,
      steerLeft:
        this.keysHeld.has('KeyA') ||
        this.keysHeld.has('ArrowLeft') ||
        this.virtualInput.steerLeft,
      steerRight:
        this.keysHeld.has('KeyD') ||
        this.keysHeld.has('ArrowRight') ||
        this.virtualInput.steerRight,
      drift: this.keysHeld.has('Space') || this.virtualInput.drift,
      nitro:
        this.keysHeld.has('ShiftLeft') ||
        this.keysHeld.has('ShiftRight') ||
        this.virtualInput.nitro,
    };
  }

  private emitHudNow(): void {
    this.callbacks.onHudUpdate(buildHudSnapshot(this.state, this.calloutText, this.localRacerId));
  }

  private updateGantryLights(): void {
    const c = this.state.countdownTimer;
    for (let i = 0; i < this.world.gantryLights.length; i++) {
      const mat = this.world.gantryLights[i].material as THREE.MeshStandardMaterial;
      if (this.state.phase === 'playing' && c > 0) {
        const activeRed = i < Math.ceil(3.1 - c);
        mat.emissive.setHex(0xef4444);
        mat.emissiveIntensity = activeRed ? 3.5 : 0.25;
      } else if (this.state.phase === 'playing' && this.state.raceTime < 1.5) {
        mat.emissive.setHex(0x22c55e);
        mat.emissiveIntensity = 3.5;
      } else {
        mat.emissive.setHex(0x22c55e);
        mat.emissiveIntensity = 0.25;
      }
    }
  }

  private updateCamera(dt: number): void {
    const player = this.getLocalPlayer();

    if (this.state.phase === 'title') {
      // Dramatic low 3/4 hero showcase framing the car on the open right side of the circuit vista
      this.titleCamAngle += dt * 0.22;
      const sample = getTrackSampleAtS(player.trackS);
      const sideSway = 4.4 + Math.sin(this.titleCamAngle) * 1.15;
      const fwdSway = 6.7 + Math.cos(this.titleCamAngle * 0.7) * 0.85;
      _camDesiredPos.set(
        player.x + sample.tangent.x * fwdSway + sample.right.x * sideSway,
        player.y + 2.02,
        player.z + sample.tangent.z * fwdSway + sample.right.z * sideSway
      );
      _camDesiredLook.set(
        player.x + sample.right.x * 1.45 + sample.tangent.x * 0.5,
        player.y + 0.72,
        player.z + sample.right.z * 1.45 + sample.tangent.z * 0.5
      );
      const posAlpha = 1 - Math.exp(-5.0 * dt);
      this.camera.position.lerp(_camDesiredPos, posAlpha);
      _camCurLook.lerp(_camDesiredLook, posAlpha);
      this.camera.lookAt(_camCurLook);
      this.camera.fov += (50 - this.camera.fov) * (1 - Math.exp(-4 * dt));
      this.camera.updateProjectionMatrix();
      return;
    }

    _forwardVec.set(Math.sin(player.heading), 0, Math.cos(player.heading));
    _rightVec.set(-_forwardVec.z, 0, _forwardVec.x);

    if (this.cameraMode === 'hood') {
      if (player.carClass === 'f1') {
        // Authentic F1 T-Cam onboard perspective looking over Halo & front wing
        _camDesiredPos.set(
          player.x + _forwardVec.x * 0.08,
          player.y + 1.24,
          player.z + _forwardVec.z * 0.08
        );
        _camDesiredLook.set(
          player.x + _forwardVec.x * 24,
          player.y + 0.90,
          player.z + _forwardVec.z * 24
        );
      } else {
        _camDesiredPos.set(
          player.x + _forwardVec.x * 0.55,
          player.y + 1.48,
          player.z + _forwardVec.z * 0.55
        );
        _camDesiredLook.set(
          player.x + _forwardVec.x * 24,
          player.y + 1.15,
          player.z + _forwardVec.z * 24
        );
      }
      this.camera.position.copy(_camDesiredPos);
      _camCurLook.copy(_camDesiredLook);
    } else {
      const speedNorm = Math.min(1, Math.abs(player.speed) / MAX_SPEED_MPS);
      const followDist = 8.4 + speedNorm * 1.4 + (player.nitroActive ? 0.9 : 0);
      const followHeight = 3.55 + speedNorm * 0.35;

      _camDesiredPos.set(
        player.x - _forwardVec.x * followDist,
        player.y + followHeight,
        player.z - _forwardVec.z * followDist
      );
      _camDesiredLook.set(
        player.x + _forwardVec.x * 7.5,
        player.y + 1.15,
        player.z + _forwardVec.z * 7.5
      );

      const posAlpha = 1 - Math.exp(-11 * dt);
      const lookAlpha = 1 - Math.exp(-15 * dt);
      this.camera.position.lerp(_camDesiredPos, posAlpha);
      _camCurLook.lerp(_camDesiredLook, lookAlpha);
    }

    // Decaying trauma^2 camera shake
    const shake = this.state.trauma * this.state.trauma;
    if (shake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * shake * 0.65;
      this.camera.position.y += (Math.random() - 0.5) * shake * 0.45;
    }

    this.camera.lookAt(_camCurLook);

    // Subtle FOV widening with speed + nitro kick
    const speedRatio = Math.min(1.2, Math.abs(player.speed) / MAX_SPEED_MPS);
    const targetFov = 60 + speedRatio * 9 + (player.nitroActive || player.boostTimer > 0 ? 7 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-7 * dt));
    this.camera.updateProjectionMatrix();
  }

  private handleSimEvents(events: SimEvent[], player: RacerState, isMultiplayer: boolean): void {
    for (const ev of events) {
      const isForLocal =
        !isMultiplayer ||
        ev.type === 'countdown_tick' ||
        ev.racerId === this.localRacerId ||
        ev.otherRacerId === this.localRacerId;
      if (!isForLocal) continue;

      if (ev.type === 'countdown_tick') {
        this.audio.playCountdownTick(ev.value === 0);
      } else if (ev.type === 'collision') {
        this.audio.playCollision(ev.intensity);
        if (ev.intensity > 0.3) {
          this.state.trauma = Math.min(1, this.state.trauma + ev.intensity * 0.5);
        }
        if (ev.x !== undefined && ev.y !== undefined && ev.z !== undefined) {
          this.world.particles.spawnBurst(ev.x, ev.y + 0.5, ev.z, 14, 0xfbbf24, 1.2);
        }
      } else if (ev.type === 'boost_pad' || ev.type === 'drift_release') {
        this.audio.playBoost();
        this.state.trauma = Math.min(1, this.state.trauma + 0.18);
        this.calloutText = ev.type === 'boost_pad' ? 'BOOST PAD!' : 'DRIFT TURBO!';
        this.calloutTimer = 1.1;
        this.world.particles.spawnBurst(player.x, player.y + 0.3, player.z, 12, 0x38bdf8, 1.0);
      } else if (ev.type === 'lap_complete') {
        this.audio.playLapChime(false);
        this.calloutText = ev.value === this.state.totalLaps ? 'FINAL LAP!' : `LAP ${ev.value}`;
        this.calloutTimer = 1.6;
      } else if (ev.type === 'race_finish') {
        this.audio.playLapChime(true);
      }
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    // Sub-step in <= 0.04s increments so software-WebGL (~5-12fps) runs at real 1x wall-clock speed without tunneling
    const frameBudget = this.isSoftwareGl
      ? Math.min(Math.max(rawDt, 0.001), 0.32)
      : Math.min(Math.max(rawDt, 0.001), 0.05);
    const dt = frameBudget;

    const rawPlayerInput = this.getPlayerInput();
    const effectiveInput: InputState =
      this.localPaused
        ? { throttle: false, brake: false, steerLeft: false, steerRight: false, drift: false, nitro: false }
        : rawPlayerInput;
    const prevPhase = this.state.phase;
    const player = this.getLocalPlayer();

    if (this.raceMode === 'multiplayer') {
      if (this.state.phase === 'playing' && !player.finished) {
        this.callbacks.onMultiplayerInput?.(effectiveInput);
      }
      if (this.state.trauma > 0) {
        this.state.trauma = Math.max(0, this.state.trauma - dt * 2.2);
      }
      if (this.serverEventsQueue.length > 0) {
        const queued = this.serverEventsQueue.splice(0, this.serverEventsQueue.length);
        this.handleSimEvents(queued, player, true);
      }

      // Smooth dead-reckoning extrapolation + authoritative blend
      const blend = 1 - Math.exp(-18 * dt);
      const steerInput = (effectiveInput.steerLeft ? 1 : 0) - (effectiveInput.steerRight ? 1 : 0);
      for (const racer of this.state.racers) {
        if (racer.hitFlashTimer > 0) {
          racer.hitFlashTimer = Math.max(0, racer.hitFlashTimer - dt);
        }
        racer.x += racer.vx * dt;
        racer.z += racer.vz * dt;
        racer.wheelSpin += (racer.speed / 0.39) * dt;

        const target = this.serverTargets.get(racer.id);
        if (target) {
          racer.x += (target.x - racer.x) * blend;
          racer.y += (target.y - racer.y) * blend;
          racer.z += (target.z - racer.z) * blend;
          racer.heading += shortestAngleDiff(racer.heading, target.heading) * blend;
          racer.vx += (target.vx - racer.vx) * blend;
          racer.vz += (target.vz - racer.vz) * blend;
          racer.speed += (target.speed - racer.speed) * blend;
          racer.bodyRoll += (target.bodyRoll - racer.bodyRoll) * blend;
          racer.bodyPitch += (target.bodyPitch - racer.bodyPitch) * blend;
          const desiredSteer = racer.id === this.localRacerId ? steerInput * 0.45 : target.steerAngle;
          racer.steerAngle += (desiredSteer - racer.steerAngle) * (1 - Math.exp(-14 * dt));
        }
      }
    } else {
      const subSteps = Math.max(1, Math.ceil(frameBudget / 0.04));
      const subDt = frameBudget / subSteps;

      for (let s = 0; s < subSteps; s++) {
        const events = stepRaceSimulation(this.state, rawPlayerInput, subDt);
        this.handleSimEvents(events, player, false);
      }
    }

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) {
        this.calloutText = null;
      }
    }

    // Continuous drift smoke & nitro trail particles
    if (this.state.phase === 'playing') {
      this.driftParticleAccum += dt;
      if (this.driftParticleAccum >= 0.045) {
        this.driftParticleAccum = 0;
        for (const r of this.state.racers) {
          if (r.drifting) {
            this.world.particles.spawnBurst(r.x, r.y + 0.15, r.z, 2, 0xe2e8f0, 0.45);
          }
          if (r.nitroActive) {
            this.world.particles.spawnBurst(r.x, r.y + 0.35, r.z, 2, 0x38bdf8, 0.55);
          }
        }
      }
    }
    this.world.particles.update(dt);

    // Sync 3D car rigs
    for (const racer of this.state.racers) {
      const rig = this.carRigs.get(racer.id);
      if (rig) {
        const isBraking = racer.id === this.localRacerId ? effectiveInput.brake : racer.speed < 25;
        syncCarVisualRig(rig, racer, isBraking, now * 0.001);
      }
    }

    // Keep directional sun shadow frustum centered near the player
    if (!this.isSoftwareGl) {
      this.world.sunLight.target.position.set(player.x, player.y, player.z);
      this.world.sunLight.position.set(player.x + 85, player.y + 65, player.z + 95);
    }

    this.updateGantryLights();
    this.updateCamera(dt);

    // Continuous Web Audio engine & drift synth
    if (this.state.phase === 'playing' && this.state.countdownTimer <= 0 && !player.finished) {
      const snap = buildHudSnapshot(this.state, this.calloutText, this.localRacerId);
      this.audio.updateContinuous(
        Math.min(1, Math.abs(player.speed) / MAX_SPEED_MPS),
        snap.rpmRatio,
        player.drifting,
        player.nitroActive
      );
    } else {
      this.audio.setActive(false);
    }

    // Solo phase transition check (e.g. finishing race)
    if (this.raceMode === 'solo' && prevPhase !== this.state.phase) {
      this.syncBodyState(this.state.phase);
      const result = this.state.phase === 'gameover' ? buildResultSnapshot(this.state, this.localRacerId) : null;
      this.callbacks.onPhaseChange(this.state.phase, result);
      this.emitHudNow();
    }

    // Throttled HUD updates (~15Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.066) {
      this.hudEmitAccum = 0;
      this.emitHudNow();
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.audio.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
