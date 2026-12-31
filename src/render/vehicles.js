import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VEHICLE_CAMO_SEED, VEHICLE_QUALITY, VEHICLE_SPECS } from '../data/vehicles.js';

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
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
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
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1 / (Math.hypot(nx, ny, nz) || 1);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const o = (y * size + x) * 4;
      out[o] = Math.round((nx * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  return configureTex(tex, false, anisotropy);
}

function drawCamoBlotches(ctx, size, rng, color, count, minR, maxR) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const rx = (minR + rng() * (maxR - minR)) * size;
    const ry = (minR * 0.55 + rng() * (maxR - minR) * 0.72) * size;
    const angle = rng() * Math.PI;
    const drawBlob = (ox, oy) => {
      ctx.save();
      ctx.translate(cx + ox, cy + oy);
      ctx.rotate(angle);
      ctx.beginPath();
      const lobes = 7;
      for (let k = 0; k <= lobes; k++) {
        const a = (k / lobes) * Math.PI * 2;
        const wob = 0.76 + 0.34 * Math.sin(a * 2.0 + i * 1.7);
        const px = Math.cos(a) * rx * wob;
        const py = Math.sin(a) * ry * wob;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawBlob(0, 0);
    if (cx - rx < 0) drawBlob(size, 0);
    if (cx + rx > size) drawBlob(-size, 0);
    if (cy - ry < 0) drawBlob(0, size);
    if (cy + ry > size) drawBlob(0, -size);
  }
}

function buildArmorTextureSet(palette, qCfg, seed) {
  const size = qCfg.textureSize;
  const rng = createRng(seed);

  const albedoCanvas = makeCanvas(size);
  const aCtx = albedoCanvas.getContext('2d');
  const roughCanvas = makeCanvas(size);
  const rCtx = roughCanvas.getContext('2d');
  const heightCanvas = makeCanvas(size);
  const hCtx = heightCanvas.getContext('2d');

  // Base matte armor paint
  aCtx.fillStyle = palette.base;
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(212,212,212)'; // ~0.83 matte painted metal
  rCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = 'rgb(142,142,142)';
  hCtx.fillRect(0, 0, size, size);

  // Layered multi-tone NATO/coastal woodland camouflage
  drawCamoBlotches(aCtx, size, rng, palette.camoA, 14, 0.08, 0.19);
  drawCamoBlotches(aCtx, size, rng, palette.camoB, 11, 0.06, 0.15);
  drawCamoBlotches(aCtx, size, rng, palette.camoC, 8, 0.04, 0.11);

  // Subtle surface grain / chalky military paint breakup
  const speckleCount = Math.floor(size * 3.2);
  for (let i = 0; i < speckleCount; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 1 + rng() * 2.5;
    const dark = rng() < 0.52;
    aCtx.fillStyle = dark ? 'rgba(18,20,16,0.08)' : 'rgba(220,206,176,0.07)';
    aCtx.fillRect(x, y, w, w);
    const rv = dark ? 228 : 194;
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, y, w * 1.4, w * 1.4);
  }

  // Armor panel seams & weld grooves
  const cells = 4;
  const step = size / cells;
  aCtx.strokeStyle = 'rgba(18,18,14,0.34)';
  aCtx.lineWidth = Math.max(1, size / 256);
  rCtx.strokeStyle = 'rgb(156,156,156)'; // worn metallic seam edges catch subtle sheen
  rCtx.lineWidth = Math.max(1, size / 256);
  hCtx.strokeStyle = 'rgb(40,40,40)';
  hCtx.lineWidth = Math.max(2, size / 180);

  for (let c = 0; c <= cells; c++) {
    const p = c * step;
    aCtx.beginPath();
    aCtx.moveTo(p, 0);
    aCtx.lineTo(p, size);
    aCtx.moveTo(0, p);
    aCtx.lineTo(size, p);
    aCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(p, 0);
    rCtx.lineTo(p, size);
    rCtx.moveTo(0, p);
    rCtx.lineTo(size, p);
    rCtx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(p, 0);
    hCtx.lineTo(p, size);
    hCtx.moveTo(0, p);
    hCtx.lineTo(size, p);
    hCtx.stroke();
  }

  // Subtle edge highlight along panel tops (reads as bevels in shade)
  aCtx.strokeStyle = 'rgba(232,216,184,0.12)';
  aCtx.lineWidth = Math.max(1, size / 380);
  for (let c = 0; c < cells; c++) {
    const p = c * step + Math.max(2, size / 190);
    aCtx.beginPath();
    aCtx.moveTo(0, p);
    aCtx.lineTo(size, p);
    aCtx.stroke();
  }

  // Bolts / rivets near armor plate corners
  const rivetR = Math.max(1.2, size / 170);
  const inset = step * 0.08;
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      for (const [ox, oy] of [
        [inset, inset],
        [step - inset, inset],
        [inset, step - inset],
        [step - inset, step - inset],
        [step * 0.5, inset],
        [step * 0.5, step - inset],
      ]) {
        const px = cx * step + ox;
        const py = cy * step + oy;
        aCtx.fillStyle = 'rgba(24,24,20,0.42)';
        aCtx.beginPath();
        aCtx.arc(px, py, rivetR, 0, Math.PI * 2);
        aCtx.fill();

        hCtx.fillStyle = 'rgb(235,235,235)';
        hCtx.beginPath();
        hCtx.arc(px, py, rivetR * 1.15, 0, Math.PI * 2);
        hCtx.fill();

        rCtx.fillStyle = 'rgb(148,148,148)';
        rCtx.beginPath();
        rCtx.arc(px, py, rivetR * 1.2, 0, Math.PI * 2);
        rCtx.fill();
      }
    }
  }

  // Coastal sand dust / salt weathering gradient along bottom edge
  const dustGrad = aCtx.createLinearGradient(0, size * 0.65, 0, size);
  dustGrad.addColorStop(0, 'rgba(184,154,107,0)');
  dustGrad.addColorStop(1, 'rgba(184,154,107,0.28)');
  aCtx.fillStyle = dustGrad;
  aCtx.fillRect(0, size * 0.65, size, size * 0.35);

  const map = configureTex(new THREE.CanvasTexture(albedoCanvas), true, qCfg.anisotropy);
  const roughnessMap = configureTex(new THREE.CanvasTexture(roughCanvas), false, qCfg.anisotropy);
  const normalMap = qCfg.useNormalMaps
    ? buildNormalFromHeightCanvas(heightCanvas, size, 1.35, qCfg.anisotropy)
    : null;

  return { map, roughnessMap, normalMap };
}

function buildTreadTextureSet(qCfg, repeatX = 1, repeatY = 1) {
  const size = Math.min(512, qCfg.textureSize);
  const albedoCanvas = makeCanvas(size);
  const aCtx = albedoCanvas.getContext('2d');
  const heightCanvas = makeCanvas(size);
  const hCtx = heightCanvas.getContext('2d');

  // Dusty steel-rubber base between track pads
  aCtx.fillStyle = '#3b332a';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = 'rgb(45,45,45)';
  hCtx.fillRect(0, 0, size, size);

  // Heavy repeating track cleats / rubber pads
  const links = 8;
  const linkW = size / links;
  for (let i = 0; i < links; i++) {
    const x = i * linkW;
    const padW = linkW * 0.66;
    const padX = x + linkW * 0.17;

    // Outer steel track link frame
    aCtx.fillStyle = '#2d2f31';
    aCtx.fillRect(padX, 0, padW, size);
    hCtx.fillStyle = 'rgb(165,165,165)';
    hCtx.fillRect(padX, 0, padW, size);

    // Dual rubber chevron blocks with sandy groove center
    aCtx.fillStyle = '#1e2022';
    aCtx.fillRect(padX + linkW * 0.06, size * 0.08, padW - linkW * 0.12, size * 0.36);
    aCtx.fillRect(padX + linkW * 0.06, size * 0.56, padW - linkW * 0.12, size * 0.36);
    hCtx.fillStyle = 'rgb(245,245,245)';
    hCtx.fillRect(padX + linkW * 0.06, size * 0.08, padW - linkW * 0.12, size * 0.36);
    hCtx.fillRect(padX + linkW * 0.06, size * 0.56, padW - linkW * 0.12, size * 0.36);

    // Hinge pins between links
    aCtx.fillStyle = '#534f48';
    aCtx.fillRect(x, size * 0.44, linkW, size * 0.12);
    aCtx.fillStyle = '#8b7755';
    aCtx.fillRect(x + linkW * 0.04, size * 0.02, linkW * 0.11, size * 0.96);
  }

  const map = configureTex(new THREE.CanvasTexture(albedoCanvas), true, qCfg.anisotropy, repeatX, repeatY);
  const normalMap = qCfg.useNormalMaps
    ? buildNormalFromHeightCanvas(heightCanvas, size, 2.2, qCfg.anisotropy)
    : null;
  if (normalMap) normalMap.repeat.set(repeatX, repeatY);

  return { map, normalMap };
}

function buildGrilleTexture(size, anisotropy) {
  const s = Math.min(256, size);
  const c = makeCanvas(s);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#17191b';
  ctx.fillRect(0, 0, s, s);
  const slats = 12;
  const h = s / slats;
  for (let i = 0; i < slats; i++) {
    ctx.fillStyle = '#383d40';
    ctx.fillRect(0, i * h, s, h * 0.34);
    ctx.fillStyle = '#53595d';
    ctx.fillRect(0, i * h, s, h * 0.1);
  }
  ctx.fillStyle = '#2b2f31';
  ctx.fillRect(s * 0.48, 0, s * 0.04, s);
  return configureTex(new THREE.CanvasTexture(c), true, anisotropy);
}

function buildContactShadowTexture() {
  const size = 128;
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(18,14,10,0.68)');
  grad.addColorStop(0.55, 'rgba(18,14,10,0.42)');
  grad.addColorStop(1, 'rgba(18,14,10,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTrackBeltGeometry(length, height, width, endOffsetZ, uvScale = 2.4) {
  // Build a closed rounded-trapezoid loop in the YZ plane extruded along X
  const halfLen = length * 0.5;
  const rTop = height * 0.46;
  const cy = height * 0.5;
  const pts = [];
  const segsPerArc = 7;

  // Bottom flat run (rear -> front)
  const bMin = -halfLen + endOffsetZ;
  const bMax = halfLen - endOffsetZ;
  pts.push([bMin, 0.01]);
  pts.push([bMax, 0.01]);

  // Front idler arc (rising forward to +halfLen, then up to top)
  const fCx = halfLen - rTop;
  const fCy = cy + 0.04;
  for (let i = 0; i <= segsPerArc; i++) {
    const a = -Math.PI * 0.42 + (i / segsPerArc) * (Math.PI * 0.92);
    pts.push([fCx + Math.cos(a) * rTop, fCy + Math.sin(a) * rTop]);
  }

  // Top flat run (front -> rear)
  pts.push([bMax, height - 0.02]);
  pts.push([bMin, height - 0.02]);

  // Rear drive sprocket arc
  const rCx = -halfLen + rTop;
  const rCy = cy + 0.06;
  for (let i = 0; i <= segsPerArc; i++) {
    const a = Math.PI * 0.5 + (i / segsPerArc) * (Math.PI * 0.92);
    pts.push([rCx + Math.cos(a) * rTop, rCy + Math.sin(a) * rTop]);
  }

  // Close loop
  pts.push([pts[0][0], pts[0][1]]);

  const positions = [];
  const uvs = [];
  const indices = [];
  const halfW = width * 0.5;
  let arc = 0;

  for (let i = 0; i < pts.length; i++) {
    const [z, y] = pts[i];
    if (i > 0) {
      arc += Math.hypot(z - pts[i - 1][0], y - pts[i - 1][1]);
    }
    const u = (arc / (length * 2 + height * 2)) * uvScale;
    positions.push(-halfW, y, z, halfW, y, z);
    uvs.push(u, 0, u, 1);

    if (i < pts.length - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createWedgeGeometry(width, height, length, topBackOffset = 0, topFrontInset = 0) {
  // Trapezoidal armored wedge facing +Z
  const hw = width * 0.5;
  const hl = length * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hl, 0);
  shape.lineTo(hl, 0);
  shape.lineTo(hl - topFrontInset, height);
  shape.lineTo(-hl - topBackOffset, height);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  // Extrude runs along +Z; rotate so shape X maps to +Z (front) and depth centers on X
  geo.rotateY(-Math.PI / 2);
  geo.translate(hw, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function createMuzzleFlashMesh(scale = 1) {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffd578,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.18 * scale, 8, 6), mat);
  group.add(core);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17 * scale, 0.78 * scale, 7), mat);
  cone.rotation.x = Math.PI / 2;
  cone.position.z = 0.36 * scale;
  group.add(cone);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.14 * scale, 0.38 * scale, 10), mat);
  ring.material.side = THREE.DoubleSide;
  ring.position.z = 0.04 * scale;
  group.add(ring);
  group.visible = false;
  return { group, mat };
}

function createDetailedWheel(radius, width, rubberMat, rimMat, hubMat, boltGeo, boltPositions) {
  const wheel = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, rubberMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  // Subtle shoulder bevel bands on outer tire walls
  const wallGeo = new THREE.TorusGeometry(radius * 0.76, radius * 0.14, 6, 16);
  wallGeo.rotateY(Math.PI / 2);
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(wallGeo, rubberMat);
    wall.position.x = s * (width * 0.44);
    wheel.add(wall);
  }

  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width * 1.04, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(rim);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.28, width * 1.16, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, hubMat);
  wheel.add(hub);

  if (boltGeo && boltPositions) {
    for (const s of [-1, 1]) {
      for (const [by, bz] of boltPositions) {
        const bolt = new THREE.Mesh(boltGeo, hubMat);
        bolt.position.set(s * (width * 0.54), by, bz);
        wheel.add(bolt);
      }
    }
  }
  mergeStaticSubtree(wheel);
  return { wheel, geos: [] };
}

export function createVehicleLibrary({ qualityId = 'medium' } = {}) {
  const MAX_POOL_PER_TYPE = 6;
  const pool = new Map();
  let activeQualityId = qualityId;
  let texCache = null;
  const sharedShadowTex = buildContactShadowTexture();

  function clearPool() {
    for (const list of pool.values()) {
      for (const model of list) {
        disposeVehicleInstance(model);
      }
    }
    pool.clear();
  }

  function disposeTexCache() {
    if (!texCache) return;
    for (const entry of Object.values(texCache)) {
      if (!entry) continue;
      if (entry.isTexture) {
        entry.dispose();
      } else {
        if (entry.map) entry.map.dispose();
        if (entry.roughnessMap) entry.roughnessMap.dispose();
        if (entry.normalMap) entry.normalMap.dispose();
      }
    }
    texCache = null;
  }

  function ensureTextures() {
    if (texCache) return texCache;
    const qCfg = VEHICLE_QUALITY[activeQualityId] || VEHICLE_QUALITY.medium;
    texCache = {
      jeepArmor: buildArmorTextureSet(VEHICLE_SPECS.jeep.palette, qCfg, VEHICLE_CAMO_SEED + 11),
      tankArmor: buildArmorTextureSet(VEHICLE_SPECS.tank.palette, qCfg, VEHICLE_CAMO_SEED + 37),
      siegeArmor: buildArmorTextureSet(VEHICLE_SPECS.siege_tank.palette, qCfg, VEHICLE_CAMO_SEED + 83),
      tread: buildTreadTextureSet(qCfg, 3.0, 1.0),
      grille: buildGrilleTexture(qCfg.textureSize, qCfg.anisotropy),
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

  function makeVehicleMaterials(typeId, armorSet, palette, grilleTex, treadTex) {
    const qCfg = VEHICLE_QUALITY[activeQualityId] || VEHICLE_QUALITY.medium;
    const flashMaterials = [];
    const baseColors = [];
    const track = (mat) => {
      mat.envMapIntensity = qCfg.envMapIntensity;
      flashMaterials.push(mat);
      baseColors.push(mat.color.getHex());
      return mat;
    };

    const armorMat = track(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: armorSet.map,
      roughnessMap: armorSet.roughnessMap,
      normalMap: armorSet.normalMap || null,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 1.0,
      metalness: 0.14,
    }));

    const accentMat = track(new THREE.MeshStandardMaterial({
      color: palette.accent,
      roughness: 0.62,
      metalness: 0.28,
    }));

    const steelMat = track(new THREE.MeshStandardMaterial({
      color: palette.steel,
      roughness: 0.38,
      metalness: 0.78,
    }));

    const rubberMat = track(new THREE.MeshStandardMaterial({
      color: palette.rubber,
      roughness: 0.92,
      metalness: 0.04,
    }));

    const canvasMat = track(new THREE.MeshStandardMaterial({
      color: palette.canvas,
      roughness: 0.95,
      metalness: 0.0,
    }));

    const grilleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: grilleTex,
      roughness: 0.62,
      metalness: 0.58,
      envMapIntensity: qCfg.envMapIntensity * 0.6,
    });

    const glassMat = new THREE.MeshStandardMaterial({
      color: palette.glass,
      roughness: 0.14,
      metalness: 0.68,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: qCfg.envMapIntensity * 1.6,
    });

    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff5dc,
      emissive: palette.headlight,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.1,
    });

    const taillightMat = new THREE.MeshStandardMaterial({
      color: palette.taillight,
      emissive: palette.taillight,
      emissiveIntensity: 1.1,
      roughness: 0.35,
      metalness: 0.1,
    });

    let treadMat = null;
    let treadMapClone = null;
    let treadNormalClone = null;
    if (treadTex) {
      treadMapClone = treadTex.map.clone();
      treadMapClone.needsUpdate = true;
      if (treadTex.normalMap) {
        treadNormalClone = treadTex.normalMap.clone();
        treadNormalClone.needsUpdate = true;
      }
      treadMat = track(new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: treadMapClone,
        normalMap: treadNormalClone,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughness: 0.93,
        metalness: 0.08,
        side: THREE.DoubleSide,
      }));
    }

    const extraMats = [grilleMat, glassMat, headlightMat, taillightMat];
    return {
      armorMat,
      accentMat,
      steelMat,
      rubberMat,
      canvasMat,
      grilleMat,
      glassMat,
      headlightMat,
      taillightMat,
      treadMat,
      treadMapClone,
      treadNormalClone,
      flashMaterials,
      baseColors,
      allMaterials: [...flashMaterials, ...extraMats],
      qCfg,
    };
  }

  function addContactShadow(root, scaleX, scaleZ, qCfg) {
    if (qCfg && qCfg.contactShadow === false) return null;
    const mat = new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const geo = new THREE.PlaneGeometry(scaleX, scaleZ);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.04;
    mesh.name = 'VehicleContactShadow';
    mesh.frustumCulled = false;
    root.add(mesh);
    return { mesh, geo, mat };
  }

  function setShadowsRecursively(obj, cast, receive) {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.frustumCulled = false;
        if (child.name !== 'VehicleContactShadow') {
          child.castShadow = cast;
          child.receiveShadow = receive;
        }
      }
    });
  }

  function buildJeep(cfg, mats, enemyId) {
    const spec = VEHICLE_SPECS.jeep;
    const detail = mats.qCfg.secondaryDetail !== false;
    const root = new THREE.Group();
    root.name = `Jeep_${enemyId}`;
    const hullGroup = new THREE.Group();
    root.add(hullGroup);
    const extraGeos = [];
    const shadow = addContactShadow(root, spec.shadowScale[0], spec.shadowScale[1], mats.qCfg);

    // Armored lower tub & chassis rails
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.34, 3.55), mats.steelMat);
    tub.position.set(0, 0.56, 0);
    hullGroup.add(tub);

    // Main body lower doors/panels
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.52, 3.45), mats.armorMat);
    body.position.set(0, 0.96, -0.05);
    hullGroup.add(body);

    // Sloped hood facing +Z
    const hoodGeo = createWedgeGeometry(1.62, 0.28, 1.38, 0, 0.22);
    extraGeos.push(hoodGeo);
    const hood = new THREE.Mesh(hoodGeo, mats.armorMat);
    hood.position.set(0, 1.18, 0.98);
    hullGroup.add(hood);

    // Hood air intake scoop
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.48), mats.steelMat);
    scoop.position.set(0, 1.44, 0.96);
    hullGroup.add(scoop);

    // Recessed slatted radiator grille + headlights + front steel bullbar
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.46), mats.grilleMat);
    grille.position.set(0, 0.98, 1.69);
    hullGroup.add(grille);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.24, 0.32), mats.steelMat);
    bumper.position.set(0, 0.68, 1.82);
    hullGroup.add(bumper);

    const bullbarL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.58, 6), mats.steelMat);
    bullbarL.position.set(-0.56, 1.0, 1.86);
    const bullbarR = bullbarL.clone();
    bullbarR.position.x = 0.56;
    const bullbarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.18, 6), mats.steelMat);
    bullbarTop.rotation.z = Math.PI / 2;
    bullbarTop.position.set(0, 1.24, 1.86);
    hullGroup.add(bullbarL, bullbarR, bullbarTop);

    // Tow shackles on front bumper
    for (const sx of [-0.52, 0.52]) {
      const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.024, 6, 8), mats.accentMat);
      shackle.position.set(sx, 0.66, 2.0);
      hullGroup.add(shackle);
    }

    // Twin warm headlights + rear brake lights
    const lampGeo = new THREE.BoxGeometry(0.24, 0.16, 0.06);
    const tailGeo = new THREE.BoxGeometry(0.22, 0.12, 0.05);
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(lampGeo, mats.headlightMat);
      hl.position.set(sx, 1.02, 1.71);
      hullGroup.add(hl);

      const tl = new THREE.Mesh(tailGeo, mats.taillightMat);
      tl.position.set(sx, 1.02, -1.78);
      hullGroup.add(tl);
    }

    // Rear bumper
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.2, 0.24), mats.steelMat);
    rearBumper.position.set(0, 0.64, -1.82);
    hullGroup.add(rearBumper);

    // Flared wheel-arch fenders over all 4 tires
    const fenderGeo = new THREE.BoxGeometry(0.32, 0.14, 1.06);
    for (const [fx, fz] of [[-0.9, 1.24], [0.9, 1.24], [-0.9, -1.24], [0.9, -1.24]]) {
      const fender = new THREE.Mesh(fenderGeo, mats.armorMat);
      fender.position.set(fx, 1.02, fz);
      hullGroup.add(fender);
    }

    // Open armored cab frame, angled split windshield & ballistic glass
    const windshieldPivot = new THREE.Group();
    windshieldPivot.position.set(0, 1.48, 0.36);
    windshieldPivot.rotation.x = -0.26;
    const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 0.09), mats.armorMat);
    windshieldPivot.add(wsFrame);
    for (const sx of [-0.39, 0.39]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.42), mats.glassMat);
      pane.position.set(sx, 0.02, 0.05);
      windshieldPivot.add(pane);
    }
    hullGroup.add(windshieldPivot);

    // Tubular roll cage bars framing roof & open rear gun bay
    const postGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6);
    for (const [px, pz] of [[-0.78, -0.35], [0.78, -0.35], [-0.78, -1.52], [0.78, -1.52]]) {
      const post = new THREE.Mesh(postGeo, mats.steelMat);
      post.position.set(px, 1.56, pz);
      hullGroup.add(post);
    }
    const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, 1.4), mats.armorMat);
    roofPlate.position.set(0, 1.9, -0.45);
    hullGroup.add(roofPlate);
    const rearBar = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.07, 0.07), mats.steelMat);
    rearBar.position.set(0, 1.9, -1.52);
    hullGroup.add(rearBar);
    for (const sx of [-0.78, 0.78]) {
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.2), mats.steelMat);
      sideBar.position.set(sx, 1.9, -0.96);
      hullGroup.add(sideBar);
    }

    // Interior seats & dashboard silhouette
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.32, 0.28), mats.steelMat);
    dash.position.set(0, 1.26, 0.26);
    hullGroup.add(dash);
    for (const sx of [-0.42, 0.42]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.44), mats.canvasMat);
      seat.position.set(sx, 1.38, -0.38);
      hullGroup.add(seat);
    }

    // Stowage: jerry cans & ammo crate on rear deck + rear-mounted spare tire (MED+)
    if (detail) {
      const jerryGeo = new THREE.BoxGeometry(0.24, 0.38, 0.32);
      const jerryA = new THREE.Mesh(jerryGeo, mats.accentMat);
      jerryA.position.set(-0.62, 1.38, -1.32);
      const jerryB = new THREE.Mesh(jerryGeo, mats.canvasMat);
      jerryB.position.set(0.62, 1.38, -1.32);
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.42), mats.canvasMat);
      crate.position.set(0, 1.34, -1.32);
      hullGroup.add(jerryA, jerryB, crate);
    }

    // 4 deep-treaded off-road wheels spinning on axle
    const boltGeo = detail ? new THREE.BoxGeometry(0.04, 0.04, 0.04) : null;
    const boltOffsets = detail ? [] : null;
    if (detail) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        boltOffsets.push([Math.cos(a) * 0.16, Math.sin(a) * 0.16]);
      }
    }
    const wheels = [];
    for (const [wx, wz] of [
      [-spec.halfTrack, spec.halfWheelbase],
      [spec.halfTrack, spec.halfWheelbase],
      [-spec.halfTrack, -spec.halfWheelbase],
      [spec.halfTrack, -spec.halfWheelbase],
    ]) {
      const wBuilt = createDetailedWheel(
        spec.wheelRadius,
        0.34,
        mats.rubberMat,
        mats.armorMat,
        mats.steelMat,
        boltGeo,
        boltOffsets,
      );
      wBuilt.wheel.position.set(wx, spec.wheelRadius, wz);
      hullGroup.add(wBuilt.wheel);
      wheels.push(wBuilt.wheel);
      extraGeos.push(...wBuilt.geos);
    }

    if (detail) {
      // Rear-mounted spare tire
      const spare = createDetailedWheel(0.36, 0.26, mats.rubberMat, mats.armorMat, mats.steelMat, null, null);
      spare.wheel.rotation.y = Math.PI / 2;
      spare.wheel.position.set(0, 1.24, -1.86);
      hullGroup.add(spare.wheel);
      extraGeos.push(...spare.geos, boltGeo);
    }

    // Whip radio antenna (MED+)
    let antennaPivot = null;
    if (detail) {
      antennaPivot = new THREE.Group();
      antennaPivot.position.set(-0.74, 1.9, -1.48);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 1.55, 5), mats.steelMat);
      antenna.position.y = 0.78;
      antennaPivot.add(antenna);
      hullGroup.add(antennaPivot);
    }

    // Roof ring-mounted rotating Heavy MG turret
    const turretPivot = new THREE.Group();
    turretPivot.position.set(0, 1.96, -0.52);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.12, 12), mats.steelMat);
    turretPivot.add(ring);
    const pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.36, 8), mats.steelMat);
    pintle.position.y = 0.18;
    turretPivot.add(pintle);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.07), mats.armorMat);
    shield.position.set(0, 0.34, 0.26);
    turretPivot.add(shield);

    const barrelRecoilGroup = new THREE.Group();
    barrelRecoilGroup.position.set(0, 0.36, 0.12);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.62), mats.steelMat);
    barrelRecoilGroup.add(receiver);
    const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.24), mats.canvasMat);
    ammoBox.position.set(-0.16, -0.02, -0.02);
    barrelRecoilGroup.add(ammoBox);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.92, 8), mats.steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.68);
    barrelRecoilGroup.add(barrel);

    const muzzleAnchor = new THREE.Object3D();
    muzzleAnchor.position.set(0, 0.02, 1.18);
    barrelRecoilGroup.add(muzzleAnchor);

    const flash = createMuzzleFlashMesh(0.75);
    flash.group.position.copy(muzzleAnchor.position);
    barrelRecoilGroup.add(flash.group);

    turretPivot.add(barrelRecoilGroup);
    hullGroup.add(turretPivot);

    mergeStaticSubtree(barrelRecoilGroup, [muzzleAnchor, flash.group]);
    mergeStaticSubtree(turretPivot, [barrelRecoilGroup]);
    mergeStaticSubtree(hullGroup, [turretPivot, antennaPivot, ...wheels]);

    setShadowsRecursively(hullGroup, mats.qCfg.castShadow, mats.qCfg.receiveShadow);

    return {
      root,
      hullGroup,
      turretPivot,
      barrelRecoilGroup,
      muzzleAnchor,
      muzzleFlash: flash.group,
      muzzleFlashMat: flash.mat,
      wheels,
      antennaPivot,
      treadMapClone: null,
      treadNormalClone: null,
      spec,
      shadow,
      flashMaterials: mats.flashMaterials,
      baseColors: mats.baseColors,
      extraMats: [...mats.allMaterials, flash.mat],
      extraGeos,
      isArticulatedVehicle: true,
    };
  }

  function buildTank(typeId, cfg, mats, enemyId) {
    const spec = VEHICLE_SPECS[typeId];
    const isBoss = typeId === 'siege_tank';
    const S = isBoss ? 1.36 : 1.0;
    const detail = mats.qCfg.secondaryDetail !== false;

    const root = new THREE.Group();
    root.name = isBoss ? `SiegeTank_${enemyId}` : `Tank_${enemyId}`;
    const hullGroup = new THREE.Group();
    root.add(hullGroup);
    const extraGeos = [];
    const shadow = addContactShadow(root, spec.shadowScale[0], spec.shadowScale[1], mats.qCfg);

    // Continuous looping track belts + 7 dual roadwheels + idler + sprocket per side
    const trackLen = 4.95 * S;
    const trackH = 0.86 * S;
    const trackW = 0.66 * S;
    const trackX = 1.29 * S;
    const beltGeo = createTrackBeltGeometry(trackLen, trackH, trackW, 0.42 * S, isBoss ? 2.8 : 2.3);
    extraGeos.push(beltGeo);

    const wheels = [];
    const roadWheelGeo = new THREE.CylinderGeometry(0.32 * S, 0.32 * S, trackW * 0.88, 12);
    roadWheelGeo.rotateZ(Math.PI / 2);
    const roadHubGeo = new THREE.CylinderGeometry(0.14 * S, 0.14 * S, trackW * 0.96, 8);
    roadHubGeo.rotateZ(Math.PI / 2);
    const sprocketGeo = new THREE.CylinderGeometry(0.32 * S, 0.32 * S, trackW * 0.9, 10);
    sprocketGeo.rotateZ(Math.PI / 2);
    extraGeos.push(roadWheelGeo, roadHubGeo, sprocketGeo);

    const rwCount = 7;
    const roadWheelCount = rwCount * 2;
    const sprocketCount = 4;
    const roadWheelInst = new THREE.InstancedMesh(roadWheelGeo, mats.rubberMat, roadWheelCount);
    roadWheelInst.frustumCulled = false;
    const roadHubInst = new THREE.InstancedMesh(roadHubGeo, mats.steelMat, roadWheelCount);
    roadHubInst.frustumCulled = false;
    const sprocketInst = new THREE.InstancedMesh(sprocketGeo, mats.steelMat, sprocketCount);
    sprocketInst.frustumCulled = false;
    hullGroup.add(roadWheelInst, roadHubInst, sprocketInst);

    const wheelDummy = new THREE.Object3D();
    let rwIdx = 0;
    let spIdx = 0;

    for (const side of [-1, 1]) {
      const belt = new THREE.Mesh(beltGeo, mats.treadMat);
      belt.position.set(side * trackX, 0.0, 0);
      hullGroup.add(belt);

      // 7 roadwheels flush inside lower track run (batched via InstancedMesh!)
      for (let i = 0; i < rwCount; i++) {
        const z = (-1.78 + (i / (rwCount - 1)) * 3.56) * S;
        const pos = new THREE.Vector3(side * trackX, 0.33 * S, z);
        wheels.push({ pos, rotation: { x: 0 }, kind: 'road', idx: rwIdx++ });
      }

      // Front raised idler & rear drive sprocket (batched via InstancedMesh!)
      for (const [endZ, endY] of [[2.08 * S, 0.46 * S], [-2.08 * S, 0.48 * S]]) {
        const pos = new THREE.Vector3(side * trackX, endY, endZ);
        wheels.push({ pos, rotation: { x: 0 }, kind: 'sprocket', idx: spIdx++ });
      }

      // Upper fender deck over track
      const fenderDeck = new THREE.Mesh(
        new THREE.BoxGeometry(0.84 * S, 0.1 * S, 5.25 * S),
        mats.armorMat,
      );
      fenderDeck.position.set(side * (trackX + 0.02 * S), 0.96 * S, 0.02 * S);
      hullGroup.add(fenderDeck);

      // Segmented reactive armor side skirts (ERA blocks!)
      const skirtTiles = isBoss ? 8 : 7;
      const tileLen = (4.65 * S) / skirtTiles;
      for (let i = 0; i < skirtTiles; i++) {
        const tz = (-2.1 + (i + 0.5) * (4.3 / skirtTiles)) * S;
        const tile = new THREE.Mesh(
          new THREE.BoxGeometry(0.11 * S, (isBoss ? 0.56 : 0.44) * S, tileLen * 0.91),
          i === 0 && isBoss ? mats.accentMat : mats.armorMat,
        );
        tile.position.set(side * (trackX + 0.41 * S), (isBoss ? 0.7 : 0.76) * S, tz);
        tile.rotation.z = side * -0.09;
        hullGroup.add(tile);
      }

      // Rubber mudflap front & rear
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.76 * S, 0.34 * S, 0.07 * S), mats.rubberMat);
      flap.position.set(side * trackX, 0.76 * S, 2.6 * S);
      flap.rotation.x = -0.22;
      hullGroup.add(flap);
    }

    // Sloped main armored hull chassis
    const hullBase = new THREE.Mesh(
      new THREE.BoxGeometry(2.26 * S, 0.66 * S, 4.7 * S),
      mats.armorMat,
    );
    hullBase.position.set(0, 0.74 * S, -0.08 * S);
    hullGroup.add(hullBase);

    // Angled front glacis armor plate (signature Merkava/Challenger wedge nose!)
    const glacisGeo = createWedgeGeometry(2.58 * S, 0.54 * S, 1.48 * S, 0, 0.98 * S);
    extraGeos.push(glacisGeo);
    const glacis = new THREE.Mesh(glacisGeo, mats.armorMat);
    glacis.position.set(0, 0.54 * S, 2.0 * S);
    hullGroup.add(glacis);

    // Lower sloped belly plate
    const belly = new THREE.Mesh(new THREE.BoxGeometry(2.1 * S, 0.42 * S, 0.78 * S), mats.steelMat);
    belly.position.set(0, 0.42 * S, 2.52 * S);
    belly.rotation.x = -0.52;
    hullGroup.add(belly);

    // Boss heavy front dozer / assault plow wedge + steel mounting struts
    if (isBoss) {
      const plow = new THREE.Mesh(new THREE.BoxGeometry(3.48 * S, 0.48 * S, 0.24 * S), mats.steelMat);
      plow.position.set(0, 0.38 * S, 2.95 * S);
      plow.rotation.x = 0.28;
      hullGroup.add(plow);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.5 * S, 0.1 * S, 0.26 * S), mats.accentMat);
      stripe.position.set(0, 0.52 * S, 2.99 * S);
      stripe.rotation.x = 0.28;
      hullGroup.add(stripe);
      for (const sx of [-0.92 * S, 0.92 * S]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.2 * S, 0.18 * S, 0.62 * S), mats.steelMat);
        strut.position.set(sx, 0.36 * S, 2.66 * S);
        hullGroup.add(strut);
      }
    }

    // Driver's hatch & periscope blocks on front hull roof
    const driverHatch = new THREE.Mesh(new THREE.BoxGeometry(0.68 * S, 0.1 * S, 0.58 * S), mats.armorMat);
    driverHatch.position.set(0, 1.12 * S, 1.56 * S);
    hullGroup.add(driverHatch);
    const periscope = new THREE.Mesh(new THREE.BoxGeometry(0.42 * S, 0.08 * S, 0.12 * S), mats.glassMat);
    periscope.position.set(0, 1.18 * S, 1.82 * S);
    hullGroup.add(periscope);

    // Armored headlights (seated directly on upper front fender corners) & tow shackles
    for (const sx of [-1.28 * S, 1.28 * S]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24 * S, 0.16 * S, 0.1 * S), mats.headlightMat);
      hl.position.set(sx, 1.09 * S, 2.26 * S);
      hullGroup.add(hl);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32 * S, 0.22 * S, 0.22 * S), mats.steelMat);
      guard.position.set(sx, 1.09 * S, 2.18 * S);
      hullGroup.add(guard);

      const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.09 * S, 0.028 * S, 6, 8), mats.steelMat);
      shackle.position.set(sx * 0.68, 0.52 * S, 2.74 * S);
      hullGroup.add(shackle);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22 * S, 0.1 * S, 0.06 * S), mats.taillightMat);
      tl.position.set(sx * 0.84, 0.96 * S, -2.56 * S);
      hullGroup.add(tl);
    }

    // Raised rear engine deck with louvered radiator grilles & twin exhaust hoods
    const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(2.3 * S, 0.24 * S, 1.48 * S), mats.armorMat);
    engineDeck.position.set(0, 1.14 * S, -1.72 * S);
    hullGroup.add(engineDeck);
    for (const gx of [-0.62 * S, 0.62 * S]) {
      const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.86 * S, 0.92 * S), mats.grilleMat);
      grille.rotation.x = -Math.PI / 2;
      grille.position.set(gx, 1.27 * S, -1.76 * S);
      hullGroup.add(grille);

      const exhaust = new THREE.Mesh(new THREE.BoxGeometry(0.42 * S, 0.2 * S, 0.28 * S), mats.steelMat);
      exhaust.position.set(gx * 1.18, 0.98 * S, -2.48 * S);
      hullGroup.add(exhaust);
    }

    // Accent recognition chevron / boss command trim along upper fenders
    for (const sx of [-1.42 * S, 1.42 * S]) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.1 * S, 0.1 * S, 1.55 * S),
        mats.accentMat,
      );
      trim.position.set(sx, 1.0 * S, 1.45 * S);
      hullGroup.add(trim);
    }

    // --- Independently Rotating Wedge-Shaped Composite Turret ---
    const turretPivot = new THREE.Group();
    turretPivot.position.set(0, 1.12 * S, -0.05 * S);

    // Turret ring collar
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.18 * S, 1.22 * S, 0.16 * S, 16), mats.steelMat);
    ring.position.y = 0.08 * S;
    turretPivot.add(ring);

    // Main turret core body
    const turretBody = new THREE.Mesh(
      new THREE.BoxGeometry((isBoss ? 2.48 : 2.16) * S, (isBoss ? 0.72 : 0.62) * S, 2.35 * S),
      mats.armorMat,
    );
    turretBody.position.set(0, 0.44 * S, -0.15 * S);
    turretPivot.add(turretBody);

    // Angled front composite cheek wedges (iconic modern MBT silhouette)
    const cheekGeo = createWedgeGeometry(0.95 * S, (isBoss ? 0.68 : 0.58) * S, 0.98 * S, 0, 0.46 * S);
    extraGeos.push(cheekGeo);
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, mats.armorMat);
      cheek.position.set(side * 0.76 * S, 0.15 * S, 0.85 * S);
      cheek.rotation.y = side * -0.24;
      turretPivot.add(cheek);
    }

    // Rear turret bustle + slatted stowage rack + rolled canvas tarp
    const bustle = new THREE.Mesh(
      new THREE.BoxGeometry((isBoss ? 2.26 : 1.98) * S, 0.52 * S, 1.15 * S),
      mats.armorMat,
    );
    bustle.position.set(0, 0.48 * S, -1.62 * S);
    turretPivot.add(bustle);

    const bustleRack = new THREE.Mesh(
      new THREE.BoxGeometry((isBoss ? 2.0 : 1.72) * S, 0.34 * S, 0.46 * S),
      mats.steelMat,
    );
    bustleRack.position.set(0, 0.52 * S, -2.32 * S);
    turretPivot.add(bustleRack);

    const tarpRoll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16 * S, 0.16 * S, 1.32 * S, 8),
      mats.canvasMat,
    );
    tarpRoll.rotation.z = Math.PI / 2;
    tarpRoll.position.set(0, 0.78 * S, -2.02 * S);
    turretPivot.add(tarpRoll);

    // Commander cupola + gunner thermal sight box with glowing optic lens
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.36 * S, 0.4 * S, 0.24 * S, 10), mats.armorMat);
    cupola.position.set(-0.56 * S, 0.86 * S, -0.22 * S);
    turretPivot.add(cupola);
    const opticMat = new THREE.MeshStandardMaterial({
      color: spec.palette.optic,
      emissive: spec.palette.optic,
      emissiveIntensity: 1.35,
      roughness: 0.18,
      metalness: 0.5,
    });
    const gunnerSight = new THREE.Mesh(new THREE.BoxGeometry(0.46 * S, 0.3 * S, 0.52 * S), mats.steelMat);
    gunnerSight.position.set(0.58 * S, 0.88 * S, 0.32 * S);
    turretPivot.add(gunnerSight);
    const sightLens = new THREE.Mesh(new THREE.PlaneGeometry(0.32 * S, 0.16 * S), opticMat);
    sightLens.position.set(0.58 * S, 0.89 * S, 0.59 * S);
    turretPivot.add(sightLens);

    // Roof pintle MG on commander hatch
    const pintlePost = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * S, 0.05 * S, 0.28 * S, 6), mats.steelMat);
    pintlePost.position.set(-0.56 * S, 1.06 * S, -0.02 * S);
    const roofMg = new THREE.Mesh(new THREE.BoxGeometry(0.1 * S, 0.11 * S, 0.82 * S), mats.steelMat);
    roofMg.position.set(-0.56 * S, 1.2 * S, 0.24 * S);
    turretPivot.add(pintlePost, roofMg);

    // Boss extra turret recognition mast & accent stripes
    if (isBoss) {
      const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(2.58 * S, 0.14 * S, 1.9 * S), mats.accentMat);
      sideStripe.position.set(0, 0.68 * S, -0.35 * S);
      turretPivot.add(sideStripe);
      const commMast = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * S, 0.07 * S, 0.9 * S, 8), mats.steelMat);
      commMast.position.set(0.84 * S, 1.18 * S, -1.35 * S);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11 * S, 8, 6), opticMat);
      beacon.position.set(0.84 * S, 1.66 * S, -1.35 * S);
      turretPivot.add(commMast, beacon);
    }

    // Twin 3-tube smoke grenade discharger banks & whip antenna (MED+)
    let antennaPivot = null;
    if (detail) {
      const tubeGeo = new THREE.CylinderGeometry(0.045 * S, 0.05 * S, 0.34 * S, 6);
      for (const side of [-1, 1]) {
        for (let t = 0; t < 3; t++) {
          const tube = new THREE.Mesh(tubeGeo, mats.steelMat);
          tube.position.set(side * (isBoss ? 1.24 : 1.08) * S, 0.48 * S, (0.58 - t * 0.14) * S);
          tube.rotation.x = 0.82;
          tube.rotation.z = side * -0.45;
          turretPivot.add(tube);
        }
      }

      antennaPivot = new THREE.Group();
      antennaPivot.position.set(-0.88 * S, 0.78 * S, -1.68 * S);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * S, 0.025 * S, 1.9 * S, 5), mats.steelMat);
      ant.position.y = 0.95 * S;
      antennaPivot.add(ant);
      turretPivot.add(antennaPivot);
    }

    // Armored gun mantlet + recoiling main cannon barrel with bore evacuator
    const mantlet = new THREE.Mesh(
      new THREE.BoxGeometry(0.76 * S, 0.48 * S, 0.56 * S),
      mats.steelMat,
    );
    mantlet.position.set(0, 0.46 * S, 1.18 * S);
    turretPivot.add(mantlet);

    const barrelRecoilGroup = new THREE.Group();
    barrelRecoilGroup.position.set(0, 0.46 * S, 1.38 * S);

    const barrelLen = (isBoss ? 3.55 : 3.1) * S;
    const barrelMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095 * S, 0.135 * S, barrelLen, 12),
      mats.armorMat,
    );
    barrelMesh.rotation.x = Math.PI / 2;
    barrelMesh.position.z = barrelLen * 0.5;
    barrelRecoilGroup.add(barrelMesh);

    // Thermal sleeve collar rings + mid-barrel bore evacuator bulge
    const evacuator = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165 * S, 0.155 * S, 0.72 * S, 12),
      mats.steelMat,
    );
    evacuator.rotation.x = Math.PI / 2;
    evacuator.position.z = barrelLen * 0.46;
    barrelRecoilGroup.add(evacuator);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13 * S, 0.13 * S, 0.22 * S, 10),
      isBoss ? mats.accentMat : mats.steelMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.z = barrelLen - 0.12 * S;
    barrelRecoilGroup.add(collar);

    // Dark recessed muzzle bore ring at barrel tip
    const bore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072 * S, 0.072 * S, 0.06 * S, 10),
      mats.rubberMat,
    );
    bore.rotation.x = Math.PI / 2;
    bore.position.z = barrelLen + 0.01;
    barrelRecoilGroup.add(bore);

    const muzzleAnchor = new THREE.Object3D();
    muzzleAnchor.position.set(0, 0, barrelLen + 0.08 * S);
    barrelRecoilGroup.add(muzzleAnchor);

    const flash = createMuzzleFlashMesh(isBoss ? 2.15 : 1.55);
    flash.group.position.copy(muzzleAnchor.position);
    barrelRecoilGroup.add(flash.group);

    function syncWheels() {
      for (let i = 0; i < wheels.length; i++) {
        const w = wheels[i];
        wheelDummy.position.copy(w.pos);
        wheelDummy.rotation.set(w.rotation.x, 0, 0);
        wheelDummy.scale.setScalar(1);
        wheelDummy.updateMatrix();
        if (w.kind === 'road') {
          roadWheelInst.setMatrixAt(w.idx, wheelDummy.matrix);
          roadHubInst.setMatrixAt(w.idx, wheelDummy.matrix);
        } else {
          sprocketInst.setMatrixAt(w.idx, wheelDummy.matrix);
        }
      }
      roadWheelInst.instanceMatrix.needsUpdate = true;
      roadHubInst.instanceMatrix.needsUpdate = true;
      sprocketInst.instanceMatrix.needsUpdate = true;
    }
    syncWheels();

    turretPivot.add(barrelRecoilGroup);
    hullGroup.add(turretPivot);

    mergeStaticSubtree(barrelRecoilGroup, [muzzleAnchor, flash.group]);
    mergeStaticSubtree(turretPivot, [barrelRecoilGroup, antennaPivot]);
    mergeStaticSubtree(hullGroup, [turretPivot, roadWheelInst, roadHubInst, sprocketInst]);

    setShadowsRecursively(hullGroup, mats.qCfg.castShadow, mats.qCfg.receiveShadow);

    return {
      root,
      hullGroup,
      turretPivot,
      barrelRecoilGroup,
      muzzleAnchor,
      muzzleFlash: flash.group,
      muzzleFlashMat: flash.mat,
      wheels,
      syncWheels,
      antennaPivot,
      treadMapClone: mats.treadMapClone,
      treadNormalClone: mats.treadNormalClone,
      spec,
      shadow,
      flashMaterials: mats.flashMaterials,
      baseColors: mats.baseColors,
      extraMats: [...mats.allMaterials, opticMat, flash.mat],
      extraGeos,
      isArticulatedVehicle: true,
    };
  }

  function createVehicleModel(typeId, cfg, enemyId) {
    const spec = VEHICLE_SPECS[typeId];
    if (!spec) return null;

    const list = pool.get(typeId);
    while (list && list.length > 0) {
      const pooled = list.pop();
      if (pooled._qualityId === activeQualityId) {
        const prefix = typeId === 'jeep' ? 'Jeep' : (typeId === 'siege_tank' ? 'SiegeTank' : 'Tank');
        pooled.root.name = `${prefix}_${enemyId}`;
        pooled.qCfg = VEHICLE_QUALITY[activeQualityId] || VEHICLE_QUALITY.medium;
        return pooled;
      }
      disposeVehicleInstance(pooled);
    }

    const tex = ensureTextures();
    const armorSet =
      typeId === 'jeep' ? tex.jeepArmor : (typeId === 'siege_tank' ? tex.siegeArmor : tex.tankArmor);
    const mats = makeVehicleMaterials(
      typeId,
      armorSet,
      spec.palette,
      tex.grille,
      typeId === 'jeep' ? null : tex.tread,
    );

    const model = typeId === 'jeep'
      ? buildJeep(cfg, mats, enemyId)
      : buildTank(typeId, cfg, mats, enemyId);
    if (model) {
      model.typeId = typeId;
      model._qualityId = activeQualityId;
      model.qCfg = VEHICLE_QUALITY[activeQualityId] || VEHICLE_QUALITY.medium;
      model.baseBarrelZ = model.barrelRecoilGroup ? model.barrelRecoilGroup.position.z : 0;
    }
    return model;
  }

  function releaseVehicleInstance(model) {
    if (!model || !model.isArticulatedVehicle) return;
    if (model._qualityId !== activeQualityId || !model.typeId) {
      disposeVehicleInstance(model);
      return;
    }
    let list = pool.get(model.typeId);
    if (!list) {
      list = [];
      pool.set(model.typeId, list);
    }
    if (list.length >= MAX_POOL_PER_TYPE) {
      disposeVehicleInstance(model);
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
    if (model.wheels) {
      for (const w of model.wheels) {
        w.rotation.x = 0;
      }
      if (model.syncWheels) model.syncWheels();
    }
    if (model.turretPivot) {
      model.turretPivot.rotation.set(0, 0, 0);
    }
    if (model.barrelRecoilGroup) {
      model.barrelRecoilGroup.position.z = model.baseBarrelZ ?? 0;
    }
    if (model.muzzleFlash) {
      model.muzzleFlash.visible = false;
    }
    if (model.muzzleFlashMat) {
      model.muzzleFlashMat.opacity = 0.95;
    }
    if (model.antennaPivot) {
      model.antennaPivot.rotation.set(0, 0, 0);
    }
    if (model.treadMapClone) {
      model.treadMapClone.offset.set(0, 0);
    }
    if (model.treadNormalClone) {
      model.treadNormalClone.offset.set(0, 0);
    }
    if (model.shadow) {
      if (model.shadow.mat) model.shadow.mat.opacity = 0.72;
      if (model.shadow.mesh) model.shadow.mesh.rotation.set(0, 0, 0);
    }

    list.push(model);
  }

  function disposeVehicleInstance(model) {
    if (!model || !model.isArticulatedVehicle) return;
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
    if (model.shadow && model.shadow.geo) {
      geoSet.add(model.shadow.geo);
    }
    if (model._cachedHitbox && model._cachedHitbox.geometry) {
      geoSet.add(model._cachedHitbox.geometry);
    }
    if (model._cachedHealthBar) {
      if (model._cachedHealthBar.bgGeo) geoSet.add(model._cachedHealthBar.bgGeo);
      if (model._cachedHealthBar.fillGeo) geoSet.add(model._cachedHealthBar.fillGeo);
    }
    for (const g of geoSet) {
      g.dispose();
    }

    if (model.shadow && model.shadow.mat) {
      model.shadow.mat.dispose();
    }
    if (model.treadMapClone) model.treadMapClone.dispose();
    if (model.treadNormalClone) model.treadNormalClone.dispose();
    if (model.extraMats) {
      for (const m of model.extraMats) m.dispose();
    }
    if (model._cachedHitbox && model._cachedHitbox.material) {
      model._cachedHitbox.material.dispose();
    }
    if (model._cachedHealthBar) {
      if (model._cachedHealthBar.bgMat) model._cachedHealthBar.bgMat.dispose();
      if (model._cachedHealthBar.fillMat) model._cachedHealthBar.fillMat.dispose();
    }
  }

  function dispose() {
    clearPool();
    disposeTexCache();
    sharedShadowTex.dispose();
  }

  return {
    createVehicleModel,
    releaseVehicleInstance,
    disposeVehicleInstance,
    applyQuality,
    dispose,
  };
}
