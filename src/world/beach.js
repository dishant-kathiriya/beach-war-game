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

function computeBeachVertexColor(localX, worldZ, y, cfg, palette, outColor) {
  const { dryColor, wetColor, subColor, darkPatch, trackColor } = palette;
  if (y >= 0.48) {
    // World-space macro variation breaks up sand tile repetition
    const patch =
      0.5 +
      0.28 * Math.sin(localX * 0.11 + worldZ * 0.09) +
      0.22 * Math.cos(localX * 0.23 - worldZ * 0.17);
    outColor.copy(dryColor).lerp(darkPatch, THREE.MathUtils.clamp(patch * 0.36, 0, 0.36));

    // Subtle vehicle tread track darkening along left/right beach approach lanes
    const tr = cfg.tracks;
    if (tr && worldZ >= tr.zStart && worldZ <= tr.zEnd) {
      const zFade =
        THREE.MathUtils.smoothstep(worldZ, tr.zStart, tr.zStart + 2.5) *
        (1 - THREE.MathUtils.smoothstep(worldZ, tr.zEnd - 2.5, tr.zEnd));
      const dLeft = Math.min(
        Math.abs(localX - (tr.leftLaneX - 0.9)),
        Math.abs(localX - (tr.leftLaneX + 0.9)),
      );
      const dRight = Math.min(
        Math.abs(localX - (tr.rightLaneX - 0.9)),
        Math.abs(localX - (tr.rightLaneX + 0.9)),
      );
      const dMin = Math.min(dLeft, dRight);
      if (dMin < 0.72) {
        const tread = 0.78 + 0.22 * Math.sin(worldZ * 7.5);
        const trackMask = (1 - dMin / 0.72) * zFade * tread * tr.darkenFactor;
        outColor.lerp(trackColor, THREE.MathUtils.clamp(trackMask, 0, 0.32));
      }
    }
  } else if (y >= -0.05) {
    const t = THREE.MathUtils.clamp((y + 0.05) / 0.53, 0, 1);
    outColor.copy(wetColor).lerp(dryColor, t);
  } else {
    const t = THREE.MathUtils.clamp((y + 1.2) / 1.15, 0, 1);
    outColor.copy(subColor).lerp(wetColor, t);
  }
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

  const palette = {
    dryColor: new THREE.Color(cfg.drySandColor),
    wetColor: new THREE.Color(cfg.wetSandColor),
    subColor: new THREE.Color(cfg.submergedSandColor),
    darkPatch: new THREE.Color(0xb69062),
    trackColor: new THREE.Color(0x8a6c4b),
  };
  const tempColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const localX = posAttr.getX(i);
    const localZ = posAttr.getZ(i);
    const worldZ = localZ + cfg.centerZ;
    const y = getBeachHeight(localX, worldZ, cfg);
    posAttr.setY(i, y);

    computeBeachVertexColor(localX, worldZ, y, cfg, palette, tempColor);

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

  // Wooden bunker duckboard mat + subtle steel lip cap for richer foreground grounding
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b5239,
    roughness: 0.9,
    metalness: 0.02,
  });
  for (let s = -3; s <= 3; s++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.05, 0.24), woodMat);
    plank.position.set(0, b.deckTopY + 0.025, b.deckCenterZ - 1.35 + s * 0.34);
    plank.receiveShadow = true;
    group.add(plank);
  }

  // Steel tactical lip cap + worn olive/ochre bunker props on both deck flanks (center stays clear!)
  const steelTrimMat = new THREE.MeshStandardMaterial({
    color: 0x3b4046,
    roughness: 0.56,
    metalness: 0.65,
  });
  const lipCap = new THREE.Mesh(new THREE.BoxGeometry(b.deckWidth + 0.06, 0.07, b.frontLipDepth + 0.08), steelTrimMat);
  lipCap.position.set(0, b.deckTopY + b.frontLipHeight + 0.035, b.deckCenterZ - b.deckDepth / 2 + b.frontLipDepth / 2);
  lipCap.receiveShadow = true;
  group.add(lipCap);

  const crateMat = new THREE.MeshStandardMaterial({ color: 0x4f5a3e, roughness: 0.84, metalness: 0.08 });
  const latchMat = new THREE.MeshStandardMaterial({ color: 0xb99a4f, roughness: 0.38, metalness: 0.78 });
  const drumOliveMat = new THREE.MeshStandardMaterial({ color: 0x4b5641, roughness: 0.62, metalness: 0.35 });
  const drumRedMat = new THREE.MeshStandardMaterial({ color: 0x87382b, roughness: 0.64, metalness: 0.32 });
  const stripeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.74, metalness: 0.1 });

  const addAmmoCrate = (x, y, z, rotY = 0, s = 1) => {
    const cg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.92 * s, 0.48 * s, 0.56 * s), crateMat);
    body.position.y = 0.24 * s;
    body.castShadow = true;
    body.receiveShadow = true;
    cg.add(body);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.96 * s, 0.07 * s, 0.6 * s), crateMat);
    lid.position.y = 0.47 * s;
    lid.castShadow = true;
    cg.add(lid);
    for (const lx of [-0.28 * s, 0.28 * s]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.14 * s, 0.05 * s), latchMat);
      latch.position.set(lx, 0.43 * s, 0.29 * s);
      cg.add(latch);
    }
    cg.position.set(x, y, z);
    cg.rotation.y = rotY;
    group.add(cg);
  };

  // Left & right foreground flank ammo stacks, fuel drums, jerrycan, binoculars & field radio
  const deckY = b.deckTopY;
  addAmmoCrate(-2.45, deckY, -0.35, 0.22, 0.92);
  addAmmoCrate(-2.38, deckY + 0.44, -0.32, -0.06, 0.78);
  addAmmoCrate(-4.1, deckY, 0.75, 0.14, 1.0);
  addAmmoCrate(2.48, deckY, -0.45, -0.24, 0.92);
  addAmmoCrate(4.15, deckY, 0.85, -0.16, 0.96);

  // Binoculars resting on right foreground crate
  const binoGroup = new THREE.Group();
  for (const bx of [-0.07, 0.07]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.22, 8), steelTrimMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, 0.04, 0);
    binoGroup.add(barrel);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.08), steelTrimMat);
  bridge.position.set(0, 0.04, 0);
  binoGroup.add(bridge);
  binoGroup.position.set(2.45, deckY + 0.47, -0.44);
  binoGroup.rotation.y = -0.52;
  group.add(binoGroup);

  for (const [dx, dz, mat, striped] of [
    [-3.15, -1.25, drumRedMat, true],
    [-5.25, -0.72, drumOliveMat, false],
    [3.12, -1.22, drumRedMat, true],
    [5.35, -0.4, drumOliveMat, false],
  ]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.88, 12), mat);
    drum.position.set(dx, deckY + 0.44, dz);
    drum.castShadow = true;
    drum.receiveShadow = true;
    group.add(drum);
    if (striped) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.303, 0.303, 0.2, 12), stripeWhiteMat);
      band.position.set(dx, deckY + 0.44, dz);
      group.add(band);
    }
    for (const ry of [0.22, 0.66]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.017, 6, 14), steelTrimMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.set(dx, deckY + ry, dz);
      group.add(rib);
    }
  }

  // Red jerrycan next to right fuel drum
  const jerry = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.34), drumRedMat);
  jerry.position.set(2.72, deckY + 0.21, -1.05);
  jerry.rotation.y = -0.35;
  jerry.castShadow = true;
  group.add(jerry);

  // Field radio with whip antenna on left foreground crate
  const radioBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.28), steelTrimMat);
  radioBox.position.set(-2.36, deckY + 0.44 + 0.4 * 0.78 + 0.13, -0.3);
  radioBox.rotation.y = 0.24;
  radioBox.castShadow = true;
  group.add(radioBox);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.016, 1.35, 6), steelTrimMat);
  antenna.position.set(-2.5, deckY + 0.44 + 0.4 * 0.78 + 0.85, -0.32);
  group.add(antenna);

  // Overhead corner timber posts + camo-netting canopy framing top edges (center sky completely open!)
  const canopy = cfg.canopy;
  if (canopy) {
    const timberMat = new THREE.MeshStandardMaterial({
      color: canopy.timberColor,
      roughness: 0.9,
      metalness: 0.03,
    });
    const postGeo = new THREE.CylinderGeometry(0.14, 0.18, 3.62, 8);
    // Long axis along X so Z-rotation cleanly angles each brace from outer post up into top crossbeam
    const braceGeo = new THREE.BoxGeometry(1.38, 0.14, 0.14);
    for (const side of [-1, 1]) {
      const px = side * 3.05;
      const pz = -1.05;
      const post = new THREE.Mesh(postGeo, timberMat);
      post.position.set(px, deckY + 1.81, pz);
      post.rotation.z = side * 0.04;
      post.castShadow = true;
      group.add(post);

      // Connects post (side * 3.05, 4.78) up to crossbeam (side * 2.12, 5.66)
      const brace = new THREE.Mesh(braceGeo, timberMat);
      brace.position.set(side * 2.585, 5.22, pz);
      brace.rotation.z = -side * 0.757;
      brace.castShadow = true;
      group.add(brace);
    }

    // Top crossbeam above camera top frustum so only soft dappled camo netting fringes the upper border
    const beam = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.18, 0.22), timberMat);
    beam.position.set(0, 5.66, -1.05);
    group.add(beam);

    // Batched instanced camo-netting canopy along top corners & upper rim (1 draw call, center sky clear!)
    const netMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const patchGeo = new THREE.PlaneGeometry(0.42, 0.32, 2, 2);
    const patchCount = 34;
    const netInst = new THREE.InstancedMesh(patchGeo, netMat, patchCount);
    netInst.name = 'CamoNettingCanopy';
    const netDummy = new THREE.Object3D();
    const netColorA = new THREE.Color(canopy.netColor);
    const netColorB = new THREE.Color(canopy.netAltColor);

    for (let i = 0; i < patchCount; i++) {
      const t = i / (patchCount - 1);
      const nx = THREE.MathUtils.lerp(-3.2, 3.2, t);
      const edgeBias = Math.pow(Math.abs(t - 0.5) * 2, 1.35);
      // Arch higher in the middle so center sky is completely clear; hang slightly lower in upper corners
      const ny = 5.62 - edgeBias * 0.22 + Math.sin(i * 1.9) * 0.05;
      const nz = -1.08 + Math.cos(i * 2.3) * 0.18;
      netDummy.position.set(nx, ny, nz);
      netDummy.rotation.set(0.35 + (i % 3) * 0.18, (i % 5) * 0.3 - 0.6, Math.sin(i * 1.3) * 0.45);
      netDummy.scale.set(0.85 + edgeBias * 0.45, 0.7 + edgeBias * 0.55, 1);
      netDummy.updateMatrix();
      netInst.setMatrixAt(i, netDummy.matrix);
      netInst.setColorAt(i, i % 2 === 0 ? netColorA : netColorB);
    }
    netInst.instanceMatrix.needsUpdate = true;
    if (netInst.instanceColor) netInst.instanceColor.needsUpdate = true;
    group.add(netInst);

    // Hanging shaded bunker lamp suspended cleanly by a short cord inside the right brace (x = 2.02 < 2.12)
    const lampX = 2.02;
    const lampZ = -1.05;
    const lampCord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6),
      steelTrimMat,
    );
    lampCord.position.set(lampX, 5.4, lampZ);
    group.add(lampCord);

    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.18, 12, 1, true),
      steelTrimMat,
    );
    lampShade.position.set(lampX, 5.17, lampZ);
    group.add(lampShade);

    const lampBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 8, 8),
      new THREE.MeshBasicMaterial({ color: canopy.lampGlowColor }),
    );
    lampBulb.position.set(lampX, 5.1, lampZ);
    group.add(lampBulb);
  }

  return group;
}

function createSandbagGeometry(size) {
  const geo = new THREE.BoxGeometry(size[0], size[1], size[2], 6, 4, 4);
  const pos = geo.attributes.position;
  const hx = size[0] * 0.5;
  const hy = size[1] * 0.5;
  const hz = size[2] * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / hx;
    const ny = y / hy;
    const nz = z / hz;
    // Pillow rounding & slight gravity slump at bottom so bags read as packed burlap, not bricks
    const bulge = 1.0 - 0.14 * (nx * nx * nz * nz);
    const pinchEnd = 1.0 - 0.28 * Math.pow(Math.abs(nx), 2.4) * (ny * ny);
    const pinchSide = 1.0 - 0.18 * (nz * nz) * (ny * ny);
    const slumpY = ny < 0 ? y * 0.86 : y * pinchEnd * pinchSide;
    pos.setXYZ(i, x * bulge, slumpY, z * (1.0 - 0.12 * nx * nx * ny * ny));
  }
  geo.computeVertexNormals();
  return geo;
}

function createSandbags(cfg) {
  const sb = cfg.sandbags;
  const deckTopY = cfg.bunker.deckTopY;
  const group = new THREE.Group();
  group.name = 'SandbagArc';

  const bagGeo = createSandbagGeometry(sb.size);
  const bagMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.0,
  });

  const cordGeo = new THREE.TorusGeometry(sb.size[1] * 0.48, 0.012, 5, 10);
  const cordMat = new THREE.MeshStandardMaterial({
    color: sb.cordColor || 0x6f5a3e,
    roughness: 0.98,
    metalness: 0.0,
  });

  const bagColorA = new THREE.Color(sb.color);
  const bagColorB = new THREE.Color(sb.altColor);
  const bagPlacements = [];
  const cordPlacements = [];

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

      bagPlacements.push({
        x,
        y,
        z,
        rotY: -angle,
        alt: (i + rc.row) % 2 !== 0,
      });

      if (rc.row >= 1) {
        const localCordX = sb.size[0] * 0.38;
        const cosR = Math.cos(-angle);
        const sinR = Math.sin(-angle);
        cordPlacements.push({
          x: x + localCordX * cosR,
          y,
          z: z - localCordX * sinR,
          rotY: Math.PI / 2 - angle,
        });
      }
    }
  }

  // Extra flank sandbag stacks along the front bunker edge
  const flankOffsets = [-6.2, -5.2, -4.2, -3.2, 3.2, 4.2, 5.2, 6.2];
  for (let i = 0; i < flankOffsets.length; i++) {
    for (let row = 0; row < 2; row++) {
      const stagger = row === 1 ? (flankOffsets[i] < 0 ? 0.15 : -0.15) : 0;
      bagPlacements.push({
        x: flankOffsets[i] + stagger,
        y: deckTopY + cfg.bunker.frontLipHeight + sb.size[1] * 0.5 + row * (sb.size[1] * 0.92),
        z: cfg.bunker.deckCenterZ - cfg.bunker.deckDepth / 2 + 0.3,
        rotY: 0,
        alt: (i + row) % 2 !== 0,
      });
    }
  }

  const dummy = new THREE.Object3D();
  const bagInst = new THREE.InstancedMesh(bagGeo, bagMat, bagPlacements.length);
  bagInst.name = 'BatchedSandbags';
  bagInst.castShadow = true;
  bagInst.receiveShadow = true;
  for (let i = 0; i < bagPlacements.length; i++) {
    const p = bagPlacements[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bagInst.setMatrixAt(i, dummy.matrix);
    bagInst.setColorAt(i, p.alt ? bagColorB : bagColorA);
  }
  bagInst.instanceMatrix.needsUpdate = true;
  if (bagInst.instanceColor) bagInst.instanceColor.needsUpdate = true;
  group.add(bagInst);

  if (cordPlacements.length > 0) {
    const cordInst = new THREE.InstancedMesh(cordGeo, cordMat, cordPlacements.length);
    cordInst.name = 'BatchedSandbagCords';
    for (let i = 0; i < cordPlacements.length; i++) {
      const p = cordPlacements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cordInst.setMatrixAt(i, dummy.matrix);
    }
    cordInst.instanceMatrix.needsUpdate = true;
    group.add(cordInst);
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

  const pebbleGeo = new THREE.DodecahedronGeometry(0.11, 0);
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0x8a7d6c,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const pebbleCount = (cfg.tracks && cfg.tracks.pebbleCount) || 40;
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  pebbles.name = 'BeachShellsAndPebbles';
  pebbles.receiveShadow = true;
  const pDummy = new THREE.Object3D();
  for (let i = 0; i < pebbleCount; i++) {
    const s1 = Math.sin(i * 12.9898 + 7.1) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const s2 = Math.sin(i * 78.233 + 3.7) * 43758.5453;
    const r2 = s2 - Math.floor(s2);
    const s3 = Math.sin(i * 39.425 + 1.9) * 43758.5453;
    const r3 = s3 - Math.floor(s3);
    const px = (r1 - 0.5) * 42;
    const pz = -26.5 + r2 * 21.0;
    const py = getBeachHeight(px, pz, cfg);
    pDummy.position.set(px, py + 0.02, pz);
    pDummy.rotation.set(r3 * 1.2, r1 * Math.PI * 2, r2 * 0.9);
    pDummy.scale.set(0.7 + r3 * 1.1, 0.35 + r1 * 0.35, 0.7 + r2 * 1.0);
    pDummy.updateMatrix();
    pebbles.setMatrixAt(i, pDummy.matrix);
  }
  pebbles.instanceMatrix.needsUpdate = true;
  group.add(pebbles);

  return group;
}

function createFoamStrip(cfg) {
  const f = cfg.foam;
  const geo = new THREE.PlaneGeometry(f.width, f.depth * 2.2, 1, 1);
  geo.rotateX(-Math.PI / 2);

  // Soft lacy alpha-faded surf strip (no hard rectangular box edge!)
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(f.color) },
      uOpacity: { value: f.baseOpacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float n = noise(vec2(vUv.x * 28.0 + uTime * 0.14, vUv.y * 5.0 - uTime * 0.45));
        float n2 = noise(vec2(vUv.x * 64.0 - uTime * 0.08, vUv.y * 9.0));
        float edgeY = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.48, vUv.y);
        float edgeX = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        float lace = smoothstep(0.28, 0.78, n * 0.65 + n2 * 0.35);
        float alpha = edgeY * edgeX * lace * uOpacity;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ShorelineFoam';
  mesh.position.set(0, f.y + 0.03, f.z);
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
    foam.material.uniforms.uTime.value = elapsed;
    foam.material.uniforms.uOpacity.value = cfg.foam.baseOpacity + wave * 0.12;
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

  function applyTheme(theme) {
    if (!theme || !theme.terrain) return;
    const tCfg = theme.terrain;
    const posAttr = terrain.geometry.attributes.position;
    const colorAttr = terrain.geometry.attributes.color;
    if (!posAttr || !colorAttr) return;
    const palette = {
      dryColor: new THREE.Color(tCfg.dry),
      wetColor: new THREE.Color(tCfg.wet),
      subColor: new THREE.Color(tCfg.submerged),
      darkPatch: new THREE.Color(tCfg.patch),
      trackColor: new THREE.Color(tCfg.wet).lerp(new THREE.Color(tCfg.patch), 0.45),
    };
    const tempColor = new THREE.Color();
    for (let i = 0; i < posAttr.count; i++) {
      const localX = posAttr.getX(i);
      const worldZ = posAttr.getZ(i) + cfg.centerZ;
      const y = posAttr.getY(i);
      computeBeachVertexColor(localX, worldZ, y, cfg, palette, tempColor);
      colorAttr.setXYZ(i, tempColor.r, tempColor.g, tempColor.b);
    }
    colorAttr.needsUpdate = true;
    if (theme.water) {
      foam.material.uniforms.uColor.value.setHex(theme.water.foam);
    }
  }

  function getGroundHeight(x, z) {
    return getBeachHeight(x, z, cfg);
  }

  return { group, terrain, rocks, getGroundHeight, applyPBR, applyTheme, update };
}
