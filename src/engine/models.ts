import * as THREE from 'three';
import type { EnemyBehaviorState, ItemType } from '../game/types';
import type { ManorMaterials } from './materials';

function addContactShadow(group: THREE.Group, mats: ManorMaterials, radius: number): void {
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mats.contactShadow);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.015;
  group.add(disc);
}

// ============================================================================
// THE MATRON — 11-Part Composite Procedural Horror Enemy (bottom-center pivot)
// ============================================================================

export interface MatronRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponGroup: THREE.Group;
  hitFlashMeshes: THREE.Mesh[];
}

export function createMatronModel(mats: ManorMaterials): MatronRig {
  const root = new THREE.Group();
  const hitFlashMeshes: THREE.Mesh[] = [];

  addContactShadow(root, mats, 0.72);

  // 1. Tattered mourning skirt via LatheGeometry (primary silhouette)
  const skirtPoints = [
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.42, 0.35),
    new THREE.Vector2(0.32, 0.78),
    new THREE.Vector2(0.24, 1.08),
  ];
  const skirtGeo = new THREE.LatheGeometry(skirtPoints, 18);
  const skirt = new THREE.Mesh(skirtGeo, mats.matronDress);
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  root.add(skirt);
  hitFlashMeshes.push(skirt);

  // 2. Torso & hunched shoulders group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.05, 0);
  root.add(torsoGroup);

  const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.56, 12), mats.matronDress);
  bodice.position.set(0, 0.28, 0.03);
  bodice.rotation.x = 0.22; // eerie forward hunch
  bodice.castShadow = true;
  torsoGroup.add(bodice);
  hitFlashMeshes.push(bodice);

  // 3. Aged tattered shoulder shawl (secondary silhouette)
  const shawl = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.34, 14, 1, true), mats.matronShawl);
  shawl.position.set(0, 0.44, 0.05);
  shawl.rotation.x = 0.18;
  shawl.material = mats.matronShawl.clone();
  shawl.material.side = THREE.DoubleSide;
  torsoGroup.add(shawl);

  // 4. Gaunt neck & sculpted head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0.12);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.16, 10), mats.matronSkin);
  neck.position.set(0, 0.04, -0.02);
  headGroup.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), mats.matronSkin);
  skull.scale.set(0.88, 1.12, 0.96);
  skull.position.set(0, 0.2, 0.03);
  skull.castShadow = true;
  headGroup.add(skull);
  hitFlashMeshes.push(skull);

  // 5. Silver-gray hair bun & side wisps
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.162, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), mats.matronHair);
  hairCap.position.set(0, 0.23, 0.01);
  headGroup.add(hairCap);

  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), mats.matronHair);
  bun.position.set(0, 0.27, -0.14);
  headGroup.add(bun);

  // 6. Sunken hollow eye sockets + eerie pale glowing pupils (accent detail)
  const socketGeo = new THREE.SphereGeometry(0.034, 10, 8);
  const socketMat = mats.wroughtIron;
  const eyeGeo = new THREE.SphereGeometry(0.015, 8, 8);
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(socketGeo, socketMat);
    socket.scale.set(1.1, 0.85, 0.6);
    socket.position.set(side * 0.052, 0.22, 0.152);
    headGroup.add(socket);

    const pupil = new THREE.Mesh(eyeGeo, mats.matronEye);
    pupil.position.set(side * 0.052, 0.22, 0.172);
    headGroup.add(pupil);
  }

  // Dark gaunt mouth cleft
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.02), mats.wroughtIron);
  mouth.position.set(0, 0.125, 0.152);
  headGroup.add(mouth);

  // 7. Articulated Left Arm
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.24, 0.5, 0.05);
  torsoGroup.add(leftArm);

  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.56, 10), mats.matronDress);
  lSleeve.position.set(0, -0.26, 0.06);
  lSleeve.rotation.x = -0.24;
  leftArm.add(lSleeve);

  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mats.matronSkin);
  lHand.position.set(0, -0.54, 0.14);
  leftArm.add(lHand);

  // 8. Articulated Right Arm holding Heavy Notched Cane / Mallet Weapon
  const rightArm = new THREE.Group();
  rightArm.position.set(0.24, 0.5, 0.05);
  torsoGroup.add(rightArm);

  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.54, 10), mats.matronDress);
  rSleeve.position.set(0, -0.25, 0.08);
  rSleeve.rotation.x = -0.35;
  rightArm.add(rSleeve);

  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mats.matronSkin);
  rHand.position.set(0, -0.5, 0.18);
  rightArm.add(rHand);

  // 9. Weapon Group (Iron-capped Oak Bludgeon Cane)
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.5, 0.18);
  rightArm.add(weaponGroup);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.95, 10), mats.darkOak);
  shaft.position.set(0, -0.1, 0.22);
  shaft.rotation.x = Math.PI * 0.36;
  weaponGroup.add(shaft);

  const ironCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.18, 10), mats.rustedSteel);
  ironCap.position.set(0, 0.12, 0.62);
  ironCap.rotation.x = Math.PI * 0.36;
  weaponGroup.add(ironCap);

  return { root, torsoGroup, headGroup, leftArm, rightArm, weaponGroup, hitFlashMeshes };
}

export function animateMatron(
  rig: MatronRig,
  behavior: EnemyBehaviorState,
  elapsed: number,
  speedRatio: number
): void {
  if (behavior === 'stunned') {
    // Slumped forward, trembling from tranq/shock
    rig.torsoGroup.position.y = 0.84;
    rig.torsoGroup.rotation.x = 0.55;
    rig.torsoGroup.rotation.z = Math.sin(elapsed * 22) * 0.06;
    rig.headGroup.rotation.x = 0.4;
    rig.headGroup.rotation.y = Math.sin(elapsed * 18) * 0.12;
    rig.rightArm.rotation.x = 0.2;
    rig.leftArm.rotation.x = 0.25;
    return;
  }

  if (behavior === 'windup') {
    // Unmistakable lethal strike windup telegraph: raises bludgeon overhead & leans forward!
    rig.torsoGroup.position.y = 1.08;
    rig.torsoGroup.rotation.x = -0.14;
    rig.torsoGroup.rotation.z = 0;
    rig.headGroup.rotation.x = -0.12;
    rig.headGroup.rotation.y = 0;
    rig.rightArm.rotation.x = -2.15;
    rig.leftArm.rotation.x = -0.85;
    return;
  }

  // Limping stride synced to speed
  const gaitFreq = behavior === 'chase' ? 8.8 : 4.8;
  const stride = Math.sin(elapsed * gaitFreq) * Math.min(1, speedRatio);
  const limpBob = Math.abs(Math.sin(elapsed * gaitFreq)) * 0.06 * Math.min(1, speedRatio);

  rig.torsoGroup.position.y = 1.05 + limpBob;
  rig.torsoGroup.rotation.x = behavior === 'chase' ? 0.18 : 0.08;
  rig.torsoGroup.rotation.z = stride * 0.075;

  rig.headGroup.rotation.y =
    behavior === 'check_hiding'
      ? Math.sin(elapsed * 5.0) * 0.45
      : Math.sin(elapsed * 1.4) * 0.18;
  rig.headGroup.rotation.x = behavior === 'chase' ? -0.1 : 0.05;

  rig.leftArm.rotation.x = -0.25 + stride * 0.45;
  rig.rightArm.rotation.x = behavior === 'chase' ? -0.85 + stride * 0.3 : -0.18 - stride * 0.35;
}

// ============================================================================
// HIDING SPOTS — 8-Part Antique Wardrobe & 9-Part Four-Poster Bed
// ============================================================================

export function createWardrobeModel(mats: ManorMaterials): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, mats, 0.95);

  // Plinth base
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.78), mats.darkOak);
  plinth.position.y = 0.07;
  group.add(plinth);

  // Main carcass
  const carcass = new THREE.Mesh(new THREE.BoxGeometry(1.28, 2.24, 0.72), mats.darkOak);
  carcass.position.y = 1.26;
  carcass.castShadow = true;
  carcass.receiveShadow = true;
  group.add(carcass);

  // Crown cornice
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 0.84), mats.wainscoting);
  cornice.position.y = 2.44;
  group.add(cornice);

  // Twin recessed slatted doors + brass knobs
  for (const side of [-1, 1]) {
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 2.04, 0.05), mats.agedPine);
    doorFrame.position.set(side * 0.31, 1.26, 0.37);
    group.add(doorFrame);

    // Louvered peek slats
    for (let s = 0; s < 5; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.06), mats.wainscoting);
      slat.position.set(side * 0.31, 1.48 + s * 0.11, 0.39);
      slat.rotation.x = 0.3;
      group.add(slat);
    }

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), mats.brass);
    knob.position.set(side * 0.08, 1.24, 0.43);
    group.add(knob);
  }

  return group;
}

export function createBedModel(mats: ManorMaterials): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, mats, 1.35);

  // Elevated iron-and-oak frame (0.58m clearance underneath to hide!)
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.14, 2.15), mats.darkOak);
  frame.position.y = 0.58;
  frame.castShadow = true;
  group.add(frame);

  // 4 Corner Posts with Brass Finials
  const postPositions = [
    [-0.68, -1.02],
    [0.68, -1.02],
    [-0.68, 1.02],
    [0.68, 1.02],
  ];
  for (const [px, pz] of postPositions) {
    const postH = pz < 0 ? 1.55 : 1.05;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, postH, 10), mats.darkOak);
    post.position.set(px, postH / 2, pz);
    group.add(post);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), mats.brass);
    finial.position.set(px, postH + 0.04, pz);
    group.add(finial);
  }

  // Headboard panel
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.85, 0.08), mats.wainscoting);
  headboard.position.set(0, 1.04, -1.02);
  group.add(headboard);

  // Mattress
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 2.0), mats.linen);
  mattress.position.y = 0.77;
  group.add(mattress);

  // Crimson velvet quilt folded over lower half
  const quilt = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.26, 1.28), mats.velvetCrimson);
  quilt.position.set(0, 0.78, 0.34);
  group.add(quilt);

  // Pillow
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.15, 0.42), mats.linen);
  pillow.position.set(0, 0.94, -0.68);
  group.add(pillow);

  return group;
}

// ============================================================================
// PUZZLE FIXTURES — Chained Front Escape Door, Fuse Box, Wall Safe
// ============================================================================

export interface FrontDoorRig {
  root: THREE.Group;
  chainsGroup: THREE.Group;
  padlockGroup: THREE.Group;
  powerLamp: THREE.Mesh;
  leftLeaf: THREE.Group;
  rightLeaf: THREE.Group;
}

export function createFrontEscapeDoorModel(mats: ManorMaterials): FrontDoorRig {
  const root = new THREE.Group();

  // Solid architectural doorway frame & header jambs
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.25, 0.34), mats.wainscoting);
  jambL.position.set(-1.32, 1.625, 0);
  root.add(jambL);

  const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.25, 0.34), mats.wainscoting);
  jambR.position.set(1.32, 1.625, 0);
  root.add(jambR);

  const header = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.32, 0.4), mats.wainscoting);
  header.position.set(0, 3.28, 0);
  root.add(header);

  // Double oak door leaves pivoted at outer hinges
  const leftLeaf = new THREE.Group();
  leftLeaf.position.set(-1.18, 0, 0);
  const leftPanel = new THREE.Mesh(new THREE.BoxGeometry(1.16, 3.1, 0.16), mats.darkOak);
  leftPanel.position.set(0.58, 1.55, 0);
  leftLeaf.add(leftPanel);
  const leftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), mats.brass);
  leftKnob.position.set(1.02, 1.24, -0.12);
  leftLeaf.add(leftKnob);
  root.add(leftLeaf);

  const rightLeaf = new THREE.Group();
  rightLeaf.position.set(1.18, 0, 0);
  const rightPanel = new THREE.Mesh(new THREE.BoxGeometry(1.16, 3.1, 0.16), mats.darkOak);
  rightPanel.position.set(-0.58, 1.55, 0);
  rightLeaf.add(rightPanel);
  const rightKnob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), mats.brass);
  rightKnob.position.set(-1.02, 1.24, -0.12);
  rightLeaf.add(rightKnob);
  root.add(rightLeaf);

  // Lock 1: Crisscrossed Rusted Iron Chains (TubeGeometry)
  const chainsGroup = new THREE.Group();
  const curveA = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.12, 1.95, -0.14),
    new THREE.Vector3(0, 1.5, -0.18),
    new THREE.Vector3(1.12, 1.05, -0.14),
  ]);
  const curveB = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.12, 1.05, -0.14),
    new THREE.Vector3(0, 1.5, -0.19),
    new THREE.Vector3(1.12, 1.95, -0.14),
  ]);
  chainsGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curveA, 16, 0.042, 8, false), mats.rustedSteel));
  chainsGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curveB, 16, 0.042, 8, false), mats.rustedSteel));
  root.add(chainsGroup);

  // Lock 2: Heavy Brass Padlock on Center Hasp
  const padlockGroup = new THREE.Group();
  padlockGroup.position.set(0, 1.48, -0.22);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 8, 14, Math.PI), mats.wroughtIron);
  shackle.position.y = 0.08;
  padlockGroup.add(shackle);
  const lockBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.09), mats.brass);
  lockBody.position.y = -0.04;
  padlockGroup.add(lockBody);
  root.add(padlockGroup);

  // Lock 3: Powered Mag-Bolt Housing + Indicator Lamp (red when unpowered, emerald-amber when powered)
  const magBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.14), mats.wroughtIron);
  magBox.position.set(0, 2.38, -0.14);
  root.add(magBox);

  const powerLampMat = new THREE.MeshBasicMaterial({ color: 0xd93838 });
  const powerLamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), powerLampMat);
  powerLamp.position.set(0, 2.38, -0.23);
  root.add(powerLamp);

  return { root, chainsGroup, padlockGroup, powerLamp, leftLeaf, rightLeaf };
}

export interface FuseBoxRig {
  root: THREE.Group;
  installedFuseMesh: THREE.Mesh;
  statusLamp: THREE.Mesh;
}

export function createFuseBoxModel(mats: ManorMaterials): FuseBoxRig {
  const root = new THREE.Group();

  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.88, 0.22), mats.wroughtIron);
  cabinet.position.y = 1.48;
  root.add(cabinet);

  const innerPlate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.72, 0.04), mats.rustedSteel);
  innerPlate.position.set(0, 1.48, 0.11);
  root.add(innerPlate);

  // Conduit pipes
  for (const x of [-0.18, 0.18]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.4, 8), mats.rustedSteel);
    pipe.position.set(x, 2.45, 0.02);
    root.add(pipe);
  }

  // Fuse socket + toggleable inserted copper fuse
  const socket = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.08), mats.brass);
  socket.position.set(0, 1.45, 0.15);
  root.add(socket);

  const installedFuseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 10), mats.glassLamp);
  installedFuseMesh.rotation.z = Math.PI / 2;
  installedFuseMesh.position.set(0, 1.45, 0.18);
  installedFuseMesh.visible = false;
  root.add(installedFuseMesh);

  const statusLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xc93b3b })
  );
  statusLamp.position.set(0, 1.74, 0.16);
  root.add(statusLamp);

  return { root, installedFuseMesh, statusLamp };
}

export interface WallSafeRig {
  root: THREE.Group;
  doorPivot: THREE.Group;
}

export function createWallSafeModel(mats: ManorMaterials): WallSafeRig {
  const root = new THREE.Group();

  // Outer recessed safe frame & dark cavity
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.84, 0.34), mats.wroughtIron);
  frame.position.y = 1.46;
  root.add(frame);

  const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.64, 0.22), mats.matronDress);
  cavity.position.set(0, 1.46, 0.08);
  root.add(cavity);

  // Hinged Safe Door with Brass Combination Dial
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.34, 1.46, 0.18);
  root.add(doorPivot);

  const doorPlate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.07), mats.rustedSteel);
  doorPlate.position.set(0.34, 0, 0);
  doorPivot.add(doorPlate);

  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.06, 16), mats.brass);
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0.34, 0.06, 0.06);
  doorPivot.add(dial);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.06), mats.brass);
  handle.position.set(0.5, -0.14, 0.06);
  doorPivot.add(handle);

  return { root, doorPivot };
}

// ============================================================================
// ARCHITECTURAL PROPS & LIGHTING FIXTURES
// ============================================================================

export function createSanctuaryCandleModel(mats: ManorMaterials): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, mats, 0.42);

  // Pedestal stand
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.12, 12), mats.wroughtIron);
  base.position.y = 0.06;
  group.add(base);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.92, 10), mats.brass);
  stem.position.y = 0.56;
  group.add(stem);

  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.12, 0.06, 12), mats.brass);
  saucer.position.y = 1.04;
  group.add(saucer);

  // Cluster of 3 wax candles + flames
  const offsets = [
    [0, 0, 0.28],
    [-0.08, 0.06, 0.2],
    [0.09, -0.05, 0.23],
  ];
  for (const [ox, oz, h] of offsets) {
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, h, 8), mats.candleWax);
    wax.position.set(ox, 1.07 + h / 2, oz);
    group.add(wax);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.075, 6), mats.candleFlame);
    flame.position.set(ox, 1.09 + h + 0.035, oz);
    group.add(flame);

    const halo = new THREE.Sprite(mats.flameHalo);
    halo.position.set(ox, 1.11 + h + 0.035, oz);
    halo.scale.set(0.32, 0.32, 1);
    group.add(halo);
  }

  return group;
}

export function createChandelierModel(mats: ManorMaterials): THREE.Group {
  const group = new THREE.Group();

  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 8), mats.wroughtIron);
  chain.position.y = -0.42;
  group.add(chain);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.045, 8, 20), mats.wroughtIron);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.88;
  group.add(ring);

  // Soft descending volumetric atmospheric light cone
  const coneGeo = new THREE.CylinderGeometry(0.55, 2.55, 2.75, 18, 1, true);
  const volCone = new THREE.Mesh(coneGeo, mats.volumetricCone);
  volCone.position.y = -2.25;
  volCone.name = 'volumetric_cone';
  group.add(volCone);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cx = Math.cos(a) * 0.75;
    const cz = Math.sin(a) * 0.75;
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.06, 8), mats.brass);
    holder.position.set(cx, -0.82, cz);
    group.add(holder);

    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.16, 6), mats.candleWax);
    wax.position.set(cx, -0.71, cz);
    group.add(wax);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.07, 6), mats.candleFlame);
    flame.position.set(cx, -0.6, cz);
    group.add(flame);

    const halo = new THREE.Sprite(mats.flameHalo);
    halo.position.set(cx, -0.58, cz);
    halo.scale.set(0.42, 0.42, 1);
    group.add(halo);
  }

  return group;
}

export function createSideTableModel(mats: ManorMaterials, height: number): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, mats, 0.6);

  const top = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.62), mats.agedPine);
  top.position.y = height - 0.035;
  top.castShadow = true;
  top.receiveShadow = true;
  group.add(top);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.52), mats.darkOak);
  apron.position.y = height - 0.11;
  group.add(apron);

  for (const lx of [-0.4, 0.4]) {
    for (const lz of [-0.24, 0.24]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, height - 0.07, 0.06), mats.darkOak);
      leg.position.set(lx, (height - 0.07) / 2, lz);
      group.add(leg);
    }
  }

  return group;
}

export function createBanquetTableModel(mats: ManorMaterials): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, mats, 2.8);

  const top = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.1, 1.5), mats.darkOak);
  top.position.y = 0.81;
  top.castShadow = true;
  top.receiveShadow = true;
  group.add(top);

  // Crimson table runner
  const runner = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.015, 0.58), mats.velvetCrimson);
  runner.position.y = 0.87;
  group.add(runner);

  for (const lx of [-4.2, -1.4, 1.4, 4.2]) {
    for (const lz of [-0.55, 0.55]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.78, 8), mats.wainscoting);
      leg.position.set(lx, 0.39, lz);
      group.add(leg);
    }
  }

  return group;
}

export function createWallSconceModel(mats: ManorMaterials): THREE.Group {
  const group = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.04), mats.brass);
  group.add(plate);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.18), mats.wroughtIron);
  arm.position.set(0, -0.04, 0.1);
  group.add(arm);

  const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.16, 8), mats.glassLamp);
  globe.position.set(0, 0.06, 0.17);
  group.add(globe);

  const halo = new THREE.Sprite(mats.flameHalo);
  halo.position.set(0, 0.08, 0.17);
  halo.scale.set(0.46, 0.46, 1);
  group.add(halo);

  return group;
}

export function createShadowApparitionModel(mats: ManorMaterials): THREE.Group {
  const group = new THREE.Group();
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.75, 12), mats.spectralShadow);
  cloak.position.y = 0.88;
  group.add(cloak);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), mats.spectralShadow);
  head.position.y = 1.88;
  group.add(head);
  for (const s of [-0.05, 0.05]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), mats.matronEye);
    eye.position.set(s, 1.9, 0.14);
    group.add(eye);
  }
  return group;
}

export function createFramedPortraitModel(mats: ManorMaterials, variant = 0): THREE.Group {
  const group = new THREE.Group();

  // Gilded molded frame
  const outer = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.48, 0.08), mats.brass);
  group.add(outer);

  const innerFrame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.34, 0.09), mats.wainscoting);
  group.add(innerFrame);

  // Procedural moody gothic oil portrait canvas
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createRadialGradient(64, 62, 12, 64, 80, 96);
  bg.addColorStop(0, variant % 2 === 0 ? '#3a3028' : '#2c3138');
  bg.addColorStop(1, '#0e0c0d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 160);

  // Silhouette figure
  ctx.fillStyle = '#181416';
  ctx.beginPath();
  ctx.ellipse(64, 146, 44, 48, 0, Math.PI, 0);
  ctx.fill();

  ctx.fillStyle = '#8b8174';
  ctx.beginPath();
  ctx.ellipse(64, 64, 19, 25, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hollow shadowed eyes
  ctx.fillStyle = '#120e10';
  ctx.fillRect(53, 58, 7, 5);
  ctx.fillRect(68, 58, 7, 5);
  ctx.fillStyle = '#d4bd7a';
  ctx.fillRect(56, 60, 2, 2);
  ctx.fillRect(70, 60, 2, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  mats.disposables.push(tex);
  const paintingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex,
    roughness: 0.72,
    metalness: 0.05,
  });
  mats.disposables.push(paintingMat);

  const painting = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.24), paintingMat);
  painting.position.z = 0.052;
  group.add(painting);

  return group;
}

export function createBookshelfModel(mats: ManorMaterials): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, mats, 0.9);

  // Main oak backing & side stiles
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.35, 0.12), mats.wainscoting);
  back.position.set(0, 1.175, -0.18);
  group.add(back);

  for (const sx of [-0.72, 0.72]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.38, 0.44), mats.darkOak);
    side.position.set(sx, 1.19, 0);
    group.add(side);
  }

  const crown = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.14, 0.52), mats.wainscoting);
  crown.position.set(0, 2.42, 0.02);
  group.add(crown);

  // 4 Shelves with aged leather-bound book clusters
  const bookMats = [mats.velvetCrimson, mats.darkOak, mats.agedPine, mats.wroughtIron];
  for (let s = 0; s < 4; s++) {
    const sy = 0.25 + s * 0.56;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.06, 0.42), mats.agedPine);
    shelf.position.set(0, sy, 0);
    group.add(shelf);

    for (let b = 0; b < 5; b++) {
      const h = 0.28 + ((s * 3 + b * 7) % 10) * 0.015;
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, h, 0.26),
        bookMats[(s + b) % bookMats.length]
      );
      book.position.set(-0.5 + b * 0.25, sy + 0.03 + h / 2, 0.02);
      group.add(book);
    }
  }

  return group;
}

export interface GrandfatherClockRig {
  root: THREE.Group;
  pendulum: THREE.Group;
}

export function createGrandfatherClockModel(mats: ManorMaterials): GrandfatherClockRig {
  const root = new THREE.Group();
  addContactShadow(root, mats, 0.65);

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.46), mats.wainscoting);
  base.position.y = 0.28;
  root.add(base);

  const waist = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.38, 0.36), mats.darkOak);
  waist.position.y = 1.25;
  waist.castShadow = true;
  root.add(waist);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.64, 0.44), mats.darkOak);
  hood.position.y = 2.26;
  root.add(hood);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 0.24, 12), mats.wainscoting);
  crown.position.y = 2.68;
  root.add(crown);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), mats.brass);
  finial.position.y = 2.86;
  root.add(finial);

  // Brass Roman-numeral dial face
  const dialCanvas = document.createElement('canvas');
  dialCanvas.width = 128;
  dialCanvas.height = 128;
  const ctx = dialCanvas.getContext('2d')!;
  ctx.fillStyle = '#d4c39e';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#382a18';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = '#1d1610';
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 42, 64 + Math.sin(a) * 42);
    ctx.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52);
    ctx.stroke();
  }
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 24);
  ctx.moveTo(64, 64);
  ctx.lineTo(94, 64);
  ctx.stroke();

  const dialTex = new THREE.CanvasTexture(dialCanvas);
  dialTex.colorSpace = THREE.SRGBColorSpace;
  mats.disposables.push(dialTex);
  const dialMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: dialTex, roughness: 0.55 });
  mats.disposables.push(dialMat);

  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.24, 20), dialMat);
  dial.position.set(0, 2.26, 0.228);
  root.add(dial);

  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 8, 20), mats.brass);
  bezel.position.set(0, 2.26, 0.23);
  root.add(bezel);

  // Swinging brass pendulum visible in waist recess
  const pendulum = new THREE.Group();
  pendulum.position.set(0, 1.82, 0.2);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 6), mats.brass);
  rod.position.y = -0.42;
  pendulum.add(rod);
  const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 14), mats.brass);
  bob.rotation.x = Math.PI / 2;
  bob.position.y = -0.84;
  pendulum.add(bob);
  root.add(pendulum);

  return { root, pendulum };
}

export function createFireplaceModel(mats: ManorMaterials): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, mats, 1.3);

  const hearth = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 0.92), mats.marbleStone);
  hearth.position.y = 0.07;
  group.add(hearth);

  for (const sx of [-0.88, 0.88]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.48, 0.62), mats.marbleStone);
    pillar.position.set(sx, 0.86, -0.06);
    group.add(pillar);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.24, 0.72), mats.wainscoting);
  lintel.position.set(0, 1.66, -0.04);
  group.add(lintel);

  const firebox = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.3, 0.45), mats.matronDress);
  firebox.position.set(0, 0.78, -0.18);
  group.add(firebox);

  // Glowing coal embers & iron grate
  const embers = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), mats.emberGlow);
  embers.scale.set(1.5, 0.55, 0.9);
  embers.position.set(0, 0.26, -0.08);
  group.add(embers);

  for (let i = -2; i <= 2; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 6), mats.wroughtIron);
    bar.position.set(i * 0.22, 0.34, 0.12);
    group.add(bar);
  }

  const emberHalo = new THREE.Sprite(mats.flameHalo);
  emberHalo.position.set(0, 0.46, 0.02);
  emberHalo.scale.set(0.95, 0.65, 1);
  group.add(emberHalo);

  return group;
}

export function createCobwebModel(mats: ManorMaterials, scale = 1.2): THREE.Mesh {
  const web = new THREE.Mesh(new THREE.PlaneGeometry(scale, scale), mats.cobweb);
  return web;
}

/** First-person weathered brass flashlight viewmodel anchored to bottom-left of camera */
export function createFlashlightViewmodel(mats: ManorMaterials): THREE.Group {
  const group = new THREE.Group();

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.26, 12), mats.wroughtIron);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const gripBand = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.09, 12), mats.darkOak);
  gripBand.rotation.x = Math.PI / 2;
  gripBand.position.z = 0.04;
  group.add(gripBand);

  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.033, 0.06, 14), mats.brass);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.z = -0.145;
  group.add(bezel);

  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.038, 12), mats.glassLamp);
  lens.position.z = -0.176;
  lens.rotation.y = Math.PI;
  group.add(lens);

  const switchKnob = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.036), mats.brass);
  switchKnob.position.set(0, 0.034, -0.02);
  group.add(switchKnob);

  return group;
}

// ============================================================================
// DISTINCT COMPOSITE 3D PICKUP ITEMS (All 8 Items)
// ============================================================================

export function createPickupItemModel(type: ItemType, mats: ManorMaterials): THREE.Group {
  const group = new THREE.Group();

  // Subtle brass halo ring underneath so items catch flashlight cleanly
  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.21, 18),
    new THREE.MeshBasicMaterial({
      color: type === 'tranq_dart' || type === 'arc_cell' ? 0x7bc6d4 : 0xd8a85b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.01;
  group.add(glowRing);

  switch (type) {
    case 'master_fuse': {
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 12), mats.glassLamp);
      glass.rotation.z = Math.PI / 2;
      glass.position.y = 0.09;
      group.add(glass);
      for (const sx of [-0.14, 0.14]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.07, 12), mats.brass);
        cap.rotation.z = Math.PI / 2;
        cap.position.set(sx, 0.09, 0);
        group.add(cap);
      }
      break;
    }
    case 'bolt_cutters': {
      for (const side of [-1, 1]) {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.46, 8), mats.velvetCrimson);
        handle.rotation.z = Math.PI / 2 + side * 0.14;
        handle.position.set(-0.08, 0.07, side * 0.06);
        group.add(handle);

        const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.045), mats.wroughtIron);
        jaw.position.set(0.2, 0.07, side * 0.025);
        jaw.rotation.y = side * -0.2;
        group.add(jaw);
      }
      const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 10), mats.brass);
      pivot.position.set(0.12, 0.07, 0);
      group.add(pivot);
      break;
    }
    case 'cipher_note': {
      const page = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.016, 0.34), mats.parchment);
      page.position.y = 0.04;
      page.rotation.y = 0.25;
      group.add(page);
      const waxSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.018, 12), mats.velvetCrimson);
      waxSeal.position.set(0.04, 0.052, 0.06);
      group.add(waxSeal);
      break;
    }
    case 'padlock_key': {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 8, 14), mats.brass);
      bow.rotation.x = Math.PI / 2;
      bow.position.set(-0.1, 0.06, 0);
      group.add(bow);
      const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 8), mats.brass);
      blade.rotation.z = Math.PI / 2;
      blade.position.set(0.06, 0.06, 0);
      group.add(blade);
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.02, 0.055), mats.brass);
      tooth.position.set(0.14, 0.06, 0.03);
      group.add(tooth);
      break;
    }
    case 'tranq_crossbow': {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.08), mats.darkOak);
      stock.position.y = 0.09;
      group.add(stock);
      const limb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.56), mats.wroughtIron);
      limb.position.set(0.18, 0.1, 0);
      group.add(limb);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.03), mats.brass);
      rail.position.set(0.08, 0.14, 0);
      group.add(rail);
      break;
    }
    case 'tranq_dart': {
      const vialMat = new THREE.MeshStandardMaterial({
        color: 0x58c7d4,
        roughness: 0.2,
        metalness: 0.1,
        emissive: 0x1e6b78,
        emissiveIntensity: 0.7,
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 10), vialMat);
      body.rotation.z = Math.PI / 2;
      body.position.y = 0.07;
      group.add(body);
      const needle = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.09, 8), mats.brass);
      needle.rotation.z = -Math.PI / 2;
      needle.position.set(0.16, 0.07, 0);
      group.add(needle);
      const fletch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.015), mats.velvetCrimson);
      fletch.position.set(-0.14, 0.07, 0);
      group.add(fletch);
      break;
    }
    case 'shock_pistol': {
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.075), mats.wroughtIron);
      barrel.position.set(0.05, 0.13, 0);
      group.add(barrel);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.065), mats.darkOak);
      grip.position.set(-0.08, 0.06, 0);
      grip.rotation.z = 0.24;
      group.add(grip);
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 8, 12), mats.brass);
      coil.rotation.y = Math.PI / 2;
      coil.position.set(0.19, 0.13, 0);
      group.add(coil);
      break;
    }
    case 'arc_cell': {
      const cellMat = new THREE.MeshStandardMaterial({
        color: 0xe6b84c,
        roughness: 0.26,
        metalness: 0.65,
        emissive: 0x735210,
        emissiveIntensity: 0.55,
      });
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 12), cellMat);
      core.position.y = 0.11;
      group.add(core);
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.04, 10), mats.wroughtIron);
      capTop.position.y = 0.22;
      group.add(capTop);
      break;
    }
  }

  return group;
}
