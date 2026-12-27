import * as THREE from 'three';
import { SCENE_CONFIG } from '../data/scene.js';

export function createPlayerTurret() {
  const cfg = SCENE_CONFIG.turret;
  const c = cfg.colors;

  const root = new THREE.Group();
  root.name = 'PlayerTurretRoot';
  root.position.set(...cfg.basePosition);

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: c.darkSteel,
    roughness: 0.48,
    metalness: 0.65,
  });

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: c.gunmetal,
    roughness: 0.38,
    metalness: 0.72,
  });

  const oliveMat = new THREE.MeshStandardMaterial({
    color: c.oliveDrab,
    roughness: 0.68,
    metalness: 0.28,
  });

  const shieldMat = new THREE.MeshStandardMaterial({
    color: c.shield,
    roughness: 0.62,
    metalness: 0.42,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: c.brass,
    roughness: 0.35,
    metalness: 0.8,
  });

  const gripMat = new THREE.MeshStandardMaterial({
    color: c.grip,
    roughness: 0.78,
    metalness: 0.08,
  });

  // Fixed tripod base anchored to the bunker deck
  const tripodGroup = new THREE.Group();
  tripodGroup.name = 'TurretTripod';

  const hubY = cfg.pivotHeight - 0.18;
  const legSpecs = [
    { foot: [0, 0, -0.82] },
    { foot: [-0.72, 0, 0.56] },
    { foot: [0.72, 0, 0.56] },
  ];

  const legHub = new THREE.Vector3(0, hubY, 0);
  const upVec = new THREE.Vector3(0, 1, 0);

  for (const spec of legSpecs) {
    const foot = new THREE.Vector3(...spec.foot);
    const dir = new THREE.Vector3().subVectors(legHub, foot);
    const length = dir.length();

    const legGeo = new THREE.CylinderGeometry(0.036, 0.044, length, 8);
    const leg = new THREE.Mesh(legGeo, oliveMat);
    leg.position.copy(foot).addScaledVector(dir, 0.5);
    leg.quaternion.setFromUnitVectors(upVec, dir.clone().normalize());
    leg.castShadow = true;
    leg.receiveShadow = true;
    tripodGroup.add(leg);

    const footPad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.085, 0.04, 8),
      darkSteelMat,
    );
    footPad.position.set(foot.x, 0.02, foot.z);
    footPad.receiveShadow = true;
    tripodGroup.add(footPad);
  }

  const hubRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.16, 0.12, 12),
    darkSteelMat,
  );
  hubRing.position.set(0, hubY, 0);
  hubRing.castShadow = true;
  tripodGroup.add(hubRing);

  const pintle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.065, 0.22, 10),
    gunmetalMat,
  );
  pintle.position.set(0, hubY + 0.14, 0);
  pintle.castShadow = true;
  tripodGroup.add(pintle);

  root.add(tripodGroup);

  // Nested pivots prepared for Step 2 free-cursor aiming
  const yawPivot = new THREE.Group();
  yawPivot.name = 'TurretYawPivot';
  yawPivot.position.set(0, cfg.pivotHeight, 0);
  root.add(yawPivot);

  const pitchPivot = new THREE.Group();
  pitchPivot.name = 'TurretPitchPivot';
  yawPivot.add(pitchPivot);

  // Recoil group moves along local +Z on each shot without affecting aiming pivots
  const recoilGroup = new THREE.Group();
  recoilGroup.name = 'TurretRecoilGroup';
  pitchPivot.add(recoilGroup);

  const barrelMat = darkSteelMat.clone();
  const shroudMat = gunmetalMat.clone();
  const muzzleMat = gunmetalMat.clone();

  // Main receiver housing
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.92), darkSteelMat);
  receiver.position.set(0, 0.08, -0.1);
  receiver.castShadow = true;
  receiver.receiveShadow = true;
  recoilGroup.add(receiver);

  // Top feed cover (brighter gunmetal so top bevel reads clearly from behind)
  const topCover = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.72), gunmetalMat);
  topCover.position.set(0, 0.215, -0.05);
  topCover.castShadow = true;
  topCover.receiveShadow = true;
  recoilGroup.add(topCover);

  // Rear backplate facing the camera
  const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.06), gunmetalMat);
  backplate.position.set(0, 0.085, 0.37);
  backplate.castShadow = true;
  backplate.receiveShadow = true;
  recoilGroup.add(backplate);

  // Twin spade grips + horizontal crossbar + trigger paddle
  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.028, 0.22, 8),
      gripMat,
    );
    grip.position.set(side * 0.145, 0.075, 0.49);
    grip.castShadow = true;
    recoilGroup.add(grip);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.14), gunmetalMat);
    arm.position.set(side * 0.145, 0.075, 0.42);
    arm.castShadow = true;
    recoilGroup.add(arm);
  }

  const triggerBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.03), brassMat);
  triggerBar.position.set(0, 0.07, 0.42);
  recoilGroup.add(triggerBar);

  // Rear iron sight ring posts
  const rearSightBase = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.08), darkSteelMat);
  rearSightBase.position.set(0, 0.26, 0.22);
  recoilGroup.add(rearSightBase);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08, 0.03), gunmetalMat);
    ear.position.set(side * 0.04, 0.3, 0.22);
    recoilGroup.add(ear);
  }

  // Barrel shroud and heavy barrel extending forward toward -Z
  const shroud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.074, 0.62, 12),
    shroudMat,
  );
  shroud.rotation.x = Math.PI / 2;
  shroud.position.set(0, 0.095, -0.84);
  shroud.castShadow = true;
  recoilGroup.add(shroud);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.042, 0.92, 12),
    barrelMat,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.095, -1.42);
  barrel.castShadow = true;
  recoilGroup.add(barrel);

  const muzzle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.04, 0.14, 10),
    muzzleMat,
  );
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.095, -1.88);
  muzzle.castShadow = true;
  recoilGroup.add(muzzle);

  // Muzzle tip anchor for tracers and muzzle flash
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.name = 'TurretMuzzleAnchor';
  muzzleAnchor.position.set(0, 0.095, -1.97);
  recoilGroup.add(muzzleAnchor);

  // Front sight post
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.09, 0.03), gunmetalMat);
  frontSight.position.set(0, 0.155, -1.78);
  recoilGroup.add(frontSight);

  // Side-mounted olive ammo box + brass ammo belt strip
  const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.36), oliveMat);
  ammoBox.position.set(-0.29, 0.03, -0.14);
  ammoBox.castShadow = true;
  ammoBox.receiveShadow = true;
  recoilGroup.add(ammoBox);

  const ammoBelt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.14), brassMat);
  ammoBelt.position.set(-0.19, 0.155, -0.14);
  ammoBelt.rotation.z = 0.28;
  recoilGroup.add(ammoBelt);

  // Split angled armor shield keeping center sightline clear
  for (const side of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.04), shieldMat);
    plate.position.set(side * 0.28, 0.05, -0.56);
    plate.rotation.y = side * -0.18;
    plate.rotation.x = -0.14;
    plate.castShadow = true;
    plate.receiveShadow = true;
    recoilGroup.add(plate);
  }

  function applyPBR(textureLib) {
    if (!textureLib) return;
    const metalSet = textureLib.getSet('metal');
    if (!metalSet) return;
    const mats = [darkSteelMat, gunmetalMat, barrelMat, shroudMat, muzzleMat, shieldMat];
    for (const mat of mats) {
      mat.roughnessMap = metalSet.roughnessMap;
      mat.normalMap = metalSet.normalMap;
      if (metalSet.normalMap && mat.normalScale) {
        mat.normalScale.set(0.35, 0.35);
      }
      mat.needsUpdate = true;
    }
  }

  return {
    root,
    yawPivot,
    pitchPivot,
    recoilGroup,
    muzzleAnchor,
    applyPBR,
    heatedParts: [barrel, shroud, muzzle],
    skinTargets: {
      darkSteel: [darkSteelMat, barrelMat],
      gunmetal: [gunmetalMat, shroudMat, muzzleMat],
      oliveDrab: [oliveMat],
      shield: [shieldMat],
    },
    scaleTargets: {
      barrel,
      shroud,
      muzzle,
    },
  };
}
