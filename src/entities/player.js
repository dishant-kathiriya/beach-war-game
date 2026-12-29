import * as THREE from 'three';
import { SCENE_CONFIG } from '../data/scene.js';
import { TWIN_TURRET_CONFIG } from '../data/models.js';

export function createPlayerTurret() {
  const cfg = SCENE_CONFIG.turret;
  const c = cfg.colors;
  const tCfg = TWIN_TURRET_CONFIG;

  const root = new THREE.Group();
  root.name = 'PlayerTurretRoot';
  root.position.set(...cfg.basePosition);

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: c.darkSteel,
    roughness: 0.44,
    metalness: 0.72,
  });

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: c.gunmetal,
    roughness: 0.34,
    metalness: 0.78,
  });

  const oliveMat = new THREE.MeshStandardMaterial({
    color: c.oliveDrab,
    roughness: 0.74,
    metalness: 0.12,
  });

  const shieldMat = new THREE.MeshStandardMaterial({
    color: c.shield,
    roughness: 0.72,
    metalness: 0.2,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: c.brass,
    roughness: 0.3,
    metalness: 0.86,
  });

  const gripMat = new THREE.MeshStandardMaterial({
    color: c.grip,
    roughness: 0.78,
    metalness: 0.08,
  });

  const sightGlassMat = new THREE.MeshBasicMaterial({
    color: 0xffe49e,
    transparent: true,
    opacity: 0.85,
  });

  // Heavy fixed pedestal + reinforced tripod anchored to the bunker deck
  const tripodGroup = new THREE.Group();
  tripodGroup.name = 'TurretTripod';

  const hubY = cfg.pivotHeight - 0.2;
  const legSpecs = [
    { foot: [0, 0, -0.92] },
    { foot: [-0.82, 0, 0.62] },
    { foot: [0.82, 0, 0.62] },
  ];

  const legHub = new THREE.Vector3(0, hubY, 0);
  const upVec = new THREE.Vector3(0, 1, 0);

  for (const spec of legSpecs) {
    const foot = new THREE.Vector3(...spec.foot);
    const dir = new THREE.Vector3().subVectors(legHub, foot);
    const length = dir.length();

    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.06, length, 8),
      oliveMat,
    );
    leg.position.copy(foot).addScaledVector(dir, 0.5);
    leg.quaternion.setFromUnitVectors(upVec, dir.clone().normalize());
    leg.castShadow = true;
    leg.receiveShadow = true;
    tripodGroup.add(leg);

    const footPad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.05, 8),
      darkSteelMat,
    );
    footPad.position.set(foot.x, 0.025, foot.z);
    footPad.receiveShadow = true;
    tripodGroup.add(footPad);
  }

  const baseRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.16, 14),
    darkSteelMat,
  );
  baseRing.position.set(0, hubY, 0);
  baseRing.castShadow = true;
  tripodGroup.add(baseRing);

  const pintle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.1, 0.26, 12),
    gunmetalMat,
  );
  pintle.position.set(0, hubY + 0.16, 0);
  pintle.castShadow = true;
  tripodGroup.add(pintle);

  // Horizontal tripod spreader cross-braces + low sandbag collar ring for solid deck grounding
  const braceGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6);
  for (let i = 0; i < legSpecs.length; i++) {
    const a = new THREE.Vector3(...legSpecs[i].foot).multiplyScalar(0.55);
    const b = new THREE.Vector3(...legSpecs[(i + 1) % legSpecs.length].foot).multiplyScalar(0.55);
    const dir = new THREE.Vector3().subVectors(b, a);
    const brace = new THREE.Mesh(braceGeo, darkSteelMat);
    brace.scale.y = dir.length() / 0.72;
    brace.position.copy(a).addScaledVector(dir, 0.5);
    brace.position.y = hubY * 0.42;
    brace.quaternion.setFromUnitVectors(upVec, dir.clone().normalize());
    tripodGroup.add(brace);
  }

  root.add(tripodGroup);

  // Nested pivots for free-cursor aiming (unchanged hierarchy!)
  const yawPivot = new THREE.Group();
  yawPivot.name = 'TurretYawPivot';
  yawPivot.position.set(0, cfg.pivotHeight, 0);
  root.add(yawPivot);

  const pitchPivot = new THREE.Group();
  pitchPivot.name = 'TurretPitchPivot';
  yawPivot.add(pitchPivot);

  // Shared recoil group kept for compatibility (subtle cradle kick)
  const recoilGroup = new THREE.Group();
  recoilGroup.name = 'TurretRecoilGroup';
  pitchPivot.add(recoilGroup);

  // Heavy twin AA yoke cradle connecting left & right .50 cal guns
  const yokeBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.34), darkSteelMat);
  yokeBase.position.set(0, -0.06, -0.08);
  yokeBase.castShadow = true;
  yokeBase.receiveShadow = true;
  recoilGroup.add(yokeBase);

  const yokeRearBridge = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.055, 0.07), gunmetalMat);
  yokeRearBridge.position.set(0, 0.095, 0.38);
  yokeRearBridge.castShadow = true;
  recoilGroup.add(yokeRearBridge);

  // Rear twin spade grips + brass butterfly trigger paddle
  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.033, 0.26, 8),
      gripMat,
    );
    grip.position.set(side * 0.28, 0.085, 0.54);
    grip.castShadow = true;
    recoilGroup.add(grip);

    const gripArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.16), gunmetalMat);
    gripArm.position.set(side * 0.28, 0.09, 0.45);
    gripArm.castShadow = true;
    recoilGroup.add(gripArm);
  }

  const triggerBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.035), brassMat);
  triggerBar.position.set(0, 0.095, 0.43);
  recoilGroup.add(triggerBar);

  // Center AA reflex ring sight (keeps clear center sightline!)
  const sightStem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.19, 0.04), darkSteelMat);
  sightStem.position.set(0, 0.09, 0.24);
  recoilGroup.add(sightStem);

  const sightRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.085, 0.008, 8, 24),
    gunmetalMat,
  );
  sightRing.position.set(0, 0.26, 0.24);
  recoilGroup.add(sightRing);

  const sightDot = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), sightGlassMat);
  sightDot.position.set(0, 0.26, 0.24);
  recoilGroup.add(sightDot);

  // Tactical top picatinny rail & compact optic housing offset cleanly off center sightline
  const opticRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.34), darkSteelMat);
  opticRail.position.set(0, 0.135, 0.12);
  recoilGroup.add(opticRail);
  const opticTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.18, 10), darkSteelMat);
  opticTube.rotation.x = Math.PI / 2;
  opticTube.position.set(0.095, 0.22, 0.12);
  recoilGroup.add(opticTube);

  // Split angled heavy armor gun shields flanking the barrels
  for (const side of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.05), shieldMat);
    plate.position.set(side * 0.42, 0.08, -0.58);
    plate.rotation.y = side * -0.22;
    plate.rotation.x = -0.14;
    plate.castShadow = true;
    plate.receiveShadow = true;
    recoilGroup.add(plate);

    // Side shield cheek brace
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.24), darkSteelMat);
    cheek.position.set(side * 0.58, 0.08, -0.45);
    cheek.castShadow = true;
    recoilGroup.add(cheek);

    // Riveted steel corner bolts along front armor shields
    for (const rx of [-0.14, 0.14]) {
      for (const ry of [-0.16, 0.16]) {
        const rivet = new THREE.Mesh(
          new THREE.CylinderGeometry(0.014, 0.014, 0.03, 6),
          brassMat,
        );
        rivet.rotation.x = Math.PI / 2;
        rivet.position.set(side * 0.42 + rx, 0.08 + ry, -0.548);
        recoilGroup.add(rivet);
      }
    }
  }

  // Build two large parallel heavy .50 cal machine guns with independent recoil groups
  const barrelMatLeft = darkSteelMat.clone();
  const barrelMatRight = darkSteelMat.clone();
  const shroudMatLeft = gunmetalMat.clone();
  const shroudMatRight = gunmetalMat.clone();
  const muzzleMatLeft = gunmetalMat.clone();
  const muzzleMatRight = gunmetalMat.clone();

  const gunUnits = [];
  const heatedParts = [];
  const scaleBarrels = [];
  const scaleShrouds = [];
  const scaleMuzzles = [];
  const muzzleAnchors = [];

  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const xPos = side * tCfg.barrelSpacingX;
    const bMat = i === 0 ? barrelMatLeft : barrelMatRight;
    const sMat = i === 0 ? shroudMatLeft : shroudMatRight;
    const mMat = i === 0 ? muzzleMatLeft : muzzleMatRight;

    const unit = new THREE.Group();
    unit.name = i === 0 ? 'TwinGunLeft' : 'TwinGunRight';
    unit.position.set(xPos, tCfg.mountY, 0);
    recoilGroup.add(unit);

    // Heavy rectangular receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.23, 0.98), darkSteelMat);
    receiver.position.set(0, 0, -0.12);
    receiver.castShadow = true;
    receiver.receiveShadow = true;
    unit.add(receiver);

    // Beveled top feed cover catching golden sunset rim light
    const topCover = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.78), gunmetalMat);
    topCover.position.set(0, 0.14, -0.06);
    topCover.castShadow = true;
    unit.add(topCover);

    // Charging bolt handle on outer edge
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 8), brassMat);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(side * 0.13, 0.04, 0.06);
    unit.add(bolt);

    // Side-mounted steel ammo can + linked brass bullet belt feeding outward
    const ammoCan = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.27, 0.4), oliveMat);
    ammoCan.position.set(side * 0.27, -0.04, -0.18);
    ammoCan.castShadow = true;
    ammoCan.receiveShadow = true;
    unit.add(ammoCan);

    // Linked brass rounds arcing into the feed tray + armored feed chute guide
    const feedChute = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.16), darkSteelMat);
    feedChute.position.set(side * 0.16, 0.06, -0.16);
    feedChute.rotation.z = side * -0.28;
    unit.add(feedChute);
    for (let r = 0; r < 4; r++) {
      const round = new THREE.Mesh(
        new THREE.CylinderGeometry(0.013, 0.013, 0.11, 6),
        brassMat,
      );
      round.rotation.x = Math.PI / 2;
      round.position.set(side * (0.11 + r * 0.036), 0.105 - r * 0.012, -0.16);
      unit.add(round);
    }

    // Ribbed heavy cooling jacket
    const shroud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.078, 0.086, 0.68, 12),
      sMat,
    );
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.02, -0.88);
    shroud.castShadow = true;
    unit.add(shroud);

    // Cooling rings along jacket for crisp AAA silhouette
    for (let r = 0; r < 4; r++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.086, 0.01, 6, 14),
        darkSteelMat,
      );
      ring.position.set(0, 0.02, -0.66 - r * 0.14);
      unit.add(ring);
    }

    // Long heavy .50 cal barrel
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.05, 0.98 * tCfg.gunLengthScale, 12),
      bMat,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -1.46);
    barrel.castShadow = true;
    unit.add(barrel);

    // Flared slotted flash hider / muzzle brake + collar ring
    const muzzleCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.05, 10),
      darkSteelMat,
    );
    muzzleCollar.rotation.x = Math.PI / 2;
    muzzleCollar.position.set(0, 0.02, -1.87);
    unit.add(muzzleCollar);

    const muzzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.048, 0.19, 10),
      mMat,
    );
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.02, -1.96);
    muzzle.castShadow = true;
    unit.add(muzzle);

    const anchor = new THREE.Object3D();
    anchor.name = i === 0 ? 'TurretMuzzleLeft' : 'TurretMuzzleRight';
    anchor.position.set(0, 0.02, tCfg.muzzleZ);
    unit.add(anchor);

    gunUnits.push(unit);
    muzzleAnchors.push(anchor);
    heatedParts.push(barrel, shroud, muzzle);
    scaleBarrels.push(barrel);
    scaleShrouds.push(shroud);
    scaleMuzzles.push(muzzle);
  }

  // Legacy center anchor kept at average tip position
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.name = 'TurretMuzzleAnchor';
  muzzleAnchor.position.set(0, tCfg.mountY + 0.02, tCfg.muzzleZ);
  recoilGroup.add(muzzleAnchor);

  // Dedicated container for optional pack GLB weapon overlays (LMG / Heavy MG / Minigun / Autocannon)
  const packWeaponMount = new THREE.Group();
  packWeaponMount.name = 'PackWeaponMount';
  packWeaponMount.visible = false;
  recoilGroup.add(packWeaponMount);

  const mountedPackWeapons = new Map();
  let activeVisualWeaponId = 'twin_mg';

  function setWeaponVisual(weaponId, modelLib) {
    activeVisualWeaponId = weaponId;
    const isTwin = weaponId === 'twin_mg' || !modelLib;
    const packKey = `weapon_${weaponId}`;

    // Always keep our upgraded procedural twin .50 cal turret for Twin MG (or fallback!)
    let showPack = false;
    if (!isTwin && modelLib && modelLib.isPackReady && modelLib.isPackReady(packKey)) {
      if (!mountedPackWeapons.has(weaponId)) {
        const inst = modelLib.instantiatePackModel(packKey, { cloneMaterials: true });
        if (inst) {
          inst.root.visible = false;
          packWeaponMount.add(inst.root);
          mountedPackWeapons.set(weaponId, inst.root);
        }
      }
      for (const [id, mesh] of mountedPackWeapons.entries()) {
        mesh.visible = id === weaponId;
      }
      showPack = mountedPackWeapons.has(weaponId);
    } else {
      for (const mesh of mountedPackWeapons.values()) mesh.visible = false;
    }

    packWeaponMount.visible = showPack;
    for (const unit of gunUnits) {
      unit.visible = !showPack;
    }
    sightStem.visible = !showPack;
    sightRing.visible = !showPack;
    sightDot.visible = !showPack;
    opticRail.visible = !showPack;
    opticTube.visible = !showPack;
  }

  function applyPBR(textureLib) {
    if (!textureLib) return;
    const metalSet = textureLib.getSet('metal');
    if (!metalSet) return;
    const mats = [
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
    for (const mat of mats) {
      mat.roughnessMap = metalSet.roughnessMap;
      mat.normalMap = metalSet.normalMap;
      if (metalSet.normalMap && mat.normalScale) {
        mat.normalScale.set(0.1, 0.1);
      }
      mat.envMapIntensity = mat === shieldMat ? 0.32 : 0.55;
      mat.needsUpdate = true;
    }
  }

  return {
    root,
    yawPivot,
    pitchPivot,
    recoilGroup,
    muzzleAnchor,
    muzzleAnchors,
    gunUnits,
    setWeaponVisual,
    getActiveVisualWeaponId: () => activeVisualWeaponId,
    applyPBR,
    heatedParts,
    skinTargets: {
      darkSteel: [darkSteelMat, barrelMatLeft, barrelMatRight],
      gunmetal: [gunmetalMat, shroudMatLeft, shroudMatRight, muzzleMatLeft, muzzleMatRight],
      oliveDrab: [oliveMat],
      shield: [shieldMat],
    },
    scaleTargets: {
      barrels: scaleBarrels,
      shrouds: scaleShrouds,
      muzzles: scaleMuzzles,
      barrel: scaleBarrels[0],
      shroud: scaleShrouds[0],
      muzzle: scaleMuzzles[0],
    },
  };
}
