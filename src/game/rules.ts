import {
  ENEMY_SPAWN,
  FRONT_DOOR_POS,
  HIDING_SPOTS,
  ITEM_SPAWN_POINTS,
  ROOM_ZONES,
  TILE_SIZE,
  findGridPath,
  getRoomById,
  gridToWorld,
  hasLineOfSight,
  worldToGrid,
} from './mapData';
import type {
  AdaptationProfile,
  AiAdaptationDirective,
  EnemyState,
  HidingSpotKind,
  InventoryItem,
  ItemMetadata,
  ItemType,
  PlayerPatternMemory,
  PuzzleState,
  RoomId,
  SoundCue,
  SupernaturalEventKind,
  WorldItem,
} from './types';

export const MAX_INVENTORY_SLOTS = 3;
export const MAX_SANITY = 100;
export const LOW_SANITY_THRESHOLD = 35;
export const WINDUP_KILL_DURATION = 0.38;
export const ENEMY_KILL_REACH = 1.65;

export const ITEM_CATALOG: Record<ItemType, ItemMetadata> = {
  master_fuse: {
    type: 'master_fuse',
    name: 'Master Fuse',
    shortName: 'Fuse',
    role: 'Restore power at the Utility Hall Fuse Box',
    isWeapon: false,
  },
  bolt_cutters: {
    type: 'bolt_cutters',
    name: 'Bolt Cutters',
    shortName: 'Cutters',
    role: 'Snap the rusted chains on the Front Escape Door',
    isWeapon: false,
  },
  cipher_note: {
    type: 'cipher_note',
    name: 'Cipher Note',
    shortName: 'Cipher',
    role: 'Reveals the 3-digit combination to the Study Safe',
    isWeapon: false,
  },
  padlock_key: {
    type: 'padlock_key',
    name: 'Padlock Key',
    shortName: 'Key',
    role: 'Unlocks the brass padlock on the Front Escape Door',
    isWeapon: false,
  },
  tranq_crossbow: {
    type: 'tranq_crossbow',
    name: 'Tranq Crossbow',
    shortName: 'Crossbow',
    role: 'Silent ranged stun (18s) · Needs Tranq Dart',
    isWeapon: true,
    ammoType: 'tranq_dart',
    stunDuration: 18,
    weaponRange: 17,
    weaponNoiseRadius: 4.5,
  },
  tranq_dart: {
    type: 'tranq_dart',
    name: 'Tranq Dart',
    shortName: 'Dart',
    role: 'Rare ammunition · Press R to load Crossbow',
    isWeapon: false,
  },
  shock_pistol: {
    type: 'shock_pistol',
    name: 'Shock Pistol',
    shortName: 'Shocker',
    role: 'Close-range arc stun (14s) · Loud · Needs Arc Cell',
    isWeapon: true,
    ammoType: 'arc_cell',
    stunDuration: 14,
    weaponRange: 9.5,
    weaponNoiseRadius: 20,
  },
  arc_cell: {
    type: 'arc_cell',
    name: 'Arc Cell',
    shortName: 'Arc Cell',
    role: 'Rare ammunition · Press R to load Shock Pistol',
    isWeapon: false,
  },
};

/** Deterministic mulberry32 PRNG for reproducible tests or random live runs */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RandomizedRunSetup {
  worldItems: WorldItem[];
  puzzles: PuzzleState;
  enemy: EnemyState;
  memory: PlayerPatternMemory;
}

export function createEmptyPatternMemory(): PlayerPatternMemory {
  return {
    roomDwellSeconds: {
      foyer: 0,
      parlor: 0,
      dining: 0,
      kitchen: 0,
      study: 0,
      bedroom: 0,
      cellar_hall: 0,
    },
    hideSpotUses: {},
    hideKindUses: { wardrobe: 0, bed: 0 },
    noiseEventsCount: 0,
    loudNoiseCount: 0,
    stunsLanded: 0,
    totalHideEntries: 0,
  };
}

/**
 * Generates a randomized run with shuffled item placements across the manor,
 * a randomized 3-digit safe combination, and rare weapon ammunition.
 */
export function createRandomizedRun(seed: number = Date.now()): RandomizedRunSetup {
  const rng = createRng(seed);

  // Shuffle spawn points via Fisher-Yates
  const shuffledSpawns = [...ITEM_SPAWN_POINTS];
  for (let i = shuffledSpawns.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffledSpawns[i];
    shuffledSpawns[i] = shuffledSpawns[j];
    shuffledSpawns[j] = tmp;
  }

  const spawnList: ItemType[] = [
    'master_fuse',
    'bolt_cutters',
    'cipher_note',
    'tranq_crossbow',
    'tranq_dart',
    'tranq_dart',
    'shock_pistol',
    'arc_cell',
    'arc_cell',
  ];

  // Guarantee at least one randomized item lands in the Guest Bedroom opening wing
  const firstBatch = shuffledSpawns.slice(0, spawnList.length);
  if (!firstBatch.some((sp) => sp.roomId === 'bedroom')) {
    const bedroomIdx = shuffledSpawns.findIndex((sp) => sp.roomId === 'bedroom');
    if (bedroomIdx >= spawnList.length) {
      const swapSlot = Math.floor(rng() * spawnList.length);
      const tmp = shuffledSpawns[swapSlot];
      shuffledSpawns[swapSlot] = shuffledSpawns[bedroomIdx];
      shuffledSpawns[bedroomIdx] = tmp;
    }
  }

  const worldItems: WorldItem[] = spawnList.map((type, idx) => {
    const sp = shuffledSpawns[idx];
    return {
      id: `item_${type}_${idx}`,
      type,
      x: sp.x,
      y: sp.y,
      z: sp.z,
      ammoLoaded: 0, // Must find rare ammo and load before firing
      collected: false,
    };
  });

  // Padlock Key lives locked inside the Master Study Wall Safe until cracked
  worldItems.push({
    id: 'item_padlock_key_safe',
    type: 'padlock_key',
    x: 2.5 * TILE_SIZE,
    y: 1.38,
    z: 1.24 * TILE_SIZE,
    ammoLoaded: 0,
    collected: false,
    lockedInSafe: true,
  });

  // Randomized 3-digit safe code (digits 1-9 so it's readable & crisp)
  const d1 = 1 + Math.floor(rng() * 9);
  const d2 = 1 + Math.floor(rng() * 9);
  const d3 = 1 + Math.floor(rng() * 9);
  const safeCode = `${d1}${d2}${d3}`;

  const initialPatrol = gridToWorld(ROOM_ZONES[3].patrolPoint.col, ROOM_ZONES[3].patrolPoint.row);

  return {
    worldItems,
    puzzles: {
      safeCode,
      codeDiscovered: false,
      safeUnlocked: false,
      fuseInstalled: false,
      chainsCut: false,
      padlockUnlocked: false,
    },
    enemy: {
      x: ENEMY_SPAWN.x,
      z: ENEMY_SPAWN.z,
      yaw: ENEMY_SPAWN.yaw,
      behavior: 'patrol',
      targetX: initialPatrol.x,
      targetZ: initialPatrol.z,
      targetRoom: 'dining',
      targetHideSpotId: null,
      path: [],
      stunTimer: 0,
      windupTimer: 0,
      searchTimer: 0,
      checkHidingTimer: 0,
      lastHeardTime: -999,
      alertLevel: 0,
      sawPlayerHideSpotId: null,
    },
    memory: createEmptyPatternMemory(),
  };
}

// ============================================================================
// 3-SLOT INVENTORY MANAGEMENT
// ============================================================================

export function createEmptyInventory(): (InventoryItem | null)[] {
  return Array.from({ length: MAX_INVENTORY_SLOTS }, () => null);
}

export function countCarriedItems(inventory: (InventoryItem | null)[]): number {
  let count = 0;
  for (let i = 0; i < MAX_INVENTORY_SLOTS; i++) {
    if (inventory[i] !== null) count++;
  }
  return count;
}

export function pickupWorldItem(
  inventory: (InventoryItem | null)[],
  activeSlot: number,
  worldItem: WorldItem
): { ok: boolean; slotIndex: number; reason?: string } {
  if (worldItem.collected || worldItem.lockedInSafe) {
    return { ok: false, slotIndex: -1, reason: 'Item is not reachable.' };
  }

  // Prefer active slot if empty, otherwise first empty slot among 0..2
  let targetSlot = -1;
  if (activeSlot >= 0 && activeSlot < MAX_INVENTORY_SLOTS && inventory[activeSlot] === null) {
    targetSlot = activeSlot;
  } else {
    for (let i = 0; i < MAX_INVENTORY_SLOTS; i++) {
      if (inventory[i] === null) {
        targetSlot = i;
        break;
      }
    }
  }

  if (targetSlot === -1) {
    return {
      ok: false,
      slotIndex: -1,
      reason: 'Hands full (max 3 items). Press Q to drop an item.',
    };
  }

  inventory[targetSlot] = {
    id: worldItem.id,
    type: worldItem.type,
    ammoLoaded: worldItem.ammoLoaded,
  };
  worldItem.collected = true;
  return { ok: true, slotIndex: targetSlot };
}

export function dropInventoryItem(
  inventory: (InventoryItem | null)[],
  slotIndex: number,
  worldItems: WorldItem[],
  dropX: number,
  dropZ: number
): { ok: boolean; droppedItem?: WorldItem; noiseRadius: number } {
  if (slotIndex < 0 || slotIndex >= MAX_INVENTORY_SLOTS) {
    return { ok: false, noiseRadius: 0 };
  }
  const carried = inventory[slotIndex];
  if (!carried) {
    return { ok: false, noiseRadius: 0 };
  }

  const worldItem = worldItems.find((w) => w.id === carried.id);
  if (worldItem) {
    worldItem.collected = false;
    worldItem.x = dropX;
    worldItem.y = 0.14;
    worldItem.z = dropZ;
    worldItem.ammoLoaded = carried.ammoLoaded;
  }
  inventory[slotIndex] = null;

  // Heavy metal items make louder clatters than paper cipher notes
  const noiseRadius = carried.type === 'cipher_note' ? 6.0 : 18.5;
  return { ok: true, droppedItem: worldItem, noiseRadius };
}

export function consumeActiveInventoryItem(
  inventory: (InventoryItem | null)[],
  slotIndex: number
): InventoryItem | null {
  if (slotIndex < 0 || slotIndex >= MAX_INVENTORY_SLOTS) return null;
  const item = inventory[slotIndex];
  if (!item) return null;
  inventory[slotIndex] = null;
  return item;
}

/**
 * Loads matching rare ammo from another inventory slot into the currently held weapon
 * (or loads the weapon in another slot if the player holds ammo and presses R).
 */
export function reloadWeaponFromInventory(
  inventory: (InventoryItem | null)[],
  activeSlot: number
): { ok: boolean; message: string; weaponSlot?: number } {
  const held = inventory[activeSlot];
  if (!held) {
    return { ok: false, message: 'Select a weapon to reload.' };
  }

  const meta = ITEM_CATALOG[held.type];
  let weaponSlot = -1;
  let ammoSlot = -1;

  if (meta.isWeapon && meta.ammoType) {
    weaponSlot = activeSlot;
    ammoSlot = inventory.findIndex((item) => item !== null && item.type === meta.ammoType);
  } else if (held.type === 'tranq_dart' || held.type === 'arc_cell') {
    ammoSlot = activeSlot;
    const neededWeapon: ItemType = held.type === 'tranq_dart' ? 'tranq_crossbow' : 'shock_pistol';
    weaponSlot = inventory.findIndex((item) => item !== null && item.type === neededWeapon);
  } else {
    return { ok: false, message: `${meta.name} cannot be reloaded.` };
  }

  if (weaponSlot === -1) {
    return { ok: false, message: 'Carry the matching stun weapon to load this ammo.' };
  }
  const weapon = inventory[weaponSlot]!;
  if (weapon.ammoLoaded >= 1) {
    return { ok: false, message: `${ITEM_CATALOG[weapon.type].name} is already loaded.` };
  }
  if (ammoSlot === -1) {
    const neededAmmoName = ITEM_CATALOG[ITEM_CATALOG[weapon.type].ammoType!].name;
    return { ok: false, message: `No ${neededAmmoName} in inventory.` };
  }

  weapon.ammoLoaded = 1;
  inventory[ammoSlot] = null;
  return {
    ok: true,
    weaponSlot,
    message: `Loaded ${ITEM_CATALOG[weapon.type].name} (1/1).`,
  };
}

export function fireStunWeapon(
  inventory: (InventoryItem | null)[],
  activeSlot: number,
  playerX: number,
  playerZ: number,
  playerYaw: number,
  enemy: EnemyState
): {
  fired: boolean;
  hitEnemy: boolean;
  stunDuration: number;
  noiseRadius: number;
  message: string;
} {
  const held = inventory[activeSlot];
  if (!held || !ITEM_CATALOG[held.type].isWeapon) {
    return {
      fired: false,
      hitEnemy: false,
      stunDuration: 0,
      noiseRadius: 0,
      message: 'Equip a loaded stun weapon to fire.',
    };
  }
  const meta = ITEM_CATALOG[held.type];
  if (held.ammoLoaded <= 0) {
    const ammoName = ITEM_CATALOG[meta.ammoType!].name;
    return {
      fired: false,
      hitEnemy: false,
      stunDuration: 0,
      noiseRadius: 2.5,
      message: `Empty! Find ${ammoName} and press R to reload.`,
    };
  }

  // Consume chambered round
  held.ammoLoaded = 0;

  const dx = enemy.x - playerX;
  const dz = enemy.z - playerZ;
  const dist = Math.hypot(dx, dz);
  const range = meta.weaponRange ?? 12;

  // Player forward vector (matches Three.js YXZ yaw)
  const fx = -Math.sin(playerYaw);
  const fz = -Math.cos(playerYaw);
  const dot = dist > 0.001 ? (dx * fx + dz * fz) / dist : 1;

  const hitEnemy =
    dist <= range &&
    dot >= 0.78 &&
    hasLineOfSight(playerX, playerZ, enemy.x, enemy.z);

  const stunDuration = meta.stunDuration ?? 14;
  if (hitEnemy) {
    enemy.behavior = 'stunned';
    enemy.stunTimer = stunDuration;
    enemy.windupTimer = 0;
    enemy.path = [];
  }

  return {
    fired: true,
    hitEnemy,
    stunDuration: hitEnemy ? stunDuration : 0,
    noiseRadius: meta.weaponNoiseRadius ?? 10,
    message: hitEnemy
      ? `Direct hit! Granny is stunned for ${stunDuration}s.`
      : 'Shot missed — rare ammo wasted!',
  };
}

// ============================================================================
// ESCAPE PUZZLE LOGIC
// ============================================================================

export function countSolvedLocks(puzzles: PuzzleState): number {
  let count = 0;
  if (puzzles.fuseInstalled) count++;
  if (puzzles.chainsCut) count++;
  if (puzzles.padlockUnlocked) count++;
  return count;
}

export function canEscapeFrontDoor(puzzles: PuzzleState): boolean {
  return puzzles.fuseInstalled && puzzles.chainsCut && puzzles.padlockUnlocked;
}

export function attemptSafeUnlock(
  puzzles: PuzzleState,
  enteredCode: string,
  worldItems: WorldItem[]
): { ok: boolean; message: string } {
  if (puzzles.safeUnlocked) {
    return { ok: true, message: 'The safe is already open.' };
  }
  if (enteredCode.trim() === puzzles.safeCode) {
    puzzles.safeUnlocked = true;
    const keyItem = worldItems.find((w) => w.type === 'padlock_key');
    if (keyItem) {
      keyItem.lockedInSafe = false;
    }
    return { ok: true, message: 'Safe unlocked! The Padlock Key lies inside.' };
  }
  return { ok: false, message: 'Wrong combination — the lock clicks loudly.' };
}

// ============================================================================
// SANITY & SUPERNATURAL EVENTS
// ============================================================================

export const SUPERNATURAL_SANITY_COST: Record<SupernaturalEventKind, number> = {
  shadow_apparition: 18,
  phantom_whisper: 12,
  wall_runes: 15,
  light_surge: 14,
};

export function applySupernaturalSanityLoss(
  currentSanity: number,
  kind: SupernaturalEventKind
): number {
  const loss = SUPERNATURAL_SANITY_COST[kind];
  return Math.max(0, currentSanity - loss);
}

export function stepSanityValue(
  currentSanity: number,
  dt: number,
  opts: {
    lookingAtEnemy: boolean;
    enemyDistance: number;
    inSanctuaryLight: boolean;
    isHidingQuietly: boolean;
  }
): number {
  let next = currentSanity;
  if (opts.lookingAtEnemy && opts.enemyDistance < 14) {
    const closeness = 1 - Math.min(1, opts.enemyDistance / 14);
    next -= (3.5 + closeness * 6.5) * dt;
  } else if (opts.inSanctuaryLight) {
    // Sanctuary candles slowly calm nerves up to 78%
    if (next < 78) {
      next = Math.min(78, next + 4.2 * dt);
    }
  } else if (opts.isHidingQuietly && next < 50) {
    next = Math.min(50, next + 1.4 * dt);
  }
  return Math.max(0, Math.min(MAX_SANITY, next));
}

// ============================================================================
// ADAPTIVE LEARNING AI (SINGLE STALKER: THE MATRON)
// ============================================================================

export function recordRoomDwell(memory: PlayerPatternMemory, roomId: RoomId, dt: number): void {
  memory.roomDwellSeconds[roomId] = (memory.roomDwellSeconds[roomId] ?? 0) + dt;
}

export function recordHideEntry(
  memory: PlayerPatternMemory,
  spotId: string,
  kind: HidingSpotKind
): void {
  memory.totalHideEntries += 1;
  memory.hideSpotUses[spotId] = (memory.hideSpotUses[spotId] ?? 0) + 1;
  memory.hideKindUses[kind] = (memory.hideKindUses[kind] ?? 0) + 1;
}

export function recordNoisePattern(memory: PlayerPatternMemory, loudness: number): void {
  memory.noiseEventsCount += 1;
  if (loudness >= 0.65) {
    memory.loudNoiseCount += 1;
  }
}

export function computeAdaptationProfile(memory: PlayerPatternMemory): AdaptationProfile {
  let topRoom: RoomId = 'foyer';
  let maxDwell = -1;
  (Object.keys(memory.roomDwellSeconds) as RoomId[]).forEach((roomId) => {
    const dwell = memory.roomDwellSeconds[roomId] ?? 0;
    if (dwell > maxDwell) {
      maxDwell = dwell;
      topRoom = roomId;
    }
  });

  let favoriteHideKind: HidingSpotKind | 'none' = 'none';
  if (memory.hideKindUses.wardrobe > 0 || memory.hideKindUses.bed > 0) {
    favoriteHideKind =
      memory.hideKindUses.wardrobe >= memory.hideKindUses.bed ? 'wardrobe' : 'bed';
  }

  let favoriteHideSpotId: string | null = null;
  let maxSpotUses = 0;
  for (const [spotId, count] of Object.entries(memory.hideSpotUses)) {
    if (count > maxSpotUses) {
      maxSpotUses = count;
      favoriteHideSpotId = spotId;
    }
  }

  // Adaptation score scales smoothly from 0..5 based on observed player habits
  const rawScore =
    memory.totalHideEntries * 0.75 +
    memory.loudNoiseCount * 0.45 +
    memory.stunsLanded * 1.15 +
    Math.min(2, maxDwell / 35);
  const level = Math.min(5, Math.floor(rawScore));

  // Hiding suspicion grows sharply once the player hides 2+ times
  const hidingSuspicion = Math.min(1, memory.totalHideEntries * 0.24);
  const speedMultiplier = 1 + level * 0.055;
  const hearingMultiplier = 1 + level * 0.07;

  return {
    level,
    topRoom,
    favoriteHideKind,
    favoriteHideSpotId,
    hidingSuspicion,
    speedMultiplier,
    hearingMultiplier,
  };
}

/** Checks whether the Matron hears a sound cue given her adaptive hearing multiplier */
export function evaluateSoundCueForEnemy(
  enemy: EnemyState,
  cue: SoundCue,
  profile: AdaptationProfile
): boolean {
  if (enemy.behavior === 'stunned' || enemy.behavior === 'windup') {
    return false;
  }
  const dist = Math.hypot(enemy.x - cue.x, enemy.z - cue.z);
  const effectiveRadius = cue.radius * profile.hearingMultiplier;
  if (dist > effectiveRadius) {
    return false;
  }

  // If already actively chasing player in sight, keep chasing unless cue is closer
  if (enemy.behavior === 'chase' && dist > 5) {
    return false;
  }

  const startCell = worldToGrid(enemy.x, enemy.z);
  const goalCell = worldToGrid(cue.x, cue.z);
  const path = findGridPath(startCell, goalCell);

  enemy.behavior = 'investigate';
  enemy.targetX = cue.x;
  enemy.targetZ = cue.z;
  enemy.path = path;
  enemy.lastHeardTime = cue.timestamp;
  enemy.searchTimer = 4.5;
  enemy.alertLevel = Math.min(1, Math.max(enemy.alertLevel, 0.55 + cue.loudness * 0.35));
  return true;
}

/**
 * Selects the Matron's next patrol target using learned player patterns AND
 * optional low-latency Gemini 3.1 Flash-Lite tactical directives.
 */
export function selectAdaptivePatrolTarget(
  enemy: EnemyState,
  profile: AdaptationProfile,
  puzzles: PuzzleState,
  directive: AiAdaptationDirective | null,
  rng: () => number
): { targetX: number; targetZ: number; targetRoom: RoomId; checkSpotId: string | null } {
  // 1. If Gemini directive or high hiding suspicion says check_hiding, inspect a favored hiding spot
  const wantsHideCheck =
    (directive?.tacticalBias === 'check_hiding' && profile.favoriteHideSpotId !== null && rng() < 0.58) ||
    (profile.hidingSuspicion >= 0.48 && profile.favoriteHideSpotId !== null && rng() < profile.hidingSuspicion * 0.55);

  if (wantsHideCheck && profile.favoriteHideSpotId) {
    const spot = HIDING_SPOTS.find((h) => h.id === profile.favoriteHideSpotId);
    if (spot) {
      return {
        targetX: spot.exitX,
        targetZ: spot.exitZ,
        targetRoom: spot.roomId,
        checkSpotId: spot.id,
      };
    }
  }

  // 2. If 2+ front door locks are solved or directive is guard_exit, patrol near the Grand Foyer
  if (
    (countSolvedLocks(puzzles) >= 2 && rng() < 0.45) ||
    (directive?.tacticalBias === 'guard_exit' && rng() < 0.55)
  ) {
    return {
      targetX: FRONT_DOOR_POS.interactX,
      targetZ: FRONT_DOOR_POS.interactZ - 2.0,
      targetRoom: 'foyer',
      checkSpotId: null,
    };
  }

  // 3. Weighted room choice favoring Gemini targetRoom and player's most visited hotspot
  const weights: { roomId: RoomId; weight: number }[] = ROOM_ZONES.map((r) => {
    let weight = 1.0;
    if (r.id === profile.topRoom) weight += 1.4 + profile.level * 0.35;
    if (directive && r.id === directive.targetRoom) weight += 1.8;
    if (r.id === enemy.targetRoom) weight *= 0.35; // avoid repeating identical patrol point back-to-back
    return { roomId: r.id, weight };
  });

  const totalWeight = weights.reduce((acc, w) => acc + w.weight, 0);
  let pick = rng() * totalWeight;
  let chosenRoom: RoomId = weights[0].roomId;
  for (const w of weights) {
    pick -= w.weight;
    if (pick <= 0) {
      chosenRoom = w.roomId;
      break;
    }
  }

  const room = getRoomById(chosenRoom);
  const wp = gridToWorld(room.patrolPoint.col, room.patrolPoint.row);
  return {
    targetX: wp.x,
    targetZ: wp.z,
    targetRoom: chosenRoom,
    checkSpotId: null,
  };
}

export interface EnemyStepInput {
  dt: number;
  playerX: number;
  playerZ: number;
  playerHidingSpotId: string | null;
  playerStance: 'crouch' | 'walk' | 'sprint' | 'hiding';
  profile: AdaptationProfile;
  puzzles: PuzzleState;
  directive: AiAdaptationDirective | null;
  rng: () => number;
}

export interface EnemyStepResult {
  killedPlayer: boolean;
  startedChase: boolean;
  startedWindup: boolean;
  checkedHidingSpotId: string | null;
}

/**
 * Pure simulation step for the Matron's movement, line-of-sight detection,
 * adaptive hiding-spot inspection, stun timer, and 1-shot kill windup telegraph.
 */
export function stepEnemySimulation(enemy: EnemyState, input: EnemyStepInput): EnemyStepResult {
  const { dt, playerX, playerZ, playerHidingSpotId, profile, puzzles, directive, rng } = input;
  const result: EnemyStepResult = {
    killedPlayer: false,
    startedChase: false,
    startedWindup: false,
    checkedHidingSpotId: null,
  };

  // 1. Stunned state (weapon hit)
  if (enemy.behavior === 'stunned') {
    enemy.stunTimer = Math.max(0, enemy.stunTimer - dt);
    enemy.alertLevel = Math.max(0, enemy.alertLevel - dt * 0.25);
    if (enemy.stunTimer <= 0) {
      enemy.behavior = 'patrol';
      enemy.path = [];
    }
    return result;
  }

  // 2. Windup 1-shot kill telegraph (gives 0.38s visible/audible dread beat before lethal strike)
  if (enemy.behavior === 'windup') {
    enemy.windupTimer -= dt;
    enemy.yaw = Math.atan2(playerX - enemy.x, playerZ - enemy.z);
    if (enemy.windupTimer <= 0) {
      result.killedPlayer = true;
    }
    return result;
  }

  const distToPlayer = Math.hypot(playerX - enemy.x, playerZ - enemy.z);
  const sightRange = input.playerStance === 'crouch' ? 11.5 : 15.5;
  const inFrontCone = (() => {
    if (distToPlayer < 2.2) return true; // peripheral sense at very close range
    const toPx = (playerX - enemy.x) / distToPlayer;
    const toPz = (playerZ - enemy.z) / distToPlayer;
    const ex = Math.sin(enemy.yaw);
    const ez = Math.cos(enemy.yaw);
    return toPx * ex + toPz * ez > 0.28;
  })();

  const canSeePlayer =
    playerHidingSpotId === null &&
    distToPlayer <= sightRange &&
    inFrontCone &&
    hasLineOfSight(enemy.x, enemy.z, playerX, playerZ);

  // If the Matron was chasing and sees the player slip into a hiding spot nearby, she remembers!
  if (
    playerHidingSpotId !== null &&
    (enemy.behavior === 'chase' || enemy.alertLevel > 0.72) &&
    distToPlayer < 10.5 &&
    hasLineOfSight(enemy.x, enemy.z, playerX, playerZ)
  ) {
    enemy.sawPlayerHideSpotId = playerHidingSpotId;
  } else if (playerHidingSpotId === null) {
    enemy.sawPlayerHideSpotId = null;
  }

  // Transition into Chase if player spotted
  if (canSeePlayer) {
    if (enemy.behavior !== 'chase') {
      result.startedChase = true;
    }
    enemy.behavior = 'chase';
    enemy.targetX = playerX;
    enemy.targetZ = playerZ;
    enemy.alertLevel = 1.0;
    enemy.searchTimer = 4.0;
    enemy.path = findGridPath(worldToGrid(enemy.x, enemy.z), worldToGrid(playerX, playerZ));
  } else if (enemy.sawPlayerHideSpotId && playerHidingSpotId === enemy.sawPlayerHideSpotId) {
    // She saw you enter that hiding spot — walk straight to pull you out!
    const spot = HIDING_SPOTS.find((h) => h.id === enemy.sawPlayerHideSpotId);
    if (spot) {
      enemy.behavior = 'check_hiding';
      enemy.targetHideSpotId = spot.id;
      enemy.targetX = spot.exitX;
      enemy.targetZ = spot.exitZ;
      if (enemy.path.length === 0) {
        enemy.path = findGridPath(worldToGrid(enemy.x, enemy.z), worldToGrid(spot.exitX, spot.exitZ));
      }
    }
  }

  // Trigger 1-shot windup if within lethal strike distance of an exposed player
  if (playerHidingSpotId === null && distToPlayer <= ENEMY_KILL_REACH && hasLineOfSight(enemy.x, enemy.z, playerX, playerZ)) {
    enemy.behavior = 'windup';
    enemy.windupTimer = WINDUP_KILL_DURATION;
    result.startedWindup = true;
    return result;
  }

  // Choose movement speed by behavior + adaptive difficulty
  const baseSpeed =
    enemy.behavior === 'chase'
      ? 3.75
      : enemy.behavior === 'investigate'
      ? 2.85
      : enemy.behavior === 'check_hiding'
      ? 2.65
      : 2.05;
  const moveSpeed = baseSpeed * profile.speedMultiplier;

  // Follow path or move toward target
  let moveToX = enemy.targetX;
  let moveToZ = enemy.targetZ;
  if (enemy.path.length > 0) {
    const nextCell = enemy.path[0];
    const wp = gridToWorld(nextCell.col, nextCell.row);
    moveToX = wp.x;
    moveToZ = wp.z;
    if (Math.hypot(wp.x - enemy.x, wp.z - enemy.z) < 0.42) {
      enemy.path.shift();
    }
  }

  const dx = moveToX - enemy.x;
  const dz = moveToZ - enemy.z;
  const distToTarget = Math.hypot(dx, dz);

  if (distToTarget > 0.25) {
    const step = Math.min(distToTarget, moveSpeed * dt);
    enemy.x += (dx / distToTarget) * step;
    enemy.z += (dz / distToTarget) * step;
    const desiredYaw = Math.atan2(dx, dz);
    // Shortest angle turn
    let deltaYaw = desiredYaw - enemy.yaw;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    enemy.yaw += deltaYaw * Math.min(1, dt * 8);
  } else {
    // Reached destination
    if (enemy.behavior === 'check_hiding' && enemy.targetHideSpotId) {
      enemy.checkHidingTimer += dt;
      if (enemy.checkHidingTimer >= 0.75) {
        result.checkedHidingSpotId = enemy.targetHideSpotId;
        if (playerHidingSpotId === enemy.targetHideSpotId) {
          // Caught hiding inside the spot she inspected!
          enemy.behavior = 'windup';
          enemy.windupTimer = WINDUP_KILL_DURATION;
          result.startedWindup = true;
          return result;
        }
        // Empty hiding spot — resume adaptive patrol
        enemy.checkHidingTimer = 0;
        enemy.targetHideSpotId = null;
        enemy.behavior = 'patrol';
      }
    } else if (enemy.behavior === 'chase' || enemy.behavior === 'investigate') {
      enemy.searchTimer -= dt;
      enemy.yaw += Math.sin(enemy.searchTimer * 2.4) * dt * 1.4;
      enemy.alertLevel = Math.max(0.15, enemy.alertLevel - dt * 0.22);
      if (enemy.searchTimer <= 0) {
        enemy.behavior = 'patrol';
        enemy.path = [];
      }
    } else {
      // Pick next adaptive patrol target
      enemy.alertLevel = Math.max(0, enemy.alertLevel - dt * 0.2);
      const next = selectAdaptivePatrolTarget(enemy, profile, puzzles, directive, rng);
      enemy.targetX = next.targetX;
      enemy.targetZ = next.targetZ;
      enemy.targetRoom = next.targetRoom;
      enemy.targetHideSpotId = next.checkSpotId;
      enemy.behavior = next.checkSpotId ? 'check_hiding' : 'patrol';
      enemy.checkHidingTimer = 0;
      enemy.path = findGridPath(worldToGrid(enemy.x, enemy.z), worldToGrid(next.targetX, next.targetZ));
    }
  }

  return result;
}
