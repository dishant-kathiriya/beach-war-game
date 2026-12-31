import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLEET_PALETTES, FLEET_QUALITY, FLEET_SEED, VESSEL_BUOYANCY } from '../data/fleet.js';

function normalizeForMerge(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  const posCount = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
  }
  for (const attrName of Object.keys(g.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      g.deleteAttribute(attrName);
    }
  }
  return g;
}

function mergeStaticSubtree(container, excludedRoots = []) {
  const excludedSet = new Set(excludedRoots.filter(Boolean));
  container.updateMatrixWorld(true);
  const invRoot = container.matrixWorld.clone().invert();
  const relMatrix = new THREE.Matrix4();

  const buckets = new Map();
  const keptGeos = new Set();

  function isExcluded(obj) {
    let cur = obj;
    while (cur && cur !== container) {
      if (excludedSet.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  }

  const allMeshes = [];
  container.traverse((obj) => {
    if (obj.isMesh) allMeshes.push(obj);
  });

  for (const mesh of allMeshes) {
    if (isExcluded(mesh)) {
      if (mesh.geometry) keptGeos.add(mesh.geometry);
      continue;
    }
    if (!mesh.geometry || Array.isArray(mesh.material)) continue;
    let list = buckets.get(mesh.material);
    if (!list) {
      list = [];
      buckets.set(mesh.material, list);
    }
    list.push(mesh);
  }

  const oldGeos = new Set();
  for (const [mat, meshes] of buckets.entries()) {
    if (meshes.length <= 1) continue;
    const geos = [];
    for (const mesh of meshes) {
      relMatrix.multiplyMatrices(invRoot, mesh.matrixWorld);
      const norm = normalizeForMerge(mesh.geometry);
      norm.applyMatrix4(relMatrix);
      geos.push(norm);
      oldGeos.add(mesh.geometry);
    }
    const mergedGeo = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!mergedGeo) continue;

    for (const mesh of meshes) {
      if (mesh.parent) mesh.parent.remove(mesh);
    }
    const mergedMesh = new THREE.Mesh(mergedGeo, mat);
    mergedMesh.frustumCulled = false;
    container.add(mergedMesh);
  }

  for (const g of oldGeos) {
    if (!keptGeos.has(g)) g.dispose();
  }
}

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function configureTex(tex, isSRGB, anisotropy, repeatX = 1, repeatY = 1) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalFromHeightCanvas(heightCanvas, size, strength, anisotropy) {
  const ctx = heightCanvas.getContext('2d');
  const src = ctx.getImageData(0, 0, size, size).data;
  const out = new Uint8Array(size * size * 4);
  const sample = (x, y) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y - 1) + 2 * sample(x + 1, y) + sample(x + 1, y + 1)) -
        (sample(x - 1, y - 1) + 2 * sample(x - 1, y) + sample(x - 1, y + 1));
      const dy = (sample(x - 1, y + 1) + 2 * sample(x, y + 1) + sample(x + 1, y + 1)) -
        (sample(x - 1, y - 1) + 2 * sample(x, y - 1) + sample(x + 1, y - 1));
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1 / (Math.hypot(nx, ny, nz) || 1);
      const o = (y * size + x) * 4;
      out[o] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }
  return configureTex(new THREE.DataTexture(out, size, size, THREE.RGBAFormat), false, anisotropy);
}

function buildSteelPlateTextureSet(palette, qCfg, seed, { rustStreaks = true } = {}) {
  const size = qCfg.textureSize;
  const rng = createRng(seed);
  const aC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const rC = makeCanvas(size);
  const rCtx = rC.getContext('2d');
  const hC = makeCanvas(size);
  const hCtx = hC.getContext('2d');

  aCtx.fillStyle = palette.base;
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(190,190,190)';
  rCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = 'rgb(142,142,142)';
  hCtx.fillRect(0, 0, size, size);

  // Subtle tonal paint panel variations
  const cols = 4;
  const rows = 4;
  const cw = size / cols;
  const ch = size / rows;
  for (let ry = 0; ry < rows; ry++) {
    for (let cx = 0; cx < cols; cx++) {
      if (rng() < 0.45) {
        aCtx.fillStyle = rng() < 0.65 ? palette.patch : palette.dust;
        aCtx.globalAlpha = 0.24;
        aCtx.fillRect(cx * cw, ry * ch, cw, ch);
        aCtx.globalAlpha = 1;
        const rv = Math.round(165 + rng() * 55);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(cx * cw, ry * ch, cw, ch);
      }
    }
  }

  // Welded steel plate seams & rivets
  aCtx.strokeStyle = 'rgba(14,18,22,0.38)';
  aCtx.lineWidth = Math.max(1, size / 280);
  hCtx.strokeStyle = 'rgb(44,44,44)';
  hCtx.lineWidth = Math.max(2, size / 190);
  for (let i = 0; i <= cols; i++) {
    const p = i * cw;
    aCtx.beginPath();
    aCtx.moveTo(p, 0);
    aCtx.lineTo(p, size);
    aCtx.moveTo(0, p);
    aCtx.lineTo(size, p);
    aCtx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(p, 0);
    hCtx.lineTo(p, size);
    hCtx.moveTo(0, p);
    hCtx.lineTo(size, p);
    hCtx.stroke();
  }

  // Subtle salt-water / rust weathering streaks dripping vertically
  if (rustStreaks && palette.streak) {
    const count = 24;
    for (let i = 0; i < count; i++) {
      const sx = rng() * size;
      const sy = rng() * size * 0.65;
      const len = size * (0.14 + rng() * 0.28);
      const w = Math.max(1.5, rng() * (size / 70));
      const g = aCtx.createLinearGradient(sx, sy, sx, sy + len);
      g.addColorStop(0, palette.streak);
      g.addColorStop(1, 'rgba(53,43,37,0)');
      aCtx.fillStyle = g;
      aCtx.globalAlpha = 0.28;
      aCtx.fillRect(sx, sy, w, len);
      aCtx.globalAlpha = 1;
    }
  }

  // Paint grain speckles
  const specks = Math.floor(size * 2.4);
  for (let i = 0; i < specks; i++) {
    const x = rng() * size;
    const y = rng() * size;
    aCtx.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(220,232,240,0.05)';
    aCtx.fillRect(x, y, 2, 2);
  }

  const map = configureTex(new THREE.CanvasTexture(aC), true, qCfg.anisotropy);
  const roughnessMap = configureTex(new THREE.CanvasTexture(rC), false, qCfg.anisotropy);
  const normalMap = qCfg.useNormalMaps
    ? buildNormalFromHeightCanvas(hC, size, 1.2, qCfg.anisotropy)
    : null;
  return { map, roughnessMap, normalMap };
}

function buildDeckTexture(qCfg) {
  const size = Math.min(512, qCfg.textureSize);
  const rng = createRng(FLEET_SEED + 99);
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = FLEET_PALETTES.deck.base;
  ctx.fillRect(0, 0, size, size);

  // Non-skid gritty pattern
  for (let i = 0; i < size * 4; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(20,24,28,0.2)' : 'rgba(120,132,144,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Subtle deck panel lines & painted tie-down seams
  ctx.strokeStyle = 'rgba(22,26,30,0.45)';
  ctx.lineWidth = Math.max(1, size / 256);
  const step = size / 4;
  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  return configureTex(new THREE.CanvasTexture(c), true, qCfg.anisotropy, 2, 3);
}

function buildRotorBlurTexture() {
  const size = 128;
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, cx, size * 0.05, cx, cx, size * 0.49);
  grad.addColorStop(0, 'rgba(30,34,38,0.08)');
  grad.addColorStop(0.55, 'rgba(32,36,40,0.28)');
  grad.addColorStop(0.92, 'rgba(42,46,52,0.34)');
  grad.addColorStop(1, 'rgba(42,46,52,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cx, size * 0.49, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createShipHullGeometry(length, beam, height, bowFraction = 0.28, sternTaper = 0.82, deckFlare = 1.08) {
  // Tapered naval hull shape centered along Z (+Z bow, -Z stern)
  const hl = length * 0.5;
  const hb = beam * 0.5;
  const bowStart = hl * (1 - bowFraction * 2);
  const shape = new THREE.Shape();
  shape.moveTo(-hb * sternTaper, -hl);
  shape.lineTo(hb * sternTaper, -hl);
  shape.lineTo(hb, bowStart);
  shape.quadraticCurveTo(hb * 0.62, hl * 0.82, 0, hl);
  shape.quadraticCurveTo(-hb * 0.62, hl * 0.82, -hb, bowStart);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: Math.min(0.08, height * 0.08),
    bevelSize: Math.min(0.08, beam * 0.03),
    bevelSegments: 2,
  });
  // Extrude runs along +Z; rotate X by -PI/2 so shape +Y maps to +Z (Wait: let's verify!)
  // Right-hand rule: rotateX(-PI/2) maps (x, y, z) -> (x, z, -y).
  // So we want rotateX(+PI/2): (x, y, z) -> (x, -z, y)! That maps shape +Y (bow) -> +Z!
  // Then translate Y by +height so bottom sits at y=0 and deck sits at y=height!
  geo.rotateX(Math.PI / 2);
  geo.translate(0, height, 0);

  // Subtle outward hull flare from keel to deck for realistic naval silhouette
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const yRatio = THREE.MathUtils.clamp(pos.getY(i) / Math.max(0.01, height), 0, 1);
    const flare = THREE.MathUtils.lerp(1 / deckFlare, deckFlare, yRatio);
    pos.setX(i, pos.getX(i) * flare);
  }
  geo.computeVertexNormals();
  return geo;
}

function createMuzzleFlash(scale = 1) {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffd275,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.24 * scale, 8, 6), mat);
  group.add(core);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22 * scale, 1.05 * scale, 7), mat);
  cone.rotation.x = Math.PI / 2;
  cone.position.z = 0.48 * scale;
  group.add(cone);
  group.visible = false;
  return { group, mat };
}

function createNavLights(hullGroup, portPos, stbdPos, lightGeo, portMat, stbdMat) {
  const p = new THREE.Mesh(lightGeo, portMat);
  p.position.set(...portPos);
  const s = new THREE.Mesh(lightGeo, stbdMat);
  s.position.set(...stbdPos);
  hullGroup.add(p, s);
}

function createNavalTurret({ scale = 1, barrelCount = 1, armorMat, steelMat, flashScale = 1.2, hasHitbox = false, hitboxSpec = null }) {
  const pivot = new THREE.Group();
  const bodyW = (barrelCount >= 3 ? 2.55 : (barrelCount === 2 ? 1.85 : 1.35)) * scale;
  const bodyH = (barrelCount >= 3 ? 1.05 : 0.78) * scale;
  const bodyL = (barrelCount >= 3 ? 2.95 : 1.75) * scale;

  const baseRing = new THREE.Mesh(
    new THREE.CylinderGeometry(bodyW * 0.56, bodyW * 0.6, 0.24 * scale, 12),
    steelMat,
  );
  baseRing.position.y = 0.1 * scale;
  pivot.add(baseRing);

  const housing = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyL), armorMat);
  housing.position.y = 0.22 * scale + bodyH * 0.5;
  pivot.add(housing);

  const frontSlope = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW * 0.94, bodyH * 0.85, 0.45 * scale),
    armorMat,
  );
  frontSlope.position.set(0, 0.22 * scale + bodyH * 0.42, bodyL * 0.5 + 0.08 * scale);
  frontSlope.rotation.x = -0.35;
  pivot.add(frontSlope);

  const recoilGroup = new THREE.Group();
  recoilGroup.position.set(0, 0.22 * scale + bodyH * 0.56, bodyL * 0.5);
  const barrels = [];
  const barrelLen = (barrelCount >= 3 ? 4.4 : 2.8) * scale;
  const barrelR = (barrelCount >= 3 ? 0.14 : 0.1) * scale;
  const spacing = barrelCount === 3 ? 0.58 * scale : (barrelCount === 2 ? 0.46 * scale : 0);

  for (let i = 0; i < barrelCount; i++) {
    const xOff = (i - (barrelCount - 1) / 2) * spacing;
    const bGeo = new THREE.CylinderGeometry(barrelR * 0.82, barrelR, barrelLen, 8);
    const barrel = new THREE.Mesh(bGeo, steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(xOff, 0, barrelLen * 0.5);
    recoilGroup.add(barrel);
    barrels.push(barrel);
  }

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0, barrelLen + 0.12 * scale);
  recoilGroup.add(muzzleAnchor);

  const flash = createMuzzleFlash(flashScale);
  flash.group.position.copy(muzzleAnchor.position);
  recoilGroup.add(flash.group);

  pivot.add(recoilGroup);

  let hitbox = null;
  if (hasHitbox && hitboxSpec) {
    hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(...hitboxSpec.size),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitbox.position.set(...hitboxSpec.offset);
    pivot.add(hitbox);
  }

  if (!hasHitbox) {
    mergeStaticSubtree(recoilGroup, [muzzleAnchor, flash.group]);
  }
  mergeStaticSubtree(pivot, [recoilGroup, hitbox]);

  return {
    pivot,
    housing,
    recoilGroup,
    baseRecoilZ: recoilGroup.position.z,
    barrels,
    muzzleAnchor,
    muzzleFlash: flash.group,
    flashMat: flash.mat,
    hitbox,
  };
}

export function createFleetLibrary({ qualityId = 'medium' } = {}) {
  const MAX_POOL_PER_TYPE = 6;
  const pool = new Map();
  let activeQualityId = qualityId;
  let texCache = null;
  const sharedRotorBlur = buildRotorBlurTexture();

  function clearPool() {
    for (const list of pool.values()) {
      for (const model of list) {
        disposeFleetInstance(model);
      }
    }
    pool.clear();
  }

  function disposeTexCache() {
    if (!texCache) return;
    for (const entry of Object.values(texCache)) {
      if (!entry) continue;
      if (entry.isTexture) entry.dispose();
      else {
        if (entry.map) entry.map.dispose();
        if (entry.roughnessMap) entry.roughnessMap.dispose();
        if (entry.normalMap) entry.normalMap.dispose();
      }
    }
    texCache = null;
  }

  function ensureTextures() {
    if (texCache) return texCache;
    const qCfg = FLEET_QUALITY[activeQualityId] || FLEET_QUALITY.medium;
    texCache = {
      navalHull: buildSteelPlateTextureSet(FLEET_PALETTES.navalHull, qCfg, FLEET_SEED + 3, { rustStreaks: true }),
      bossHull: buildSteelPlateTextureSet(FLEET_PALETTES.bossHull, qCfg, FLEET_SEED + 17, { rustStreaks: true }),
      deck: buildDeckTexture(qCfg),
      airOlive: buildSteelPlateTextureSet(FLEET_PALETTES.airOlive, qCfg, FLEET_SEED + 31, { rustStreaks: false }),
      airJet: buildSteelPlateTextureSet(FLEET_PALETTES.airJet, qCfg, FLEET_SEED + 47, { rustStreaks: false }),
      airGunship: buildSteelPlateTextureSet(FLEET_PALETTES.airGunship, qCfg, FLEET_SEED + 61, { rustStreaks: false }),
    };
    return texCache;
  }

  function applyQuality(nextQualityId) {
    if (nextQualityId === activeQualityId && texCache) return;
    activeQualityId = nextQualityId;
    clearPool();
    disposeTexCache();
    ensureTextures();
  }

  function makeMats(hullSet, { accentHex = FLEET_PALETTES.accentOrange, isBoss = false, includeDeck = true } = {}) {
    const qCfg = FLEET_QUALITY[activeQualityId] || FLEET_QUALITY.medium;
    const tex = ensureTextures();
    const flashMaterials = [];
    const baseColors = [];
    const track = (m) => {
      m.envMapIntensity = qCfg.envMapIntensity;
      flashMaterials.push(m);
      baseColors.push(m.color.getHex());
      return m;
    };

    const hullMat = track(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hullSet.map,
      roughnessMap: hullSet.roughnessMap,
      normalMap: hullSet.normalMap || null,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 1.0,
      metalness: 0.34,
    }));

    const superstructureMat = track(new THREE.MeshStandardMaterial({
      color: isBoss ? 0x626c76 : 0x7c8690,
      roughness: 0.72,
      metalness: 0.28,
    }));

    const waterlineMat = track(new THREE.MeshStandardMaterial({
      color: FLEET_PALETTES.waterline,
      roughness: 0.76,
      metalness: 0.14,
    }));

    const steelMat = track(new THREE.MeshStandardMaterial({
      color: FLEET_PALETTES.steel,
      roughness: 0.36,
      metalness: 0.8,
    }));

    const accentMat = track(new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.56,
      metalness: 0.25,
    }));

    const deckMat = includeDeck ? track(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.deck,
      roughness: 0.88,
      metalness: 0.18,
    })) : null;

    const glassMat = new THREE.MeshStandardMaterial({
      color: FLEET_PALETTES.glass,
      roughness: 0.12,
      metalness: 0.75,
      transparent: true,
      opacity: 0.9,
      envMapIntensity: qCfg.envMapIntensity * 1.5,
    });

    const portMat = new THREE.MeshBasicMaterial({ color: FLEET_PALETTES.portLight });
    const stbdMat = new THREE.MeshBasicMaterial({ color: FLEET_PALETTES.starboardLight });
    const beaconMat = new THREE.MeshBasicMaterial({ color: FLEET_PALETTES.beacon });
    const rotorBlurMat = new THREE.MeshBasicMaterial({
      map: sharedRotorBlur,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const allMaterials = [
      ...flashMaterials,
      glassMat,
      portMat,
      stbdMat,
      beaconMat,
      rotorBlurMat,
    ];

    return {
      hullMat,
      superstructureMat,
      waterlineMat,
      steelMat,
      accentMat,
      deckMat,
      glassMat,
      portMat,
      stbdMat,
      beaconMat,
      rotorBlurMat,
      flashMaterials,
      baseColors,
      allMaterials,
      qCfg,
    };
  }

  function applyShadows(group, qCfg) {
    group.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false;
        if (o.name === 'RotorBlurDisc') {
          o.visible = qCfg.rotorBlur !== false;
        } else {
          o.castShadow = qCfg.castShadow;
          o.receiveShadow = qCfg.receiveShadow;
        }
      }
    });
  }

  function buildSpeedboat(cfg, enemyId) {
    const tex = ensureTextures();
    const m = makeMats(tex.navalHull, { accentHex: FLEET_PALETTES.accentOrange });
    const root = new THREE.Group();
    root.name = `Speedboat_${enemyId}`;
    const hullGroup = new THREE.Group();
    root.add(hullGroup);
    const extraGeos = [];

    // Red anti-fouling lower keel extending beneath y=0 so wave roll stays submerged
    const keelGeo = createShipHullGeometry(5.6, 2.32, 0.75, 0.32, 0.84, 1.12);
    const upperGeo = createShipHullGeometry(6.0, 2.55, 0.72, 0.34, 0.86, 1.14);
    extraGeos.push(keelGeo, upperGeo);

    const keel = new THREE.Mesh(keelGeo, m.waterlineMat);
    keel.position.y = -0.45;
    hullGroup.add(keel);

    const hull = new THREE.Mesh(upperGeo, m.hullMat);
    hull.position.y = 0.28;
    hullGroup.add(hull);

    // Non-skid recessed deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.1, 4.3), m.deckMat);
    deck.position.set(0, 1.0, -0.35);
    hullGroup.add(deck);

    // Hostile orange recognition band along flanks
    for (const sx of [-1.26, 1.26]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 3.85), m.accentMat);
      band.position.set(sx, 0.72, -0.2);
      hullGroup.add(band);

      if (m.qCfg.secondaryDetail !== false) {
        // Rubber bumper fenders
        for (const fz of [-1.4, 0, 1.2]) {
          const fender = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.36, 7), m.steelMat);
          fender.position.set(sx * 1.08, 0.56, fz);
          hullGroup.add(fender);
        }
      }
    }

    // Armored angled wheelhouse cabin + dark tinted wrap-around glass
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.92, 2.05), m.superstructureMat);
    cabin.position.set(0, 1.44, -0.55);
    hullGroup.add(cabin);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.12, 2.2), m.hullMat);
    roof.position.set(0, 1.94, -0.55);
    hullGroup.add(roof);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.42, 0.12), m.glassMat);
    glass.position.set(0, 1.62, 0.48);
    glass.rotation.x = -0.24;
    hullGroup.add(glass);

    // Radar arch + spinning radar bar
    const arch = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.65, 0.18), m.steelMat);
    arch.position.set(0, 2.28, -0.92);
    hullGroup.add(arch);
    const radarBar = new THREE.Group();
    radarBar.position.set(0, 2.66, -0.92);
    const barMesh = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 0.14), m.accentMat);
    radarBar.add(barMesh);
    hullGroup.add(radarBar);

    // Bow pintle machine gun
    const bowPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.48, 6), m.steelMat);
    bowPost.position.set(0, 1.24, 1.65);
    const bowGun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.95), m.steelMat);
    bowGun.position.set(0, 1.5, 1.88);
    hullGroup.add(bowPost, bowGun);

    // Twin rear outboard motors
    for (const mx of [-0.52, 0.52]) {
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.92, 0.55), m.steelMat);
      motor.position.set(mx, 0.42, -2.88);
      hullGroup.add(motor);
    }

    if (m.qCfg.secondaryDetail !== false) {
      const navGeo = new THREE.SphereGeometry(0.09, 6, 6);
      extraGeos.push(navGeo);
      createNavLights(hullGroup, [-0.84, 1.98, 0.3], [0.84, 1.98, 0.3], navGeo, m.portMat, m.stbdMat);
    }
    mergeStaticSubtree(hullGroup, [radarBar]);
    applyShadows(hullGroup, m.qCfg);

    return {
      root,
      hullGroup,
      radarBar,
      buoyancy: VESSEL_BUOYANCY.speedboat,
      flashMaterials: m.flashMaterials,
      baseColors: m.baseColors,
      extraMats: m.allMaterials,
      extraGeos,
      isArticulatedFleet: true,
    };
  }

  function buildLandingCraft(cfg, enemyId) {
    const tex = ensureTextures();
    const m = makeMats(tex.navalHull, { accentHex: FLEET_PALETTES.accentOrange });
    const root = new THREE.Group();
    root.name = `LandingCraft_${enemyId}`;
    const hullGroup = new THREE.Group();
    root.add(hullGroup);
    const extraGeos = [];

    // Red lower hull beneath waterline + flat heavy barge hull
    const keel = new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.85, 8.9), m.waterlineMat);
    keel.position.set(0, -0.35, -0.25);
    hullGroup.add(keel);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(4.85, 0.68, 9.0), m.hullMat);
    floor.position.set(0, 0.38, -0.2);
    hullGroup.add(floor);

    const cargoDeck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 6.4), m.deckMat);
    cargoDeck.position.set(0, 0.76, 0.45);
    hullGroup.add(cargoDeck);

    // Armored side bulwarks with ribs & warning stripe
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.52, 8.7), m.hullMat);
      wall.position.set(side * 2.15, 1.15, -0.2);
      hullGroup.add(wall);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 8.4), m.accentMat);
      stripe.position.set(side * 2.15, 1.52, -0.2);
      hullGroup.add(stripe);
      for (let r = -3; r <= 2; r++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.18), m.steelMat);
        rib.position.set(side * 1.82, 1.12, r * 1.1 + 0.3);
        hullGroup.add(rib);
      }
      // Bow side gun shields
      const gunShield = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.6, 0.18), m.steelMat);
      gunShield.position.set(side * 2.15, 2.08, 2.8);
      hullGroup.add(gunShield);
    }

    // Rear armored wheelhouse cabin + radar mast
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.95, 2.35), m.superstructureMat);
    cabin.position.set(0, 1.62, -3.15);
    hullGroup.add(cabin);
    const windowSlit = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.34, 0.12), m.glassMat);
    windowSlit.position.set(0, 2.15, -1.96);
    hullGroup.add(windowSlit);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.5, 6), m.steelMat);
    mast.position.set(0, 3.25, -3.25);
    hullGroup.add(mast);
    const radarBar = new THREE.Group();
    radarBar.position.set(0, 3.92, -3.25);
    radarBar.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.16), m.accentMat));
    hullGroup.add(radarBar);

    // Hinged armored bow drop ramp (smoothly lowers during drop phase!)
    const rampPivot = new THREE.Group();
    rampPivot.position.set(0, 0.65, 4.25);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.92, 1.72, 0.26), m.hullMat);
    ramp.position.set(0, 0.84, 0);
    rampPivot.add(ramp);
    for (let s = 0; s < 5; s++) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.08, 0.08), m.steelMat);
      tread.position.set(0, 0.25 + s * 0.32, -0.15);
      rampPivot.add(tread);
    }
    hullGroup.add(rampPivot);

    if (m.qCfg.secondaryDetail !== false) {
      const navGeo = new THREE.SphereGeometry(0.11, 6, 6);
      extraGeos.push(navGeo);
      createNavLights(hullGroup, [-2.18, 2.66, -2.2], [2.18, 2.66, -2.2], navGeo, m.portMat, m.stbdMat);
    }
    mergeStaticSubtree(rampPivot);
    mergeStaticSubtree(hullGroup, [rampPivot, radarBar]);
    applyShadows(hullGroup, m.qCfg);

    return {
      root,
      hullGroup,
      rampPivot,
      radarBar,
      buoyancy: VESSEL_BUOYANCY.landing_craft,
      flashMaterials: m.flashMaterials,
      baseColors: m.baseColors,
      extraMats: m.allMaterials,
      extraGeos,
      isArticulatedFleet: true,
    };
  }

  function buildWarship(typeId, cfg, enemyId) {
    const isBoss = typeId === 'armed_warship';
    const S = isBoss ? 1.24 : 1.0;
    const tex = ensureTextures();
    const m = makeMats(isBoss ? tex.bossHull : tex.navalHull, {
      accentHex: isBoss ? FLEET_PALETTES.accentRed : FLEET_PALETTES.accentOrange,
      isBoss,
    });

    const root = new THREE.Group();
    root.name = isBoss ? `ArmedWarship_${enemyId}` : `PatrolWarship_${enemyId}`;
    const hullGroup = new THREE.Group();
    root.add(hullGroup);
    const extraGeos = [];
    const extraMats = [...m.allMaterials];

    const keelGeo = createShipHullGeometry(14.5 * S, 3.7 * S, 1.05 * S, 0.3, 0.84, 1.12);
    const hullGeo = createShipHullGeometry(15.2 * S, 4.0 * S, 1.55 * S, 0.32, 0.86, 1.14);
    extraGeos.push(keelGeo, hullGeo);

    const keel = new THREE.Mesh(keelGeo, m.waterlineMat);
    keel.position.y = -0.68 * S;
    hullGroup.add(keel);
    const hull = new THREE.Mesh(hullGeo, m.hullMat);
    hull.position.y = 0.34 * S;
    hullGroup.add(hull);

    // Armored deck plating + recognition trim stripe
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4 * S, 0.14 * S, 11.4 * S), m.deckMat);
    deck.position.set(0, 1.9 * S, -0.8 * S);
    hullGroup.add(deck);

    for (const sx of [-1.96 * S, 1.96 * S]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.14 * S, 0.2 * S, 10.6 * S), m.accentMat);
      band.position.set(sx, 1.55 * S, -0.6 * S);
      hullGroup.add(band);
    }

    // Angled stealth-modern citadel bridge superstructure + bridge wings + windows
    const bridgeBase = new THREE.Mesh(new THREE.BoxGeometry(2.7 * S, 1.65 * S, 4.2 * S), m.superstructureMat);
    bridgeBase.position.set(0, 2.75 * S, -0.75 * S);
    hullGroup.add(bridgeBase);

    const bridgeTop = new THREE.Mesh(new THREE.BoxGeometry(2.25 * S, 1.15 * S, 2.55 * S), m.superstructureMat);
    bridgeTop.position.set(0, 4.08 * S, -0.45 * S);
    hullGroup.add(bridgeTop);

    const bridgeWing = new THREE.Mesh(new THREE.BoxGeometry(3.3 * S, 0.35 * S, 0.9 * S), m.hullMat);
    bridgeWing.position.set(0, 4.0 * S, 0.22 * S);
    hullGroup.add(bridgeWing);

    const winFront = new THREE.Mesh(new THREE.BoxGeometry(2.05 * S, 0.36 * S, 0.14 * S), m.glassMat);
    winFront.position.set(0, 4.28 * S, 0.84 * S);
    hullGroup.add(winFront);

    // Exhaust funnel(s) with soot-black cap
    const funnelCount = isBoss ? 2 : 1;
    for (let f = 0; f < funnelCount; f++) {
      const fz = isBoss ? (-1.95 - f * 1.4) * S : -2.1 * S;
      const funnel = new THREE.Mesh(new THREE.BoxGeometry(1.15 * S, 1.45 * S, 1.0 * S), m.hullMat);
      funnel.position.set(0, 3.6 * S, fz);
      funnel.rotation.x = -0.14;
      hullGroup.add(funnel);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.2 * S, 0.22 * S, 1.05 * S), m.steelMat);
      cap.position.set(0, 4.35 * S, fz - 0.1 * S);
      hullGroup.add(cap);
    }

    // Tall radar mast & spinning radar array
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * S, 0.18 * S, 2.4 * S, 6), m.steelMat);
    mast.position.set(0, 5.7 * S, -0.55 * S);
    hullGroup.add(mast);

    const radarBar = new THREE.Group();
    radarBar.position.set(0, 6.7 * S, -0.55 * S);
    radarBar.add(new THREE.Mesh(new THREE.BoxGeometry(1.9 * S, 0.18 * S, 0.22 * S), m.accentMat));
    hullGroup.add(radarBar);

    // VLS missile cell deck hatches on destroyer boss
    if (isBoss) {
      const vls = new THREE.Mesh(new THREE.BoxGeometry(1.8 * S, 0.12 * S, 1.4 * S), m.steelMat);
      vls.position.set(0, 1.98 * S, 2.05 * S);
      hullGroup.add(vls);
    }

    // Twin independently rotating deck turrets with recoil & muzzle flashes
    const frontTurret = createNavalTurret({
      scale: 0.96 * S,
      barrelCount: isBoss ? 2 : 1,
      armorMat: m.superstructureMat,
      steelMat: m.steelMat,
      flashScale: isBoss ? 1.4 : 1.1,
    });
    frontTurret.pivot.position.set(0, 1.95 * S, 3.8 * S);
    hullGroup.add(frontTurret.pivot);

    const rearTurret = createNavalTurret({
      scale: 0.92 * S,
      barrelCount: isBoss ? 2 : 1,
      armorMat: m.superstructureMat,
      steelMat: m.steelMat,
      flashScale: isBoss ? 1.35 : 1.05,
    });
    rearTurret.pivot.position.set(0, 1.95 * S, -4.65 * S);
    hullGroup.add(rearTurret.pivot);

    extraMats.push(frontTurret.flashMat, rearTurret.flashMat);

    if (m.qCfg.secondaryDetail !== false) {
      const navGeo = new THREE.SphereGeometry(0.14 * S, 6, 6);
      extraGeos.push(navGeo);
      createNavLights(
        hullGroup,
        [-1.65 * S, 4.24 * S, 0.24 * S],
        [1.65 * S, 4.24 * S, 0.24 * S],
        navGeo,
        m.portMat,
        m.stbdMat,
      );
    }
    mergeStaticSubtree(hullGroup, [radarBar, frontTurret.pivot, rearTurret.pivot]);
    applyShadows(hullGroup, m.qCfg);

    return {
      root,
      hullGroup,
      radarBar,
      frontTurretPivot: frontTurret.pivot,
      rearTurretPivot: rearTurret.pivot,
      deckTurrets: [frontTurret, rearTurret],
      buoyancy: VESSEL_BUOYANCY[typeId],
      flashMaterials: m.flashMaterials,
      baseColors: m.baseColors,
      extraMats,
      extraGeos,
      isArticulatedFleet: true,
    };
  }

  function buildBattleship(cfg, enemyId) {
    const tex = ensureTextures();
    const m = makeMats(tex.bossHull, { accentHex: FLEET_PALETTES.accentGold, isBoss: true });
    const root = new THREE.Group();
    root.name = `Battleship_${enemyId}`;
    const hullGroup = new THREE.Group();
    root.add(hullGroup);
    const extraGeos = [];
    const extraMats = [...m.allMaterials];

    const keelGeo = createShipHullGeometry(25.2, 6.2, 1.65, 0.28, 0.86, 1.12);
    const hullGeo = createShipHullGeometry(26.5, 6.8, 2.35, 0.3, 0.88, 1.14);
    extraGeos.push(keelGeo, hullGeo);

    const keel = new THREE.Mesh(keelGeo, m.waterlineMat);
    keel.position.y = -1.05;
    hullGroup.add(keel);
    const hull = new THREE.Mesh(hullGeo, m.hullMat);
    hull.position.y = 0.48;
    hullGroup.add(hull);

    // Wide armored dreadnought deck + gold boss recognition bands
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.2, 20.8), m.deckMat);
    deck.position.set(0, 2.86, -0.6);
    hullGroup.add(deck);

    for (const sx of [-3.35, 3.35]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 19.6), m.accentMat);
      band.position.set(sx, 2.18, -0.6);
      hullGroup.add(band);
    }

    // Multi-tiered armored pagoda superstructure
    const citadel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.3, 6.6), m.superstructureMat);
    citadel.position.set(0, 4.05, -0.6);
    hullGroup.add(citadel);
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.55, 4.4), m.superstructureMat);
    tier2.position.set(0, 5.95, -0.3);
    hullGroup.add(tier2);
    const tier3 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 2.6), m.hullMat);
    tier3.position.set(0, 7.25, -0.05);
    hullGroup.add(tier3);
    const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.42, 0.14), m.glassMat);
    bridgeWin.position.set(0, 7.38, 1.28);
    hullGroup.add(bridgeWin);

    // Twin massive armored funnels
    for (const fz of [-2.4, -4.4]) {
      const funnel = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.25, 1.35), m.hullMat);
      funnel.position.set(0, 6.2, fz);
      funnel.rotation.x = -0.14;
      hullGroup.add(funnel);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.28, 1.45), m.steelMat);
      cap.position.set(0, 7.38, fz - 0.16);
      hullGroup.add(cap);
    }

    // Tall lattice mast + spinning radar bar
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 3.0, 8), m.steelMat);
    mast.position.set(0, 9.2, -0.3);
    hullGroup.add(mast);
    const radarBar = new THREE.Group();
    radarBar.position.set(0, 10.45, -0.3);
    radarBar.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.26), m.accentMat));
    hullGroup.add(radarBar);

    // 3 separate destructible triple-barrel turrets (exact hitbox contract!)
    const turretZ = [8.2, 4.3, -8.8];
    const turretY = [2.95, 4.05, 2.95];
    const turrets = [];
    for (let i = 0; i < turretZ.length; i++) {
      // Barbettes for elevated B-turret
      if (i === 1) {
        const barbette = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.75, 1.15, 12), m.hullMat);
        barbette.position.set(0, 3.48, turretZ[i]);
        hullGroup.add(barbette);
      }

      const tMat = new THREE.MeshStandardMaterial({
        color: cfg.colors.turret,
        roughness: 0.5,
        metalness: 0.62,
        envMapIntensity: m.qCfg.envMapIntensity,
      });
      const built = createNavalTurret({
        scale: 1.0,
        barrelCount: 3,
        armorMat: tMat,
        steelMat: tMat,
        flashScale: 1.9,
        hasHitbox: true,
        hitboxSpec: { size: [3.4, 2.1, 3.9], offset: [0, 0.75, 0.35] },
      });
      built.pivot.position.set(0, turretY[i], turretZ[i]);
      built.hitbox.userData.enemyId = enemyId;
      built.hitbox.userData.turretIndex = i;
      built.hitbox.userData.enemyType = 'enemyBoat';
      hullGroup.add(built.pivot);
      extraMats.push(built.flashMat);

      turrets.push({
        index: i,
        pivot: built.pivot,
        recoilGroup: built.recoilGroup,
        baseRecoilZ: built.baseRecoilZ,
        recoil: 0,
        barrels: built.barrels,
        muzzleAnchor: built.muzzleAnchor,
        muzzleFlash: built.muzzleFlash,
        flashTimer: 0,
        mat: tMat,
        baseColor: cfg.colors.turret,
        hitbox: built.hitbox,
        hp: cfg.turretHealth,
        maxHp: cfg.turretHealth,
        destroyed: false,
        fireCooldown: 1.0 + i * 0.75,
        healthBar: null,
      });
    }

    const navGeo = new THREE.SphereGeometry(0.18, 6, 6);
    extraGeos.push(navGeo);
    createNavLights(hullGroup, [-1.9, 6.2, 1.5], [1.9, 6.2, 1.5], navGeo, m.portMat, m.stbdMat);
    mergeStaticSubtree(hullGroup, [radarBar, ...turrets.map((t) => t.pivot)]);
    applyShadows(hullGroup, m.qCfg);

    return {
      root,
      hullGroup,
      radarBar,
      turrets,
      buoyancy: VESSEL_BUOYANCY.battleship,
      flashMaterials: m.flashMaterials,
      baseColors: m.baseColors,
      extraMats,
      extraGeos,
      isArticulatedFleet: true,
    };
  }

  function buildDogfighter(cfg, enemyId) {
    const tex = ensureTextures();
    const m = makeMats(tex.airOlive, { accentHex: FLEET_PALETTES.accentOrange, includeDeck: false });
    const root = new THREE.Group();
    root.name = `Dogfighter_${enemyId}`;
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);
    const extraGeos = [];

    // Tapered fuselage facing +Z
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 3.6, 10), m.hullMat);
    fuselage.rotation.x = Math.PI / 2;
    bodyGroup.add(fuselage);

    const noseCowl = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.56, 0.85, 10), m.accentMat);
    noseCowl.rotation.x = Math.PI / 2;
    noseCowl.position.z = 1.95;
    bodyGroup.add(noseCowl);

    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.65, 10), m.hullMat);
    tailCone.rotation.x = -Math.PI / 2;
    tailCone.position.z = -2.45;
    bodyGroup.add(tailCone);

    // Tapered wings with slight dihedral & red-orange tips
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 1.25), m.hullMat);
      wing.position.set(side * 1.65, 0.04, 0.3);
      wing.rotation.z = side * 0.06;
      wing.rotation.y = side * -0.08;
      bodyGroup.add(wing);

      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 1.05), m.accentMat);
      tip.position.set(side * 3.02, 0.14, 0.22);
      bodyGroup.add(tip);

      // Under-wing cannon pod
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 6), m.steelMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * 1.35, -0.14, 0.55);
      bodyGroup.add(pod);
    }

    // Bubble canopy
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), m.glassMat);
    canopy.scale.set(0.85, 0.82, 1.85);
    canopy.position.set(0, 0.48, 0.12);
    bodyGroup.add(canopy);

    // Horizontal & vertical tail stabilizers
    const hTail = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.1, 0.68), m.hullMat);
    hTail.position.set(0, 0.08, -2.55);
    bodyGroup.add(hTail);
    const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.92), m.accentMat);
    vTail.position.set(0, 0.58, -2.55);
    bodyGroup.add(vTail);

    // High-speed 3-blade propeller + translucent blur disc
    const propPivot = new THREE.Group();
    propPivot.position.set(0, 0, 2.48);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.52, 8), m.steelMat);
    spinner.rotation.x = Math.PI / 2;
    spinner.position.z = 0.16;
    propPivot.add(spinner);
    for (let i = 0; i < 3; i++) {
      const bladePivot = new THREE.Group();
      bladePivot.rotation.z = (i / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.05), m.steelMat);
      blade.position.y = 0.62;
      bladePivot.add(blade);
      propPivot.add(bladePivot);
    }
    const propBlur = new THREE.Mesh(new THREE.CircleGeometry(1.18, 20), m.rotorBlurMat);
    propBlur.name = 'RotorBlurDisc';
    propPivot.add(propBlur);
    bodyGroup.add(propPivot);

    mergeStaticSubtree(propPivot, [propBlur]);
    mergeStaticSubtree(bodyGroup, [propPivot]);
    applyShadows(bodyGroup, m.qCfg);

    return {
      root,
      bodyGroup,
      propPivot,
      flashMaterials: m.flashMaterials,
      baseColors: m.baseColors,
      extraMats: m.allMaterials,
      extraGeos,
      isArticulatedFleet: true,
    };
  }

  function buildFighterJet(cfg, enemyId) {
    const tex = ensureTextures();
    const m = makeMats(tex.airJet, { accentHex: FLEET_PALETTES.accentRed, includeDeck: false });
    const root = new THREE.Group();
    root.name = `FighterJet_${enemyId}`;
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);
    const extraGeos = [];
    const extraMats = [...m.allMaterials];

    // Sleek twin-engine fuselage facing +Z
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.72, 5.2), m.hullMat);
    bodyGroup.add(body);
    const radome = new THREE.Mesh(new THREE.ConeGeometry(0.56, 2.35, 10), m.steelMat);
    radome.rotation.x = Math.PI / 2;
    radome.position.set(0, -0.02, 3.72);
    bodyGroup.add(radome);

    // Side air intakes + swept delta wings + wingtip missiles
    for (const side of [-1, 1]) {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.56, 2.0), m.superstructureMat);
      intake.position.set(side * 0.85, -0.04, 0.8);
      bodyGroup.add(intake);

      const wing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 2.15), m.hullMat);
      wing.position.set(side * 2.15, -0.06, -0.6);
      wing.rotation.y = side * -0.46;
      bodyGroup.add(wing);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, 0.45), m.accentMat);
      stripe.position.set(side * 2.55, -0.04, -0.9);
      stripe.rotation.y = side * -0.46;
      bodyGroup.add(stripe);

      // Wingtip missile rail
      const missile = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.55, 6), m.superstructureMat);
      missile.rotation.x = Math.PI / 2;
      missile.position.set(side * 3.68, -0.06, -1.25);
      bodyGroup.add(missile);

      // Twin canted vertical tail fins
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.32, 1.45), m.accentMat);
      fin.position.set(side * 0.62, 0.72, -2.25);
      fin.rotation.z = side * -0.28;
      bodyGroup.add(fin);
    }

    // Tinted bubble canopy
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), m.glassMat);
    canopy.scale.set(0.95, 0.75, 2.25);
    canopy.position.set(0, 0.46, 1.2);
    bodyGroup.add(canopy);

    // Twin engine nozzles & flickering additive afterburner cones
    const burnerMat = new THREE.MeshBasicMaterial({
      color: 0xffae42,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    extraMats.push(burnerMat);
    const flame = new THREE.Group();
    flame.position.set(0, 0, -2.68);
    for (const sx of [-0.34, 0.34]) {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.52, 10), m.steelMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(sx, 0, -2.75);
      bodyGroup.add(nozzle);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.25, 2.15, 8), burnerMat);
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(sx, 0, -1.18);
      flame.add(cone);
    }
    bodyGroup.add(flame);

    const navGeo = new THREE.SphereGeometry(0.09, 6, 6);
    extraGeos.push(navGeo);
    createNavLights(bodyGroup, [-3.72, -0.02, -1.15], [3.72, -0.02, -1.15], navGeo, m.portMat, m.stbdMat);
    mergeStaticSubtree(flame);
    mergeStaticSubtree(bodyGroup, [flame]);
    applyShadows(bodyGroup, m.qCfg);

    return {
      root,
      bodyGroup,
      flame,
      burnerMat,
      flashMaterials: m.flashMaterials,
      baseColors: m.baseColors,
      extraMats,
      extraGeos,
      isArticulatedFleet: true,
    };
  }

  function buildHelicopter(typeId, cfg, enemyId) {
    const isBoss = typeId === 'gunship';
    const S = isBoss ? 1.38 : 1.0;
    const tex = ensureTextures();
    const m = makeMats(isBoss ? tex.airGunship : tex.airJet, {
      accentHex: isBoss ? FLEET_PALETTES.accentRed : FLEET_PALETTES.accentOrange,
      isBoss,
      includeDeck: false,
    });

    const root = new THREE.Group();
    root.name = isBoss ? `Gunship_${enemyId}` : `Helicopter_${enemyId}`;
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);
    const extraGeos = [];
    const extraMats = [...m.allMaterials];

    // Armored tandem gunship fuselage facing +Z
    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.55 * S, 1.25 * S, 3.8 * S), m.hullMat);
    bodyGroup.add(fuselage);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.22 * S, 0.92 * S, 1.45 * S), m.superstructureMat);
    nose.position.set(0, -0.14 * S, 2.3 * S);
    bodyGroup.add(nose);

    // Stepped armored tandem cockpit glass
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.18 * S, 0.68 * S, 1.85 * S), m.glassMat);
    canopy.position.set(0, 0.42 * S, 1.35 * S);
    canopy.rotation.x = 0.22;
    bodyGroup.add(canopy);

    // Twin side turbine pods + exhausts
    for (const side of [-1, 1]) {
      const turbine = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * S, 0.34 * S, 1.85 * S, 8), m.steelMat);
      turbine.rotation.x = Math.PI / 2;
      turbine.position.set(side * 0.9 * S, 0.44 * S, -0.45 * S);
      bodyGroup.add(turbine);

      // Stubby weapon wings + rocket pods
      const stubWing = new THREE.Mesh(new THREE.BoxGeometry(1.85 * S, 0.16 * S, 0.85 * S), m.hullMat);
      stubWing.position.set(side * 1.55 * S, -0.06 * S, 0.1 * S);
      stubWing.rotation.z = side * -0.08;
      bodyGroup.add(stubWing);

      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * S, 0.22 * S, 1.25 * S, 8), m.accentMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * 1.95 * S, -0.3 * S, 0.15 * S);
      bodyGroup.add(pod);

      // Landing skids + struts
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * S, 0.08 * S, 3.2 * S, 6), m.steelMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(side * 0.92 * S, -1.16 * S, 0.15 * S);
      bodyGroup.add(skid);
      for (const sz of [-0.8 * S, 0.9 * S]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * S, 0.06 * S, 0.72 * S, 6), m.steelMat);
        strut.position.set(side * 0.8 * S, -0.85 * S, sz);
        strut.rotation.z = side * -0.25;
        bodyGroup.add(strut);
      }
    }

    // Nose electro-optical sensor turret & chin rotary cannon
    const sensor = new THREE.Mesh(new THREE.SphereGeometry(0.28 * S, 8, 6), m.steelMat);
    sensor.position.set(0, -0.18 * S, 3.12 * S);
    bodyGroup.add(sensor);
    const chinGun = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * S, 0.09 * S, 1.35 * S, 6), m.steelMat);
    chinGun.rotation.x = Math.PI / 2;
    chinGun.position.set(0, -0.68 * S, 2.35 * S);
    bodyGroup.add(chinGun);

    // Slender tail boom + vertical stabilizer + horizontal winglet + red beacon
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.46 * S, 0.52 * S, 3.6 * S), m.hullMat);
    boom.position.set(0, 0.24 * S, -3.5 * S);
    bodyGroup.add(boom);

    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.18 * S, 1.45 * S, 0.95 * S), m.accentMat);
    vFin.position.set(0, 0.78 * S, -5.0 * S);
    vFin.rotation.x = -0.2;
    bodyGroup.add(vFin);

    const hFin = new THREE.Mesh(new THREE.BoxGeometry(1.6 * S, 0.1 * S, 0.45 * S), m.hullMat);
    hFin.position.set(0, 0.26 * S, -4.45 * S);
    bodyGroup.add(hFin);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12 * S, 6, 6), m.beaconMat);
    beacon.position.set(0, 1.54 * S, -5.12 * S);
    bodyGroup.add(beacon);

    // High-speed main rotor (4 blades normal, 5 blades boss) + translucent blur disc
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.04 * S, -0.1 * S);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * S, 0.16 * S, 0.56 * S, 8), m.steelMat);
    mast.position.y = -0.22 * S;
    mainRotor.add(mast);
    const bladeCount = isBoss ? 5 : 4;
    const bladeLen = (isBoss ? 3.9 : 3.2) * S;
    for (let i = 0; i < bladeCount; i++) {
      const holder = new THREE.Group();
      holder.rotation.y = (i / bladeCount) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(bladeLen, 0.06 * S, 0.24 * S), m.steelMat);
      blade.position.x = bladeLen * 0.5;
      holder.add(blade);
      mainRotor.add(holder);
    }
    const rotorBlur = new THREE.Mesh(new THREE.CircleGeometry(bladeLen, 24), m.rotorBlurMat);
    rotorBlur.rotation.x = -Math.PI / 2;
    rotorBlur.name = 'RotorBlurDisc';
    mainRotor.add(rotorBlur);
    bodyGroup.add(mainRotor);

    // Spinning tail rotor
    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.32 * S, 0.85 * S, -5.12 * S);
    const tbA = new THREE.Mesh(new THREE.BoxGeometry(0.06 * S, 1.48 * S, 0.16 * S), m.steelMat);
    const tbB = new THREE.Mesh(new THREE.BoxGeometry(0.06 * S, 0.16 * S, 1.48 * S), m.steelMat);
    tailRotor.add(tbA, tbB);
    bodyGroup.add(tailRotor);

    mergeStaticSubtree(mainRotor, [rotorBlur]);
    mergeStaticSubtree(tailRotor);
    mergeStaticSubtree(bodyGroup, [mainRotor, tailRotor]);
    applyShadows(bodyGroup, m.qCfg);

    return {
      root,
      bodyGroup,
      mainRotor,
      tailRotor,
      flashMaterials: m.flashMaterials,
      baseColors: m.baseColors,
      extraMats,
      extraGeos,
      isArticulatedFleet: true,
    };
  }

  function buildFleetModel(typeId, cfg, enemyId) {
    switch (typeId) {
      case 'speedboat': return buildSpeedboat(cfg, enemyId);
      case 'landing_craft': return buildLandingCraft(cfg, enemyId);
      case 'patrol_warship':
      case 'armed_warship': return buildWarship(typeId, cfg, enemyId);
      case 'battleship': return buildBattleship(cfg, enemyId);
      case 'dogfighter': return buildDogfighter(cfg, enemyId);
      case 'fighter_jet': return buildFighterJet(cfg, enemyId);
      case 'helicopter':
      case 'gunship': return buildHelicopter(typeId, cfg, enemyId);
      default: return null;
    }
  }

  function createFleetModel(typeId, cfg, enemyId) {
    const list = pool.get(typeId);
    while (list && list.length > 0) {
      const pooled = list.pop();
      if (pooled._qualityId === activeQualityId) {
        pooled.root.name = `${typeId}_${enemyId}`;
        pooled.qCfg = FLEET_QUALITY[activeQualityId] || FLEET_QUALITY.medium;
        return pooled;
      }
      disposeFleetInstance(pooled);
    }

    const model = buildFleetModel(typeId, cfg, enemyId);
    if (model) {
      model.typeId = typeId;
      model._qualityId = activeQualityId;
      model.qCfg = FLEET_QUALITY[activeQualityId] || FLEET_QUALITY.medium;
    }
    return model;
  }

  function releaseFleetInstance(model) {
    if (!model || !model.isArticulatedFleet) return;
    if (model._qualityId !== activeQualityId || !model.typeId) {
      disposeFleetInstance(model);
      return;
    }
    let list = pool.get(model.typeId);
    if (!list) {
      list = [];
      pool.set(model.typeId, list);
    }
    if (list.length >= MAX_POOL_PER_TYPE) {
      disposeFleetInstance(model);
      return;
    }

    model.root.position.set(0, 0, 0);
    model.root.rotation.set(0, 0, 0);
    model.root.scale.set(1, 1, 1);

    if (model.flashMaterials) {
      for (let i = 0; i < model.flashMaterials.length; i++) {
        const mat = model.flashMaterials[i];
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        if (model.baseColors && model.baseColors[i] !== undefined) {
          mat.color.setHex(model.baseColors[i]);
        }
      }
    }
    if (model._cachedHealthBar) {
      model._cachedHealthBar.setRatio(1);
    }
    if (model._cachedHitbox) {
      model._cachedHitbox.visible = true;
    }
    if (model.hullGroup) {
      model.hullGroup.position.set(0, 0, 0);
      model.hullGroup.rotation.set(0, 0, 0);
    }
    if (model.bodyGroup) {
      model.bodyGroup.position.set(0, 0, 0);
      model.bodyGroup.rotation.set(0, 0, 0);
    }
    if (model.radarBar) {
      model.radarBar.rotation.y = 0;
    }
    if (model.rampPivot) {
      model.rampPivot.rotation.x = 0;
    }
    if (model.flame) {
      model.flame.scale.set(1, 1, 1);
    }
    if (model.mainRotor) {
      model.mainRotor.rotation.y = 0;
    }
    if (model.tailRotor) {
      model.tailRotor.rotation.x = 0;
    }
    if (model.propPivot) {
      model.propPivot.rotation.z = 0;
    }
    if (model.deckTurrets) {
      for (const dtObj of model.deckTurrets) {
        dtObj.pivot.rotation.y = 0;
        dtObj.recoil = 0;
        if (dtObj.recoilGroup) {
          dtObj.recoilGroup.position.z = dtObj.baseRecoilZ;
        }
        dtObj.flashTimer = 0;
        if (dtObj.muzzleFlash) {
          dtObj.muzzleFlash.visible = false;
        }
      }
    }
    if (model.turrets) {
      for (const t of model.turrets) {
        t.hp = t.maxHp;
        t.destroyed = false;
        if (t.hitbox) t.hitbox.visible = true;
        if (t.mat) {
          t.mat.color.setHex(t.baseColor);
          t.mat.emissive.setHex(0x000000);
          t.mat.emissiveIntensity = 0;
        }
        t.pivot.rotation.y = 0;
        t.recoil = 0;
        if (t.recoilGroup) {
          t.recoilGroup.position.z = t.baseRecoilZ;
        }
        t.flashTimer = 0;
        if (t.muzzleFlash) {
          t.muzzleFlash.visible = false;
        }
        t.fireCooldown = 1.0 + t.index * 0.75;
        if (t.barrels) {
          for (const b of t.barrels) {
            b.rotation.x = Math.PI / 2;
          }
        }
        if (t.healthBar) {
          t.healthBar.setRatio(1);
        }
      }
    }

    list.push(model);
  }

  function disposeFleetInstance(model) {
    if (!model || !model.isArticulatedFleet) return;
    const geoSet = new Set();
    if (model.root) {
      model.root.traverse((obj) => {
        if (obj.geometry) geoSet.add(obj.geometry);
      });
    }
    if (model.extraGeos) {
      for (const g of model.extraGeos) {
        if (g) geoSet.add(g);
      }
    }
    if (model._cachedHitbox && model._cachedHitbox.geometry) {
      geoSet.add(model._cachedHitbox.geometry);
    }
    if (model._cachedHealthBar) {
      if (model._cachedHealthBar.bgGeo) geoSet.add(model._cachedHealthBar.bgGeo);
      if (model._cachedHealthBar.fillGeo) geoSet.add(model._cachedHealthBar.fillGeo);
    }
    if (model.turrets) {
      for (const t of model.turrets) {
        if (t.hitbox && t.hitbox.geometry) geoSet.add(t.hitbox.geometry);
        if (t.healthBar) {
          if (t.healthBar.bgGeo) geoSet.add(t.healthBar.bgGeo);
          if (t.healthBar.fillGeo) geoSet.add(t.healthBar.fillGeo);
        }
      }
    }
    for (const g of geoSet) {
      g.dispose();
    }

    if (model.extraMats) {
      for (const mat of model.extraMats) mat.dispose();
    }
    if (model._cachedHitbox && model._cachedHitbox.material) {
      model._cachedHitbox.material.dispose();
    }
    if (model._cachedHealthBar) {
      if (model._cachedHealthBar.bgMat) model._cachedHealthBar.bgMat.dispose();
      if (model._cachedHealthBar.fillMat) model._cachedHealthBar.fillMat.dispose();
    }
    if (model.turrets) {
      for (const t of model.turrets) {
        if (t.mat) t.mat.dispose();
        if (t.hitbox && t.hitbox.material) t.hitbox.material.dispose();
        if (t.healthBar) {
          if (t.healthBar.bgMat) t.healthBar.bgMat.dispose();
          if (t.healthBar.fillMat) t.healthBar.fillMat.dispose();
        }
      }
    }
  }

  function dispose() {
    clearPool();
    disposeTexCache();
    sharedRotorBlur.dispose();
  }

  return {
    createFleetModel,
    releaseFleetInstance,
    disposeFleetInstance,
    applyQuality,
    dispose,
  };
}
