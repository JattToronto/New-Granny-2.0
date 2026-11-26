import * as THREE from 'three';

const WOOD_FLOOR_URL = '/src/assets/images/manor_wood_floor_1795671704929.jpg';
const WALLPAPER_URL = '/src/assets/images/manor_wallpaper_1795671706740.jpg';
const CEILING_PLASTER_URL = '/src/assets/images/manor_ceiling_plaster_1795673244303.jpg';

export interface ManorMaterials {
  floor: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  wainscoting: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  darkOak: THREE.MeshStandardMaterial;
  agedPine: THREE.MeshStandardMaterial;
  brass: THREE.MeshPhysicalMaterial;
  wroughtIron: THREE.MeshStandardMaterial;
  rustedSteel: THREE.MeshStandardMaterial;
  marbleStone: THREE.MeshStandardMaterial;
  velvetCrimson: THREE.MeshStandardMaterial;
  persianRug: THREE.MeshStandardMaterial;
  linen: THREE.MeshStandardMaterial;
  candleWax: THREE.MeshStandardMaterial;
  candleFlame: THREE.MeshBasicMaterial;
  flameHalo: THREE.SpriteMaterial;
  volumetricCone: THREE.MeshBasicMaterial;
  cobweb: THREE.MeshBasicMaterial;
  emberGlow: THREE.MeshStandardMaterial;
  parchment: THREE.MeshStandardMaterial;
  glassLamp: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  matronDress: THREE.MeshStandardMaterial;
  matronShawl: THREE.MeshStandardMaterial;
  matronSkin: THREE.MeshStandardMaterial;
  matronHair: THREE.MeshStandardMaterial;
  matronEye: THREE.MeshBasicMaterial;
  spectralShadow: THREE.MeshBasicMaterial;
  runeGlow: THREE.MeshBasicMaterial;
  disposables: (THREE.Texture | THREE.Material)[];
}

/** Generates a grayscale heightfield canvas and derives both a roughness map and a tangent-space normal map */
function createHeightDerivedMaps(
  kind: 'wood' | 'plaster' | 'metal' | 'coffer',
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  normalStrength = 2.4
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d')!;

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  if (kind === 'wood') {
    for (let y = 0; y < size; y += 2) {
      const plankSeam = y % 32 === 0;
      const shade = plankSeam ? 28 : 118 + ((y * 7) % 28);
      hCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      hCtx.fillRect(0, y, size, 2);
    }
    for (let i = 0; i < 520; i++) {
      const x = (i * 53) % size;
      const y = (i * 29) % size;
      const len = 18 + (i % 48);
      hCtx.fillStyle = i % 2 === 0 ? 'rgba(35,35,35,0.32)' : 'rgba(220,220,220,0.22)';
      hCtx.fillRect(x, y, len, 1);
    }
  } else if (kind === 'plaster') {
    for (let i = 0; i < 1100; i++) {
      const x = (i * 73) % size;
      const y = (i * 41) % size;
      const r = 2 + (i % 8);
      const v = 90 + ((i * 19) % 78);
      hCtx.fillStyle = `rgba(${v},${v},${v},0.25)`;
      hCtx.fillRect(x, y, r, r);
    }
    hCtx.strokeStyle = 'rgba(22,22,22,0.55)';
    hCtx.lineWidth = 2;
    hCtx.beginPath();
    hCtx.moveTo(40, 16);
    hCtx.lineTo(74, 82);
    hCtx.lineTo(52, 148);
    hCtx.lineTo(96, 224);
    hCtx.stroke();
  } else if (kind === 'coffer') {
    hCtx.strokeStyle = '#d4d4d4';
    hCtx.lineWidth = 10;
    hCtx.strokeRect(18, 18, size - 36, size - 36);
    hCtx.strokeStyle = '#383838';
    hCtx.lineWidth = 4;
    hCtx.strokeRect(32, 32, size - 64, size - 64);
    hCtx.strokeStyle = '#c8c8c8';
    hCtx.lineWidth = 6;
    hCtx.strokeRect(54, 54, size - 108, size - 108);
  } else {
    for (let y = 0; y < size; y += 2) {
      const v = 106 + ((y * 17) % 44);
      hCtx.fillStyle = `rgb(${v},${v},${v})`;
      hCtx.fillRect(0, y, size, 1);
    }
  }

  // Convert heightfield to tangent-space normal map via Sobel gradients
  const hData = hCtx.getImageData(0, 0, size, size).data;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return hData[(wy * size + wx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);
      const dx = (hL - hR) * normalStrength;
      const dy = (hU - hD) * normalStrength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      nImg.data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      // Subtle roughness variation: recessed seams/crevices are matte (higher roughness), ridges slightly sleeker
      const centerH = sample(x, y);
      const roughVal = Math.max(85, Math.min(248, Math.round((1.0 - centerH * 0.35) * 235)));
      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = maxAniso;

  return { normalMap, roughnessMap };
}

function createPersianRugTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4c1419';
  ctx.fillRect(0, 0, w, h);

  // Outer dark crimson & antique gold woven borders
  ctx.strokeStyle = '#9c7838';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  ctx.strokeStyle = '#240b0e';
  ctx.lineWidth = 10;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  ctx.strokeStyle = '#b48d48';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  // Repeating diamond medallions along runner spine
  for (let y = 84; y <= h - 84; y += 86) {
    ctx.fillStyle = '#2d0c10';
    ctx.beginPath();
    ctx.moveTo(w / 2, y - 34);
    ctx.lineTo(w / 2 + 42, y);
    ctx.lineTo(w / 2, y + 34);
    ctx.lineTo(w / 2 - 42, y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#a88342';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#7c2429';
    ctx.beginPath();
    ctx.moveTo(w / 2, y - 16);
    ctx.lineTo(w / 2 + 18, y);
    ctx.lineTo(w / 2, y + 16);
    ctx.lineTo(w / 2 - 18, y);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle worn dust grain
  for (let i = 0; i < 1200; i++) {
    const rx = (i * 67) % w;
    const ry = (i * 113) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(215,190,145,0.06)';
    ctx.fillRect(rx, ry, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createFlameHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 244, 210, 0.95)');
  g.addColorStop(0.24, 'rgba(255, 182, 86, 0.52)');
  g.addColorStop(0.58, 'rgba(210, 108, 34, 0.14)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVolumetricShaftTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255, 214, 146, 0.34)');
  grad.addColorStop(0.45, 'rgba(245, 190, 118, 0.12)');
  grad.addColorStop(1, 'rgba(240, 180, 105, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCobwebTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(212, 206, 198, 0.42)';
  ctx.lineWidth = 1.4;

  // Radial anchor strands from top-left corner
  const rays = 8;
  for (let i = 0; i <= rays; i++) {
    const a = (i / rays) * (Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size);
    ctx.stroke();
  }
  // Catenary sagging silk rings
  for (let r = 34; r < size - 14; r += 34) {
    ctx.beginPath();
    for (let i = 0; i < rays; i++) {
      const a0 = (i / rays) * (Math.PI / 2);
      const a1 = ((i + 1) / rays) * (Math.PI / 2);
      const am = (a0 + a1) * 0.5;
      const x0 = Math.cos(a0) * r;
      const y0 = Math.sin(a0) * r;
      const x1 = Math.cos(a1) * r;
      const y1 = Math.sin(a1) * r;
      const cx = Math.cos(am) * (r * 0.86);
      const cy = Math.sin(am) * (r * 0.86);
      if (i === 0) ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.78)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.36)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function createSpectralRuneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  ctx.font = 'italic 34px Georgia, serif';
  ctx.fillStyle = 'rgba(204, 52, 52, 0.94)';
  ctx.fillText('DON’T LOOK', 22, 56);
  ctx.font = 'italic 26px Georgia, serif';
  ctx.fillText('SHE HEARS YOU', 26, 98);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createManorMaterials(renderer: THREE.WebGLRenderer): ManorMaterials {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const disposables: (THREE.Texture | THREE.Material)[] = [];
  const loader = new THREE.TextureLoader();

  const floorAlbedo = loader.load(WOOD_FLOOR_URL);
  floorAlbedo.colorSpace = THREE.SRGBColorSpace;
  floorAlbedo.wrapS = THREE.RepeatWrapping;
  floorAlbedo.wrapT = THREE.RepeatWrapping;
  floorAlbedo.repeat.set(16, 14);
  floorAlbedo.anisotropy = maxAniso;

  const wallAlbedo = loader.load(WALLPAPER_URL);
  wallAlbedo.colorSpace = THREE.SRGBColorSpace;
  wallAlbedo.wrapS = THREE.RepeatWrapping;
  wallAlbedo.wrapT = THREE.RepeatWrapping;
  wallAlbedo.repeat.set(1, 1.2);
  wallAlbedo.anisotropy = maxAniso;

  const ceilingAlbedo = loader.load(CEILING_PLASTER_URL);
  ceilingAlbedo.colorSpace = THREE.SRGBColorSpace;
  ceilingAlbedo.wrapS = THREE.RepeatWrapping;
  ceilingAlbedo.wrapT = THREE.RepeatWrapping;
  ceilingAlbedo.repeat.set(14, 12);
  ceilingAlbedo.anisotropy = maxAniso;

  const floorMaps = createHeightDerivedMaps('wood', 16, 14, maxAniso, 2.8);
  const wallMaps = createHeightDerivedMaps('plaster', 1, 1.2, maxAniso, 2.4);
  const ceilingMaps = createHeightDerivedMaps('coffer', 14, 12, maxAniso, 3.0);
  const woodMaps = createHeightDerivedMaps('wood', 2, 2, maxAniso, 2.2);
  const metalMaps = createHeightDerivedMaps('metal', 2, 2, maxAniso, 1.6);

  const rugTex = createPersianRugTexture(maxAniso);
  const haloTex = createFlameHaloTexture();
  const shaftTex = createVolumetricShaftTexture();
  const cobwebTex = createCobwebTexture();
  const shadowTex = createContactShadowTexture();
  const runeTex = createSpectralRuneTexture();

  disposables.push(
    floorAlbedo,
    wallAlbedo,
    ceilingAlbedo,
    floorMaps.normalMap,
    floorMaps.roughnessMap,
    wallMaps.normalMap,
    wallMaps.roughnessMap,
    ceilingMaps.normalMap,
    ceilingMaps.roughnessMap,
    woodMaps.normalMap,
    woodMaps.roughnessMap,
    metalMaps.normalMap,
    metalMaps.roughnessMap,
    rugTex,
    haloTex,
    shaftTex,
    cobwebTex,
    shadowTex,
    runeTex
  );

  const floor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorAlbedo,
    normalMap: floorMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: floorMaps.roughnessMap,
    roughness: 0.72,
    metalness: 0.08,
  });

  const wall = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: wallAlbedo,
    normalMap: wallMaps.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: wallMaps.roughnessMap,
    roughness: 0.86,
    metalness: 0.04,
  });

  const wainscoting = new THREE.MeshStandardMaterial({
    color: 0x2c2018,
    normalMap: woodMaps.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: woodMaps.roughnessMap,
    roughness: 0.56,
    metalness: 0.1,
  });

  const ceiling = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: ceilingAlbedo,
    normalMap: ceilingMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: ceilingMaps.roughnessMap,
    roughness: 0.84,
    metalness: 0.14,
  });

  const darkOak = new THREE.MeshStandardMaterial({
    color: 0x3f2a1d,
    normalMap: woodMaps.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: woodMaps.roughnessMap,
    roughness: 0.64,
    metalness: 0.08,
  });

  const agedPine = new THREE.MeshStandardMaterial({
    color: 0x61442f,
    normalMap: woodMaps.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.72,
    metalness: 0.06,
  });

  const brass = new THREE.MeshPhysicalMaterial({
    color: 0xcfa34c,
    normalMap: metalMaps.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.24,
    metalness: 0.9,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
  });

  const wroughtIron = new THREE.MeshStandardMaterial({
    color: 0x262930,
    normalMap: metalMaps.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.42,
    metalness: 0.82,
  });

  const rustedSteel = new THREE.MeshStandardMaterial({
    color: 0x62473a,
    normalMap: metalMaps.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.66,
    metalness: 0.6,
  });

  const marbleStone = new THREE.MeshStandardMaterial({
    color: 0x353233,
    normalMap: wallMaps.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.46,
    metalness: 0.12,
  });

  const velvetCrimson = new THREE.MeshStandardMaterial({
    color: 0x5f1c23,
    roughness: 0.92,
    metalness: 0.02,
  });

  const persianRug = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: rugTex,
    roughness: 0.92,
    metalness: 0.03,
  });

  const linen = new THREE.MeshStandardMaterial({
    color: 0xbfb39e,
    roughness: 0.88,
    metalness: 0.0,
  });

  const candleWax = new THREE.MeshStandardMaterial({
    color: 0xe0d1b6,
    roughness: 0.48,
    metalness: 0.0,
    emissive: 0x5c330d,
    emissiveIntensity: 0.42,
  });

  const candleFlame = new THREE.MeshBasicMaterial({
    color: 0xffd78a,
  });

  const flameHalo = new THREE.SpriteMaterial({
    map: haloTex,
    color: 0xffbe66,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const volumetricCone = new THREE.MeshBasicMaterial({
    map: shaftTex,
    color: 0xffd28c,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const cobweb = new THREE.MeshBasicMaterial({
    map: cobwebTex,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const emberGlow = new THREE.MeshStandardMaterial({
    color: 0x2a140f,
    roughness: 0.85,
    metalness: 0.05,
    emissive: 0xff5418,
    emissiveIntensity: 1.9,
  });

  const parchment = new THREE.MeshStandardMaterial({
    color: 0xdccaa2,
    roughness: 0.84,
    metalness: 0.0,
    emissive: 0x332716,
    emissiveIntensity: 0.22,
  });

  const glassLamp = new THREE.MeshStandardMaterial({
    color: 0xffe8bd,
    roughness: 0.16,
    metalness: 0.1,
    emissive: 0xffb34d,
    emissiveIntensity: 1.85,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.52,
  });

  const matronDress = new THREE.MeshStandardMaterial({
    color: 0x1d1c21,
    roughness: 0.92,
    metalness: 0.04,
  });

  const matronShawl = new THREE.MeshStandardMaterial({
    color: 0x3b3434,
    roughness: 0.85,
    metalness: 0.05,
  });

  const matronSkin = new THREE.MeshStandardMaterial({
    color: 0xb1a99b,
    roughness: 0.66,
    metalness: 0.02,
  });

  const matronHair = new THREE.MeshStandardMaterial({
    color: 0xcfcac1,
    roughness: 0.78,
    metalness: 0.04,
  });

  const matronEye = new THREE.MeshBasicMaterial({
    color: 0xf6df8e,
  });

  const spectralShadow = new THREE.MeshBasicMaterial({
    color: 0x050608,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });

  const runeGlow = new THREE.MeshBasicMaterial({
    map: runeTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  disposables.push(
    floor,
    wall,
    wainscoting,
    ceiling,
    darkOak,
    agedPine,
    brass,
    wroughtIron,
    rustedSteel,
    marbleStone,
    velvetCrimson,
    persianRug,
    linen,
    candleWax,
    candleFlame,
    flameHalo,
    volumetricCone,
    cobweb,
    emberGlow,
    parchment,
    glassLamp,
    contactShadow,
    matronDress,
    matronShawl,
    matronSkin,
    matronHair,
    matronEye,
    spectralShadow,
    runeGlow
  );

  return {
    floor,
    wall,
    wainscoting,
    ceiling,
    darkOak,
    agedPine,
    brass,
    wroughtIron,
    rustedSteel,
    marbleStone,
    velvetCrimson,
    persianRug,
    linen,
    candleWax,
    candleFlame,
    flameHalo,
    volumetricCone,
    cobweb,
    emberGlow,
    parchment,
    glassLamp,
    contactShadow,
    matronDress,
    matronShawl,
    matronSkin,
    matronHair,
    matronEye,
    spectralShadow,
    runeGlow,
    disposables,
  };
}
