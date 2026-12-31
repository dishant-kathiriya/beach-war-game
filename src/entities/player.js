import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SCENE_CONFIG } from '../data/scene.js';
import { MODEL_OVERRIDES, TWIN_TURRET_CONFIG } from '../data/models.js';

function computeMuzzleOffset(side, barrelY, barrelMuzzleZ, tCfg) {
  const yaw = side * tCfg.toeInYaw;
  return new THREE.Vector3(
    side * tCfg.barrelSpacingX + barrelMuzzleZ * Math.sin(yaw),
    tCfg.mountY + barrelY,
    barrelMuzzleZ * Math.cos(yaw),
  );
}

function computeEjectOffset(side, ejectY, ejectZ, tCfg) {
  const yaw = side * tCfg.toeInYaw;
  const localX = side * 0.12;
  return new THREE.Vector3(
    side * tCfg.barrelSpacingX + localX * Math.cos(yaw) + ejectZ * Math.sin(yaw),
    tCfg.mountY + ejectY,
    -localX * Math.sin(yaw) + ejectZ * Math.cos(yaw),
  );
}

// Merge all static meshes sharing the same material inside a detached draft container into targetParent
function mergeStaticContainerInto(sourceContainer, targetParent) {
  sourceContainer.updateMatrixWorld(true);
  const buckets = new Map();
  const toDispose = new Set();
  const keepDirect = [];

  sourceContainer.traverse((obj) => {
    if (!obj.isMesh) return;
    const mat = obj.material;
    if (!mat || Array.isArray(mat) || !obj.geometry) {
      keepDirect.push(obj);
      return;
    }
    let bucket = buckets.get(mat);
    if (!bucket) {
      bucket = { geos: [], castShadow: false, receiveShadow: false };
      buckets.set(mat, bucket);
    }
    const g = obj.geometry.clone();
    g.applyMatrix4(obj.matrixWorld);
    bucket.geos.push(g);
    bucket.castShadow = bucket.castShadow || obj.castShadow;
    bucket.receiveShadow = bucket.receiveShadow || obj.receiveShadow;
    toDispose.add(obj.geometry);
  });

  const created = [];
  for (const [mat, bucket] of buckets.entries()) {
    if (bucket.geos.length === 0) continue;
    const hasIndexed = bucket.geos.some((g) => Boolean(g.index));
    const hasNonIndexed = bucket.geos.some((g) => !g.index);
    const normalized = hasIndexed && hasNonIndexed
      ? bucket.geos.map((g) => (g.index ? g.toNonIndexed() : g))
      : bucket.geos;
    const mergedGeo = normalized.length === 1 ? normalized[0] : mergeGeometries(normalized, false);
    if (mergedGeo) {
      if (normalized !== bucket.geos || normalized.length > 1) {
        for (const g of normalized) {
          if (g !== mergedGeo) g.dispose();
        }
        for (const g of bucket.geos) {
          if (g !== mergedGeo) g.dispose();
        }
      }
      const mesh = new THREE.Mesh(mergedGeo, mat);
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      targetParent.add(mesh);
      created.push(mesh);
    } else {
      for (const g of bucket.geos) g.dispose();
    }
  }

  for (const obj of keepDirect) {
    targetParent.add(obj);
  }
  for (const g of toDispose) {
    g.dispose();
  }
  return created;
}

// Curved linked brass ammo belt + olive drab ammo can with brass latches on the outboard cradle
function buildCradleAndAmmoFeed(unit, side, mats, beltRoundsOut, { drum = false, largeCan = false } = {}) {
  const { darkSteelMat, gunmetalMat, oliveMat, brassMat, copperMat, hazardMat } = mats;
  const cradleDraft = new THREE.Group();

  // Lateral trunnion U-cradle + pintle post (stays outside center firing lane x in [-0.45, +0.45])
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.34), darkSteelMat);
  basePlate.position.set(0, -0.15, -0.1);
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  cradleDraft.add(basePlate);

  for (const cheekSide of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.18), gunmetalMat);
    cheek.position.set(cheekSide * 0.105, -0.06, -0.12);
    cheek.castShadow = true;
    cradleDraft.add(cheek);

    const trunnionPin = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.04, 8), brassMat);
    trunnionPin.rotation.z = Math.PI / 2;
    trunnionPin.position.set(cheekSide * 0.125, -0.02, -0.12);
    cradleDraft.add(trunnionPin);
  }

  // Lateral pintle shaft descending toward bunker mount
  const pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.072, 0.48, 10), darkSteelMat);
  pintle.position.set(0, -0.39, -0.1);
  pintle.castShadow = true;
  cradleDraft.add(pintle);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.07, 12), gunmetalMat);
  collar.position.set(0, -0.22, -0.1);
  cradleDraft.add(collar);

  // Outboard elevation handwheel
  const wheelStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 6), darkSteelMat);
  wheelStem.rotation.z = Math.PI / 2;
  wheelStem.position.set(side * 0.15, -0.12, 0.04);
  cradleDraft.add(wheelStem);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.01, 6, 14), gunmetalMat);
  wheelRim.rotation.y = Math.PI / 2;
  wheelRim.position.set(side * 0.195, -0.12, 0.04);
  cradleDraft.add(wheelRim);

  // Side-mounted olive ammo container (outboard side so center sightline stays 100% open)
  const ammoGroup = new THREE.Group();
  const canX = side * (largeCan ? 0.275 : 0.245);
  ammoGroup.position.set(canX, -0.11, -0.15);

  if (drum) {
    const drumMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.24, 16), oliveMat);
    drumMesh.rotation.z = Math.PI / 2;
    drumMesh.castShadow = true;
    drumMesh.receiveShadow = true;
    ammoGroup.add(drumMesh);

    const drumBand = new THREE.Mesh(new THREE.TorusGeometry(0.147, 0.01, 6, 16), darkSteelMat);
    drumBand.rotation.y = Math.PI / 2;
    ammoGroup.add(drumBand);

    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.04), brassMat);
    latch.position.set(side * 0.12, 0.02, 0.12);
    ammoGroup.add(latch);
  } else {
    const w = largeCan ? 0.22 : 0.19;
    const h = largeCan ? 0.26 : 0.23;
    const d = largeCan ? 0.38 : 0.34;
    const canBody = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), oliveMat);
    canBody.castShadow = true;
    canBody.receiveShadow = true;
    ammoGroup.add(canBody);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.016, 0.042, d + 0.016), oliveMat);
    lid.position.y = h * 0.5 - 0.01;
    lid.castShadow = true;
    ammoGroup.add(lid);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.018, 0.024, d * 0.55), hazardMat);
    stripe.position.y = h * 0.5 + 0.005;
    ammoGroup.add(stripe);

    // Brass clasp latches on front, back, and outboard side
    for (const lz of [-d * 0.505, d * 0.505]) {
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.095, 0.022), brassMat);
      clasp.position.set(0, 0.045, lz);
      ammoGroup.add(clasp);
    }
    const sideLatch = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.085, 0.07), brassMat);
    sideLatch.position.set(side * (w * 0.5 + 0.006), 0.04, 0);
    ammoGroup.add(sideLatch);
  }
  cradleDraft.add(ammoGroup);

  // Feed chute tray
  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.16), darkSteelMat);
  chute.position.set(side * 0.145, -0.02, -0.15);
  chute.rotation.z = side * -0.45;
  cradleDraft.add(chute);

  mergeStaticContainerInto(cradleDraft, unit);

  // Curved linked brass cartridges arching up into the receiver — merged per material into 1 animated belt group (3 draw calls per side instead of 27)
  const beltDraft = new THREE.Group();
  const beltCount = 9;
  const roundGeo = new THREE.CylinderGeometry(0.011, 0.012, 0.085, 6);
  roundGeo.rotateX(Math.PI / 2);
  const tipGeo = new THREE.ConeGeometry(0.011, 0.032, 6);
  tipGeo.rotateX(-Math.PI / 2);
  const linkGeo = new THREE.BoxGeometry(0.022, 0.018, 0.036);

  for (let r = 0; r < beltCount; r++) {
    const t = r / (beltCount - 1);
    const roundGroup = new THREE.Group();
    roundGroup.add(new THREE.Mesh(roundGeo, brassMat));
    const tip = new THREE.Mesh(tipGeo, copperMat);
    tip.position.z = -0.058;
    roundGroup.add(tip);
    const link = new THREE.Mesh(linkGeo, darkSteelMat);
    link.position.z = 0.006;
    roundGroup.add(link);

    const bx = side * THREE.MathUtils.lerp(largeCan ? 0.235 : 0.215, 0.095, t);
    const by = THREE.MathUtils.lerp(-0.01, 0.035, t) + Math.sin(t * Math.PI) * 0.048;
    const bz = -0.15 + Math.sin(t * Math.PI) * 0.012;
    roundGroup.position.set(bx, by, bz);
    roundGroup.rotation.z = side * (-0.52 + t * 0.42);
    beltDraft.add(roundGroup);
  }

  const beltGroup = new THREE.Group();
  beltGroup.name = `LinkedAmmoBelt_${side < 0 ? 'L' : 'R'}`;
  beltGroup.userData.baseX = 0;
  beltGroup.userData.baseY = 0;
  beltGroup.userData.beltIndex = side < 0 ? 0 : 2;
  mergeStaticContainerInto(beltDraft, beltGroup);
  unit.add(beltGroup);
  beltRoundsOut.push(beltGroup);
}

function addSpadeGrips(slideDraft, mats, zPos = 0.44, width = 0.14) {
  const { darkSteelMat, gunmetalMat, gripMat, brassMat } = mats;
  const backplate = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.13, 0.045), darkSteelMat);
  backplate.position.set(0, 0.01, zPos - 0.08);
  backplate.castShadow = true;
  slideDraft.add(backplate);

  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.035, 0.12), gunmetalMat);
    arm.position.set(s * (width * 0.5), 0.01, zPos - 0.02);
    slideDraft.add(arm);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.19, 8), gripMat);
    grip.position.set(s * (width * 0.5), 0.01, zPos + 0.045);
    grip.castShadow = true;
    slideDraft.add(grip);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.022, 8), brassMat);
    cap.position.set(s * (width * 0.5), 0.11, zPos + 0.045);
    slideDraft.add(cap);
  }

  const thumbTrigger = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.038, 0.028), brassMat);
  thumbTrigger.position.set(0, 0.04, zPos - 0.035);
  slideDraft.add(thumbTrigger);
}

function addPerforatedShroud(slideDraft, zStart, length, radius, ringCount, shroudMat, darkSteelMat) {
  const innerCore = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.72, radius * 0.76, length, 10),
    darkSteelMat,
  );
  innerCore.rotation.x = Math.PI / 2;
  innerCore.position.set(0, 0.02, zStart - length * 0.5);
  slideDraft.add(innerCore);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, length), shroudMat);
    rib.position.set(
      Math.cos(a) * radius * 0.86,
      0.02 + Math.sin(a) * radius * 0.86,
      zStart - length * 0.5,
    );
    rib.castShadow = true;
    slideDraft.add(rib);
  }

  for (let r = 0; r < ringCount; r++) {
    const t = ringCount === 1 ? 0.5 : r / (ringCount - 1);
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.032, 12),
      shroudMat,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.02, zStart - 0.04 - t * (length - 0.08));
    ring.castShadow = true;
    slideDraft.add(ring);
  }
}

function addCompactOptic(slideDraft, mats, xOff = 0, yOff = 0.145, zOff = 0.04) {
  const { darkSteelMat, opticLensMat } = mats;
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.04, 0.11), darkSteelMat);
  mount.position.set(xOff, yOff, zOff);
  slideDraft.add(mount);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.007, 6, 16), darkSteelMat);
  ring.position.set(xOff, yOff + 0.045, zOff - 0.02);
  slideDraft.add(ring);

  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.028, 12), opticLensMat);
  lens.position.set(xOff, yOff + 0.045, zOff - 0.022);
  lens.rotation.y = Math.PI;
  slideDraft.add(lens);
}

export function createPlayerTurret() {
  const cfg = SCENE_CONFIG.turret;
  const c = cfg.colors;
  const tCfg = TWIN_TURRET_CONFIG;

  const root = new THREE.Group();
  root.name = 'PlayerTurretRoot';
  root.position.set(...cfg.basePosition);

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: c.darkSteel,
    roughness: 0.4,
    metalness: 0.78,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: c.gunmetal,
    roughness: 0.3,
    metalness: 0.84,
  });
  const oliveMat = new THREE.MeshStandardMaterial({
    color: c.oliveDrab,
    roughness: 0.72,
    metalness: 0.14,
  });
  const shieldMat = new THREE.MeshStandardMaterial({
    color: c.shield,
    roughness: 0.65,
    metalness: 0.28,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: c.brass,
    roughness: 0.26,
    metalness: 0.9,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xc97642,
    roughness: 0.3,
    metalness: 0.86,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: c.grip,
    roughness: 0.78,
    metalness: 0.08,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xd9a12b,
    roughness: 0.5,
    metalness: 0.24,
  });
  const opticLensMat = new THREE.MeshStandardMaterial({
    color: 0x62c5ff,
    emissive: 0x164c72,
    emissiveIntensity: 0.55,
    roughness: 0.12,
    metalness: 0.9,
  });
  const railGlowMat = new THREE.MeshStandardMaterial({
    color: 0x72e4ff,
    emissive: 0x26b6ff,
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.4,
  });

  // Independent barrel/shroud/muzzle materials per side so barrel heat glow animates cleanly
  const barrelMatLeft = darkSteelMat.clone();
  const barrelMatRight = darkSteelMat.clone();
  const shroudMatLeft = gunmetalMat.clone();
  const shroudMatRight = gunmetalMat.clone();
  const muzzleMatLeft = gunmetalMat.clone();
  const muzzleMatRight = gunmetalMat.clone();

  const heatedMaterials = [
    barrelMatLeft,
    barrelMatRight,
    shroudMatLeft,
    shroudMatRight,
    muzzleMatLeft,
    muzzleMatRight,
  ];
  const heatedParts = [];
  const heatedPartSet = new Set();

  function registerHeatedMeshes(meshes) {
    for (const mesh of meshes) {
      if (!mesh || !mesh.material) continue;
      if (heatedMaterials.includes(mesh.material) && !heatedPartSet.has(mesh.material)) {
        heatedPartSet.add(mesh.material);
        heatedParts.push(mesh);
      }
    }
  }

  const mats = {
    darkSteelMat,
    gunmetalMat,
    oliveMat,
    shieldMat,
    brassMat,
    copperMat,
    gripMat,
    hazardMat,
    opticLensMat,
    railGlowMat,
  };

  // Low lateral deck rail anchors on bunker floor (strictly clear of center lane x in [-0.45, +0.45])
  const lateralDeckPads = new THREE.Group();
  lateralDeckPads.name = 'TurretLateralPads';
  const padGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.08, 12);
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(padGeo, darkSteelMat);
    pad.position.set(side * tCfg.barrelSpacingX, 0.04, -0.1);
    pad.receiveShadow = true;
    lateralDeckPads.add(pad);
  }
  root.add(lateralDeckPads);

  // Nested pivots for free-cursor aiming (preserved for rockets.js & combat.js!)
  const yawPivot = new THREE.Group();
  yawPivot.name = 'TurretYawPivot';
  yawPivot.position.set(0, cfg.pivotHeight, 0);
  root.add(yawPivot);

  const pitchPivot = new THREE.Group();
  pitchPivot.name = 'TurretPitchPivot';
  yawPivot.add(pitchPivot);

  const animPivot = new THREE.Group();
  animPivot.name = 'TurretAnimPivot';
  pitchPivot.add(animPivot);

  const recoilGroup = new THREE.Group();
  recoilGroup.name = 'TurretRecoilGroup';
  animPivot.add(recoilGroup);

  const weaponRigs = {};
  const gunUnits = [];

  // Shared helper to construct a twin weapon rig with distinct left/right assemblies and merged static geometry
  function createTwinRig(rigName, {
    barrelY = 0.02,
    muzzleZ = tCfg.muzzleZ,
    ejectY = 0.04,
    ejectZ = -0.04,
    drum = false,
    largeCan = false,
    buildSide,
  }) {
    const group = new THREE.Group();
    group.name = `Rig_${rigName}`;
    const slides = [];
    const bolts = [];
    const beltRounds = [];
    const rotaryClusters = [];

    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const bMat = i === 0 ? barrelMatLeft : barrelMatRight;
      const sMat = i === 0 ? shroudMatLeft : shroudMatRight;
      const mMat = i === 0 ? muzzleMatLeft : muzzleMatRight;

      const unit = new THREE.Group();
      unit.position.set(side * tCfg.barrelSpacingX, tCfg.mountY, 0);
      unit.rotation.y = side * tCfg.toeInYaw;
      group.add(unit);

      buildCradleAndAmmoFeed(unit, side, mats, beltRounds, { drum, largeCan });

      const slide = new THREE.Group();
      slide.name = `${rigName}_Slide_${i === 0 ? 'L' : 'R'}`;
      unit.add(slide);

      const slideDraft = new THREE.Group();
      const res = buildSide({ slide, slideDraft, side, bMat, sMat, mMat });
      const createdSlideMeshes = mergeStaticContainerInto(slideDraft, slide);
      registerHeatedMeshes(createdSlideMeshes);

      if (res && res.bolt) {
        slide.add(res.bolt);
        bolts.push(res.bolt);
      }
      if (res && res.rotary) {
        slide.add(res.rotary);
        rotaryClusters.push(res.rotary);
      }

      slides.push(slide);
      gunUnits.push(slide);
    }

    group.visible = false;
    recoilGroup.add(group);

    return {
      group,
      muzzles: [
        computeMuzzleOffset(-1, barrelY, muzzleZ, tCfg),
        computeMuzzleOffset(1, barrelY, muzzleZ, tCfg),
      ],
      ejects: [
        computeEjectOffset(-1, ejectY, ejectZ, tCfg),
        computeEjectOffset(1, ejectY, ejectZ, tCfg),
      ],
      bolts,
      beltRounds,
      units: slides,
      rotaryClusters,
      rotary: rotaryClusters[0] ?? null,
    };
  }

  // =========================================================================
  // 1. LIGHT MG (Twin Squad Automatic LMGs w/ Perforated Shrouds & Carry Handles)
  // =========================================================================
  weaponRigs.light_mg = createTwinRig('light_mg', {
    barrelY: 0.02,
    muzzleZ: -1.96,
    buildSide({ slideDraft, side, bMat, sMat, mMat }) {
      const rec = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.18, 0.84), darkSteelMat);
      rec.position.set(0, 0, -0.1);
      rec.castShadow = true;
      rec.receiveShadow = true;
      slideDraft.add(rec);

      const topCover = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.048, 0.62), gunmetalMat);
      topCover.position.set(0, 0.105, -0.07);
      slideDraft.add(topCover);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.022, 0.36), darkSteelMat);
      rail.position.set(0, 0.136, -0.04);
      slideDraft.add(rail);

      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.11, 8), brassMat);
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(side * 0.11, 0.025, 0.06);
      bolt.userData.baseZ = 0.06;

      // Angled outboard carry handle
      const carryStem = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.09, 0.034), darkSteelMat);
      carryStem.position.set(side * 0.07, 0.16, -0.4);
      carryStem.rotation.z = side * -0.22;
      slideDraft.add(carryStem);
      const carryGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), gripMat);
      carryGrip.rotation.x = Math.PI / 2;
      carryGrip.position.set(side * 0.085, 0.2, -0.4);
      slideDraft.add(carryGrip);

      addSpadeGrips(slideDraft, mats, 0.4, 0.125);
      addCompactOptic(slideDraft, mats, 0, 0.155, 0.04);
      addPerforatedShroud(slideDraft, -0.5, 0.62, 0.062, 6, sMat, darkSteelMat);

      const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.56, 8), gunmetalMat);
      gasTube.rotation.x = Math.PI / 2;
      gasTube.position.set(0, -0.048, -0.8);
      slideDraft.add(gasTube);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.038, 0.84, 12), bMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.02, -1.42);
      barrel.castShadow = true;
      slideDraft.add(barrel);

      // Slotted cage flash suppressor
      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.035, 0.17, 10), mMat);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.set(0, 0.02, -1.87);
      muzzle.castShadow = true;
      slideDraft.add(muzzle);

      const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.055, 0.03), darkSteelMat);
      frontSight.position.set(0, 0.065, -1.72);
      slideDraft.add(frontSight);

      return { bolt };
    },
  });

  // =========================================================================
  // 2. HEAVY MG & TIDEFALL FLAK (Twin .50 Cal M2HB / Heavy AA Mounts)
  // =========================================================================
  function buildHeavyMGSide({ slideDraft, side, bMat, sMat, mMat, flak = false }) {
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.21, 0.96), darkSteelMat);
    rec.position.set(0, 0, -0.12);
    rec.castShadow = true;
    rec.receiveShadow = true;
    slideDraft.add(rec);

    const topCover = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.76), gunmetalMat);
    topCover.position.set(0, 0.122, -0.07);
    slideDraft.add(topCover);

    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.08), brassMat);
    latch.position.set(0, 0.155, 0.25);
    slideDraft.add(latch);

    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.13, 8), brassMat);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(side * 0.125, 0.03, 0.06);
    bolt.userData.baseZ = 0.06;

    addSpadeGrips(slideDraft, mats, 0.45, 0.145);
    addCompactOptic(slideDraft, mats, side * 0.04, 0.155, 0.1);
    addPerforatedShroud(slideDraft, -0.58, 0.72, 0.076, 7, sMat, darkSteelMat);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.05, 0.92, 12), bMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -1.56);
    barrel.castShadow = true;
    slideDraft.add(barrel);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.05, 10), hazardMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.02, -1.9);
    slideDraft.add(collar);

    let muzzle;
    if (flak) {
      muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.046, 0.24, 12), mMat);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.set(0, 0.02, -2.06);
    } else {
      muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.2), mMat);
      muzzle.position.set(0, 0.02, -2.04);
    }
    muzzle.castShadow = true;
    slideDraft.add(muzzle);

    return { bolt };
  }

  weaponRigs.heavy_mg = createTwinRig('heavy_mg', {
    barrelY: 0.02,
    muzzleZ: -2.14,
    largeCan: true,
    buildSide: (ctx) => buildHeavyMGSide({ ...ctx, flak: false }),
  });

  weaponRigs.tidefall_flak = createTwinRig('tidefall_flak', {
    barrelY: 0.02,
    muzzleZ: -2.18,
    largeCan: true,
    buildSide: (ctx) => buildHeavyMGSide({ ...ctx, flak: true }),
  });

  // =========================================================================
  // 3. MINIGUN & VANGUARD ROTARY (Dual Independent 6-Barrel Rotary Gatling Clusters!)
  // =========================================================================
  function buildRotarySide({ slideDraft, side, bMat, sMat, mMat, vanguard = false }) {
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.62, 14), darkSteelMat);
    motor.rotation.x = Math.PI / 2;
    motor.position.set(0, 0.01, -0.18);
    motor.castShadow = true;
    slideDraft.add(motor);

    const drivePack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.34), gunmetalMat);
    drivePack.position.set(side * 0.07, -0.08, -0.08);
    slideDraft.add(drivePack);

    const hazardRing = new THREE.Mesh(new THREE.TorusGeometry(0.124, 0.011, 6, 16), hazardMat);
    hazardRing.position.set(0, 0.01, -0.44);
    slideDraft.add(hazardRing);

    if (vanguard) {
      const topGuard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.56), shieldMat);
      topGuard.position.set(0, 0.135, -0.2);
      slideDraft.add(topGuard);
    }

    addSpadeGrips(slideDraft, mats, 0.26, 0.14);
    addCompactOptic(slideDraft, mats, 0, 0.145, -0.08);

    const rotaryDraft = new THREE.Group();
    const barrelLen = vanguard ? 1.42 : 1.28;
    const rGeo = new THREE.CylinderGeometry(0.019, 0.022, barrelLen, 8);
    rGeo.rotateX(Math.PI / 2);
    const orbitR = 0.074;
    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * Math.PI * 2;
      const rb = new THREE.Mesh(rGeo, bMat);
      rb.position.set(Math.cos(a) * orbitR, Math.sin(a) * orbitR, -barrelLen * 0.5);
      rb.castShadow = true;
      rotaryDraft.add(rb);
    }

    const centerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, barrelLen, 8), gunmetalMat);
    centerPin.rotation.x = Math.PI / 2;
    centerPin.position.set(0, 0, -barrelLen * 0.5);
    rotaryDraft.add(centerPin);

    for (const cz of [-0.14, -barrelLen * 0.52, -barrelLen + 0.08]) {
      const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.044, 14), sMat);
      clamp.rotation.x = Math.PI / 2;
      clamp.position.set(0, 0, cz);
      rotaryDraft.add(clamp);
    }

    const flashCone = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.06, 14), mMat);
    flashCone.rotation.x = Math.PI / 2;
    flashCone.position.set(0, 0, -barrelLen - 0.01);
    rotaryDraft.add(flashCone);

    const rotaryCluster = new THREE.Group();
    rotaryCluster.name = `RotaryCluster_${side < 0 ? 'L' : 'R'}`;
    rotaryCluster.position.set(0, 0.01, -0.5);
    const createdRotaryMeshes = mergeStaticContainerInto(rotaryDraft, rotaryCluster);
    registerHeatedMeshes(createdRotaryMeshes);

    return { rotary: rotaryCluster };
  }

  weaponRigs.minigun = createTwinRig('minigun', {
    barrelY: 0.01,
    muzzleZ: -1.84,
    drum: true,
    buildSide: (ctx) => buildRotarySide({ ...ctx, vanguard: false }),
  });

  weaponRigs.vanguard_rotary = createTwinRig('vanguard_rotary', {
    barrelY: 0.01,
    muzzleZ: -1.98,
    drum: true,
    buildSide: (ctx) => buildRotarySide({ ...ctx, vanguard: true }),
  });

  // =========================================================================
  // 4. TWIN MG & STORMBREAK TWIN (Heavy Dual AA Turret Assemblies)
  // =========================================================================
  function buildTwinAAMGSide({ slideDraft, side, bMat, sMat, mMat, stormbreak = false }) {
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.2, 0.94), darkSteelMat);
    rec.position.set(0, 0, -0.11);
    rec.castShadow = true;
    rec.receiveShadow = true;
    slideDraft.add(rec);

    const topCover = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.052, 0.74), gunmetalMat);
    topCover.position.set(0, 0.122, -0.06);
    slideDraft.add(topCover);

    // Outboard cheek armor fairing (keeps center completely clear)
    const cheekArmor = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.38), shieldMat);
    cheekArmor.position.set(side * 0.112, 0.04, -0.38);
    cheekArmor.castShadow = true;
    slideDraft.add(cheekArmor);

    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 8), brassMat);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(side * 0.12, 0.035, 0.06);
    bolt.userData.baseZ = 0.06;

    addSpadeGrips(slideDraft, mats, 0.44, 0.135);
    addCompactOptic(slideDraft, mats, 0, 0.155, 0.08);
    addPerforatedShroud(slideDraft, -0.55, 0.68, 0.072, stormbreak ? 8 : 6, sMat, darkSteelMat);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.046, stormbreak ? 0.96 : 0.88, 12),
      bMat,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, stormbreak ? -1.56 : -1.5);
    barrel.castShadow = true;
    slideDraft.add(barrel);

    const muzzleZ = stormbreak ? -2.06 : -1.96;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.046, 10), darkSteelMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.02, muzzleZ + 0.1);
    slideDraft.add(collar);

    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.042, 0.19, 10), mMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.02, muzzleZ);
    muzzle.castShadow = true;
    slideDraft.add(muzzle);

    return { bolt };
  }

  weaponRigs.twin_mg = createTwinRig('twin_mg', {
    barrelY: 0.02,
    muzzleZ: -2.06,
    buildSide: (ctx) => buildTwinAAMGSide({ ...ctx, stormbreak: false }),
  });

  weaponRigs.stormbreak_twin = createTwinRig('stormbreak_twin', {
    barrelY: 0.02,
    muzzleZ: -2.16,
    largeCan: true,
    buildSide: (ctx) => buildTwinAAMGSide({ ...ctx, stormbreak: true }),
  });

  // =========================================================================
  // 5. AUTOCANNON, IRONCREST CANNON & SOLSTICE RAILGUN
  // =========================================================================
  function buildAutocannonSide({ slideDraft, side, bMat, sMat, mMat, tier = 'base' }) {
    const isRail = tier === 'rail';
    const isHeavy = tier === 'ironcrest';

    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.92), darkSteelMat);
    breech.position.set(0, 0.01, -0.1);
    breech.castShadow = true;
    breech.receiveShadow = true;
    slideDraft.add(breech);

    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.055, 0.72), gunmetalMat);
    topPlate.position.set(0, 0.145, -0.06);
    slideDraft.add(topPlate);

    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8), brassMat);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(side * 0.14, 0.04, 0.08);
    bolt.userData.baseZ = 0.08;

    // Twin hydraulic recuperator cylinders flanking each cannon barrel
    for (const rSide of [-1, 1]) {
      const recup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.62, 10),
        isRail ? gunmetalMat : brassMat,
      );
      recup.rotation.x = Math.PI / 2;
      recup.position.set(rSide * 0.082, -0.08, -0.68);
      recup.castShadow = true;
      slideDraft.add(recup);
    }

    addSpadeGrips(slideDraft, mats, 0.44, 0.155);

    // Side-mounted precision scope
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.34, 12), darkSteelMat);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(side * 0.1, 0.195, -0.02);
    slideDraft.add(scopeTube);
    const scopeLens = new THREE.Mesh(new THREE.CircleGeometry(0.024, 12), opticLensMat);
    scopeLens.position.set(side * 0.1, 0.195, -0.192);
    scopeLens.rotation.y = Math.PI;
    slideDraft.add(scopeLens);

    if (isRail) {
      const railHousing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.72), sMat);
      railHousing.position.set(0, 0.02, -0.84);
      railHousing.castShadow = true;
      slideDraft.add(railHousing);

      for (const railY of [-0.038, 0.078]) {
        const railBar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.032, 1.32), bMat);
        railBar.position.set(0, railY, -1.66);
        railBar.castShadow = true;
        slideDraft.add(railBar);
      }

      for (let cIdx = 0; cIdx < 5; cIdx++) {
        const coil = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.045), railGlowMat);
        coil.position.set(0, 0.02, -1.16 - cIdx * 0.22);
        slideDraft.add(coil);
      }

      const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.24), mMat);
      muzzle.position.set(0, 0.02, -2.28);
      muzzle.castShadow = true;
      slideDraft.add(muzzle);
    } else {
      const sleeveLen = isHeavy ? 0.82 : 0.74;
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.095, sleeveLen, 14), sMat);
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(0, 0.02, -0.54 - sleeveLen * 0.5);
      sleeve.castShadow = true;
      slideDraft.add(sleeve);

      const barrelLen = isHeavy ? 1.18 : 1.04;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.06, barrelLen, 14), bMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.02, -0.54 - sleeveLen - barrelLen * 0.45);
      barrel.castShadow = true;
      slideDraft.add(barrel);

      // Two-chamber slotted tank muzzle brake
      const brakeZ = isHeavy ? -2.38 : -2.22;
      const brake = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.28), mMat);
      brake.position.set(0, 0.02, brakeZ);
      brake.castShadow = true;
      slideDraft.add(brake);

      for (const sz of [brakeZ - 0.05, brakeZ + 0.05]) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.06, 0.05), darkSteelMat);
        slot.position.set(0, 0.02, sz);
        slideDraft.add(slot);
      }
    }

    return { bolt };
  }

  weaponRigs.autocannon = createTwinRig('autocannon', {
    barrelY: 0.02,
    muzzleZ: -2.38,
    largeCan: true,
    buildSide: (ctx) => buildAutocannonSide({ ...ctx, tier: 'base' }),
  });

  weaponRigs.ironcrest_cannon = createTwinRig('ironcrest_cannon', {
    barrelY: 0.02,
    muzzleZ: -2.54,
    largeCan: true,
    buildSide: (ctx) => buildAutocannonSide({ ...ctx, tier: 'ironcrest' }),
  });

  weaponRigs.solstice_railgun = createTwinRig('solstice_railgun', {
    barrelY: 0.02,
    muzzleZ: -2.42,
    largeCan: true,
    buildSide: (ctx) => buildAutocannonSide({ ...ctx, tier: 'rail' }),
  });

  // Muzzle anchors positioned dynamically to match whichever twin weapon rig is active!
  const muzzleAnchors = [new THREE.Object3D(), new THREE.Object3D()];
  muzzleAnchors[0].name = 'TurretMuzzleLeft';
  muzzleAnchors[1].name = 'TurretMuzzleRight';
  muzzleAnchors[0].rotation.y = -tCfg.toeInYaw;
  muzzleAnchors[1].rotation.y = tCfg.toeInYaw;
  recoilGroup.add(muzzleAnchors[0], muzzleAnchors[1]);

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.name = 'TurretMuzzleAnchor';
  recoilGroup.add(muzzleAnchor);

  // Brass shell ejection anchors at left/right receiver ports (consumed by combat.js -> projectiles)
  const ejectionAnchors = [new THREE.Object3D(), new THREE.Object3D()];
  ejectionAnchors[0].name = 'TurretEjectLeft';
  ejectionAnchors[1].name = 'TurretEjectRight';
  recoilGroup.add(ejectionAnchors[0], ejectionAnchors[1]);

  // Optional user drop-in override GLB mount (used ONLY if user populates MODEL_OVERRIDES)
  const overrideMount = new THREE.Group();
  overrideMount.name = 'OverrideWeaponMount';
  overrideMount.visible = false;
  recoilGroup.add(overrideMount);

  const mountedOverrides = new Map();
  let activeVisualWeaponId = 'light_mg';

  function resolveRigKey(weaponId) {
    if (weaponRigs[weaponId]) return weaponId;
    return 'twin_mg';
  }

  function setWeaponVisual(weaponId, modelLib) {
    activeVisualWeaponId = weaponId;
    const rigKey = resolveRigKey(weaponId);

    const hasOverride = Boolean(
      MODEL_OVERRIDES &&
        MODEL_OVERRIDES[weaponId] &&
        modelLib &&
        modelLib.isPackReady &&
        modelLib.isPackReady(weaponId),
    );
    let showOverride = false;
    if (hasOverride) {
      if (!mountedOverrides.has(weaponId)) {
        const inst = modelLib.instantiatePackModel(weaponId, { cloneMaterials: true });
        if (inst) {
          inst.root.visible = false;
          overrideMount.add(inst.root);
          mountedOverrides.set(weaponId, inst.root);
        }
      }
      for (const [id, mesh] of mountedOverrides.entries()) mesh.visible = id === weaponId;
      showOverride = mountedOverrides.has(weaponId);
    } else {
      for (const mesh of mountedOverrides.values()) mesh.visible = false;
    }

    overrideMount.visible = showOverride;
    for (const [key, rig] of Object.entries(weaponRigs)) {
      rig.group.visible = !showOverride && key === rigKey;
    }

    const activeRig = weaponRigs[rigKey];
    muzzleAnchors[0].position.copy(activeRig.muzzles[0]);
    muzzleAnchors[1].position.copy(activeRig.muzzles[1]);
    muzzleAnchor.position.copy(activeRig.muzzles[0]).lerp(activeRig.muzzles[1], 0.5);
    ejectionAnchors[0].position.copy(activeRig.ejects[0]);
    ejectionAnchors[1].position.copy(activeRig.ejects[1]);
  }

  function getActiveRig() {
    return weaponRigs[resolveRigKey(activeVisualWeaponId)];
  }

  function applyPBR(textureLib) {
    if (!textureLib) return;
    const metalSet = textureLib.getSet('metal');
    if (!metalSet) return;
    const matsToBind = [
      darkSteelMat,
      gunmetalMat,
      barrelMatLeft,
      barrelMatRight,
      shroudMatLeft,
      shroudMatRight,
      muzzleMatLeft,
      muzzleMatRight,
      shieldMat,
    ];
    for (const mat of matsToBind) {
      mat.roughnessMap = metalSet.roughnessMap;
      mat.normalMap = metalSet.normalMap;
      if (metalSet.normalMap && mat.normalScale) {
        mat.normalScale.set(0.14, 0.14);
      }
      mat.envMapIntensity = mat === shieldMat ? 0.38 : 0.72;
      mat.needsUpdate = true;
    }
  }

  setWeaponVisual('light_mg', null);

  return {
    root,
    yawPivot,
    pitchPivot,
    animPivot,
    recoilGroup,
    muzzleAnchor,
    muzzleAnchors,
    ejectionAnchors,
    gunUnits,
    usesBespokeTwinRigs: true,
    setWeaponVisual,
    getActiveVisualWeaponId: () => activeVisualWeaponId,
    getActiveRotaryClusters: () => getActiveRig().rotaryClusters || [],
    getActiveRotaryCluster: () => {
      const clusters = getActiveRig().rotaryClusters;
      return clusters && clusters.length > 0 ? clusters[0] : null;
    },
    getActiveBoltHandles: () => getActiveRig().bolts,
    getActiveBeltRounds: () => getActiveRig().beltRounds,
    getActiveGunUnits: () => getActiveRig().units,
    applyPBR,
    heatedMaterials,
    heatedParts,
    skinTargets: {
      darkSteel: [darkSteelMat, barrelMatLeft, barrelMatRight],
      gunmetal: [gunmetalMat, shroudMatLeft, shroudMatRight, muzzleMatLeft, muzzleMatRight],
      oliveDrab: [oliveMat],
      shield: [shieldMat],
    },
  };
}
