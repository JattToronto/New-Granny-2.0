import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  FRONT_DOOR_POS,
  FUSE_BOX_POS,
  GRID_COLS,
  GRID_ROWS,
  HIDING_SPOTS,
  ITEM_SPAWN_POINTS,
  PLAYER_SPAWN,
  SANCTUARY_CANDLES,
  TILE_SIZE,
  WALL_HEIGHT,
  WALL_SAFE_POS,
  getRoomAtWorld,
  hasLineOfSight,
  isWalkableCell,
  resolveCircleCollision,
} from '../game/mapData';
import {
  ITEM_CATALOG,
  LOW_SANITY_THRESHOLD,
  MAX_SANITY,
  applySupernaturalSanityLoss,
  attemptSafeUnlock,
  canEscapeFrontDoor,
  computeAdaptationProfile,
  consumeActiveInventoryItem,
  countSolvedLocks,
  createEmptyInventory,
  createRandomizedRun,
  dropInventoryItem,
  evaluateSoundCueForEnemy,
  fireStunWeapon,
  pickupWorldItem,
  recordHideEntry,
  recordNoisePattern,
  recordRoomDwell,
  reloadWeaponFromInventory,
  stepEnemySimulation,
  stepSanityValue,
} from '../game/rules';
import type {
  ActiveSupernaturalEvent,
  AiAdaptationDirective,
  EnemyState,
  GameOutcome,
  GamePhase,
  GameSettings,
  HudSnapshot,
  InteractionPrompt,
  InventoryItem,
  ItemType,
  PlayerPatternMemory,
  PuzzleState,
  RunSummary,
  SoundCue,
  StanceMode,
  SupernaturalEventKind,
  WorldItem,
} from '../game/types';
import { SpatialAudioEngine } from './audio';
import { createManorMaterials, type ManorMaterials } from './materials';
import {
  animateMatron,
  createBanquetTableModel,
  createBedModel,
  createBookshelfModel,
  createChandelierModel,
  createCobwebModel,
  createFireplaceModel,
  createFlashlightViewmodel,
  createFramedPortraitModel,
  createFrontEscapeDoorModel,
  createFuseBoxModel,
  createGrandfatherClockModel,
  createMatronModel,
  createPickupItemModel,
  createSanctuaryCandleModel,
  createShadowApparitionModel,
  createSideTableModel,
  createWallSafeModel,
  createWallSconceModel,
  createWardrobeModel,
  type FrontDoorRig,
  type FuseBoxRig,
  type MatronRig,
  type WallSafeRig,
} from './models';

// Pre-allocated scratch math objects (zero GC in render loop)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ManorEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private materials!: ManorMaterials;
  private audio = new SpatialAudioEngine();

  // Dynamic 3D rigs
  private matronRig!: MatronRig;
  private frontDoorRig!: FrontDoorRig;
  private fuseBoxRig!: FuseBoxRig;
  private wallSafeRig!: WallSafeRig;
  private clockPendulum: THREE.Group | null = null;
  private volumetricCones: THREE.Object3D[] = [];
  private dirKeyLight!: THREE.DirectionalLight;
  private flashlight!: THREE.SpotLight;
  private flashlightTarget!: THREE.Object3D;
  private flickeringLights: { light: THREE.PointLight; baseIntensity: number; phase: number }[] = [];
  private itemMeshes = new Map<string, THREE.Group>();
  private apparitionMesh!: THREE.Group;
  private wallRuneMesh!: THREE.Mesh;

  // First-person camera viewmodel (weathered brass flashlight + equipped item)
  private viewmodelGroup!: THREE.Group;
  private flashlightVm!: THREE.Group;
  private heldItemAnchor!: THREE.Group;
  private heldItemMesh: THREE.Group | null = null;
  private renderedHeldType: ItemType | null = null;
  private viewmodelRecoil = 0;

  // Pooled particle InstancedMesh (dust motes + burst sparks/ash)
  private dustMesh!: THREE.InstancedMesh;
  private dustCoords: { x: number; y: number; z: number; phase: number }[] = [];
  private burstMesh!: THREE.InstancedMesh;
  private burstPool: PooledParticle[] = [];

  // Graphics & Cross-Platform Settings
  private settings: GameSettings = {
    graphicsQuality: 'high',
    controlMode: 'auto',
    lookSensitivity: 1.0,
  };

  // Game state
  private phase: GamePhase = 'title';
  private outcome: GameOutcome = 'none';
  private safeModalOpen = false;
  private elapsedSeconds = 0;
  private titleClock = 0;
  private hitstopTimer = 0;
  private hitFlashTimer = 0;
  private trauma = 0;
  private defeatDelayTimer = 0;
  private pendingDefeat = false;

  // Player state
  private playerX = PLAYER_SPAWN.x;
  private playerZ = PLAYER_SPAWN.z;
  private playerEyeY = 1.66;
  private playerYaw = PLAYER_SPAWN.yaw;
  private playerPitch = 0;
  private walkBobPhase = 0;
  private footstepDistAccum = 0;
  private crouching = false;
  private hidingSpotId: string | null = null;
  private flashlightOn = true;
  private sanity = MAX_SANITY;
  private sanityGhost = MAX_SANITY;
  private noiseDisplay = 0;
  private panicNoiseTimer = 0;

  // World & AI state
  private worldItems: WorldItem[] = [];
  private inventory: (InventoryItem | null)[] = createEmptyInventory();
  private activeSlot = 0;
  private puzzles!: PuzzleState;
  private enemy!: EnemyState;
  private memory!: PlayerPatternMemory;
  private aiDirective: AiAdaptationDirective | null = null;
  private nextAiPollTime = 18;
  private aiPollInFlight = false;
  private enemyFootstepAccum = 0;
  private nextSoundCueId = 1;

  // Supernatural events
  private activeEvent: ActiveSupernaturalEvent | null = null;
  private nextSupernaturalTime = 16;
  private nextEventId = 1;
  private supernaturalFlash = 0;

  // Banners & subtitles
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;
  private whisperSubtitle: string | null = null;
  private whisperTimer = 0;
  private runSummary: RunSummary | null = null;

  // Input state (PC Keyboard/Mouse + Mobile Virtual Thumbstick/Touch)
  private keysHeld = new Set<string>();
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private virtualSprinting = false;

  // Loop & lifecycle
  private frameId = 0;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;
  private destroyed = false;
  private resizeObserver: ResizeObserver | null = null;
  private listeners: (() => void)[] = [];

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.initRendererAndScene();
    this.buildManorArchitecture();
    this.buildInteractiveWorld();
    this.buildParticles();
    this.resetRunState();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTimestamp = performance.now();
    this.emitHudSnapshot(true);
    this.scheduleNextFrame();
  }

  private initRendererAndScene(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'manor-canvas');
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090b10);
    this.scene.fog = new THREE.FogExp2(0x090b10, 0.042);

    // Mandatory studio PBR environment reflections (works on both GPU and software WebGL)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.28;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(68, width / height, 0.08, 65);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.materials = createManorMaterials(this.renderer);

    // First-person hand viewmodels attached directly to camera
    this.viewmodelGroup = new THREE.Group();
    this.camera.add(this.viewmodelGroup);

    this.flashlightVm = createFlashlightViewmodel(this.materials);
    this.flashlightVm.position.set(-0.23, -0.22, -0.42);
    this.flashlightVm.rotation.set(0.06, 0.08, 0.04);
    this.viewmodelGroup.add(this.flashlightVm);

    this.heldItemAnchor = new THREE.Group();
    this.heldItemAnchor.position.set(0.25, -0.21, -0.45);
    this.viewmodelGroup.add(this.heldItemAnchor);

    // Warm/Cool Lighting Contrast Rig:
    // 1. Cool midnight fill HemisphereLight
    const hemi = new THREE.HemisphereLight(0x5a7099, 0x1a1512, 0.56);
    this.scene.add(hemi);

    // 2. Subtle warm moonlight/amber directional key light (single shadow caster)
    const dirKey = new THREE.DirectionalLight(0xffddb3, 0.55);
    dirKey.position.set(16, 26, 22);
    dirKey.target.position.set(22, 0, 22);
    this.scene.add(dirKey.target);
    if (!this.isSoftwareGl) {
      dirKey.castShadow = true;
      dirKey.shadow.mapSize.set(1024, 1024);
      dirKey.shadow.camera.left = -26;
      dirKey.shadow.camera.right = 26;
      dirKey.shadow.camera.top = 26;
      dirKey.shadow.camera.bottom = -26;
      dirKey.shadow.camera.near = 2;
      dirKey.shadow.camera.far = 52;
      dirKey.shadow.bias = -0.0005;
      dirKey.shadow.normalBias = 0.02;
    }
    this.dirKeyLight = dirKey;
    this.scene.add(dirKey);

    // 3. Four warm flickering interior PointLights (within <= 4-6 budget)
    const candleLightSpecs = [
      { x: 9.0 * TILE_SIZE, y: 2.85, z: 12.6 * TILE_SIZE, color: 0xffb96b, intensity: 7.5, dist: 19 }, // Grand Foyer Chandelier
      { x: 2.2 * TILE_SIZE, y: 1.9, z: 13.5 * TILE_SIZE, color: 0xffae58, intensity: 5.5, dist: 15 }, // Guest Bedroom Sanctuary
      { x: 9.0 * TILE_SIZE, y: 2.75, z: 7.0 * TILE_SIZE, color: 0xffb362, intensity: 6.5, dist: 18 }, // Dining Hall
      { x: 8.5 * TILE_SIZE, y: 2.5, z: 2.6 * TILE_SIZE, color: 0xd9a977, intensity: 5.2, dist: 17 }, // North Utility / Study Hall
    ];
    candleLightSpecs.forEach((spec, idx) => {
      const pl = new THREE.PointLight(spec.color, spec.intensity, spec.dist, 1.5);
      pl.position.set(spec.x, spec.y, spec.z);
      this.scene.add(pl);
      this.flickeringLights.push({ light: pl, baseIntensity: spec.intensity, phase: idx * 1.9 });
    });

    // 4. Player-held Flashlight SpotLight
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlightTarget);
    this.flashlight = new THREE.SpotLight(0xfff1d6, 9.5, 22, Math.PI / 5.2, 0.52, 1.35);
    this.flashlight.target = this.flashlightTarget;
    this.scene.add(this.flashlight);

    // 5. High-level GPU Post-Processing (UnrealBloomPass + OutputPass) when hardware WebGL is present
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.composer.setSize(width, height);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.34, // subtle atmospheric bloom on candles/eyes/sparks
        0.52,
        0.82
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }
  }

  private buildManorArchitecture(): void {
    const totalW = GRID_COLS * TILE_SIZE;
    const totalD = GRID_ROWS * TILE_SIZE;

    // Continuous aged oak floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(totalW, totalD), this.materials.floor);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(totalW / 2, 0, totalD / 2);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Ceiling
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(totalW, totalD), this.materials.ceiling);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(totalW / 2, WALL_HEIGHT, totalD / 2);
    this.scene.add(ceiling);

    // Ornate Persian runners (offset +0.022 on Y to prevent Z-fighting)
    const foyerRug = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 11.4),
      this.materials.persianRug
    );
    foyerRug.rotation.x = -Math.PI / 2;
    foyerRug.position.set(9.0 * TILE_SIZE, 0.022, 12.2 * TILE_SIZE);
    foyerRug.receiveShadow = true;
    this.scene.add(foyerRug);

    const northRunner = new THREE.Mesh(
      new THREE.PlaneGeometry(36.0, 2.3),
      this.materials.persianRug
    );
    northRunner.rotation.x = -Math.PI / 2;
    northRunner.position.set(9.0 * TILE_SIZE, 0.022, 3.8 * TILE_SIZE);
    northRunner.receiveShadow = true;
    this.scene.add(northRunner);

    // Instanced wall blocks + oak wainscoting + crown trim (low draw calls!)
    const wallCells: { col: number; row: number }[] = [];
    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        if (!isWalkableCell(col, row)) {
          wallCells.push({ col, row });
        }
      }
    }

    const wallGeo = new THREE.BoxGeometry(TILE_SIZE, WALL_HEIGHT, TILE_SIZE);
    const wainscotGeo = new THREE.BoxGeometry(TILE_SIZE + 0.04, 1.08, TILE_SIZE + 0.04);
    const crownGeo = new THREE.BoxGeometry(TILE_SIZE + 0.05, 0.22, TILE_SIZE + 0.05);

    const wallInst = new THREE.InstancedMesh(wallGeo, this.materials.wall, wallCells.length);
    const wainscotInst = new THREE.InstancedMesh(wainscotGeo, this.materials.wainscoting, wallCells.length);
    const crownInst = new THREE.InstancedMesh(crownGeo, this.materials.wainscoting, wallCells.length);

    wallInst.castShadow = true;
    wallInst.receiveShadow = true;
    wainscotInst.receiveShadow = true;

    wallCells.forEach(({ col, row }, idx) => {
      const wx = (col + 0.5) * TILE_SIZE;
      const wz = (row + 0.5) * TILE_SIZE;

      _mat4.makeTranslation(wx, WALL_HEIGHT / 2, wz);
      wallInst.setMatrixAt(idx, _mat4);

      _mat4.makeTranslation(wx, 0.54, wz);
      wainscotInst.setMatrixAt(idx, _mat4);

      _mat4.makeTranslation(wx, WALL_HEIGHT - 0.11, wz);
      crownInst.setMatrixAt(idx, _mat4);
    });

    wallInst.instanceMatrix.needsUpdate = true;
    wainscotInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    wallInst.computeBoundingSphere();
    wainscotInst.computeBoundingSphere();
    crownInst.computeBoundingSphere();

    this.scene.add(wallInst, wainscotInst, crownInst);

    // Overhead dark timber rafters across corridors for architectural depth
    const rafterGeo = new THREE.BoxGeometry(totalW - TILE_SIZE * 2, 0.24, 0.26);
    for (let row = 2; row <= 13; row += 3) {
      const beam = new THREE.Mesh(rafterGeo, this.materials.darkOak);
      beam.position.set(totalW / 2, WALL_HEIGHT - 0.14, row * TILE_SIZE);
      this.scene.add(beam);
    }

    // Grand Chandeliers in Foyer and Dining Hall (with volumetric light shafts)
    const foyerChandelier = createChandelierModel(this.materials);
    foyerChandelier.position.set(9.0 * TILE_SIZE, WALL_HEIGHT, 12.6 * TILE_SIZE);
    const foyerCone = foyerChandelier.getObjectByName('volumetric_cone');
    if (foyerCone) this.volumetricCones.push(foyerCone);
    this.scene.add(foyerChandelier);

    const diningChandelier = createChandelierModel(this.materials);
    diningChandelier.position.set(9.0 * TILE_SIZE, WALL_HEIGHT, 7.0 * TILE_SIZE);
    const diningCone = diningChandelier.getObjectByName('volumetric_cone');
    if (diningCone) this.volumetricCones.push(diningCone);
    this.scene.add(diningChandelier);

    // Dining Banquet Table
    const banquet = createBanquetTableModel(this.materials);
    banquet.position.set(9.0 * TILE_SIZE, 0, 7.0 * TILE_SIZE);
    this.scene.add(banquet);

    // Wall sconces along key hallways
    const sconceSpots: [number, number, number][] = [
      [5.5 * TILE_SIZE, 11.5 * TILE_SIZE, Math.PI / 2],
      [12.5 * TILE_SIZE, 11.5 * TILE_SIZE, -Math.PI / 2],
      [4.0 * TILE_SIZE, 5.55 * TILE_SIZE, 0],
      [14.0 * TILE_SIZE, 5.55 * TILE_SIZE, 0],
      [8.5 * TILE_SIZE, 1.02 * TILE_SIZE, 0],
    ];
    for (const [sx, sz, rotY] of sconceSpots) {
      const sconce = createWallSconceModel(this.materials);
      sconce.position.set(sx, 2.35, sz);
      sconce.rotation.y = rotY;
      this.scene.add(sconce);
    }

    // Haunted Victorian oil portraits flush against key interior walls
    const portraitSpots: [number, number, number, number][] = [
      [3.5 * TILE_SIZE, 10.95 * TILE_SIZE, 0, 0], // Guest Bedroom north wall (immediately visible!)
      [6.5 * TILE_SIZE, 14.94 * TILE_SIZE, Math.PI, 1], // Grand Foyer left of Front Door
      [11.5 * TILE_SIZE, 14.94 * TILE_SIZE, Math.PI, 2], // Grand Foyer right of Front Door
      [9.0 * TILE_SIZE, 5.06 * TILE_SIZE, 0, 3], // Dining Hall north arch
      [15.0 * TILE_SIZE, 10.95 * TILE_SIZE, 0, 0], // East Parlor wall
    ];
    for (const [px, pz, rotY, variant] of portraitSpots) {
      const portrait = createFramedPortraitModel(this.materials, variant);
      portrait.position.set(px, 2.18, pz);
      portrait.rotation.y = rotY;
      this.scene.add(portrait);
    }

    // Tall antique oak bookshelves anchored flush against walls
    const bookshelfSpots: [number, number, number][] = [
      [3.9 * TILE_SIZE, 1.25 * TILE_SIZE, 0], // Master Study
      [14.5 * TILE_SIZE, 11.25 * TILE_SIZE, 0], // East Parlor
      [7.4 * TILE_SIZE, 10.75 * TILE_SIZE, Math.PI], // Dining Hall south edge
    ];
    for (const [bx, bz, rotY] of bookshelfSpots) {
      const shelf = createBookshelfModel(this.materials);
      shelf.position.set(bx, 0, bz);
      shelf.rotation.y = rotY;
      this.scene.add(shelf);
    }

    // Antique Grandfather Clock in Grand Foyer with swinging brass pendulum
    const clockRig = createGrandfatherClockModel(this.materials);
    clockRig.root.position.set(6.05 * TILE_SIZE, 0, 14.62 * TILE_SIZE);
    clockRig.root.rotation.y = Math.PI;
    this.clockPendulum = clockRig.pendulum;
    this.scene.add(clockRig.root);

    // Marble Hearth Fireplace in East Parlor with glowing embers
    const fireplace = createFireplaceModel(this.materials);
    fireplace.position.set(16.62 * TILE_SIZE, 0, 13.7 * TILE_SIZE);
    fireplace.rotation.y = -Math.PI / 2;
    this.scene.add(fireplace);

    // Atmospheric Victorian Cobwebs tucked in upper ceiling corners
    const cobwebSpots: [number, number, number, number, number][] = [
      [1.35 * TILE_SIZE, WALL_HEIGHT - 0.65, 11.25 * TILE_SIZE, Math.PI * 0.25, 1.25], // Guest Bedroom NW
      [5.75 * TILE_SIZE, WALL_HEIGHT - 0.6, 14.7 * TILE_SIZE, Math.PI * 0.75, 1.35], // Grand Foyer SW
      [12.25 * TILE_SIZE, WALL_HEIGHT - 0.6, 14.7 * TILE_SIZE, -Math.PI * 0.75, 1.35], // Grand Foyer SE
      [1.35 * TILE_SIZE, WALL_HEIGHT - 0.65, 1.35 * TILE_SIZE, Math.PI * 0.25, 1.25], // Master Study NW
      [6.25 * TILE_SIZE, WALL_HEIGHT - 0.6, 5.25 * TILE_SIZE, Math.PI * 0.25, 1.4], // Dining Hall NW
      [16.65 * TILE_SIZE, WALL_HEIGHT - 0.6, 11.25 * TILE_SIZE, -Math.PI * 0.25, 1.3], // East Parlor NE
    ];
    for (const [cx, cy, cz, rotY, sc] of cobwebSpots) {
      const web = createCobwebModel(this.materials, sc);
      web.position.set(cx, cy, cz);
      web.rotation.y = rotY;
      this.scene.add(web);
    }
  }

  private buildInteractiveWorld(): void {
    // 1. Front Escape Door (South wall of Grand Foyer)
    this.frontDoorRig = createFrontEscapeDoorModel(this.materials);
    this.frontDoorRig.root.position.set(FRONT_DOOR_POS.x, 0, FRONT_DOOR_POS.z);
    this.scene.add(this.frontDoorRig.root);

    // 2. Wall Fuse Box (North wall of Utility Hall)
    this.fuseBoxRig = createFuseBoxModel(this.materials);
    this.fuseBoxRig.root.position.set(FUSE_BOX_POS.x, 0, FUSE_BOX_POS.z);
    this.scene.add(this.fuseBoxRig.root);

    // 3. Wall Safe (North wall of Master Study)
    this.wallSafeRig = createWallSafeModel(this.materials);
    this.wallSafeRig.root.position.set(WALL_SAFE_POS.x, 0, WALL_SAFE_POS.z);
    this.scene.add(this.wallSafeRig.root);

    // 4. Sanctuary Candles
    for (const sc of SANCTUARY_CANDLES) {
      const candleStand = createSanctuaryCandleModel(this.materials);
      candleStand.position.set(sc.x, 0, sc.z);
      this.scene.add(candleStand);
    }

    // 5. All 6 Hiding Spots (Wardrobes & Four-Poster Beds)
    for (const spot of HIDING_SPOTS) {
      const model =
        spot.kind === 'wardrobe'
          ? createWardrobeModel(this.materials)
          : createBedModel(this.materials);
      model.position.set(spot.x, 0, spot.z);
      // Orient front outward into room
      model.rotation.y = spot.facingYaw + Math.PI;
      this.scene.add(model);
    }

    // 6. Side tables / pedestals under randomized item spawn points (skip dining table points)
    for (const sp of ITEM_SPAWN_POINTS) {
      if (sp.id === 'sp_dining_west' || sp.id === 'sp_dining_east') continue;
      const table = createSideTableModel(this.materials, sp.y);
      table.position.set(sp.x, 0, sp.z);
      this.scene.add(table);
    }

    // 7. The Matron (Single Adaptive Stalker)
    this.matronRig = createMatronModel(this.materials);
    this.scene.add(this.matronRig.root);

    // 8. Supernatural visual meshes (hidden until event triggers)
    this.apparitionMesh = createShadowApparitionModel(this.materials);
    this.apparitionMesh.visible = false;
    this.scene.add(this.apparitionMesh);

    this.wallRuneMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.95),
      this.materials.runeGlow
    );
    this.wallRuneMesh.visible = false;
    this.scene.add(this.wallRuneMesh);
  }

  private buildParticles(): void {
    // 1. Ambient floating manor dust motes (70 instanced particles)
    const dustCount = 70;
    const dustGeo = new THREE.OctahedronGeometry(0.022, 0);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xc9b99b,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
    this.dustMesh.frustumCulled = false;

    for (let i = 0; i < dustCount; i++) {
      this.dustCoords.push({
        x: (1.5 + Math.random() * (GRID_COLS - 3)) * TILE_SIZE,
        y: 0.4 + Math.random() * 2.9,
        z: (1.5 + Math.random() * (GRID_ROWS - 3)) * TILE_SIZE,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.scene.add(this.dustMesh);

    // 2. Pooled burst particles (sparks, stun arcs, supernatural ash)
    const burstCount = 48;
    const burstGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
    const burstMat = new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0.9,
    });
    this.burstMesh = new THREE.InstancedMesh(burstGeo, burstMat, burstCount);
    this.burstMesh.frustumCulled = false;
    for (let i = 0; i < burstCount; i++) {
      this.burstPool.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
      });
      _mat4.makeScale(0, 0, 0);
      this.burstMesh.setMatrixAt(i, _mat4);
    }
    this.burstMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.burstMesh);
  }

  private spawnBurst(x: number, y: number, z: number, count: number, colorHex: number): void {
    _color.setHex(colorHex);
    let spawned = 0;
    for (let i = 0; i < this.burstPool.length && spawned < count; i++) {
      const p = this.burstPool[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        const angle = Math.random() * Math.PI * 2;
        const spd = 1.2 + Math.random() * 2.8;
        p.vx = Math.cos(angle) * spd;
        p.vy = 1.1 + Math.random() * 2.2;
        p.vz = Math.sin(angle) * spd;
        p.life = 0;
        p.maxLife = 0.45 + Math.random() * 0.4;
        p.size = 0.7 + Math.random() * 0.8;
        this.burstMesh.setColorAt(i, _color);
        spawned++;
      }
    }
    if (this.burstMesh.instanceColor) {
      this.burstMesh.instanceColor.needsUpdate = true;
    }
  }

  private rebuildItemMeshes(): void {
    for (const mesh of this.itemMeshes.values()) {
      this.scene.remove(mesh);
    }
    this.itemMeshes.clear();

    for (const item of this.worldItems) {
      const mesh = createPickupItemModel(item.type, this.materials);
      mesh.position.set(item.x, item.y, item.z);
      mesh.visible = !item.collected && !item.lockedInSafe;
      this.scene.add(mesh);
      this.itemMeshes.set(item.id, mesh);
    }
  }

  private resetRunState(): void {
    const setup = createRandomizedRun(Date.now() ^ Math.floor(Math.random() * 1e6));
    this.worldItems = setup.worldItems;
    this.puzzles = setup.puzzles;
    this.enemy = setup.enemy;
    this.memory = setup.memory;
    this.inventory = createEmptyInventory();
    this.activeSlot = 0;

    this.playerX = PLAYER_SPAWN.x;
    this.playerZ = PLAYER_SPAWN.z;
    this.playerEyeY = 1.66;
    this.playerYaw = PLAYER_SPAWN.yaw;
    this.playerPitch = 0;
    this.crouching = false;
    this.hidingSpotId = null;
    this.flashlightOn = true;
    this.sanity = MAX_SANITY;
    this.sanityGhost = MAX_SANITY;
    this.noiseDisplay = 0;
    this.elapsedSeconds = 0;
    this.hitstopTimer = 0;
    this.hitFlashTimer = 0;
    this.trauma = 0;
    this.pendingDefeat = false;
    this.defeatDelayTimer = 0;
    this.safeModalOpen = false;
    this.outcome = 'none';
    this.runSummary = null;
    this.aiDirective = null;
    this.nextAiPollTime = 18;
    this.activeEvent = null;
    this.nextSupernaturalTime = 16;
    this.supernaturalFlash = 0;
    this.statusBanner = null;
    this.whisperSubtitle = null;
    this.apparitionMesh.visible = false;
    this.wallRuneMesh.visible = false;

    // Reset 3D puzzle visuals
    this.frontDoorRig.chainsGroup.visible = true;
    this.frontDoorRig.padlockGroup.visible = true;
    this.frontDoorRig.leftLeaf.rotation.y = 0;
    this.frontDoorRig.rightLeaf.rotation.y = 0;
    (this.frontDoorRig.powerLamp.material as THREE.MeshBasicMaterial).color.setHex(0xd93838);

    this.fuseBoxRig.installedFuseMesh.visible = false;
    (this.fuseBoxRig.statusLamp.material as THREE.MeshBasicMaterial).color.setHex(0xc93b3b);

    this.wallSafeRig.doorPivot.rotation.y = 0;

    this.matronRig.root.position.set(this.enemy.x, 0, this.enemy.z);
    this.matronRig.root.rotation.y = this.enemy.yaw;
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualSprinting = false;
    this.viewmodelRecoil = 0;

    this.rebuildItemMeshes();
    this.syncHeldItemViewmodel();
  }

  // ============================================================================
  // PUBLIC CONTROLS FOR REACT SHELL
  // ============================================================================

  public startNewGame(): void {
    this.audio.unlock();
    this.audio.setPaused(false);
    this.resetRunState();
    this.setPhase('playing');
    this.keysHeld.clear();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.showBanner('Unlock the Front Door: restore the Fuse, cut the Chains, and unlock the Padlock.', 5.5);
    this.emitHudSnapshot(true);
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.audio.setPaused(false);
    this.keysHeld.clear();
    this.setPhase('playing');
    this.emitHudSnapshot(true);
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.safeModalOpen = false;
    this.keysHeld.clear();
    this.audio.setPaused(true);
    document.exitPointerLock?.();
    this.setPhase('paused');
    this.emitHudSnapshot(true);
  }

  public returnToTitle(): void {
    this.safeModalOpen = false;
    this.keysHeld.clear();
    this.audio.setPaused(true);
    document.exitPointerLock?.();
    this.resetRunState();
    this.setPhase('title');
    this.emitHudSnapshot(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHudSnapshot(true);
  }

  public selectSlot(index: number): void {
    if (index < 0 || index > 2) return;
    this.activeSlot = index;
    this.syncHeldItemViewmodel();
    this.emitHudSnapshot(true);
  }

  public updateSettings(patch: Partial<GameSettings>): void {
    this.settings = {
      ...this.settings,
      ...patch,
      lookSensitivity: Math.max(0.5, Math.min(2.0, patch.lookSensitivity ?? this.settings.lookSensitivity)),
    };
    this.applyGraphicsQuality();
    this.emitHudSnapshot(true);
  }

  private applyGraphicsQuality(): void {
    const q = this.settings.graphicsQuality;
    if (!this.isSoftwareGl) {
      const targetPr =
        q === 'high'
          ? Math.min(window.devicePixelRatio, 2)
          : q === 'balanced'
          ? Math.min(window.devicePixelRatio, 1.5)
          : 1;
      this.renderer.setPixelRatio(targetPr);
      this.composer?.setPixelRatio(targetPr);
      const shadowsOn = q !== 'performance';
      this.renderer.shadowMap.enabled = shadowsOn;
      if (this.dirKeyLight) {
        this.dirKeyLight.castShadow = shadowsOn;
      }
      this.renderer.shadowMap.needsUpdate = true;
    }

    const showAtmosphere = q !== 'performance';
    for (const cone of this.volumetricCones) {
      cone.visible = showAtmosphere;
    }
    if (this.dustMesh) {
      this.dustMesh.visible = showAtmosphere;
    }
  }

  // Mobile / Touch Virtual Controls API
  public setVirtualMove(strafeX: number, forwardZ: number, sprinting: boolean): void {
    this.virtualMoveX = Math.max(-1, Math.min(1, strafeX));
    this.virtualMoveZ = Math.max(-1, Math.min(1, forwardZ));
    this.virtualSprinting = sprinting;
  }

  public applyTouchLook(dx: number, dy: number): void {
    if (this.phase !== 'playing' || this.safeModalOpen) return;
    this.audio.unlock();
    this.applyLookDelta(dx * 1.45, dy * 1.35);
  }

  public triggerInteract(): void {
    if (this.phase !== 'playing' || this.safeModalOpen) return;
    this.audio.unlock();
    this.handleInteract();
  }

  public triggerDrop(): void {
    if (this.phase !== 'playing' || this.safeModalOpen) return;
    this.audio.unlock();
    this.handleDropItem();
  }

  public triggerReload(): void {
    if (this.phase !== 'playing' || this.safeModalOpen) return;
    this.audio.unlock();
    this.handleReloadWeapon();
  }

  public triggerFire(): void {
    if (this.phase !== 'playing' || this.safeModalOpen) return;
    this.audio.unlock();
    this.handleFireWeapon();
  }

  public triggerToggleCrouch(): void {
    if (this.phase !== 'playing' || this.safeModalOpen || this.hidingSpotId) return;
    this.audio.unlock();
    this.crouching = !this.crouching;
    this.emitHudSnapshot(true);
  }

  public triggerToggleFlashlight(): void {
    if (this.phase !== 'playing' || this.safeModalOpen) return;
    this.audio.unlock();
    this.flashlightOn = !this.flashlightOn;
    this.audio.playSafeClick(false);
    this.emitHudSnapshot(true);
  }

  public closeSafeModal(): void {
    this.safeModalOpen = false;
    this.emitHudSnapshot(true);
  }

  public submitSafeCode(code: string): { ok: boolean; message: string } {
    this.audio.unlock();
    const res = attemptSafeUnlock(this.puzzles, code, this.worldItems);
    if (res.ok) {
      this.audio.playSafeClick(true);
      this.safeModalOpen = false;
      this.syncItemMeshVisibility();
      this.spawnBurst(WALL_SAFE_POS.x, 1.45, WALL_SAFE_POS.z + 0.3, 14, 0xe8bc5b);
      this.showBanner(res.message, 4.5);
    } else {
      this.audio.playSafeClick(false);
      // Loud metallic fail clack alerts the Matron!
      this.emitNoise(WALL_SAFE_POS.x, WALL_SAFE_POS.z, 16, 0.72, 'puzzle');
      this.showBanner(res.message, 3.0);
    }
    this.emitHudSnapshot(true);
    return res;
  }

  public playUiClick(): void {
    this.audio.unlock();
    this.audio.playSafeClick(false);
  }

  public requestPointerLock(): void {
    if (this.phase !== 'playing' || this.safeModalOpen) return;
    this.audio.unlock();
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Headless or sandboxed browsers may reject pointer lock; drag/arrow fallback remains active
    }
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    document.body.dataset.state = next;
  }

  private showBanner(msg: string, duration = 3.5): void {
    this.statusBanner = msg;
    this.statusBannerTimer = duration;
  }

  private showWhisper(msg: string, duration = 4.6): void {
    this.whisperSubtitle = msg;
    this.whisperTimer = duration;
  }

  // ============================================================================
  // INPUT & DOM EVENTS
  // ============================================================================

  private bindEvents(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      if (this.destroyed) return;
      const code = e.code;

      if (this.phase === 'title') {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          this.startNewGame();
        }
        return;
      }

      if (code === 'Escape' || code === 'KeyP') {
        if (this.safeModalOpen) {
          e.preventDefault();
          this.closeSafeModal();
          return;
        }
        if (this.phase === 'playing') {
          e.preventDefault();
          this.pauseGame();
          return;
        }
        if (this.phase === 'paused') {
          e.preventDefault();
          this.resumeGame();
          return;
        }
      }

      if (code === 'KeyM') {
        this.toggleMute();
        return;
      }

      if (this.phase !== 'playing' || this.safeModalOpen) return;

      const wasHeld = this.keysHeld.has(code);
      this.keysHeld.add(code);

      if (!wasHeld) {
        this.audio.unlock();
        if (code === 'KeyC') {
          if (!this.hidingSpotId) {
            this.crouching = !this.crouching;
            this.emitHudSnapshot(true);
          }
        } else if (code === 'KeyE') {
          this.handleInteract();
        } else if (code === 'KeyQ') {
          this.handleDropItem();
        } else if (code === 'KeyR') {
          this.handleReloadWeapon();
        } else if (code === 'KeyF') {
          this.handleFireWeapon();
        } else if (code === 'KeyT') {
          this.flashlightOn = !this.flashlightOn;
          this.audio.playSafeClick(false);
          this.emitHudSnapshot(true);
        } else if (code === 'Digit1') {
          this.selectSlot(0);
        } else if (code === 'Digit2') {
          this.selectSlot(1);
        } else if (code === 'Digit3') {
          this.selectSlot(2);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keysHeld.delete(e.code);
    };

    const onBlur = () => {
      this.keysHeld.clear();
      this.isDraggingLook = false;
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        this.keysHeld.clear();
        this.isDraggingLook = false;
      }
    };

    const onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      this.emitHudSnapshot(true);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (this.phase !== 'playing' || this.safeModalOpen) return;
      if (this.pointerLocked) {
        this.applyLookDelta(e.movementX, e.movementY);
      } else if (this.isDraggingLook) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.applyLookDelta(dx, dy);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (this.phase !== 'playing' || this.safeModalOpen) return;
      if (e.target !== this.renderer.domElement) return;
      this.audio.unlock();
      if (e.button === 0) {
        if (this.pointerLocked) {
          this.handleFireWeapon();
        } else {
          this.isDraggingLook = true;
          this.lastDragX = e.clientX;
          this.lastDragY = e.clientY;
          this.requestPointerLock();
        }
      }
    };

    const onMouseUp = () => {
      this.isDraggingLook = false;
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('mousemove', onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    this.renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.listeners.push(
      () => window.removeEventListener('keydown', onKeyDown),
      () => window.removeEventListener('keyup', onKeyUp),
      () => window.removeEventListener('blur', onBlur),
      () => document.removeEventListener('visibilitychange', onVisibilityChange),
      () => document.removeEventListener('pointerlockchange', onPointerLockChange),
      () => window.removeEventListener('mousemove', onMouseMove),
      () => this.renderer.domElement.removeEventListener('mousedown', onMouseDown),
      () => window.removeEventListener('mouseup', onMouseUp),
      () => this.renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
    );
  }

  private applyLookDelta(dx: number, dy: number): void {
    const sens = 0.0024 * this.settings.lookSensitivity;
    this.playerYaw -= dx * sens;
    this.playerPitch = Math.max(-1.15, Math.min(1.15, this.playerPitch - dy * sens));
  }

  private handleResize(): void {
    if (this.destroyed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(width, height);
    }
  }

  // ============================================================================
  // INTERACTIONS, STEALTH, PUZZLES & WEAPONS
  // ============================================================================

  private findActivePrompt(): { prompt: InteractionPrompt | null; action?: () => void } {
    if (this.phase !== 'playing' || this.safeModalOpen) return { prompt: null };

    if (this.hidingSpotId) {
      const spot = HIDING_SPOTS.find((h) => h.id === this.hidingSpotId);
      return {
        prompt: { key: 'E', label: `Leave ${spot?.label ?? 'Hiding Spot'}` },
        action: () => this.exitHidingSpot(),
      };
    }

    const held = this.inventory[this.activeSlot];

    // 1. Check nearby collectible world items (within 2.35m)
    let closestItem: WorldItem | null = null;
    let closestItemDist = 2.35;
    for (const item of this.worldItems) {
      if (item.collected || item.lockedInSafe) continue;
      const d = Math.hypot(item.x - this.playerX, item.z - this.playerZ);
      if (d < closestItemDist) {
        closestItemDist = d;
        closestItem = item;
      }
    }
    if (closestItem) {
      const meta = ITEM_CATALOG[closestItem.type];
      return {
        prompt: {
          key: 'E',
          label: `Take ${meta.name}`,
          sublabel: meta.role,
        },
        action: () => this.collectItem(closestItem!),
      };
    }

    // 2. Front Escape Door
    if (Math.hypot(FRONT_DOOR_POS.interactX - this.playerX, FRONT_DOOR_POS.interactZ - this.playerZ) < 2.65) {
      if (canEscapeFrontDoor(this.puzzles)) {
        return {
          prompt: { key: 'E', label: 'Open Front Door & Escape' },
          action: () => this.triggerVictory(),
        };
      }
      if (!this.puzzles.chainsCut && held?.type === 'bolt_cutters') {
        return {
          prompt: { key: 'E', label: 'Cut Iron Chains', sublabel: 'Makes loud noise!' },
          action: () => {
            this.puzzles.chainsCut = true;
            this.frontDoorRig.chainsGroup.visible = false;
            consumeActiveInventoryItem(this.inventory, this.activeSlot);
            this.audio.playPuzzleAction('chains');
            this.spawnBurst(FRONT_DOOR_POS.x, 1.5, FRONT_DOOR_POS.z - 0.35, 22, 0xffaa44);
            this.trauma = Math.min(1, this.trauma + 0.35);
            this.emitNoise(FRONT_DOOR_POS.x, FRONT_DOOR_POS.z, 25, 0.95, 'puzzle');
            this.showBanner('Chains snapped! The clang echoed through the manor.', 4.0);
          },
        };
      }
      if (!this.puzzles.padlockUnlocked && held?.type === 'padlock_key') {
        return {
          prompt: { key: 'E', label: 'Unlock Brass Padlock' },
          action: () => {
            this.puzzles.padlockUnlocked = true;
            this.frontDoorRig.padlockGroup.visible = false;
            consumeActiveInventoryItem(this.inventory, this.activeSlot);
            this.audio.playPuzzleAction('padlock');
            this.spawnBurst(FRONT_DOOR_POS.x, 1.5, FRONT_DOOR_POS.z - 0.35, 14, 0xe8bc5b);
            this.showBanner('Brass Padlock unlocked!', 3.2);
          },
        };
      }
      const missing: string[] = [];
      if (!this.puzzles.fuseInstalled) missing.push('Utility Fuse');
      if (!this.puzzles.chainsCut) missing.push('Bolt Cutters');
      if (!this.puzzles.padlockUnlocked) missing.push('Padlock Key');
      return {
        prompt: {
          key: 'E',
          label: 'Front Escape Door (Locked)',
          sublabel: `Needs: ${missing.join(' · ')}`,
        },
        action: () => {
          this.audio.playDoorCreak();
          this.showBanner(`Locked — still requires: ${missing.join(', ')}.`, 3.2);
        },
      };
    }

    // 3. Utility Hall Fuse Box
    if (Math.hypot(FUSE_BOX_POS.interactX - this.playerX, FUSE_BOX_POS.interactZ - this.playerZ) < 2.4) {
      if (this.puzzles.fuseInstalled) {
        return {
          prompt: { key: 'E', label: 'Fuse Box (Power Restored)' },
          action: () => this.showBanner('Power is already flowing to the Front Door.', 2.5),
        };
      }
      if (held?.type === 'master_fuse') {
        return {
          prompt: { key: 'E', label: 'Insert Master Fuse', sublabel: 'Sparks loudly!' },
          action: () => {
            this.puzzles.fuseInstalled = true;
            this.fuseBoxRig.installedFuseMesh.visible = true;
            (this.fuseBoxRig.statusLamp.material as THREE.MeshBasicMaterial).color.setHex(0x63d471);
            (this.frontDoorRig.powerLamp.material as THREE.MeshBasicMaterial).color.setHex(0x63d471);
            consumeActiveInventoryItem(this.inventory, this.activeSlot);
            this.audio.playPuzzleAction('fuse');
            this.spawnBurst(FUSE_BOX_POS.x, 1.5, FUSE_BOX_POS.z + 0.3, 24, 0xffd166);
            this.trauma = Math.min(1, this.trauma + 0.3);
            this.emitNoise(FUSE_BOX_POS.x, FUSE_BOX_POS.z, 24, 0.92, 'puzzle');
            this.showBanner('Power restored to the Front Door! The surge echoed down the hall.', 4.2);
          },
        };
      }
      return {
        prompt: { key: 'E', label: 'Wall Fuse Box', sublabel: 'Requires Master Fuse' },
        action: () => this.showBanner('The breaker socket is empty. Find the Master Fuse.', 3.0),
      };
    }

    // 4. Master Study Wall Safe
    if (Math.hypot(WALL_SAFE_POS.interactX - this.playerX, WALL_SAFE_POS.interactZ - this.playerZ) < 2.4) {
      if (!this.puzzles.safeUnlocked) {
        return {
          prompt: {
            key: 'E',
            label: 'Inspect Wall Safe',
            sublabel: this.puzzles.codeDiscovered
              ? `Cipher Code: ${this.puzzles.safeCode}`
              : 'Find the Cipher Note for the 3-digit code',
          },
          action: () => {
            this.safeModalOpen = true;
            this.keysHeld.clear();
            document.exitPointerLock?.();
            this.emitHudSnapshot(true);
          },
        };
      }
    }

    // 5. Hiding Spots (Wardrobes & Beds)
    for (const spot of HIDING_SPOTS) {
      const dist = Math.hypot(spot.exitX - this.playerX, spot.exitZ - this.playerZ);
      if (dist < 2.2) {
        return {
          prompt: {
            key: 'E',
            label: spot.kind === 'wardrobe' ? `Hide in ${spot.label}` : `Hide under ${spot.label}`,
            sublabel: 'Stay unseen while entering',
          },
          action: () => this.enterHidingSpot(spot.id),
        };
      }
    }

    return { prompt: null };
  }

  private handleInteract(): void {
    const found = this.findActivePrompt();
    if (found.action) {
      found.action();
      this.syncHeldItemViewmodel();
      this.emitHudSnapshot(true);
    }
  }

  private collectItem(item: WorldItem): void {
    const res = pickupWorldItem(this.inventory, this.activeSlot, item);
    if (!res.ok) {
      this.showBanner(res.reason ?? 'Inventory full (max 3 items). Press Q to drop.', 3.2);
      return;
    }
    this.activeSlot = res.slotIndex;
    this.syncItemMeshVisibility();
    this.syncHeldItemViewmodel();
    this.audio.playPickup();

    if (item.type === 'cipher_note') {
      this.puzzles.codeDiscovered = true;
      this.showBanner(`Cipher Note read: Study Safe code is ${this.puzzles.safeCode}.`, 5.5);
    } else {
      const meta = ITEM_CATALOG[item.type];
      this.showBanner(`Picked up ${meta.name}.`, 2.6);
    }
  }

  private handleDropItem(): void {
    if (this.hidingSpotId) {
      this.showBanner('Cannot drop items while hiding.', 2.0);
      return;
    }
    const dropX = this.playerX - Math.sin(this.playerYaw) * 0.65;
    const dropZ = this.playerZ - Math.cos(this.playerYaw) * 0.65;
    const resolved = resolveCircleCollision(dropX, dropZ, 0.28);
    const res = dropInventoryItem(this.inventory, this.activeSlot, this.worldItems, resolved.x, resolved.z);
    if (!res.ok || !res.droppedItem) {
      return;
    }
    this.syncItemMeshVisibility();
    this.syncHeldItemViewmodel();
    const heavy = res.noiseRadius >= 12;
    this.audio.playItemDrop(resolved.x, resolved.z, heavy);
    this.emitNoise(resolved.x, resolved.z, res.noiseRadius, heavy ? 0.88 : 0.35, 'drop');
    this.showBanner(
      heavy
        ? `Dropped ${ITEM_CATALOG[res.droppedItem.type].name} — the clatter echoed!`
        : `Dropped ${ITEM_CATALOG[res.droppedItem.type].name}.`,
      2.8
    );
    this.emitHudSnapshot(true);
  }

  private handleReloadWeapon(): void {
    const res = reloadWeaponFromInventory(this.inventory, this.activeSlot);
    if (res.ok) {
      this.audio.playSafeClick(true);
      if (res.weaponSlot !== undefined) {
        this.activeSlot = res.weaponSlot;
      }
      this.syncHeldItemViewmodel();
    }
    this.showBanner(res.message, 2.8);
    this.emitHudSnapshot(true);
  }

  private handleFireWeapon(): void {
    if (this.hidingSpotId) {
      this.showBanner('Cannot fire weapons while hiding.', 2.0);
      return;
    }
    const held = this.inventory[this.activeSlot];
    if (!held || !ITEM_CATALOG[held.type].isWeapon) return;

    const isCrossbow = held.type === 'tranq_crossbow';
    const res = fireStunWeapon(
      this.inventory,
      this.activeSlot,
      this.playerX,
      this.playerZ,
      this.playerYaw,
      this.enemy
    );

    if (!res.fired) {
      this.audio.playSafeClick(false);
      this.showBanner(res.message, 2.8);
      this.emitHudSnapshot(true);
      return;
    }

    this.viewmodelRecoil = 1.0;
    this.audio.playWeaponFire(isCrossbow, res.hitEnemy);
    this.emitNoise(this.playerX, this.playerZ, res.noiseRadius, isCrossbow ? 0.35 : 0.96, 'weapon');
    this.trauma = Math.min(1, this.trauma + (res.hitEnemy ? 0.52 : 0.22));

    if (res.hitEnemy) {
      this.memory.stunsLanded += 1;
      this.hitstopTimer = 0.055; // Crisp 55ms impact hitstop
      this.hitFlashTimer = 0.14;
      this.spawnBurst(this.enemy.x, 1.35, this.enemy.z, 26, isCrossbow ? 0x62d9e6 : 0xffd25a);
      this.triggerAdaptiveAiQuery();
    } else {
      const fx = this.playerX - Math.sin(this.playerYaw) * 2.0;
      const fz = this.playerZ - Math.cos(this.playerYaw) * 2.0;
      this.spawnBurst(fx, 1.45, fz, 10, isCrossbow ? 0x62d9e6 : 0xffd25a);
    }

    this.showBanner(res.message, 3.8);
    this.emitHudSnapshot(true);
  }

  private enterHidingSpot(spotId: string): void {
    const spot = HIDING_SPOTS.find((h) => h.id === spotId);
    if (!spot) return;
    this.hidingSpotId = spotId;
    this.crouching = false;
    this.playerYaw = spot.facingYaw;
    this.playerPitch = 0;
    this.audio.playDoorCreak();
    recordHideEntry(this.memory, spot.id, spot.kind);
    this.showBanner(
      spot.kind === 'wardrobe'
        ? `Hiding inside ${spot.label}. Hold still.`
        : `Hiding beneath ${spot.label}. Hold still.`,
      3.0
    );
    if (this.memory.totalHideEntries >= 2) {
      this.triggerAdaptiveAiQuery();
    }
  }

  private exitHidingSpot(): void {
    const spot = HIDING_SPOTS.find((h) => h.id === this.hidingSpotId);
    this.hidingSpotId = null;
    if (spot) {
      this.playerX = spot.exitX;
      this.playerZ = spot.exitZ;
    }
    this.audio.playDoorCreak();
  }

  private syncItemMeshVisibility(): void {
    for (const item of this.worldItems) {
      const mesh = this.itemMeshes.get(item.id);
      if (mesh) {
        mesh.visible = !item.collected && !item.lockedInSafe;
        mesh.position.set(item.x, item.y, item.z);
      }
    }
  }

  private syncHeldItemViewmodel(): void {
    const held = this.inventory[this.activeSlot];
    const nextType = held?.type ?? null;
    if (nextType === this.renderedHeldType) return;
    this.renderedHeldType = nextType;

    if (this.heldItemMesh) {
      this.heldItemAnchor.remove(this.heldItemMesh);
      this.heldItemMesh.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry?.dispose();
      });
      this.heldItemMesh = null;
    }

    if (!nextType) return;
    const model = createPickupItemModel(nextType, this.materials);
    // Remove floor pickup halo ring (index 0) so the held prop sits naturally in hand
    if (model.children.length > 1) {
      const halo = model.children[0];
      model.remove(halo);
      if (halo instanceof THREE.Mesh) halo.geometry?.dispose();
    }
    model.scale.setScalar(0.56);
    model.rotation.set(0.14, Math.PI * 0.56, -0.06);
    this.heldItemAnchor.add(model);
    this.heldItemMesh = model;
  }

  private emitNoise(
    x: number,
    z: number,
    radius: number,
    loudness: number,
    source: SoundCue['source']
  ): void {
    this.noiseDisplay = Math.max(this.noiseDisplay, loudness);
    recordNoisePattern(this.memory, loudness);
    const cue: SoundCue = {
      id: this.nextSoundCueId++,
      x,
      z,
      radius,
      loudness,
      source,
      timestamp: this.elapsedSeconds,
    };
    const profile = computeAdaptationProfile(this.memory);
    const heard = evaluateSoundCueForEnemy(this.enemy, cue, profile);
    if (heard && loudness >= 0.7) {
      this.audio.playTerrorSting(this.enemy.x, this.enemy.z, false);
    }
  }

  // ============================================================================
  // SUPERNATURAL EVENTS & LOW-LATENCY GEMINI ADAPTIVE DIRECTOR
  // ============================================================================

  private stepSupernaturalEvents(dt: number): void {
    this.supernaturalFlash = Math.max(0, this.supernaturalFlash - dt * 1.4);

    if (this.activeEvent) {
      this.activeEvent.remainingTime -= dt;

      // Check if player witnesses the supernatural manifestation
      if (!this.activeEvent.witnessed) {
        const dx = this.activeEvent.x - this.playerX;
        const dz = this.activeEvent.z - this.playerZ;
        const dist = Math.hypot(dx, dz);
        const fx = -Math.sin(this.playerYaw);
        const fz = -Math.cos(this.playerYaw);
        const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;

        const witnessed =
          this.activeEvent.kind === 'phantom_whisper' ||
          this.activeEvent.kind === 'light_surge' ||
          (dist < 16 && dot > 0.35 && hasLineOfSight(this.playerX, this.playerZ, this.activeEvent.x, this.activeEvent.z));

        if (witnessed) {
          this.activeEvent.witnessed = true;
          this.sanity = applySupernaturalSanityLoss(this.sanity, this.activeEvent.kind);
          this.supernaturalFlash = 0.85;
          this.trauma = Math.min(1, this.trauma + 0.34);
          this.audio.playTerrorSting(this.activeEvent.x, this.activeEvent.z, false);
          this.spawnBurst(this.activeEvent.x, 1.4, this.activeEvent.z, 18, 0x8e5ce6);
          this.showBanner(`${this.activeEvent.label} — Sanity shaken!`, 3.4);
        }
      }

      if (this.activeEvent.remainingTime <= 0) {
        this.activeEvent = null;
        this.apparitionMesh.visible = false;
        this.wallRuneMesh.visible = false;
      }
      return;
    }

    if (this.elapsedSeconds >= this.nextSupernaturalTime && !this.hidingSpotId) {
      this.nextSupernaturalTime = this.elapsedSeconds + 22 + Math.random() * 14;
      const kinds: SupernaturalEventKind[] = [
        'shadow_apparition',
        'wall_runes',
        'phantom_whisper',
        'light_surge',
      ];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];

      // Spawn ahead or to the side of the player in a walkable cell
      const fx = -Math.sin(this.playerYaw);
      const fz = -Math.cos(this.playerYaw);
      const ex = this.playerX + fx * 6.5;
      const ez = this.playerZ + fz * 6.5;
      const resolved = resolveCircleCollision(ex, ez, 0.5);

      let label = 'Shadow Apparition';
      if (kind === 'shadow_apparition') {
        this.apparitionMesh.position.set(resolved.x, 0, resolved.z);
        this.apparitionMesh.lookAt(this.playerX, 0, this.playerZ);
        this.apparitionMesh.visible = true;
        label = 'A shadow apparition flickered in the dark';
      } else if (kind === 'wall_runes') {
        this.wallRuneMesh.position.set(resolved.x, 1.85, resolved.z);
        this.wallRuneMesh.lookAt(this.playerX, 1.85, this.playerZ);
        this.wallRuneMesh.visible = true;
        label = 'Spectral writing bled across the air';
      } else if (kind === 'phantom_whisper') {
        const bx = this.playerX - fx * 3.0;
        const bz = this.playerZ - fz * 3.0;
        this.audio.playSpatialWhisper(bx, bz);
        label = 'Phantom whispers hissed right behind you';
      } else {
        label = 'The manor candles violently surged';
      }

      this.activeEvent = {
        id: this.nextEventId++,
        kind,
        x: resolved.x,
        z: resolved.z,
        remainingTime: 3.4,
        witnessed: false,
        label,
      };
    }
  }

  /**
   * Low-latency call to server-side gemini-3.1-flash-lite endpoint for adaptive hunter behavior & whispers.
   */
  private triggerAdaptiveAiQuery(): void {
    if (this.aiPollInFlight || this.phase !== 'playing') return;
    this.aiPollInFlight = true;
    const profile = computeAdaptationProfile(this.memory);

    fetch('/api/ai/hunter-adaptation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topRoom: profile.topRoom,
        favoriteHideType: profile.favoriteHideKind,
        hideCount: this.memory.totalHideEntries,
        noiseEvents: this.memory.noiseEventsCount,
        stunsEndured: this.memory.stunsLanded,
        locksSolved: countSolvedLocks(this.puzzles),
        sanity: Math.round(this.sanity),
      }),
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (this.destroyed || this.phase !== 'playing' || !data) return;
        if (typeof data.whisper === 'string' && data.whisper.length > 0) {
          this.aiDirective = {
            whisper: data.whisper,
            tacticalBias: data.tacticalBias,
            targetRoom: data.targetRoom,
            receivedAt: this.elapsedSeconds,
          };
          this.showWhisper(`“${data.whisper}”`, 5.0);
          this.audio.playSpatialWhisper(this.enemy.x, this.enemy.z);
          this.emitHudSnapshot(true);
        }
      })
      .catch(() => {
        // Core deterministic adaptive AI continues seamlessly if server endpoint is unavailable
      })
      .finally(() => {
        this.aiPollInFlight = false;
      });
  }

  private triggerVictory(): void {
    this.audio.playPuzzleAction('escape');
    this.outcome = 'escaped';
    const profile = computeAdaptationProfile(this.memory);
    this.runSummary = {
      outcome: 'escaped',
      elapsedSeconds: this.elapsedSeconds,
      locksSolved: 3,
      sanityRemaining: Math.round(this.sanity),
      stunsLanded: this.memory.stunsLanded,
      adaptationLevel: profile.level,
      hideEntries: this.memory.totalHideEntries,
    };
    this.frontDoorRig.leftLeaf.rotation.y = -Math.PI * 0.45;
    this.frontDoorRig.rightLeaf.rotation.y = Math.PI * 0.45;
    document.exitPointerLock?.();
    this.setPhase('gameover');
    this.emitHudSnapshot(true);
  }

  private triggerDefeat(): void {
    this.outcome = 'caught';
    const profile = computeAdaptationProfile(this.memory);
    this.runSummary = {
      outcome: 'caught',
      elapsedSeconds: this.elapsedSeconds,
      locksSolved: countSolvedLocks(this.puzzles),
      sanityRemaining: Math.round(this.sanity),
      stunsLanded: this.memory.stunsLanded,
      adaptationLevel: profile.level,
      hideEntries: this.memory.totalHideEntries,
    };
    document.exitPointerLock?.();
    this.setPhase('gameover');
    this.emitHudSnapshot(true);
  }

  // ============================================================================
  // MAIN SIMULATION & RENDER LOOP (60fps GPU / afterDraw Software WebGL)
  // ============================================================================

  private scheduleNextFrame(): void {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.destroyed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) {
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
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick(): void {
    if (this.destroyed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;

    // Sub-step physics at <= 0.05s per step so collisions never tunnel while software WebGL
    // (~4-8 fps via afterDraw) still runs at real 1:1 wall-clock speed.
    const totalStepDt = Math.min(rawDt, 0.25);
    const subSteps = Math.max(1, Math.ceil(totalStepDt / 0.05));
    const stepDt = totalStepDt / subSteps;

    this.updateAmbientVisuals(Math.min(rawDt, 0.1));

    if (this.phase === 'title') {
      this.updateTitleCameraTour(totalStepDt);
    } else if (this.phase === 'playing') {
      for (let i = 0; i < subSteps; i++) {
        if (this.phase !== 'playing') break;
        this.updateGameplay(stepDt);
      }
    } else if (this.phase === 'gameover' && this.outcome === 'escaped') {
      // Gently swing escape doors wider
      this.frontDoorRig.leftLeaf.rotation.y = THREE.MathUtils.damp(
        this.frontDoorRig.leftLeaf.rotation.y,
        -Math.PI * 0.52,
        4,
        totalStepDt
      );
      this.frontDoorRig.rightLeaf.rotation.y = THREE.MathUtils.damp(
        this.frontDoorRig.rightLeaf.rotation.y,
        Math.PI * 0.52,
        4,
        totalStepDt
      );
    }

    // Show first-person flashlight + held item viewmodel only during active first-person exploration
    this.viewmodelGroup.visible = this.phase === 'playing' && !this.hidingSpotId && !this.pendingDefeat;

    if (!this.isSoftwareGl && this.composer && this.settings.graphicsQuality === 'high') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot(false);
    }

    this.scheduleNextFrame();
  }

  private updateTitleCameraTour(dt: number): void {
    this.titleClock += dt;
    // Atmospheric live-world manor tour in Grand Foyer framing chandelier + chained Front Escape Door
    const t = this.titleClock * 0.22;
    const cx = 9.0 * TILE_SIZE + Math.sin(t) * 2.4;
    const cy = 1.82 + Math.sin(t * 1.3) * 0.08;
    const cz = 10.65 * TILE_SIZE + Math.cos(t * 0.7) * 0.75;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(
      FRONT_DOOR_POS.x + Math.sin(t * 0.5) * 0.9,
      1.72,
      FRONT_DOOR_POS.z - 0.3
    );

    // Subtle stalking silhouette of the Matron pacing in the north dining archway in background
    this.matronRig.root.position.set(
      9.0 * TILE_SIZE + Math.sin(this.titleClock * 0.45) * 3.8,
      0,
      9.2 * TILE_SIZE
    );
    this.matronRig.root.rotation.y = Math.cos(this.titleClock * 0.45) >= 0 ? Math.PI / 2 : -Math.PI / 2;
    animateMatron(this.matronRig, 'patrol', this.titleClock, 0.7);

    // Flashlight softly illuminates the chained door during title showcase
    this.flashlight.visible = true;
    this.flashlight.position.copy(this.camera.position);
    this.flashlightTarget.position.set(FRONT_DOOR_POS.x, 1.55, FRONT_DOOR_POS.z);
    this.flashlightTarget.updateMatrixWorld();
  }

  private updateGameplay(dt: number): void {
    // Hitstop pauses simulation physics briefly while shake & hit-flash keep running
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.trauma = Math.max(0, this.trauma - dt * 1.5);
      this.updateCameraRig(dt);
      return;
    }

    // Brief 0.45s dramatic defeat lunge beat before Game Over modal
    if (this.pendingDefeat) {
      this.defeatDelayTimer -= dt;
      this.trauma = Math.min(1, this.trauma + dt * 1.6);
      this.camera.position.set(this.playerX, this.playerEyeY, this.playerZ);
      this.camera.lookAt(this.enemy.x, 1.52, this.enemy.z);
      if (this.defeatDelayTimer <= 0) {
        this.pendingDefeat = false;
        this.triggerDefeat();
      }
      return;
    }

    this.elapsedSeconds += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
    this.noiseDisplay = Math.max(0, this.noiseDisplay - dt * 0.9);
    this.sanityGhost = THREE.MathUtils.damp(this.sanityGhost, this.sanity, 2.2, dt);

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) this.statusBanner = null;
    }
    if (this.whisperTimer > 0) {
      this.whisperTimer -= dt;
      if (this.whisperTimer <= 0) this.whisperSubtitle = null;
    }

    // 1. Player Movement & Turning
    let moveSpeed = 0;
    const stance = this.getCurrentStance();

    if (!this.safeModalOpen) {
      // Keyboard turn fallback (ArrowLeft / ArrowRight)
      const turnRate = 2.05;
      if (this.keysHeld.has('ArrowLeft')) this.playerYaw += turnRate * dt;
      if (this.keysHeld.has('ArrowRight')) this.playerYaw -= turnRate * dt;

      if (!this.hidingSpotId) {
        let forwardInput = this.virtualMoveZ;
        let strafeInput = this.virtualMoveX;
        if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) forwardInput += 1;
        if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) forwardInput -= 1;
        if (this.keysHeld.has('KeyA')) strafeInput -= 1;
        if (this.keysHeld.has('KeyD')) strafeInput += 1;

        const len = Math.hypot(forwardInput, strafeInput);
        if (len > 0.05) {
          const clampScale = len > 1 ? 1 / len : 1;
          forwardInput *= clampScale;
          strafeInput *= clampScale;

          const baseSpeed =
            stance === 'crouch' ? 2.05 : stance === 'sprint' ? 5.15 : 3.45;
          moveSpeed = baseSpeed * Math.min(1, len);

          const fx = -Math.sin(this.playerYaw);
          const fz = -Math.cos(this.playerYaw);
          const rx = Math.cos(this.playerYaw);
          const rz = -Math.sin(this.playerYaw);

          const nextX = this.playerX + (fx * forwardInput + rx * strafeInput) * baseSpeed * dt;
          const nextZ = this.playerZ + (fz * forwardInput + rz * strafeInput) * baseSpeed * dt;
          const resolved = resolveCircleCollision(nextX, nextZ, 0.42);
          const movedDist = Math.hypot(resolved.x - this.playerX, resolved.z - this.playerZ);

          this.playerX = resolved.x;
          this.playerZ = resolved.z;

          // Distance-synced head bob & footsteps (never skates!)
          this.walkBobPhase += movedDist * (stance === 'crouch' ? 2.3 : 2.8);
          this.footstepDistAccum += movedDist;
          const stepThreshold = stance === 'sprint' ? 1.55 : stance === 'crouch' ? 1.4 : 1.5;
          if (this.footstepDistAccum >= stepThreshold) {
            this.footstepDistAccum = 0;
            const loudness = stance === 'crouch' ? 0.14 : stance === 'sprint' ? 0.86 : 0.42;
            const radius = stance === 'crouch' ? 3.2 : stance === 'sprint' ? 18.5 : 9.5;
            this.audio.playPlayerFootstep(loudness);
            if (stance !== 'crouch') {
              this.emitNoise(
                this.playerX,
                this.playerZ,
                radius,
                loudness,
                stance === 'sprint' ? 'sprint' : 'footstep'
              );
            } else {
              this.noiseDisplay = Math.max(this.noiseDisplay, 0.12);
            }
          }
        }
      }
    }

    // 2. Record Player Pattern Memory (room dwell + periodic low-latency Gemini check)
    const currentRoom = getRoomAtWorld(this.playerX, this.playerZ);
    recordRoomDwell(this.memory, currentRoom.id, dt);
    if (this.elapsedSeconds >= this.nextAiPollTime) {
      this.nextAiPollTime = this.elapsedSeconds + 26;
      this.triggerAdaptiveAiQuery();
    }

    // 3. Step Single Adaptive AI Enemy (The Matron)
    const profile = computeAdaptationProfile(this.memory);
    const prevEx = this.enemy.x;
    const prevEz = this.enemy.z;
    const enemyStep = stepEnemySimulation(this.enemy, {
      dt,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerHidingSpotId: this.hidingSpotId,
      playerStance: stance,
      profile,
      puzzles: this.puzzles,
      directive: this.aiDirective,
      rng: Math.random,
    });

    const enemyMoved = Math.hypot(this.enemy.x - prevEx, this.enemy.z - prevEz);
    this.enemyFootstepAccum += enemyMoved;
    if (this.enemyFootstepAccum >= 1.35 && this.enemy.behavior !== 'stunned') {
      this.enemyFootstepAccum = 0;
      this.audio.playEnemyFootstep(this.enemy.x, this.enemy.z, this.enemy.behavior === 'chase');
    }

    if (enemyStep.startedChase) {
      this.audio.playTerrorSting(this.enemy.x, this.enemy.z, true);
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.showBanner('She spotted you — run or hide!', 2.8);
    }

    if (enemyStep.startedWindup) {
      this.audio.playTerrorSting(this.enemy.x, this.enemy.z, true);
      this.trauma = Math.min(1, this.trauma + 0.65);
    }

    if (enemyStep.checkedHidingSpotId && !enemyStep.startedWindup) {
      this.showBanner('She inspected a hiding spot nearby...', 2.8);
    }

    if (enemyStep.killedPlayer) {
      this.pendingDefeat = true;
      this.defeatDelayTimer = 0.48;
      this.hidingSpotId = null;
      this.audio.playTerrorSting(this.enemy.x, this.enemy.z, true);
      return;
    }

    // Sync Matron 3D Rig & Animations
    this.matronRig.root.position.set(this.enemy.x, 0, this.enemy.z);
    this.matronRig.root.rotation.y = this.enemy.yaw;
    animateMatron(this.matronRig, this.enemy.behavior, this.elapsedSeconds, enemyMoved / Math.max(0.001, dt * 3));

    // Safe door swing animation once unlocked
    if (this.puzzles.safeUnlocked) {
      this.wallSafeRig.doorPivot.rotation.y = THREE.MathUtils.damp(
        this.wallSafeRig.doorPivot.rotation.y,
        -Math.PI * 0.62,
        6,
        dt
      );
    }

    // 4. Sanity & Supernatural Events
    const distToEnemy = Math.hypot(this.enemy.x - this.playerX, this.enemy.z - this.playerZ);
    const fx = -Math.sin(this.playerYaw);
    const fz = -Math.cos(this.playerYaw);
    const dotToEnemy =
      distToEnemy > 0.01
        ? ((this.enemy.x - this.playerX) * fx + (this.enemy.z - this.playerZ) * fz) / distToEnemy
        : 0;
    const lookingAtEnemy =
      this.enemy.behavior !== 'stunned' &&
      distToEnemy < 14 &&
      dotToEnemy > 0.55 &&
      hasLineOfSight(this.playerX, this.playerZ, this.enemy.x, this.enemy.z);

    const inSanctuary = this.isInSanctuaryLight();
    this.sanity = stepSanityValue(this.sanity, dt, {
      lookingAtEnemy,
      enemyDistance: distToEnemy,
      inSanctuaryLight: inSanctuary,
      isHidingQuietly: this.hidingSpotId !== null && distToEnemy > 6,
    });

    // Low sanity causes audible trembling breaths that give away position!
    if (this.sanity < LOW_SANITY_THRESHOLD) {
      this.panicNoiseTimer += dt;
      if (this.panicNoiseTimer >= 6.5) {
        this.panicNoiseTimer = 0;
        this.emitNoise(this.playerX, this.playerZ, 11.5, 0.52, 'panic');
        this.audio.playSpatialWhisper(this.playerX, this.playerZ);
      }
    } else {
      this.panicNoiseTimer = 0;
    }

    this.stepSupernaturalEvents(dt);

    // 5. Update Camera, Flashlight & 3D Spatial Audio Listener
    this.updateCameraRig(dt, moveSpeed);
    this.audio.updateListener(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      fx,
      Math.sin(this.playerPitch),
      fz,
      this.enemy.x,
      this.enemy.z,
      this.enemy.behavior !== 'stunned',
      distToEnemy,
      this.sanity,
      dt
    );
  }

  private updateCameraRig(dt: number, moveSpeed = 0): void {
    let targetX = this.playerX;
    let targetZ = this.playerZ;
    let targetEyeY = this.crouching ? 1.04 : 1.66;

    if (this.hidingSpotId) {
      const spot = HIDING_SPOTS.find((h) => h.id === this.hidingSpotId);
      if (spot) {
        // Position camera cleanly peeking out through wardrobe slats or from under bed frame
        const outX = -Math.sin(spot.facingYaw) * 0.42;
        const outZ = -Math.cos(spot.facingYaw) * 0.42;
        targetX = spot.x + outX;
        targetZ = spot.z + outZ;
        targetEyeY = spot.kind === 'bed' ? 0.34 : 1.48;
      }
    }

    this.playerEyeY = THREE.MathUtils.damp(this.playerEyeY, targetEyeY, 10, dt);

    const bobAmp = moveSpeed > 0.1 && !this.hidingSpotId ? (this.crouching ? 0.025 : 0.055) : 0;
    const bobY = Math.sin(this.walkBobPhase * 2) * bobAmp;

    // Low sanity subtle disorientation roll + decaying trauma camera shake
    const sanitySway =
      this.sanity < 40
        ? Math.sin(this.elapsedSeconds * 2.1) * ((40 - this.sanity) / 40) * 0.035
        : 0;
    const shakeSq = this.trauma * this.trauma;
    const shakeX = (Math.random() - 0.5) * 0.12 * shakeSq;
    const shakeY = (Math.random() - 0.5) * 0.12 * shakeSq;

    this.camera.position.set(targetX + shakeX, this.playerEyeY + bobY + shakeY, targetZ);
    this.camera.rotation.set(
      this.playerPitch + shakeY * 0.5,
      this.playerYaw + shakeX * 0.4,
      sanitySway
    );

    // Subtle FOV kick on low sanity or sprint
    const targetFov =
      this.getCurrentStance() === 'sprint'
        ? 73
        : this.sanity < 30
        ? 71 + Math.sin(this.elapsedSeconds * 3) * 1.4
        : 68;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    // Flashlight tracks camera gaze
    this.flashlight.visible = this.flashlightOn && !this.hidingSpotId;
    if (this.flashlight.visible) {
      this.flashlight.position.copy(this.camera.position);
      this.camera.getWorldDirection(_v3A);
      _v3B.copy(this.camera.position).addScaledVector(_v3A, 8);
      this.flashlightTarget.position.copy(_v3B);
      this.flashlightTarget.updateMatrixWorld();
      // Flicker flashlight slightly during supernatural light surges
      const surge = this.activeEvent?.kind === 'light_surge' ? 0.4 + Math.random() * 0.7 : 1;
      this.flashlight.intensity = 9.5 * surge;
    }

    // Smooth first-person viewmodel walk sway, flashlight lower tilt, and weapon recoil recovery
    this.viewmodelRecoil = THREE.MathUtils.damp(this.viewmodelRecoil, 0, 12, dt);
    const swayX = Math.cos(this.walkBobPhase) * (moveSpeed > 0.1 ? 0.012 : 0.002);
    const swayY = Math.abs(Math.sin(this.walkBobPhase)) * (moveSpeed > 0.1 ? 0.014 : 0.002);
    this.flashlightVm.position.set(
      -0.27 + swayX * 0.8,
      (this.flashlightOn ? -0.25 : -0.32) - swayY * 0.7,
      -0.44
    );
    this.flashlightVm.rotation.x = THREE.MathUtils.damp(
      this.flashlightVm.rotation.x,
      this.flashlightOn ? 0.06 : -0.42,
      10,
      dt
    );
    this.heldItemAnchor.position.set(
      0.25 - swayX,
      -0.21 - swayY + this.viewmodelRecoil * 0.03,
      -0.45 + this.viewmodelRecoil * 0.075
    );
    this.heldItemAnchor.rotation.x = this.viewmodelRecoil * 0.28;
  }

  private updateAmbientVisuals(dt: number): void {
    const t = performance.now() * 0.001;

    // Grandfather clock brass pendulum swing
    if (this.clockPendulum) {
      this.clockPendulum.rotation.z = Math.sin(t * 2.65) * 0.21;
    }

    // Candlelight gentle organic flicker (intensifies during supernatural surge)
    const surgeActive = this.activeEvent?.kind === 'light_surge';
    for (const fl of this.flickeringLights) {
      const flicker = surgeActive
        ? 0.2 + Math.random() * 1.35
        : 0.92 + Math.sin(t * 7.2 + fl.phase) * 0.06 + Math.sin(t * 13.7 + fl.phase) * 0.03;
      fl.light.intensity = fl.baseIntensity * flicker;
    }

    // Matron stun hit-flash decay
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const emissiveHex = this.hitFlashTimer > 0 ? 0x99d6ff : 0x000000;
      this.materials.matronDress.emissive.setHex(emissiveHex);
      this.materials.matronSkin.emissive.setHex(emissiveHex);
    }

    // Gentle hover rotation on uncollected world pickups
    for (const item of this.worldItems) {
      if (item.collected || item.lockedInSafe) continue;
      const mesh = this.itemMeshes.get(item.id);
      if (mesh) {
        mesh.rotation.y += dt * 0.75;
      }
    }

    // Update drifting dust motes (zero GC)
    _quat.identity();
    _scale.set(1, 1, 1);
    for (let i = 0; i < this.dustCoords.length; i++) {
      const d = this.dustCoords[i];
      const dy = Math.sin(t * 0.5 + d.phase) * 0.25;
      const dx = Math.cos(t * 0.35 + d.phase) * 0.18;
      _v3A.set(d.x + dx, d.y + dy, d.z);
      _mat4.compose(_v3A, _quat, _scale);
      this.dustMesh.setMatrixAt(i, _mat4);
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;

    // Update pooled burst particles
    let burstDirty = false;
    for (let i = 0; i < this.burstPool.length; i++) {
      const p = this.burstPool[i];
      if (!p.active) continue;
      burstDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.burstMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 5.8 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const s = p.size * (1 - p.life / p.maxLife);
      _v3A.set(p.x, p.y, p.z);
      _scale.set(s, s, s);
      _mat4.compose(_v3A, _quat, _scale);
      this.burstMesh.setMatrixAt(i, _mat4);
    }
    if (burstDirty) {
      this.burstMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private getCurrentStance(): StanceMode {
    if (this.hidingSpotId) return 'hiding';
    if (this.crouching) return 'crouch';
    const virtualMoving = Math.hypot(this.virtualMoveX, this.virtualMoveZ) > 0.08;
    const moving =
      virtualMoving ||
      this.keysHeld.has('KeyW') ||
      this.keysHeld.has('KeyS') ||
      this.keysHeld.has('KeyA') ||
      this.keysHeld.has('KeyD') ||
      this.keysHeld.has('ArrowUp') ||
      this.keysHeld.has('ArrowDown');
    if (
      moving &&
      (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight') || this.virtualSprinting)
    ) {
      return 'sprint';
    }
    return 'walk';
  }

  private isInSanctuaryLight(): boolean {
    for (const sc of SANCTUARY_CANDLES) {
      if (Math.hypot(sc.x - this.playerX, sc.z - this.playerZ) < 2.9) {
        return true;
      }
    }
    return false;
  }

  private computeCanReload(): boolean {
    for (const slot of this.inventory) {
      if (!slot) continue;
      const meta = ITEM_CATALOG[slot.type];
      if (meta.isWeapon && slot.ammoLoaded === 0 && meta.ammoType) {
        if (this.inventory.some((s) => s?.type === meta.ammoType)) {
          return true;
        }
      }
    }
    return false;
  }

  private emitHudSnapshot(force: boolean): void {
    if (!force && this.phase === 'title') return;
    const room = getRoomAtWorld(this.playerX, this.playerZ);
    const profile = computeAdaptationProfile(this.memory);
    const spot = this.hidingSpotId
      ? HIDING_SPOTS.find((h) => h.id === this.hidingSpotId) ?? null
      : null;

    const held = this.inventory[this.activeSlot];
    const canFire = Boolean(held && ITEM_CATALOG[held.type].isWeapon && held.ammoLoaded > 0 && !this.hidingSpotId);
    const enemyDist = Math.hypot(this.enemy.x - this.playerX, this.enemy.z - this.playerZ);
    const enemyRadarHint =
      this.enemy.behavior === 'stunned' ||
      ((this.enemy.behavior === 'chase' || this.enemy.behavior === 'investigate') && enemyDist < 14.5)
        ? { x: this.enemy.x, z: this.enemy.z }
        : null;

    this.onHudUpdate({
      phase: this.phase,
      outcome: this.outcome,
      sanity: Math.round(this.sanity),
      sanityGhost: Math.round(this.sanityGhost),
      stance: this.getCurrentStance(),
      noiseLevel: this.noiseDisplay,
      flashlightOn: this.flashlightOn,
      roomName: room.name,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      inventory: this.inventory.map((slot) => (slot ? { ...slot } : null)),
      activeSlot: this.activeSlot,
      canReload: this.computeCanReload(),
      canFire,
      puzzles: { ...this.puzzles },
      prompt: this.findActivePrompt().prompt,
      statusBanner: this.statusBanner,
      whisperSubtitle: this.whisperSubtitle,
      enemyDistance: enemyDist,
      enemyState: this.enemy.behavior,
      enemyStunRemaining: Math.ceil(this.enemy.stunTimer),
      enemyRadarHint,
      adaptationLevel: profile.level,
      hidingSpotLabel: spot?.label ?? null,
      hidingSpotKind: spot?.kind ?? null,
      safeModalOpen: this.safeModalOpen,
      pointerLocked: this.pointerLocked,
      muted: this.audio.isMuted(),
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      inSanctuaryLight: this.isInSanctuaryLight(),
      supernaturalFlash: this.supernaturalFlash,
      settings: { ...this.settings },
      runSummary: this.runSummary ? { ...this.runSummary } : null,
    });
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    this.listeners.forEach((off) => off());
    this.audio.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
      }
    });
    for (const d of this.materials.disposables) {
      d.dispose();
    }
    this.composer?.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
