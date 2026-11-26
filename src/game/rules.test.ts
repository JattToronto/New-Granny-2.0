import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENEMY_SPAWN,
  FRONT_DOOR_POS,
  FUSE_BOX_POS,
  HIDING_SPOTS,
  ITEM_SPAWN_POINTS,
  PLAYER_SPAWN,
  ROOM_ZONES,
  WALL_SAFE_POS,
  findGridPath,
  isWalkableCell,
  worldToGrid,
} from './mapData';
import {
  MAX_INVENTORY_SLOTS,
  WINDUP_KILL_DURATION,
  applySupernaturalSanityLoss,
  attemptSafeUnlock,
  canEscapeFrontDoor,
  computeAdaptationProfile,
  countCarriedItems,
  createEmptyInventory,
  createRandomizedRun,
  createRng,
  dropInventoryItem,
  evaluateSoundCueForEnemy,
  fireStunWeapon,
  pickupWorldItem,
  recordHideEntry,
  recordNoisePattern,
  recordRoomDwell,
  reloadWeaponFromInventory,
  selectAdaptivePatrolTarget,
  stepEnemySimulation,
} from './rules';

test('Blackwood Manor map connectivity: spawn reaches all rooms, hiding spots, spawns, and puzzle fixtures', () => {
  const start = worldToGrid(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
  assert.equal(isWalkableCell(start.col, start.row), true, 'Player spawn must be walkable');

  const targets = [
    { label: 'Enemy Spawn', pos: ENEMY_SPAWN },
    { label: 'Front Door', pos: { x: FRONT_DOOR_POS.interactX, z: FRONT_DOOR_POS.interactZ } },
    { label: 'Fuse Box', pos: { x: FUSE_BOX_POS.interactX, z: FUSE_BOX_POS.interactZ } },
    { label: 'Wall Safe', pos: { x: WALL_SAFE_POS.interactX, z: WALL_SAFE_POS.interactZ } },
    ...HIDING_SPOTS.map((h) => ({ label: `Hide:${h.id}`, pos: { x: h.exitX, z: h.exitZ } })),
    ...ITEM_SPAWN_POINTS.map((s) => ({ label: `Spawn:${s.id}`, pos: { x: s.x, z: s.z } })),
    ...ROOM_ZONES.map((r) => ({
      label: `Room:${r.id}`,
      pos: { x: (r.patrolPoint.col + 0.5) * 2.6, z: (r.patrolPoint.row + 0.5) * 2.6 },
    })),
  ];

  for (const t of targets) {
    const goal = worldToGrid(t.pos.x, t.pos.z);
    const path = findGridPath(start, goal);
    assert.ok(path.length > 0, `Expected open A* path from spawn to ${t.label}`);
  }
});

test('Randomized run distributes items across distinct locations and generates a 3-digit safe code', () => {
  const runA = createRandomizedRun(101);
  const runB = createRandomizedRun(202);

  assert.match(runA.puzzles.safeCode, /^[1-9]{3}$/);
  assert.match(runB.puzzles.safeCode, /^[1-9]{3}$/);

  const unlockedSpawnsA = runA.worldItems.filter((w) => !w.lockedInSafe);
  const coordSet = new Set(unlockedSpawnsA.map((w) => `${w.x.toFixed(2)},${w.z.toFixed(2)}`));
  assert.equal(coordSet.size, unlockedSpawnsA.length, 'All spawned items must occupy unique spots');

  // Verify randomization actually varies placements between seeds
  const sigA = unlockedSpawnsA.map((w) => `${w.type}@${w.x.toFixed(1)},${w.z.toFixed(1)}`).join('|');
  const sigB = runB.worldItems
    .filter((w) => !w.lockedInSafe)
    .map((w) => `${w.type}@${w.x.toFixed(1)},${w.z.toFixed(1)}`)
    .join('|');
  assert.notEqual(sigA, sigB, 'Different seeds should randomize item locations');
});

test('Inventory enforces strict 3-item carry limit, noisy drops, and rare ammo reloading', () => {
  const run = createRandomizedRun(77);
  const inv = createEmptyInventory();

  const fuse = run.worldItems.find((w) => w.type === 'master_fuse')!;
  const cutters = run.worldItems.find((w) => w.type === 'bolt_cutters')!;
  const crossbow = run.worldItems.find((w) => w.type === 'tranq_crossbow')!;
  const dart = run.worldItems.find((w) => w.type === 'tranq_dart')!;

  assert.equal(pickupWorldItem(inv, 0, fuse).ok, true);
  assert.equal(pickupWorldItem(inv, 1, cutters).ok, true);
  assert.equal(pickupWorldItem(inv, 2, crossbow).ok, true);
  assert.equal(countCarriedItems(inv), MAX_INVENTORY_SLOTS);

  // 4th pickup must fail cleanly
  const fourth = pickupWorldItem(inv, 0, dart);
  assert.equal(fourth.ok, false);
  assert.equal(countCarriedItems(inv), 3);

  // Drop heavy cutters -> frees slot & generates loud noise radius
  const dropRes = dropInventoryItem(inv, 1, run.worldItems, 10, 10);
  assert.equal(dropRes.ok, true);
  assert.ok(dropRes.noiseRadius >= 15, 'Dropping heavy metal item emits loud sound cue');
  assert.equal(countCarriedItems(inv), 2);

  // Now pick up rare Tranq Dart and reload Crossbow -> frees dart slot & loads 1/1
  assert.equal(pickupWorldItem(inv, 1, dart).ok, true);
  const reloadRes = reloadWeaponFromInventory(inv, 2);
  assert.equal(reloadRes.ok, true);
  assert.equal(inv[2]?.ammoLoaded, 1);
  assert.equal(inv[1], null, 'Reloading consumes ammo slot');
});

test('Stun weapon requires rare ammo, stuns enemy on hit, and empties chamber', () => {
  const run = createRandomizedRun(42);
  const inv = createEmptyInventory();
  const crossbow = run.worldItems.find((w) => w.type === 'tranq_crossbow')!;
  const dart = run.worldItems.find((w) => w.type === 'tranq_dart')!;

  pickupWorldItem(inv, 0, crossbow);

  // Place enemy directly in front of player in clear corridor (row 8)
  const playerX = 6.5 * 2.6;
  const playerZ = 8.5 * 2.6;
  const playerYaw = -Math.PI / 2; // facing +X
  run.enemy.x = 8.5 * 2.6;
  run.enemy.z = 8.5 * 2.6;

  // Firing unloaded weapon fails
  const unloadedShot = fireStunWeapon(inv, 0, playerX, playerZ, playerYaw, run.enemy);
  assert.equal(unloadedShot.fired, false);

  // Load rare dart and fire -> stuns enemy
  pickupWorldItem(inv, 1, dart);
  reloadWeaponFromInventory(inv, 0);
  const loadedShot = fireStunWeapon(inv, 0, playerX, playerZ, playerYaw, run.enemy);
  assert.equal(loadedShot.fired, true);
  assert.equal(loadedShot.hitEnemy, true);
  assert.equal(run.enemy.behavior, 'stunned');
  assert.equal(run.enemy.stunTimer, 18);
  assert.equal(inv[0]?.ammoLoaded, 0, 'Weapon chamber is emptied after firing');
});

test('Dynamic AI tracks sound cues, learns player hiding habits, and kills in one shot after windup', () => {
  const run = createRandomizedRun(55);

  // Simulate player lingering in study & repeatedly hiding in Study Wardrobe
  recordRoomDwell(run.memory, 'study', 42);
  recordHideEntry(run.memory, 'wardrobe_study', 'wardrobe');
  recordHideEntry(run.memory, 'wardrobe_study', 'wardrobe');
  recordHideEntry(run.memory, 'wardrobe_study', 'wardrobe');
  recordNoisePattern(run.memory, 0.9);
  recordNoisePattern(run.memory, 0.85);

  const profile = computeAdaptationProfile(run.memory);
  assert.equal(profile.topRoom, 'study');
  assert.equal(profile.favoriteHideKind, 'wardrobe');
  assert.equal(profile.favoriteHideSpotId, 'wardrobe_study');
  assert.ok(profile.level >= 2, 'Adaptation level increases with player habits');
  assert.ok(profile.hidingSuspicion >= 0.7, 'Repeated hiding raises wardrobe suspicion');

  // Verify adaptive patrol checks the favored hiding spot when suspicion is high
  const patrolChoice = selectAdaptivePatrolTarget(
    run.enemy,
    profile,
    run.puzzles,
    { whisper: 'I hear you inside the wardrobe.', tacticalBias: 'check_hiding', targetRoom: 'study', receivedAt: 10 },
    createRng(1)
  );
  assert.equal(patrolChoice.checkSpotId, 'wardrobe_study');

  // Sound cue near enemy puts Matron into investigate mode with A* path
  const heard = evaluateSoundCueForEnemy(
    run.enemy,
    { id: 1, x: run.enemy.x - 5, z: run.enemy.z + 2, radius: 16, loudness: 0.9, source: 'drop', timestamp: 12 },
    profile
  );
  assert.equal(heard, true);
  assert.equal(run.enemy.behavior, 'investigate');

  // One-shot kill: enemy reaches player -> enters windup telegraph -> kills on completion
  const px = 8.5 * 2.6;
  const pz = 8.5 * 2.6;
  run.enemy.x = px - 1.1;
  run.enemy.z = pz;
  run.enemy.behavior = 'chase';

  const step1 = stepEnemySimulation(run.enemy, {
    dt: 0.05,
    playerX: px,
    playerZ: pz,
    playerHidingSpotId: null,
    playerStance: 'walk',
    profile,
    puzzles: run.puzzles,
    directive: null,
    rng: createRng(9),
  });
  assert.equal(step1.startedWindup, true);
  assert.equal(step1.killedPlayer, false);

  const step2 = stepEnemySimulation(run.enemy, {
    dt: WINDUP_KILL_DURATION + 0.05,
    playerX: px,
    playerZ: pz,
    playerHidingSpotId: null,
    playerStance: 'walk',
    profile,
    puzzles: run.puzzles,
    directive: null,
    rng: createRng(9),
  });
  assert.equal(step2.killedPlayer, true);
});

test('Supernatural events deplete sanity and escape requires solving all 3 puzzles', () => {
  const run = createRandomizedRun(99);
  let sanity = 100;
  sanity = applySupernaturalSanityLoss(sanity, 'shadow_apparition');
  assert.equal(sanity, 82);
  sanity = applySupernaturalSanityLoss(sanity, 'wall_runes');
  assert.equal(sanity, 67);

  assert.equal(canEscapeFrontDoor(run.puzzles), false);

  // Wrong safe code fails, right safe code unlocks Padlock Key
  assert.equal(attemptSafeUnlock(run.puzzles, '000', run.worldItems).ok, false);
  assert.equal(attemptSafeUnlock(run.puzzles, run.puzzles.safeCode, run.worldItems).ok, true);
  const keyItem = run.worldItems.find((w) => w.type === 'padlock_key')!;
  assert.equal(keyItem.lockedInSafe, false);

  run.puzzles.fuseInstalled = true;
  run.puzzles.chainsCut = true;
  assert.equal(canEscapeFrontDoor(run.puzzles), false);

  run.puzzles.padlockUnlocked = true;
  assert.equal(canEscapeFrontDoor(run.puzzles), true);
});
