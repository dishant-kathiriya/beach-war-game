import * as THREE from 'three';
import { PBR_CONFIG } from '../data/quality.js';
import { CLIFF_CONFIG, FOLIAGE_CONFIG, TERRAIN_QUALITY } from '../data/terrain.js';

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

function buildCliffSide(side, quality, textureLib) {
  const cfg = CLIFF_CONFIG;
  const geo = new THREE.PlaneGeometry(cfg.width, cfg.depth, quality.cliffSegX, quality.cliffSegZ);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position;
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);

  const baseColor = new THREE.Color(cfg.colors.base);
  const midColor = new THREE.Color(cfg.colors.mid);
  const capColor = new THREE.Color(cfg.colors.cap);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const lx = posAttr.getX(i);
    const lz = posAttr.getZ(i);
    const wx = side * cfg.centerX + lx;
    const wz = cfg.centerZ + lz;

    // Taper smoothly down to sea level at the inner cliff toe facing the center beach
    const normX = (lx + cfg.width / 2) / cfg.width; // 0 (left) .. 1 (right)
    const innerDist = side < 0 ? 1 - normX : normX; // 0 at inner sea toe .. 1 at outer flank
    const innerMask = Math.pow(THREE.MathUtils.clamp(innerDist * 1.35, 0, 1), 1.35);

    const normZ = 1 - Math.abs(lz) / (cfg.depth / 2);
    const depthMask = Math.pow(THREE.MathUtils.clamp(normZ * 1.25, 0, 1), 0.9);

    const ridge = ridgedFbm(wx, wz, quality.cliffOctaves, cfg);
    const height = cfg.baseY + (ridge * 0.85 + 0.28) * cfg.maxHeight * innerMask * depthMask;
    posAttr.setY(i, height);

    const hRatio = THREE.MathUtils.clamp((height - cfg.baseY) / cfg.maxHeight, 0, 1);
    if (hRatio < 0.48) {
      tmpColor.copy(baseColor).lerp(midColor, hRatio / 0.48);
    } else {
      tmpColor.copy(midColor).lerp(capColor, (hRatio - 0.48) / 0.52);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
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

function mergeFrondCrownGeometry(cfg) {
  const count = cfg.frondCount;
  const len = cfg.frondLength;
  const positions = [];
  const normals = [];
  const indices = [];
  let vertOffset = 0;

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const sideX = -sin;
    const sideZ = cos;

    // Arched 2-segment palm frond blade
    const p0 = [0, 0.1, 0];
    const p1L = [cos * len * 0.48 + sideX * 0.36, 0.62, sin * len * 0.48 + sideZ * 0.36];
    const p1R = [cos * len * 0.48 - sideX * 0.36, 0.62, sin * len * 0.48 - sideZ * 0.36];
    const pTip = [cos * len, -0.42, sin * len];

    positions.push(...p0, ...p1L, ...p1R, ...pTip);
    for (let k = 0; k < 4; k++) normals.push(0, 1, 0);
    indices.push(vertOffset, vertOffset + 1, vertOffset + 2);
    indices.push(vertOffset + 1, vertOffset + 3, vertOffset + 2);
    vertOffset += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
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
  let stats = { palms: 0, grass: 0, rocks: 0, cliffVertices: 0 };

  function clear() {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    for (const d of disposables) {
      d.dispose();
    }
    disposables = [];
  }

  function applyQuality(qualityId, textureLib) {
    clear();
    const q = TERRAIN_QUALITY[qualityId] || TERRAIN_QUALITY.medium;
    const rng = createRng(FOLIAGE_CONFIG.seed);
    const dummy = new THREE.Object3D();

    // 1. Distant ridged fractal flanking cliffs (left & right screen edges, behind enemies)
    const leftCliff = buildCliffSide(-1, q, textureLib);
    const rightCliff = buildCliffSide(1, q, textureLib);
    group.add(leftCliff.mesh, rightCliff.mesh);
    disposables.push(leftCliff.geo, leftCliff.mat, rightCliff.geo, rightCliff.mat);

    // 2. Instanced palm trees (1 trunk draw call + 1 crown draw call)
    const palmPts = sampleFlankPositions(q.palmCount, FOLIAGE_CONFIG.palm.noiseThreshold, rng, 17);
    if (palmPts.length > 0) {
      const pCfg = FOLIAGE_CONFIG.palm;
      const trunkGeo = new THREE.CylinderGeometry(
        pCfg.trunkRadiusTop,
        pCfg.trunkRadiusBottom,
        1.0,
        7,
      );
      trunkGeo.translate(0, 0.5, 0);
      const trunkMat = new THREE.MeshStandardMaterial({
        color: pCfg.trunkColor,
        roughness: 0.92,
      });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPts.length);
      trunkInst.name = 'InstancedPalmTrunks';
      trunkInst.castShadow = q.castShadows;
      trunkInst.receiveShadow = q.castShadows;

      const crownGeo = mergeFrondCrownGeometry(pCfg);
      const crownMat = new THREE.MeshStandardMaterial({
        color: pCfg.frondColor,
        roughness: 0.8,
        side: THREE.DoubleSide,
      });
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palmPts.length);
      crownInst.name = 'InstancedPalmCrowns';
      crownInst.castShadow = q.castShadows;

      for (let i = 0; i < palmPts.length; i++) {
        const { x, z } = palmPts[i];
        const y = beach.getGroundHeight(x, z);
        const h = pCfg.trunkHeightMin + rng() * (pCfg.trunkHeightMax - pCfg.trunkHeightMin);
        const tilt = (rng() - 0.5) * 0.22;
        const yaw = rng() * Math.PI * 2;

        dummy.position.set(x, y - 0.1, z);
        dummy.rotation.set(tilt * Math.cos(yaw), yaw, tilt * Math.sin(yaw));
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          x + Math.sin(tilt * Math.sin(yaw)) * -h * 0.25,
          y + h - 0.18,
          z + Math.sin(tilt * Math.cos(yaw)) * h * 0.25,
        );
        dummy.rotation.set(0, yaw, 0);
        const crownScale = 0.85 + rng() * 0.4;
        dummy.scale.setScalar(crownScale);
        dummy.updateMatrix();
        crownInst.setMatrixAt(i, dummy.matrix);
      }
      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      group.add(trunkInst, crownInst);
      disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);
    }

    // 3. Instanced grass tufts (0 on Low to keep Low super fast)
    const grassPts = q.grassCount > 0
      ? sampleFlankPositions(q.grassCount, FOLIAGE_CONFIG.grass.noiseThreshold, rng, 131)
      : [];
    if (grassPts.length > 0) {
      const gCfg = FOLIAGE_CONFIG.grass;
      const grassGeo = createGrassTuftGeometry();
      const grassMat = new THREE.MeshStandardMaterial({
        color: gCfg.color,
        roughness: 0.9,
        side: THREE.DoubleSide,
      });
      const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassPts.length);
      grassInst.name = 'InstancedBeachGrass';

      for (let i = 0; i < grassPts.length; i++) {
        const { x, z } = grassPts[i];
        const y = beach.getGroundHeight(x, z);
        const s = gCfg.minScale + rng() * (gCfg.maxScale - gCfg.minScale);
        dummy.position.set(x, Math.max(0.05, y) - 0.04, z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        grassInst.setMatrixAt(i, dummy.matrix);
      }
      grassInst.instanceMatrix.needsUpdate = true;
      group.add(grassInst);
      disposables.push(grassGeo, grassMat);
    }

    // 4. Instanced scattered flank rocks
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

    stats = {
      palms: palmPts.length,
      grass: grassPts.length,
      rocks: rockPts.length,
      cliffVertices: leftCliff.vertexCount + rightCliff.vertexCount,
    };
  }

  function getStats() {
    return { ...stats };
  }

  return { group, applyQuality, getStats, dispose: clear };
}
