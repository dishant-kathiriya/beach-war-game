import * as THREE from 'three';
import { PBR_CONFIG } from '../data/quality.js';
import { CLIFF_CONFIG, FOLIAGE_CONFIG, ISLAND_CONFIG, TERRAIN_QUALITY } from '../data/terrain.js';

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function hash2D(ix, iz, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 0xffffffff;
}

function valueNoise2D(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(a, b, ux),
    THREE.MathUtils.lerp(c, d, ux),
    uz,
  );
}

// Ridged multi-fractal noise for sharp jagged distant cliff silhouettes
function ridgedFbm(x, z, octaves, cfg) {
  let sum = 0;
  let amp = 0.5;
  let freq = cfg.frequency;
  let weight = 1.0;

  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(x * freq, z * freq, cfg.seed + i * 97) * 2 - 1;
    let ridge = 1.0 - Math.abs(n);
    ridge = ridge * ridge * weight;
    weight = THREE.MathUtils.clamp(ridge * 1.9, 0.25, 1.0);
    sum += ridge * amp;
    freq *= cfg.lacunarity;
    amp *= cfg.gain;
  }

  return sum;
}

function paintCliffColors(geo, cliffColors) {
  const cfg = CLIFF_CONFIG;
  const posAttr = geo.attributes.position;
  const colorAttr = geo.attributes.color;
  if (!posAttr || !colorAttr) return;

  const baseColor = new THREE.Color(cliffColors.base);
  const midColor = new THREE.Color(cliffColors.mid);
  const capColor = new THREE.Color(cliffColors.cap);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const height = posAttr.getY(i);
    const hRatio = THREE.MathUtils.clamp((height - cfg.baseY) / cfg.maxHeight, 0, 1);
    if (hRatio < 0.48) {
      tmpColor.copy(baseColor).lerp(midColor, hRatio / 0.48);
    } else {
      tmpColor.copy(midColor).lerp(capColor, (hRatio - 0.48) / 0.52);
    }
    colorAttr.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
  }
  colorAttr.needsUpdate = true;
}

function buildCliffSide(side, quality, textureLib, cliffColors) {
  const cfg = CLIFF_CONFIG;
  const geo = new THREE.PlaneGeometry(cfg.width, cfg.depth, quality.cliffSegX, quality.cliffSegZ);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position;
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const lx = posAttr.getX(i);
    const lz = posAttr.getZ(i);
    const wx = side * cfg.centerX + lx;
    const wz = cfg.centerZ + lz;

    // Taper smoothly down to sea level at the inner cliff toe facing the center beach
    const normX = (lx + cfg.width / 2) / cfg.width;
    const innerDist = side < 0 ? 1 - normX : normX;
    const innerMask = Math.pow(THREE.MathUtils.clamp(innerDist * 1.35, 0, 1), 1.35);

    const normZ = 1 - Math.abs(lz) / (cfg.depth / 2);
    const depthMask = Math.pow(THREE.MathUtils.clamp(normZ * 1.25, 0, 1), 0.9);

    const ridge = ridgedFbm(wx, wz, quality.cliffOctaves, cfg);
    const height = cfg.baseY + (ridge * 0.85 + 0.28) * cfg.maxHeight * innerMask * depthMask;
    posAttr.setY(i, height);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  paintCliffColors(geo, cliffColors);
  geo.computeVertexNormals();

  const rockSet = quality.cliffUsePBR && textureLib ? textureLib.getSet('rock') : null;
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: !quality.cliffUsePBR,
    map: rockSet ? rockSet.map : null,
    roughnessMap: rockSet ? rockSet.roughnessMap : null,
    normalMap: rockSet ? rockSet.normalMap : null,
  });
  if (rockSet && rockSet.normalMap && mat.normalScale) {
    mat.normalScale.set(PBR_CONFIG.normalScales.rock, PBR_CONFIG.normalScales.rock);
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = side < 0 ? 'DistantCliffLeft' : 'DistantCliffRight';
  mesh.position.set(side * cfg.centerX, 0, cfg.centerZ);
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  return { mesh, geo, mat, vertexCount: count };
}

function paintIslandColors(geo, islandColors, maxH) {
  const posAttr = geo.attributes.position;
  const colorAttr = geo.attributes.color;
  if (!posAttr || !colorAttr) return;

  const rockColor = new THREE.Color(islandColors.rock);
  const foliageColor = new THREE.Color(islandColors.foliage);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const h = posAttr.getY(i);
    const ratio = THREE.MathUtils.clamp(h / Math.max(1, maxH), 0, 1);
    const vegMask = THREE.MathUtils.smoothstep(ratio, 0.24, 0.62);
    tmpColor.copy(rockColor).lerp(foliageColor, vegMask);
    colorAttr.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
  }
  colorAttr.needsUpdate = true;
}

function buildOffshoreIsland(spec, index, segs, octaves, islandColors) {
  const w = spec.radiusX * 2;
  const d = spec.radiusZ * 2;
  const geo = new THREE.PlaneGeometry(w, d, segs, Math.max(4, Math.round(segs * 0.7)));
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position;
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);

  const noiseCfg = {
    frequency: 0.055,
    lacunarity: 2.02,
    gain: 0.5,
    seed: ISLAND_CONFIG.seed + index * 313,
  };

  for (let i = 0; i < count; i++) {
    const lx = posAttr.getX(i);
    const lz = posAttr.getZ(i);
    const nx = lx / spec.radiusX;
    const nz = lz / spec.radiusZ;
    const radial = Math.hypot(nx, nz);
    const falloff = Math.pow(THREE.MathUtils.clamp(1.0 - radial, 0, 1), 1.25);
    const ridge = ridgedFbm(lx + index * 47, lz + index * 29, Math.min(4, octaves), noiseCfg);
    const subPeak = Math.max(0, 1.0 - Math.hypot(nx - 0.35, nz + 0.12) * 1.85) * 0.55;
    const h = -1.2 + (falloff * (0.55 + ridge * 0.85) + subPeak * falloff) * spec.height;
    posAttr.setY(i, h);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  paintIslandColors(geo, islandColors, spec.height);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: segs <= 8,
  });

  const islandGroup = new THREE.Group();
  islandGroup.name = spec.hasLighthouse ? 'OffshoreLighthouseIsland' : `OffshoreIsland_${index}`;
  const mesh = new THREE.Mesh(geo, mat);
  islandGroup.add(mesh);

  const islandDisposables = [geo, mat];
  let beaconBeam = null;

  if (spec.hasLighthouse) {
    const lh = ISLAND_CONFIG.lighthouse;
    const towerMat = new THREE.MeshStandardMaterial({ color: lh.towerColor, roughness: 0.78, metalness: 0.08 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: lh.stripeColor, roughness: 0.78, metalness: 0.08 });
    const roofMat = new THREE.MeshStandardMaterial({ color: lh.roofColor, roughness: 0.55, metalness: 0.45 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: lh.beaconColor });
    const beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(lh.beaconColor) },
        uOpacity: { value: 0.28 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          // Soft axial fade away from lantern (vUv.y = 1 at apex -> 0 at far end)
          float axial = smoothstep(0.0, 0.78, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
          // Soft radial/edge falloff eliminates hard cone boundary
          float ndv = abs(dot(normalize(vNormalView), normalize(vViewPos)));
          float radial = pow(clamp(ndv, 0.0, 1.0), 1.65);
          float alpha = axial * radial * uOpacity;
          if (alpha < 0.002) discard;
          gl_FragColor = vec4(uColor * alpha, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const baseGeo = new THREE.CylinderGeometry(1.15, 1.5, 4.2, 10);
    const midGeo = new THREE.CylinderGeometry(0.95, 1.15, 2.2, 10);
    const topGeo = new THREE.CylinderGeometry(0.82, 0.95, 2.2, 10);
    const galleryGeo = new THREE.CylinderGeometry(1.12, 1.05, 0.35, 10);
    const lanternGeo = new THREE.CylinderGeometry(0.68, 0.68, 1.1, 10);
    const capGeo = new THREE.ConeGeometry(1.05, 1.2, 10);
    const beamGeo = new THREE.ConeGeometry(3.8, 22, 12, 1, true);
    beamGeo.translate(0, -11, 0);
    beamGeo.rotateX(Math.PI / 2);

    const lhGroup = new THREE.Group();
    const peakY = spec.height * 0.76;
    lhGroup.position.set(0, peakY - 0.6, 0);

    const baseMesh = new THREE.Mesh(baseGeo, towerMat);
    baseMesh.position.y = 2.1;
    const midMesh = new THREE.Mesh(midGeo, stripeMat);
    midMesh.position.y = 5.3;
    const topMesh = new THREE.Mesh(topGeo, towerMat);
    topMesh.position.y = 7.5;
    const gallery = new THREE.Mesh(galleryGeo, roofMat);
    gallery.position.y = 8.75;
    const lantern = new THREE.Mesh(lanternGeo, beaconMat);
    lantern.position.y = 9.45;
    const cap = new THREE.Mesh(capGeo, roofMat);
    cap.position.y = 10.6;

    beaconBeam = new THREE.Group();
    beaconBeam.position.set(0, 9.45, 0);
    const beamA = new THREE.Mesh(beamGeo, beamMat);
    const beamB = new THREE.Mesh(beamGeo, beamMat);
    beamB.rotation.y = Math.PI;
    beaconBeam.add(beamA, beamB);

    lhGroup.add(baseMesh, midMesh, topMesh, gallery, lantern, cap, beaconBeam);
    islandGroup.add(lhGroup);

    islandDisposables.push(
      towerMat,
      stripeMat,
      roofMat,
      beaconMat,
      beamMat,
      baseGeo,
      midGeo,
      topGeo,
      galleryGeo,
      lanternGeo,
      capGeo,
      beamGeo,
    );
  }

  islandGroup.position.set(spec.x, 0, spec.z);
  islandGroup.rotation.y = spec.rotY;

  return {
    group: islandGroup,
    geo,
    maxHeight: spec.height,
    beaconBeam,
    disposables: islandDisposables,
  };
}

// Curved segmented palm trunk geometry (unit height 0..1, scaled per instance)
function createCurvedPalmTrunkGeometry(cfg, segments) {
  const segCount = Math.max(2, segments);
  const geo = new THREE.CylinderGeometry(
    cfg.trunkRadiusTop,
    cfg.trunkRadiusBottom,
    1.0,
    7,
    segCount,
  );
  geo.translate(0, 0.5, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // Gentle coastal arch along +X so all instances naturally curve along their local yaw
    const curveX = Math.pow(y, 1.55) * 0.14;
    // Subtle trunk bark ring ribbing
    const ring = 1.0 + 0.045 * Math.sin(y * segCount * Math.PI * 2);
    pos.setX(i, pos.getX(i) * ring + curveX);
    pos.setZ(i, pos.getZ(i) * ring);
  }
  geo.computeVertexNormals();
  return geo;
}

function mergeFrondCrownGeometry(cfg) {
  const positions = [];
  const normals = [];
  const indices = [];
  let vertOffset = 0;

  const addTier = (count, lenScale, pitchLift, droopY, yawOffset) => {
    const len = cfg.frondLength * lenScale;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + yawOffset;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const sideX = -sin;
      const sideZ = cos;

      // 3-segment arched palm frond blade for graceful natural silhouette
      const p0 = [0, 0.06, 0];
      const p1L = [cos * len * 0.34 + sideX * 0.3, pitchLift * 0.72, sin * len * 0.34 + sideZ * 0.3];
      const p1R = [cos * len * 0.34 - sideX * 0.3, pitchLift * 0.72, sin * len * 0.34 - sideZ * 0.3];
      const p2L = [cos * len * 0.72 + sideX * 0.24, pitchLift, sin * len * 0.72 + sideZ * 0.24];
      const p2R = [cos * len * 0.72 - sideX * 0.24, pitchLift, sin * len * 0.72 - sideZ * 0.24];
      const pTip = [cos * len, droopY, sin * len];

      positions.push(...p0, ...p1L, ...p1R, ...p2L, ...p2R, ...pTip);
      for (let k = 0; k < 6; k++) normals.push(0, 1, 0);
      indices.push(vertOffset, vertOffset + 1, vertOffset + 2);
      indices.push(vertOffset + 1, vertOffset + 3, vertOffset + 2);
      indices.push(vertOffset + 2, vertOffset + 3, vertOffset + 4);
      indices.push(vertOffset + 3, vertOffset + 5, vertOffset + 4);
      vertOffset += 6;
    }
  };

  // Lower outer tier + upper crown tier
  addTier(cfg.frondCount, 1.0, 0.56, -0.58, 0);
  addTier(cfg.upperFrondCount || 5, 0.74, 0.88, 0.14, Math.PI / cfg.frondCount);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function attachWindSwayShader(material, { timeUniform, amp, speed, heightFactorCode }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = timeUniform;
    shader.uniforms.uWindAmp = { value: amp };
    shader.uniforms.uWindSpeed = { value: speed };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aSwayPhase;
        uniform float uWindTime;
        uniform float uWindAmp;
        uniform float uWindSpeed;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swayWave = sin(uWindTime * uWindSpeed + aSwayPhase) * 0.75 + cos(uWindTime * uWindSpeed * 0.63 + aSwayPhase * 1.7) * 0.25;
        float swayWeight = ${heightFactorCode};
        transformed.x += swayWave * uWindAmp * swayWeight;
        transformed.z += swayWave * uWindAmp * 0.35 * swayWeight;`,
      );
  };
  material.customProgramCacheKey = () => `wind_sway_${amp}_${speed}_${heightFactorCode}`;
}

function createGrassTuftGeometry() {
  const positions = [];
  const indices = [];
  let offset = 0;
  const blades = 3;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI;
    const dx = Math.cos(a) * 0.32;
    const dz = Math.sin(a) * 0.32;
    const h = 0.62 + (i % 2) * 0.18;
    positions.push(-dx, 0, -dz, dx, 0, dz, 0, h, 0);
    indices.push(offset, offset + 1, offset + 2);
    offset += 3;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function sampleFlankPositions(count, threshold, rng, seedOffset) {
  const pts = [];
  const f = FOLIAGE_CONFIG;
  let attempts = 0;
  while (pts.length < count && attempts < count * 18) {
    attempts += 1;
    const side = rng() < 0.5 ? -1 : 1;
    const absX = f.minAbsX + rng() * (f.maxAbsX - f.minAbsX);
    const x = side * absX;
    const z = f.minZ + rng() * (f.maxZ - f.minZ);
    const n = valueNoise2D(x * 0.14, z * 0.14, f.seed + seedOffset);
    if (n >= threshold) {
      pts.push({ x, z });
    }
  }
  return pts;
}

export function createTerrainAndFoliage({ scene, beach }) {
  const group = new THREE.Group();
  group.name = 'TerrainAndFoliage';
  scene.add(group);

  let disposables = [];
  let stats = { palms: 0, grass: 0, rocks: 0, islands: 0, cliffVertices: 0 };
  let currentTheme = null;
  let activeCliffs = [];
  let activeIslands = [];
  let activeMaterials = { trunk: null, crown: null, grass: null };
  const windTimeUniform = { value: 0 };

  function clear() {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    for (const d of disposables) {
      d.dispose();
    }
    disposables = [];
    activeCliffs = [];
    activeIslands = [];
    activeMaterials = { trunk: null, crown: null, grass: null };
  }

  function applyTheme(theme) {
    currentTheme = theme || null;
    if (!theme) return;
    if (theme.cliff) {
      for (const cliff of activeCliffs) {
        paintCliffColors(cliff.geo, theme.cliff);
      }
    }
    if (theme.island) {
      for (const isl of activeIslands) {
        paintIslandColors(isl.geo, theme.island, isl.maxHeight);
      }
    }
    if (theme.foliage) {
      if (activeMaterials.trunk) activeMaterials.trunk.color.setHex(theme.foliage.trunk);
      if (activeMaterials.crown) activeMaterials.crown.color.setHex(theme.foliage.frond);
      if (activeMaterials.grass) activeMaterials.grass.color.setHex(theme.foliage.grass);
    }
  }

  function applyQuality(qualityId, textureLib) {
    clear();
    const q = TERRAIN_QUALITY[qualityId] || TERRAIN_QUALITY.medium;
    const rng = createRng(FOLIAGE_CONFIG.seed);
    const dummy = new THREE.Object3D();

    const cliffColors = (currentTheme && currentTheme.cliff) || CLIFF_CONFIG.colors;
    const islandColors = (currentTheme && currentTheme.island) || {
      rock: ISLAND_CONFIG.rockColor,
      foliage: ISLAND_CONFIG.foliageColor,
    };
    const foliageColors = (currentTheme && currentTheme.foliage) || {
      trunk: FOLIAGE_CONFIG.palm.trunkColor,
      frond: FOLIAGE_CONFIG.palm.frondColor,
      grass: FOLIAGE_CONFIG.grass.color,
    };

    // 1. Distant ridged fractal flanking cliffs (left & right screen edges, behind enemies)
    const leftCliff = buildCliffSide(-1, q, textureLib, cliffColors);
    const rightCliff = buildCliffSide(1, q, textureLib, cliffColors);
    group.add(leftCliff.mesh, rightCliff.mesh);
    activeCliffs.push(leftCliff, rightCliff);
    disposables.push(leftCliff.geo, leftCliff.mat, rightCliff.geo, rightCliff.mat);

    // 1b. Distant offshore rocky islands + coastal lighthouse island
    const islandCount = Math.min(q.islandCount || 2, ISLAND_CONFIG.placements.length);
    for (let i = 0; i < islandCount; i++) {
      const spec = ISLAND_CONFIG.placements[i];
      const isl = buildOffshoreIsland(
        spec,
        i,
        q.islandSegs || 12,
        q.cliffOctaves || 4,
        islandColors,
      );
      group.add(isl.group);
      activeIslands.push(isl);
      disposables.push(...isl.disposables);
    }

    // 2. Instanced palm trees with curved segmented trunks, multi-tier crowns & wind sway
    const palmPts = sampleFlankPositions(q.palmCount, FOLIAGE_CONFIG.palm.noiseThreshold, rng, 17);
    if (palmPts.length > 0) {
      const pCfg = FOLIAGE_CONFIG.palm;
      const trunkGeo = createCurvedPalmTrunkGeometry(pCfg, q.palmTrunkSegments || 4);
      const trunkMat = new THREE.MeshStandardMaterial({
        color: foliageColors.trunk,
        roughness: 0.92,
      });
      attachWindSwayShader(trunkMat, {
        timeUniform: windTimeUniform,
        amp: pCfg.swayAmp,
        speed: pCfg.swaySpeed,
        heightFactorCode: 'position.y * position.y',
      });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPts.length);
      trunkInst.name = 'InstancedPalmTrunks';
      trunkInst.castShadow = q.castShadows;
      trunkInst.receiveShadow = q.castShadows;

      const crownGeo = mergeFrondCrownGeometry(pCfg);
      const crownMat = new THREE.MeshStandardMaterial({
        color: foliageColors.frond,
        roughness: 0.8,
        side: THREE.DoubleSide,
      });
      attachWindSwayShader(crownMat, {
        timeUniform: windTimeUniform,
        amp: pCfg.swayAmp,
        speed: pCfg.swaySpeed,
        heightFactorCode: '1.0 + clamp(length(position.xz) / 3.1, 0.0, 1.0) * 0.65',
      });
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palmPts.length);
      crownInst.name = 'InstancedPalmCrowns';
      crownInst.castShadow = q.castShadows;

      const swayPhases = new Float32Array(palmPts.length);
      for (let i = 0; i < palmPts.length; i++) {
        const { x, z } = palmPts[i];
        const y = beach.getGroundHeight(x, z);
        const h = pCfg.trunkHeightMin + rng() * (pCfg.trunkHeightMax - pCfg.trunkHeightMin);
        const tilt = (rng() - 0.5) * 0.2;
        const yaw = rng() * Math.PI * 2;
        swayPhases[i] = i * 1.37 + x * 0.15;

        // Curved trunk tip offset in local space is (+0.14, 1.0, 0) rotated by yaw/tilt
        dummy.position.set(x, y - 0.12, z);
        dummy.rotation.set(tilt * Math.cos(yaw), yaw, tilt * Math.sin(yaw));
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        const tipLocal = new THREE.Vector3(0.14, 1.0, 0).multiply(dummy.scale).applyEuler(dummy.rotation);
        dummy.position.set(x + tipLocal.x, y - 0.12 + tipLocal.y - 0.08, z + tipLocal.z);
        dummy.rotation.set(0, yaw, 0);
        const crownScale = 0.88 + rng() * 0.36;
        dummy.scale.setScalar(crownScale);
        dummy.updateMatrix();
        crownInst.setMatrixAt(i, dummy.matrix);
      }
      trunkGeo.setAttribute('aSwayPhase', new THREE.InstancedBufferAttribute(swayPhases, 1));
      crownGeo.setAttribute('aSwayPhase', new THREE.InstancedBufferAttribute(swayPhases.slice(), 1));

      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      group.add(trunkInst, crownInst);
      activeMaterials.trunk = trunkMat;
      activeMaterials.crown = crownMat;
      disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);
    }

    // 3. Instanced grass tufts with wind sway (0 on Low to keep Low super fast)
    const grassPts = q.grassCount > 0
      ? sampleFlankPositions(q.grassCount, FOLIAGE_CONFIG.grass.noiseThreshold, rng, 131)
      : [];
    if (grassPts.length > 0) {
      const gCfg = FOLIAGE_CONFIG.grass;
      const grassGeo = createGrassTuftGeometry();
      const grassMat = new THREE.MeshStandardMaterial({
        color: foliageColors.grass,
        roughness: 0.9,
        side: THREE.DoubleSide,
      });
      attachWindSwayShader(grassMat, {
        timeUniform: windTimeUniform,
        amp: gCfg.swayAmp || 0.12,
        speed: gCfg.swaySpeed || 2.1,
        heightFactorCode: 'clamp(position.y, 0.0, 1.0)',
      });
      const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassPts.length);
      grassInst.name = 'InstancedBeachGrass';

      const grassPhases = new Float32Array(grassPts.length);
      for (let i = 0; i < grassPts.length; i++) {
        const { x, z } = grassPts[i];
        const y = beach.getGroundHeight(x, z);
        const s = gCfg.minScale + rng() * (gCfg.maxScale - gCfg.minScale);
        grassPhases[i] = x * 0.25 + z * 0.19;
        dummy.position.set(x, Math.max(0.05, y) - 0.04, z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        grassInst.setMatrixAt(i, dummy.matrix);
      }
      grassGeo.setAttribute('aSwayPhase', new THREE.InstancedBufferAttribute(grassPhases, 1));
      grassInst.instanceMatrix.needsUpdate = true;
      group.add(grassInst);
      activeMaterials.grass = grassMat;
      disposables.push(grassGeo, grassMat);
    }

    // 4. Instanced scattered flank rocks (|x| >= 19.2, clear of center corridor)
    const rockPts = sampleFlankPositions(q.rockCount, FOLIAGE_CONFIG.rock.noiseThreshold, rng, 277);
    if (rockPts.length > 0) {
      const rCfg = FOLIAGE_CONFIG.rock;
      const rockGeo = new THREE.DodecahedronGeometry(0.6, 0);
      const rockMat = new THREE.MeshStandardMaterial({
        color: rCfg.color,
        roughness: 0.95,
        flatShading: true,
      });
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPts.length);
      rockInst.name = 'InstancedFlankRocks';
      rockInst.receiveShadow = q.castShadows;

      for (let i = 0; i < rockPts.length; i++) {
        const { x, z } = rockPts[i];
        const y = beach.getGroundHeight(x, z);
        const sx = rCfg.minScale + rng() * (rCfg.maxScale - rCfg.minScale);
        const sy = sx * (0.45 + rng() * 0.45);
        const sz = sx * (0.75 + rng() * 0.5);
        dummy.position.set(x, y + sy * 0.12, z);
        dummy.rotation.set(rng() * 0.3, rng() * Math.PI * 2, rng() * 0.3);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        rockInst.setMatrixAt(i, dummy.matrix);
      }
      rockInst.instanceMatrix.needsUpdate = true;
      group.add(rockInst);
      disposables.push(rockGeo, rockMat);
    }

    // 5. Czech steel hedgehogs along shoreline (z <= -24.5, keeping mid-beach corridor |x| <= 18.5, z in [-24, -18] clear!)
    const hedgehogBeamMat = new THREE.MeshStandardMaterial({
      color: 0x3b3532,
      roughness: 0.72,
      metalness: 0.68,
    });
    const hedgehogBeamGeo = new THREE.BoxGeometry(0.18, 2.35, 0.18);
    disposables.push(hedgehogBeamMat, hedgehogBeamGeo);
    const hedgehogCount = q.hedgehogCount || 0;
    if (hedgehogCount > 0) {
      const hInst = new THREE.InstancedMesh(hedgehogBeamGeo, hedgehogBeamMat, hedgehogCount * 3);
      hInst.name = 'CzechHedgehogs';
      hInst.castShadow = q.castShadows;
      hInst.receiveShadow = q.castShadows;
      const beamQuats = [
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.78, 0, 0.52)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.72, 1.05, 0.48)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, -1.05, -0.78)),
      ];
      let bi = 0;
      for (let i = 0; i < hedgehogCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const lane = Math.floor(i / 2);
        const x = side * (9.5 + lane * 2.4 + (rng() - 0.5) * 0.7);
        // Shoreline zone strictly z <= -24.6
        const z = -24.75 - (lane % 2) * 1.15 - rng() * 0.45;
        const y = beach.getGroundHeight(x, z) + 0.62;
        const s = 0.88 + rng() * 0.24;
        const yaw = rng() * Math.PI;
        for (let b = 0; b < 3; b++) {
          dummy.position.set(x, y, z);
          dummy.quaternion.setFromEuler(new THREE.Euler(0, yaw, 0)).multiply(beamQuats[b]);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          hInst.setMatrixAt(bi++, dummy.matrix);
        }
      }
      hInst.instanceMatrix.needsUpdate = true;
      group.add(hInst);
    }

    // 6. Concrete dragon's teeth (upper beach flanks z >= -13.5, outer flanks |x| >= 19.2 — clear of [-24, -18] vehicle lane!)
    const dtCount = q.dragonsTeethCount || 0;
    if (dtCount > 0) {
      const dtGeo = new THREE.ConeGeometry(0.95, 1.45, 4);
      dtGeo.rotateY(Math.PI / 4);
      const dtMat = new THREE.MeshStandardMaterial({
        color: 0x7c786e,
        roughness: 0.94,
        metalness: 0.04,
      });
      const dtInst = new THREE.InstancedMesh(dtGeo, dtMat, dtCount);
      dtInst.name = 'DragonsTeeth';
      dtInst.castShadow = q.castShadows;
      dtInst.receiveShadow = q.castShadows;
      for (let i = 0; i < dtCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const lane = Math.floor(i / 2);
        const x = side * (13.8 + lane * 2.15);
        const z = -11.4 - (lane % 2) * 1.65 + (rng() - 0.5) * 0.5;
        const y = beach.getGroundHeight(x, z) + 0.45;
        dummy.position.set(x, y, z);
        dummy.rotation.set((rng() - 0.5) * 0.08, rng() * 0.3, (rng() - 0.5) * 0.08);
        dummy.scale.setScalar(0.88 + rng() * 0.25);
        dummy.updateMatrix();
        dtInst.setMatrixAt(i, dummy.matrix);
      }
      dtInst.instanceMatrix.needsUpdate = true;
      group.add(dtInst);
      disposables.push(dtGeo, dtMat);
    }

    // 7. Concertina barbed-wire coils along shoreline (z <= -24.5, clear of vehicle corridor!)
    const wireCount = q.wireCount || 0;
    if (wireCount > 0) {
      const coilGeo = new THREE.TorusGeometry(0.46, 0.035, 5, 14);
      const wireMat = new THREE.MeshStandardMaterial({
        color: 0x333436,
        roughness: 0.62,
        metalness: 0.78,
      });
      const coilInst = new THREE.InstancedMesh(coilGeo, wireMat, wireCount * 3);
      coilInst.name = 'ConcertinaWire';
      let ci = 0;
      for (let i = 0; i < wireCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const lane = Math.floor(i / 2);
        const cx = side * (10.5 + lane * 2.35);
        const cz = -25.15 - (lane % 2) * 0.65;
        const y = beach.getGroundHeight(cx, cz) + 0.38;
        for (let k = -1; k <= 1; k++) {
          dummy.position.set(cx + k * 0.55, y, cz + (rng() - 0.5) * 0.08);
          dummy.rotation.set(0.18, 0.35 + k * 0.25, 0.12);
          dummy.scale.setScalar(0.95 + rng() * 0.16);
          dummy.updateMatrix();
          coilInst.setMatrixAt(ci++, dummy.matrix);
        }
      }
      coilInst.instanceMatrix.needsUpdate = true;
      group.add(coilInst);
      disposables.push(coilGeo, wireMat);
    }

    // 8. Flanking concrete pillboxes (|x| >= 21, weathered bunkers with dark firing slits)
    if (q.sidePillboxes) {
      const pillMat = new THREE.MeshStandardMaterial({ color: 0x7b756b, roughness: 0.93, metalness: 0.04 });
      const slitMat = new THREE.MeshBasicMaterial({ color: 0x161412 });
      const pillGeo = new THREE.CylinderGeometry(3.1, 3.85, 2.75, 8);
      const roofGeo = new THREE.CylinderGeometry(3.35, 3.25, 0.42, 8);
      const slitGeo = new THREE.BoxGeometry(2.6, 0.38, 0.6);
      disposables.push(pillMat, slitMat, pillGeo, roofGeo, slitGeo);
      for (const [px, pz, ry] of [[-24, -10.5, 0.38], [24.5, -11.2, -0.4]]) {
        const pg = new THREE.Group();
        const py = beach.getGroundHeight(px, pz);
        const body = new THREE.Mesh(pillGeo, pillMat);
        body.position.y = 1.1;
        body.castShadow = q.castShadows;
        body.receiveShadow = q.castShadows;
        pg.add(body);
        const roof = new THREE.Mesh(roofGeo, pillMat);
        roof.position.y = 2.6;
        roof.castShadow = q.castShadows;
        pg.add(roof);
        const slit = new THREE.Mesh(slitGeo, slitMat);
        slit.position.set(0, 1.72, -3.15);
        pg.add(slit);
        pg.position.set(px, py - 0.35, pz);
        pg.rotation.y = ry;
        group.add(pg);
      }
    }

    // 9. Elevated coastal watchtower on the right flank ridge
    if (q.watchtower) {
      const timberMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.9, metalness: 0.05 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x454a42, roughness: 0.82, metalness: 0.25 });
      const legGeo = new THREE.CylinderGeometry(0.14, 0.18, 7.6, 6);
      const deckGeo = new THREE.BoxGeometry(3.6, 0.26, 3.6);
      const railGeo = new THREE.BoxGeometry(3.6, 0.92, 0.14);
      const capGeo = new THREE.ConeGeometry(3.1, 1.45, 4);
      disposables.push(timberMat, roofMat, legGeo, deckGeo, railGeo, capGeo);

      const tg = new THREE.Group();
      for (const lx of [-1.25, 1.25]) {
        for (const lz of [-1.25, 1.25]) {
          const leg = new THREE.Mesh(legGeo, timberMat);
          leg.position.set(lx, 3.7, lz);
          leg.rotation.z = lx * 0.06;
          leg.rotation.x = -lz * 0.06;
          leg.castShadow = q.castShadows;
          tg.add(leg);
        }
      }
      const deck = new THREE.Mesh(deckGeo, timberMat);
      deck.position.y = 7.45;
      deck.castShadow = q.castShadows;
      tg.add(deck);
      for (let r = 0; r < 4; r++) {
        const rail = new THREE.Mesh(railGeo, timberMat);
        const a = (r * Math.PI) / 2;
        rail.position.set(Math.sin(a) * 1.72, 7.98, Math.cos(a) * 1.72);
        rail.rotation.y = a;
        tg.add(rail);
      }
      const roof = new THREE.Mesh(capGeo, roofMat);
      roof.position.y = 10.6;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = q.castShadows;
      tg.add(roof);
      const tx = 31.5;
      const tz = -15.5;
      tg.position.set(tx, beach.getGroundHeight(tx, tz) - 0.5, tz);
      tg.rotation.y = -0.32;
      group.add(tg);
    }

    // 10. Charred destroyed vehicle wrecks tilted into the outer flank sand (|x| >= 21, clear of mid-beach corridor!)
    if (q.flankWrecks) {
      const charMat = new THREE.MeshStandardMaterial({ color: 0x2a2623, roughness: 0.92, metalness: 0.32 });
      const rustMat = new THREE.MeshStandardMaterial({ color: 0x5c3624, roughness: 0.88, metalness: 0.25 });
      const hullGeo = new THREE.BoxGeometry(2.9, 1.05, 4.9);
      const turretGeo = new THREE.BoxGeometry(1.75, 0.72, 2.1);
      const gunGeo = new THREE.CylinderGeometry(0.11, 0.13, 2.6, 7);
      gunGeo.rotateX(Math.PI / 2);
      disposables.push(charMat, rustMat, hullGeo, turretGeo, gunGeo);
      for (const [wx, wz, ry, tilt] of [[-22.2, -21.5, 0.55, 0.14], [22.4, -22.5, -0.72, -0.11]]) {
        const wg = new THREE.Group();
        const hull = new THREE.Mesh(hullGeo, charMat);
        hull.position.y = 0.45;
        hull.castShadow = q.castShadows;
        hull.receiveShadow = q.castShadows;
        wg.add(hull);
        const tur = new THREE.Mesh(turretGeo, rustMat);
        tur.position.set(0, 1.25, -0.15);
        tur.rotation.y = 0.6;
        tur.castShadow = q.castShadows;
        wg.add(tur);
        const barrel = new THREE.Mesh(gunGeo, charMat);
        barrel.position.set(0.55, 1.22, -1.65);
        barrel.rotation.y = 0.6;
        barrel.rotation.x = 0.22;
        wg.add(barrel);
        wg.position.set(wx, beach.getGroundHeight(wx, wz) - 0.18, wz);
        wg.rotation.set(tilt * 0.6, ry, tilt);
        group.add(wg);
      }
    }

    // 11. Distant anchored naval silhouette fleet beyond play horizon (scale & depth!)
    const shipCount = q.distantShips || 0;
    if (shipCount > 0) {
      const silMat = new THREE.MeshStandardMaterial({
        color: 0x3b444f,
        roughness: 0.85,
        metalness: 0.3,
      });
      const hullGeo = new THREE.BoxGeometry(28, 3.6, 6.2);
      const bridgeGeo = new THREE.BoxGeometry(7.2, 6.4, 4.4);
      const mastGeo = new THREE.CylinderGeometry(0.18, 0.36, 9.5, 5);
      const funnelGeo = new THREE.CylinderGeometry(0.85, 1.05, 4.8, 7);
      disposables.push(silMat, hullGeo, bridgeGeo, mastGeo, funnelGeo);
      const placements = [
        [-115, -205, 0.18, 1.15],
        [108, -222, -0.22, 1.28],
        [-52, -245, 0.08, 1.45],
        [62, -196, -0.12, 0.96],
        [-148, -238, 0.24, 1.08],
      ];
      for (let i = 0; i < Math.min(shipCount, placements.length); i++) {
        const [sx, sz, sry, sc] = placements[i];
        const sg = new THREE.Group();
        sg.name = `HorizonShip_${i}`;
        const h = new THREE.Mesh(hullGeo, silMat);
        h.position.y = 1.4;
        sg.add(h);
        const br = new THREE.Mesh(bridgeGeo, silMat);
        br.position.set(-2.5, 5.2, 0);
        sg.add(br);
        const fn = new THREE.Mesh(funnelGeo, silMat);
        fn.position.set(3.2, 5.2, 0);
        sg.add(fn);
        const ms = new THREE.Mesh(mastGeo, silMat);
        ms.position.set(-2.5, 10.6, 0);
        sg.add(ms);
        sg.position.set(sx, 0, sz);
        sg.rotation.y = sry;
        sg.scale.setScalar(sc);
        group.add(sg);
      }
    }

    stats = {
      palms: palmPts.length,
      grass: grassPts.length,
      rocks: rockPts.length,
      islands: activeIslands.length,
      hedgehogs: hedgehogCount,
      dragonsTeeth: dtCount,
      wireCoils: wireCount * 3,
      distantShips: shipCount,
      cliffVertices: leftCliff.vertexCount + rightCliff.vertexCount,
    };
  }

  function update(elapsed) {
    windTimeUniform.value = elapsed;
    for (let i = 0; i < activeIslands.length; i++) {
      const beam = activeIslands[i].beaconBeam;
      if (beam) beam.rotation.y = elapsed * 0.72;
    }
  }

  function getStats() {
    return { ...stats };
  }

  return { group, applyQuality, applyTheme, update, getStats, dispose: clear };
}
