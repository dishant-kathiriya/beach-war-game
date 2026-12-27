import * as THREE from 'three';
import { PBR_CONFIG } from '../data/quality.js';
import { SCENE_CONFIG } from '../data/scene.js';

function getBeachHeight(x, z, cfg) {
  let height;
  if (z >= cfg.bunkerFrontZ) {
    height = cfg.plateauY;
  } else if (z >= cfg.shorelineZ) {
    const t = (z - cfg.bunkerFrontZ) / (cfg.shorelineZ - cfg.bunkerFrontZ);
    const smoothT = t * t * (3 - 2 * t);
    height = THREE.MathUtils.lerp(cfg.plateauY, 0, smoothT);
  } else {
    const minZ = cfg.centerZ - cfg.depth / 2;
    const t = THREE.MathUtils.clamp((z - cfg.shorelineZ) / (minZ - cfg.shorelineZ), 0, 1);
    height = THREE.MathUtils.lerp(0, cfg.underwaterY, t);
  }

  // Gentle dunes rising on the far left and right flanks
  const flankDist = Math.max(0, Math.abs(x) - cfg.flankStartX);
  const flankRise =
    Math.min(1, flankDist / 50) ** 1.7 * cfg.flankHeight * (z > cfg.shorelineZ - 8 ? 1 : 0.3);

  // Subtle low-amplitude sand ripples so the beach slope catches sunlight naturally
  const ripple = Math.sin(x * 0.14) * Math.cos(z * 0.16) * 0.11;
  const rippleMask = z < cfg.bunkerFrontZ - 2 ? 1 : 0.15;

  return height + flankRise + ripple * rippleMask;
}

function createTerrainMesh(cfg) {
  const geometry = new THREE.PlaneGeometry(
    cfg.width,
    cfg.depth,
    cfg.widthSegments,
    cfg.depthSegments,
  );
  geometry.rotateX(-Math.PI / 2);

  const posAttr = geometry.attributes.position;
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);

  const dryColor = new THREE.Color(cfg.drySandColor);
  const wetColor = new THREE.Color(cfg.wetSandColor);
  const subColor = new THREE.Color(cfg.submergedSandColor);
  const tempColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const localX = posAttr.getX(i);
    const localZ = posAttr.getZ(i);
    const worldZ = localZ + cfg.centerZ;
    const y = getBeachHeight(localX, worldZ, cfg);
    posAttr.setY(i, y);

    if (y >= 0.48) {
      tempColor.copy(dryColor);
    } else if (y >= -0.05) {
      const t = THREE.MathUtils.clamp((y + 0.05) / 0.53, 0, 1);
      tempColor.copy(wetColor).lerp(dryColor, t);
    } else {
      const t = THREE.MathUtils.clamp((y + 1.2) / 1.15, 0, 1);
      tempColor.copy(subColor).lerp(wetColor, t);
    }

    colors[i * 3] = tempColor.r;
    colors[i * 3 + 1] = tempColor.g;
    colors[i * 3 + 2] = tempColor.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'BeachTerrain';
  mesh.position.set(0, 0, cfg.centerZ);
  mesh.receiveShadow = true;
  return mesh;
}

function createBunker(cfg) {
  const b = cfg.bunker;
  const group = new THREE.Group();
  group.name = 'BunkerEmplacement';

  const concreteMat = new THREE.MeshStandardMaterial({
    color: b.concreteColor,
    roughness: 0.92,
    metalness: 0.04,
  });

  const concreteDarkMat = new THREE.MeshStandardMaterial({
    color: b.concreteDarkColor,
    roughness: 0.95,
    metalness: 0.04,
  });

  // Main elevated concrete deck
  const deckGeo = new THREE.BoxGeometry(b.deckWidth, b.deckHeight, b.deckDepth);
  const deck = new THREE.Mesh(deckGeo, concreteMat);
  deck.position.set(0, b.deckTopY - b.deckHeight / 2, b.deckCenterZ);
  deck.receiveShadow = true;
  deck.castShadow = true;
  group.add(deck);

  // Low front concrete lip protecting the base of the sandbags
  const frontLipGeo = new THREE.BoxGeometry(b.deckWidth, b.frontLipHeight, b.frontLipDepth);
  const frontLip = new THREE.Mesh(frontLipGeo, concreteDarkMat);
  frontLip.position.set(
    0,
    b.deckTopY + b.frontLipHeight / 2,
    b.deckCenterZ - b.deckDepth / 2 + b.frontLipDepth / 2,
  );
  frontLip.receiveShadow = true;
  frontLip.castShadow = true;
  group.add(frontLip);

  // Side parapet walls framing the firing lane
  const parapetGeo = new THREE.BoxGeometry(b.parapetWidth, b.parapetHeight, b.deckDepth);
  const leftWall = new THREE.Mesh(parapetGeo, concreteDarkMat);
  leftWall.position.set(
    -b.deckWidth / 2 + b.parapetWidth / 2,
    b.deckTopY + b.parapetHeight / 2,
    b.deckCenterZ,
  );
  leftWall.receiveShadow = true;
  leftWall.castShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(parapetGeo, concreteDarkMat);
  rightWall.position.set(
    b.deckWidth / 2 - b.parapetWidth / 2,
    b.deckTopY + b.parapetHeight / 2,
    b.deckCenterZ,
  );
  rightWall.receiveShadow = true;
  rightWall.castShadow = true;
  group.add(rightWall);

  // Simple angled concrete side flanks connecting bunker into beach slope
  const wingGeo = new THREE.BoxGeometry(3.5, 2.2, 4.2);
  const leftWing = new THREE.Mesh(wingGeo, concreteDarkMat);
  leftWing.position.set(-b.deckWidth / 2 - 1.2, b.deckTopY - 1.0, b.deckCenterZ - 1.0);
  leftWing.rotation.y = 0.25;
  leftWing.receiveShadow = true;
  group.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, concreteDarkMat);
  rightWing.position.set(b.deckWidth / 2 + 1.2, b.deckTopY - 1.0, b.deckCenterZ - 1.0);
  rightWing.rotation.y = -0.25;
  rightWing.receiveShadow = true;
  group.add(rightWing);

  return group;
}

function createSandbags(cfg) {
  const sb = cfg.sandbags;
  const deckTopY = cfg.bunker.deckTopY;
  const group = new THREE.Group();
  group.name = 'SandbagArc';

  const bagGeo = new THREE.BoxGeometry(sb.size[0], sb.size[1], sb.size[2]);
  const bagMatA = new THREE.MeshStandardMaterial({
    color: sb.color,
    roughness: 0.96,
    metalness: 0.0,
  });
  const bagMatB = new THREE.MeshStandardMaterial({
    color: sb.altColor,
    roughness: 0.97,
    metalness: 0.0,
  });

  // Three stacked curved rows resting flush on the bunker deck behind the front lip
  const rowConfigs = [
    { row: 0, count: 9, angleSpread: 1.5, radiusOffset: 0 },
    { row: 1, count: 8, angleSpread: 1.38, radiusOffset: 0.04 },
    { row: 2, count: 8, angleSpread: 1.36, radiusOffset: 0.06 },
  ];

  for (const rc of rowConfigs) {
    for (let i = 0; i < rc.count; i++) {
      const t = rc.count === 1 ? 0.5 : i / (rc.count - 1);
      const angle = (t - 0.5) * rc.angleSpread;

      // Keep top center bags out of the direct barrel firing slot
      if (rc.row === 2 && Math.abs(angle) < sb.centerLowGap * 0.65) {
        continue;
      }

      const radius = sb.arcRadius + rc.radiusOffset;
      const x = Math.sin(angle) * radius;
      const z = sb.arcCenterZ - Math.cos(angle) * radius;
      const y = deckTopY + sb.size[1] * 0.5 + rc.row * (sb.size[1] * 0.92);

      const bag = new THREE.Mesh(bagGeo, (i + rc.row) % 2 === 0 ? bagMatA : bagMatB);
      bag.position.set(x, y, z);
      bag.rotation.y = -angle;
      bag.castShadow = true;
      bag.receiveShadow = true;
      group.add(bag);
    }
  }

  // Extra flank sandbag stacks along the front bunker edge
  const flankOffsets = [-6.2, -5.2, -4.2, -3.2, 3.2, 4.2, 5.2, 6.2];
  for (let i = 0; i < flankOffsets.length; i++) {
    for (let row = 0; row < 2; row++) {
      const stagger = row === 1 ? (flankOffsets[i] < 0 ? 0.15 : -0.15) : 0;
      const bag = new THREE.Mesh(bagGeo, (i + row) % 2 === 0 ? bagMatA : bagMatB);
      bag.position.set(
        flankOffsets[i] + stagger,
        deckTopY + cfg.bunker.frontLipHeight + sb.size[1] * 0.5 + row * (sb.size[1] * 0.92),
        cfg.bunker.deckCenterZ - cfg.bunker.deckDepth / 2 + 0.3,
      );
      bag.castShadow = true;
      bag.receiveShadow = true;
      group.add(bag);
    }
  }

  return group;
}

function createRocks(cfg) {
  const group = new THREE.Group();
  group.name = 'CoastalRocks';

  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: cfg.rocks.color,
    roughness: 0.96,
    metalness: 0.02,
    flatShading: true,
  });

  for (const r of cfg.rocks.placements) {
    const mesh = new THREE.Mesh(rockGeo, rockMat);
    mesh.position.set(...r.pos);
    mesh.scale.set(...r.scale);
    mesh.rotation.y = r.rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return group;
}

function createFoamStrip(cfg) {
  const f = cfg.foam;
  const geo = new THREE.PlaneGeometry(f.width, f.depth, 1, 1);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshBasicMaterial({
    color: f.color,
    transparent: true,
    opacity: f.baseOpacity,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ShorelineFoam';
  mesh.position.set(0, f.y, f.z);
  return mesh;
}

export function createBeach() {
  const cfg = SCENE_CONFIG.beach;
  const group = new THREE.Group();
  group.name = 'BeachAndBunker';

  const terrain = createTerrainMesh(cfg);
  const bunker = createBunker(cfg);
  const sandbags = createSandbags(cfg);
  const rocks = createRocks(cfg);
  const foam = createFoamStrip(cfg);

  group.add(terrain, bunker, sandbags, rocks, foam);

  function update(elapsed) {
    const wave = Math.sin(elapsed * cfg.foam.surgeSpeed);
    foam.position.z = cfg.foam.z + wave * cfg.foam.surgeDistance;
    foam.material.opacity = cfg.foam.baseOpacity + wave * 0.14;
  }

  function applyMaterialSet(meshOrGroup, set, normalScale) {
    if (!set) return;
    const applyToMat = (mat) => {
      if (!mat || !mat.isMeshStandardMaterial) return;
      mat.map = set.map;
      mat.roughnessMap = set.roughnessMap;
      mat.normalMap = set.normalMap;
      if (set.normalMap && mat.normalScale) {
        mat.normalScale.set(normalScale, normalScale);
      }
      mat.needsUpdate = true;
    };
    if (meshOrGroup.isMesh) {
      applyToMat(meshOrGroup.material);
    } else if (meshOrGroup.traverse) {
      meshOrGroup.traverse((child) => {
        if (child.isMesh) applyToMat(child.material);
      });
    }
  }

  function applyPBR(textureLib) {
    if (!textureLib) return;
    applyMaterialSet(terrain, textureLib.getSet('sand'), PBR_CONFIG.normalScales.sand);
    applyMaterialSet(bunker, textureLib.getSet('concrete'), PBR_CONFIG.normalScales.concrete);
    applyMaterialSet(sandbags, textureLib.getSet('burlap'), PBR_CONFIG.normalScales.burlap);
    applyMaterialSet(rocks, textureLib.getSet('rock'), PBR_CONFIG.normalScales.rock);
  }

  function getGroundHeight(x, z) {
    return getBeachHeight(x, z, cfg);
  }

  return { group, terrain, rocks, getGroundHeight, applyPBR, update };
}
