export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameOutcome = 'none' | 'escaped' | 'caught';

export type RoomId =
  | 'foyer'
  | 'parlor'
  | 'dining'
  | 'kitchen'
  | 'study'
  | 'bedroom'
  | 'cellar_hall';

export type ItemType =
  | 'master_fuse'
  | 'bolt_cutters'
  | 'cipher_note'
  | 'padlock_key'
  | 'tranq_crossbow'
  | 'tranq_dart'
  | 'shock_pistol'
  | 'arc_cell';

export type StanceMode = 'crouch' | 'walk' | 'sprint' | 'hiding';

export type HidingSpotKind = 'wardrobe' | 'bed';

export type EnemyBehaviorState =
  | 'patrol'
  | 'investigate'
  | 'chase'
  | 'check_hiding'
  | 'windup'
  | 'stunned';

export type AiTacticalBias =
  | 'check_hiding'
  | 'guard_exit'
  | 'stalk_hotspot'
  | 'ambush_corridor';

export type SupernaturalEventKind =
  | 'shadow_apparition'
  | 'phantom_whisper'
  | 'wall_runes'
  | 'light_surge';

export interface Vec2 {
  x: number;
  z: number;
}

export interface GridCoord {
  col: number;
  row: number;
}

export interface RoomZone {
  id: RoomId;
  name: string;
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  patrolPoint: GridCoord;
}

export interface HidingSpotDef {
  id: string;
  kind: HidingSpotKind;
  label: string;
  roomId: RoomId;
  /** World X/Z center of the hiding spot prop */
  x: number;
  z: number;
  /** Facing angle (radians) pointing outward from the hiding spot into the room */
  facingYaw: number;
  /** Safe walkable world point right outside the hiding spot */
  exitX: number;
  exitZ: number;
}

export interface ItemSpawnPoint {
  id: string;
  roomId: RoomId;
  x: number;
  y: number;
  z: number;
  surfaceLabel: string;
}

export interface WorldItem {
  id: string;
  type: ItemType;
  x: number;
  y: number;
  z: number;
  /** Only used for weapon items: 0 or 1 chambered round */
  ammoLoaded: number;
  collected: boolean;
  /** True if still locked inside the wall safe */
  lockedInSafe?: boolean;
}

export interface InventoryItem {
  id: string;
  type: ItemType;
  ammoLoaded: number;
}

export interface SoundCue {
  id: number;
  x: number;
  z: number;
  radius: number;
  loudness: number; // 0..1
  source: 'footstep' | 'sprint' | 'drop' | 'puzzle' | 'weapon' | 'panic';
  timestamp: number;
}

export interface PlayerPatternMemory {
  roomDwellSeconds: Record<RoomId, number>;
  hideSpotUses: Record<string, number>;
  hideKindUses: Record<HidingSpotKind, number>;
  noiseEventsCount: number;
  loudNoiseCount: number;
  stunsLanded: number;
  totalHideEntries: number;
}

export interface AdaptationProfile {
  level: number; // 0..5
  topRoom: RoomId;
  favoriteHideKind: HidingSpotKind | 'none';
  favoriteHideSpotId: string | null;
  hidingSuspicion: number; // 0..1
  speedMultiplier: number;
  hearingMultiplier: number;
}

export interface AiAdaptationDirective {
  whisper: string;
  tacticalBias: AiTacticalBias;
  targetRoom: RoomId;
  receivedAt: number;
}

export interface PuzzleState {
  safeCode: string; // 3 digits e.g. "472"
  codeDiscovered: boolean;
  safeUnlocked: boolean;
  fuseInstalled: boolean;
  chainsCut: boolean;
  padlockUnlocked: boolean;
}

export interface EnemyState {
  x: number;
  z: number;
  yaw: number;
  behavior: EnemyBehaviorState;
  targetX: number;
  targetZ: number;
  targetRoom: RoomId;
  targetHideSpotId: string | null;
  path: GridCoord[];
  stunTimer: number;
  windupTimer: number;
  searchTimer: number;
  checkHidingTimer: number;
  lastHeardTime: number;
  alertLevel: number; // 0..1
  sawPlayerHideSpotId: string | null;
}

export interface ActiveSupernaturalEvent {
  id: number;
  kind: SupernaturalEventKind;
  x: number;
  z: number;
  remainingTime: number;
  witnessed: boolean;
  label: string;
}

export interface ItemMetadata {
  type: ItemType;
  name: string;
  shortName: string;
  role: string;
  isWeapon: boolean;
  ammoType?: ItemType;
  stunDuration?: number;
  weaponRange?: number;
  weaponNoiseRadius?: number;
}

export interface InteractionPrompt {
  key: string;
  label: string;
  sublabel?: string;
}

export type GraphicsQuality = 'high' | 'balanced' | 'performance';

export type ControlMode = 'auto' | 'pc' | 'touch';

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  controlMode: ControlMode;
  lookSensitivity: number; // 0.5 .. 2.0
}

export interface HudSnapshot {
  phase: GamePhase;
  outcome: GameOutcome;
  sanity: number;
  sanityGhost: number;
  stance: StanceMode;
  noiseLevel: number; // 0..1
  flashlightOn: boolean;
  roomName: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  inventory: (InventoryItem | null)[];
  activeSlot: number;
  canReload: boolean;
  canFire: boolean;
  puzzles: PuzzleState;
  prompt: InteractionPrompt | null;
  statusBanner: string | null;
  whisperSubtitle: string | null;
  enemyDistance: number;
  enemyState: EnemyBehaviorState;
  enemyStunRemaining: number;
  enemyRadarHint: { x: number; z: number } | null;
  adaptationLevel: number;
  hidingSpotLabel: string | null;
  hidingSpotKind: HidingSpotKind | null;
  safeModalOpen: boolean;
  pointerLocked: boolean;
  muted: boolean;
  elapsedSeconds: number;
  inSanctuaryLight: boolean;
  supernaturalFlash: number; // 0..1
  settings: GameSettings;
  runSummary: RunSummary | null;
}

export interface RunSummary {
  outcome: GameOutcome;
  elapsedSeconds: number;
  locksSolved: number;
  sanityRemaining: number;
  stunsLanded: number;
  adaptationLevel: number;
  hideEntries: number;
}
