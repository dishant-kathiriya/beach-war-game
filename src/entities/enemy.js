import * as THREE from 'three';
import { SCENE_CONFIG } from '../data/scene.js';
import { AIM_CONFIG } from '../data/weapons.js';
import {
  BASE_CONFIG,
  COMBAT_MULTIPLIERS,
  ENEMIES,
  ENEMY_HIT_FX,
  STEP3_SPAWN_CONFIG,
} from '../data/enemies.js';

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

function createHealthBar(width, height, offsetY) {
  const group = new THREE.Group();
  group.position.set(0, offsetY, 0);
  group.visible = false;

  const bgGeo = new THREE.PlaneGeometry(width + 0.08, height + 0.06);
  const bgMat = new THREE.MeshBasicMaterial({
    color: 0x16191f,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthTest: true,
  });
  const bg = new THREE.Mesh(bgGeo, bgMat);
  group.add(bg);

  const fillGeo = new THREE.PlaneGeometry(width, height);
  fillGeo.translate(width / 2, 0, 0);
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0x76d668,
    side: THREE.DoubleSide,
    depthTest: true,
  });
  const fill = new THREE.Mesh(fillGeo, fillMat);
  fill.position.set(-width / 2, 0, 0.01);
  group.add(fill);

  function setRatio(ratio) {
    const clamped = THREE.MathUtils.clamp(ratio, 0, 1);
    group.visible = clamped < 1 && clamped > 0;
    fill.scale.x = Math.max(0.001, clamped);
    if (clamped > 0.55) {
      fillMat.color.setHex(0x76d668);
    } else if (clamped > 0.25) {
      fillMat.color.setHex(0xf4b942);
    } else {
      fillMat.color.setHex(0xff5242);
    }
  }

  return { group, setRatio, bgGeo, bgMat, fillGeo, fillMat };
}

function clampXToTurretArc(x, z, safetyFactor, maxCap) {
  const pivotZ = SCENE_CONFIG.turret.basePosition[2];
  const distZ = Math.max(4, Math.abs(z - pivotZ));
  const safeYaw = AIM_CONFIG.maxYaw * safetyFactor;
  const maxArcX = Math.tan(safeYaw) * distZ;
  const limit = maxCap !== undefined ? Math.min(maxArcX, maxCap) : maxArcX;
  return THREE.MathUtils.clamp(x, -limit, limit);
}

function makeHitbox(cfg, enemyId, enemyType) {
  const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitbox = new THREE.Mesh(new THREE.BoxGeometry(...cfg.hitboxSize), hitboxMat);
  hitbox.position.y = cfg.hitboxCenterY;
  hitbox.userData.enemyId = enemyId;
  hitbox.userData.enemyType = enemyType;
  return hitbox;
}

function disableFrustumCulling(root) {
  if (!root || !root.traverse) return;
  root.traverse((obj) => {
    if (obj.isMesh) obj.frustumCulled = false;
  });
}

function createSoldierModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `RifleSoldier_${enemyId}`;
  const visual = new THREE.Group();
  root.add(visual);
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.85, metalness = 0.08) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };

  const uniformMat = makeMat(c.uniform);
  const helmetMat = makeMat(c.helmet, 0.72, 0.22);
  const skinMat = makeMat(c.skin, 0.78, 0.02);
  const bootsMat = makeMat(c.boots, 0.9, 0.05);
  const rifleMat = makeMat(c.rifle, 0.48, 0.62);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.14, 0.78, 0);
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 0.18), uniformMat);
  leftLeg.position.y = -0.34;
  leftLeg.castShadow = true;
  leftLegPivot.add(leftLeg);
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.28), bootsMat);
  leftBoot.position.set(0, -0.7, 0.04);
  leftLegPivot.add(leftBoot);
  visual.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.14, 0.78, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 0.18), uniformMat);
  rightLeg.position.y = -0.34;
  rightLeg.castShadow = true;
  rightLegPivot.add(rightLeg);
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.28), bootsMat);
  rightBoot.position.set(0, -0.7, 0.04);
  rightLegPivot.add(rightBoot);
  visual.add(rightLegPivot);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.26), uniformMat);
  torso.position.y = 1.09;
  torso.castShadow = true;
  torso.receiveShadow = true;
  visual.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.31), helmetMat);
  vest.position.set(0, 1.12, 0);
  visual.add(vest);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, 0.17), bootsMat);
  pack.position.set(0, 1.14, -0.2);
  visual.add(pack);

  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.22), helmetMat);
    pad.position.set(side * 0.28, 1.29, 0);
    visual.add(pad);
  }

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.42), uniformMat);
  rightArm.position.set(0.26, 1.2, 0.18);
  visual.add(rightArm);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.46), uniformMat);
  leftArm.position.set(-0.2, 1.18, 0.22);
  leftArm.rotation.y = 0.22;
  visual.add(leftArm);

  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.92), rifleMat);
  rifle.position.set(0.14, 1.18, 0.44);
  rifle.castShadow = true;
  visual.add(rifle);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skinMat);
  head.position.y = 1.54;
  head.castShadow = true;
  visual.add(head);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.36), helmetMat);
  helmet.position.y = 1.68;
  helmet.castShadow = true;
  visual.add(helmet);

  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.1), helmetMat);
  brim.position.set(0, 1.61, 0.2);
  visual.add(brim);

  const hitbox = makeHitbox(cfg, enemyId, 'enemy');
  root.add(hitbox);

  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  disableFrustumCulling(root);
  return { root, visual, hitbox, leftLegPivot, rightLegPivot, healthBar, flashMaterials };
}

function createHeavyGunnerModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `HeavyGunner_${enemyId}`;
  const visual = new THREE.Group();
  root.add(visual);
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.72, metalness = 0.25) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };

  const armourMat = makeMat(c.armour, 0.74, 0.22);
  const plateMat = makeMat(0x2e332c, 0.62, 0.38);
  const helmetMat = makeMat(c.helmet, 0.55, 0.45);
  const visorMat = makeMat(c.visor, 0.25, 0.72);
  const packMat = makeMat(c.pack, 0.85, 0.08);
  const brassMat = makeMat(0xc49c48, 0.32, 0.82);
  const gunMat = makeMat(c.gun, 0.38, 0.75);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.21, 0.82, 0);
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.72, 0.26), armourMat);
  leftLeg.position.y = -0.36;
  leftLeg.castShadow = true;
  leftLegPivot.add(leftLeg);
  const leftKnee = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.3), plateMat);
  leftKnee.position.set(0, -0.32, 0.04);
  leftLegPivot.add(leftKnee);
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.34), plateMat);
  leftBoot.position.set(0, -0.74, 0.04);
  leftLegPivot.add(leftBoot);
  visual.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.21, 0.82, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.72, 0.26), armourMat);
  rightLeg.position.y = -0.36;
  rightLeg.castShadow = true;
  rightLegPivot.add(rightLeg);
  const rightKnee = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.3), plateMat);
  rightKnee.position.set(0, -0.32, 0.04);
  rightLegPivot.add(rightKnee);
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.34), plateMat);
  rightBoot.position.set(0, -0.74, 0.04);
  rightLegPivot.add(rightBoot);
  visual.add(rightLegPivot);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.76, 0.42), armourMat);
  torso.position.y = 1.22;
  torso.castShadow = true;
  torso.receiveShadow = true;
  visual.add(torso);

  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.48), plateMat);
  frontPlate.position.set(0, 1.26, 0.02);
  frontPlate.castShadow = true;
  visual.add(frontPlate);

  const groinFlap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.14), plateMat);
  groinFlap.position.set(0, 0.84, 0.18);
  visual.add(groinFlap);

  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.36), plateMat);
    pauldron.position.set(side * 0.44, 1.48, 0);
    pauldron.rotation.z = side * -0.18;
    pauldron.castShadow = true;
    visual.add(pauldron);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.5), armourMat);
    arm.position.set(side * 0.36, 1.18, 0.24);
    arm.rotation.y = side * -0.18;
    visual.add(arm);
  }

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.66, 0.32), packMat);
  pack.position.set(0, 1.28, -0.35);
  pack.castShadow = true;
  visual.add(pack);

  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.68), brassMat);
  chute.position.set(0.3, 1.14, -0.05);
  chute.rotation.y = 0.22;
  visual.add(chute);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 8), plateMat);
  collar.position.set(0, 1.62, 0);
  visual.add(collar);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.42), helmetMat);
  head.position.y = 1.82;
  head.castShadow = true;
  visual.add(head);

  const helmetTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.46), plateMat);
  helmetTop.position.set(0, 1.98, -0.01);
  visual.add(helmetTop);

  const mandible = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.16), plateMat);
  mandible.position.set(0, 1.69, 0.17);
  visual.add(mandible);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.08), visorMat);
  visor.position.set(0, 1.82, 0.22);
  visual.add(visor);

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.56), gunMat);
  receiver.position.set(0.28, 1.12, 0.42);
  receiver.castShadow = true;
  visual.add(receiver);

  const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.28), packMat);
  ammoBox.position.set(0.42, 1.04, 0.38);
  visual.add(ammoBox);

  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.085, 0.58, 8), plateMat);
  shroud.rotation.x = Math.PI / 2;
  shroud.position.set(0.28, 1.14, 0.88);
  visual.add(shroud);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.42, 8), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0.28, 1.14, 1.24);
  visual.add(barrel);

  const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.12), gunMat);
  muzzleBrake.position.set(0.28, 1.14, 1.44);
  visual.add(muzzleBrake);

  const hitbox = makeHitbox(cfg, enemyId, 'enemy');
  root.add(hitbox);

  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  disableFrustumCulling(root);
  return { root, visual, hitbox, leftLegPivot, rightLegPivot, healthBar, flashMaterials };
}

function createSpeedboatModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `Speedboat_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.65, metalness = 0.25) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };

  const hullMat = makeMat(c.hull, 0.55, 0.35);
  const deckMat = makeMat(c.deck, 0.72, 0.2);
  const cabinMat = makeMat(c.cabin, 0.6, 0.3);
  const stripeMat = makeMat(c.stripe, 0.58, 0.2);
  const windowMat = makeMat(c.window, 0.2, 0.65);
  const motorMat = makeMat(c.motor, 0.45, 0.65);

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.78, 4.4), hullMat);
  hull.position.set(0, 0.36, -0.2);
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.78, 1.9, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.scale.set(1, 1, 0.44);
  bow.position.set(0, 0.38, 2.55);
  bow.castShadow = true;
  root.add(bow);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.16, 4.2), stripeMat);
  stripe.position.set(0, 0.54, -0.2);
  root.add(stripe);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.18, 3.8), deckMat);
  deck.position.set(0, 0.78, -0.2);
  deck.receiveShadow = true;
  root.add(deck);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.85, 1.7), cabinMat);
  cabin.position.set(0, 1.24, -0.45);
  cabin.castShadow = true;
  root.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.42, 0.12), windowMat);
  windshield.position.set(0, 1.36, 0.41);
  windshield.rotation.x = -0.25;
  root.add(windshield);

  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.8, 0.55), motorMat);
  motor.position.set(0, 0.55, -2.55);
  motor.castShadow = true;
  root.add(motor);

  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);

  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return { root, hitbox, healthBar, flashMaterials };
}

function createLandingCraftModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `LandingCraft_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.72, metalness = 0.35) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };

  const hullMat = makeMat(c.hull);
  const innerMat = makeMat(c.interior, 0.85, 0.25);
  const rampMat = makeMat(c.ramp);
  const cabinMat = makeMat(c.cabin);
  const stripeMat = makeMat(c.stripe, 0.6, 0.2);

  const floor = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.65, 8.8), hullMat);
  floor.position.set(0, 0.32, -0.2);
  floor.castShadow = true;
  floor.receiveShadow = true;
  root.add(floor);

  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.45, 8.4), hullMat);
    wall.position.set(side * 2.15, 1.05, -0.2);
    wall.castShadow = true;
    root.add(wall);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.2, 8.2), stripeMat);
    stripe.position.set(side * 2.15, 1.38, -0.2);
    root.add(stripe);
  }

  const cargoBay = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.2, 6.2), innerMat);
  cargoBay.position.set(0, 0.68, 0.4);
  root.add(cargoBay);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.85, 2.2), cabinMat);
  cabin.position.set(0, 1.5, -3.1);
  cabin.castShadow = true;
  root.add(cabin);

  // Pivoted front ramp lowers during drop phase
  const rampPivot = new THREE.Group();
  rampPivot.position.set(0, 0.55, 4.15);
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.55, 0.24), rampMat);
  ramp.position.set(0, 0.72, 0);
  ramp.castShadow = true;
  rampPivot.add(ramp);
  root.add(rampPivot);

  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);

  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return { root, hitbox, rampPivot, healthBar, flashMaterials };
}

function createJeepModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `Jeep_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.72, metalness = 0.28) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };

  const bodyMat = makeMat(c.body);
  const trimMat = makeMat(c.trim, 0.8, 0.2);
  const wheelMat = makeMat(c.wheel, 0.92, 0.08);
  const glassMat = makeMat(c.glass, 0.22, 0.6);
  const gunMat = makeMat(c.gun, 0.45, 0.7);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.78, 3.8), bodyMat);
  chassis.position.set(0, 0.78, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  root.add(chassis);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.36, 1.4), trimMat);
  hood.position.set(0, 1.18, 1.05);
  hood.castShadow = true;
  root.add(hood);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.68, 0.14), glassMat);
  windshield.position.set(0, 1.48, 0.35);
  windshield.rotation.x = -0.18;
  root.add(windshield);

  // Rear mounted machine gun
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.7, 8), gunMat);
  post.position.set(0, 1.48, -0.75);
  root.add(post);

  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.15), gunMat);
  gun.position.set(0, 1.84, -0.4);
  gun.castShadow = true;
  root.add(gun);

  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-1.08, 1.2], [1.08, 1.2], [-1.08, -1.2], [1.08, -1.2]]) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.position.set(wx, 0.42, wz);
    wheel.castShadow = true;
    root.add(wheel);
    wheels.push(wheel);
  }

  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);

  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return { root, hitbox, wheels, healthBar, flashMaterials };
}

function createTankModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `Tank_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.76, metalness = 0.35) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };

  const hullMat = makeMat(c.hull);
  const turretMat = makeMat(c.turret);
  const treadMat = makeMat(c.treads, 0.9, 0.18);
  const barrelMat = makeMat(c.barrel, 0.48, 0.65);
  const accentMat = makeMat(c.accent, 0.62, 0.2);

  for (const side of [-1, 1]) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.92, 5.2), treadMat);
    tread.position.set(side * 1.4, 0.46, 0);
    tread.castShadow = true;
    tread.receiveShadow = true;
    root.add(tread);
  }

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.88, 4.9), hullMat);
  hull.position.set(0, 0.92, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.16, 4.6), accentMat);
  stripe.position.set(0, 1.15, 0);
  root.add(stripe);

  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 1.72, -0.2);
  const turret = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.82, 2.35), turretMat);
  turret.castShadow = true;
  turretPivot.add(turret);

  const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.1, 10), barrelMat);
  cannon.rotation.x = Math.PI / 2;
  cannon.position.set(0, 0.05, 2.35);
  cannon.castShadow = true;
  turretPivot.add(cannon);
  root.add(turretPivot);

  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);

  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return { root, hitbox, turretPivot, healthBar, flashMaterials };
}

function createHelicopterModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `Helicopter_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.55, metalness = 0.35) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };

  const bodyMat = makeMat(c.fuselage);
  const bellyMat = makeMat(c.belly);
  const glassMat = makeMat(c.glass, 0.18, 0.65);
  const rotorMat = makeMat(c.rotor, 0.4, 0.7);
  const stripeMat = makeMat(c.stripe, 0.55, 0.25);

  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.45, 3.6), bodyMat);
  fuselage.castShadow = true;
  root.add(fuselage);

  const belly = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 3.2), bellyMat);
  belly.position.y = -0.7;
  root.add(belly);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.88, 1.1), glassMat);
  canopy.position.set(0, 0.18, 1.65);
  canopy.rotation.x = 0.25;
  root.add(canopy);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.22, 2.8), stripeMat);
  stripe.position.set(0, 0.1, -0.2);
  root.add(stripe);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.48, 3.2), bodyMat);
  tail.position.set(0, 0.25, -3.2);
  tail.castShadow = true;
  root.add(tail);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.8), stripeMat);
  fin.position.set(0, 0.65, -4.65);
  root.add(fin);

  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 3.2), rotorMat);
    skid.position.set(side * 0.95, -1.18, 0.1);
    root.add(skid);
  }

  // Main rotor spinning around Y
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.05, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.5, 8), rotorMat);
  mast.position.y = -0.2;
  mainRotor.add(mast);
  const bladeA = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.08, 0.28), rotorMat);
  const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 6.2), rotorMat);
  mainRotor.add(bladeA, bladeB);
  root.add(mainRotor);

  // Tail rotor spinning around X
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.32, 0.72, -4.7);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.16), rotorMat);
  tailRotor.add(tb);
  root.add(tailRotor);

  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);

  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return { root, hitbox, mainRotor, tailRotor, healthBar, flashMaterials };
}

function createPatrolWarshipModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `PatrolWarship_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.68, metalness = 0.38) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };

  const hullMat = makeMat(c.hull);
  const waterlineMat = makeMat(c.waterline, 0.78, 0.18);
  const deckMat = makeMat(c.deck, 0.76, 0.25);
  const bridgeMat = makeMat(c.bridge, 0.66, 0.32);
  const turretMat = makeMat(c.turret, 0.5, 0.62);
  const accentMat = makeMat(c.accent, 0.58, 0.22);
  const windowMat = makeMat(c.window, 0.18, 0.68);

  // Hull aligned along +Z (bow at +Z, stern at -Z)
  const waterline = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.7, 12.6), waterlineMat);
  waterline.position.set(0, 0.25, -0.3);
  root.add(waterline);

  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.45, 12.2), hullMat);
  hull.position.set(0, 1.15, -0.4);
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(2.7, 3.2, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.scale.set(1, 1, 0.56);
  bow.position.set(0, 1.15, 7.0);
  bow.castShadow = true;
  root.add(bow);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.22, 11.4), deckMat);
  deck.position.set(0, 1.94, -0.4);
  deck.receiveShadow = true;
  root.add(deck);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.2, 11.2), accentMat);
  stripe.position.set(0, 1.62, -0.4);
  root.add(stripe);

  // Bridge superstructure + radar mast
  const bridgeBase = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.7, 3.8), bridgeMat);
  bridgeBase.position.set(0, 2.85, -0.6);
  bridgeBase.castShadow = true;
  root.add(bridgeBase);

  const bridgeTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 2.4), bridgeMat);
  bridgeTop.position.set(0, 4.1, -0.35);
  bridgeTop.castShadow = true;
  root.add(bridgeTop);

  const bridgeWindow = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.34, 0.14), windowMat);
  bridgeWindow.position.set(0, 4.22, 0.86);
  root.add(bridgeWindow);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.8, 8), turretMat);
  mast.position.set(0, 5.4, -0.5);
  root.add(mast);

  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 0.18), accentMat);
  radarBar.position.set(0, 6.0, -0.5);
  root.add(radarBar);

  function buildDeckTurret(zOffset) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 2.38, zOffset);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.72, 1.55), turretMat);
    body.castShadow = true;
    pivot.add(body);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.5, 8), turretMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.08, 1.55);
    barrel.castShadow = true;
    pivot.add(barrel);
    root.add(pivot);
    return pivot;
  }

  const frontTurretPivot = buildDeckTurret(3.3);
  const rearTurretPivot = buildDeckTurret(-4.4);

  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);

  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return {
    root,
    hitbox,
    frontTurretPivot,
    rearTurretPivot,
    radarBar,
    healthBar,
    flashMaterials,
  };
}

function createDogfighterModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `Dogfighter_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.55, metalness = 0.35) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };

  const bodyMat = makeMat(c.body);
  const wingMat = makeMat(c.wings, 0.62, 0.28);
  const tailMat = makeMat(c.tail, 0.52, 0.25);
  const glassMat = makeMat(c.glass, 0.2, 0.65);
  const propMat = makeMat(c.prop, 0.4, 0.72);

  // Local nose faces +Z
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 4.1), bodyMat);
  fuselage.castShadow = true;
  root.add(fuselage);

  const wings = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 1.35), wingMat);
  wings.position.set(0, 0.05, 0.35);
  wings.castShadow = true;
  root.add(wings);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.52, 1.15), glassMat);
  canopy.position.set(0, 0.56, 0.1);
  root.add(canopy);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.95), tailMat);
  tailFin.position.set(0, 0.65, -1.75);
  root.add(tailFin);

  const tailPlane = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.65), tailMat);
  tailPlane.position.set(0, 0.15, -1.85);
  root.add(tailPlane);

  const propPivot = new THREE.Group();
  propPivot.position.set(0, 0, 2.15);
  const bladeA = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.08), propMat);
  const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.9, 0.08), propMat);
  propPivot.add(bladeA, bladeB);
  root.add(propPivot);

  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);

  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return { root, hitbox, propPivot, healthBar, flashMaterials };
}

function createFighterJetModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `FighterJet_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.42, metalness = 0.55) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };

  const bodyMat = makeMat(c.body);
  const wingMat = makeMat(c.wings);
  const accentMat = makeMat(c.accent, 0.5, 0.3);
  const glassMat = makeMat(c.glass, 0.15, 0.72);
  const burnerMat = new THREE.MeshBasicMaterial({
    color: c.afterburner,
    transparent: true,
    opacity: 0.9,
  });

  // Sleek jet facing +Z
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 5.6), bodyMat);
  body.castShadow = true;
  root.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.68, 2.1, 4), bodyMat);
  nose.rotation.x = Math.PI / 2;
  nose.rotation.z = Math.PI / 4;
  nose.position.set(0, 0, 3.85);
  root.add(nose);

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 2.2), wingMat);
  wingL.position.set(-1.95, -0.05, -0.5);
  wingL.rotation.y = 0.42;
  wingL.castShadow = true;
  root.add(wingL);

  const wingR = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 2.2), wingMat);
  wingR.position.set(1.95, -0.05, -0.5);
  wingR.rotation.y = -0.42;
  wingR.castShadow = true;
  root.add(wingR);

  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 0.55), accentMat);
    stripe.position.set(side * 2.25, 0.02, -0.6);
    root.add(stripe);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 1.3), accentMat);
    fin.position.set(side * 0.55, 0.68, -2.35);
    fin.rotation.z = side * -0.25;
    root.add(fin);
  }

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 1.65), glassMat);
  canopy.position.set(0, 0.52, 1.25);
  root.add(canopy);

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2, 8), burnerMat);
  flame.rotation.x = -Math.PI / 2;
  flame.position.set(0, 0, -3.8);
  root.add(flame);

  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);

  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return { root, hitbox, flame, burnerMat, healthBar, flashMaterials };
}

function createArmedWarshipModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `ArmedWarship_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.65, metalness = 0.42) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };
  const hullMat = makeMat(c.hull);
  const waterMat = makeMat(c.waterline, 0.78, 0.2);
  const deckMat = makeMat(c.deck);
  const bridgeMat = makeMat(c.bridge);
  const turretMat = makeMat(c.turret, 0.48, 0.65);
  const accentMat = makeMat(c.accent, 0.55, 0.25);
  const winMat = makeMat(c.window, 0.18, 0.7);

  const wl = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.8, 14.8), waterMat);
  wl.position.set(0, 0.3, -0.3);
  root.add(wl);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.75, 14.4), hullMat);
  hull.position.set(0, 1.3, -0.3);
  hull.castShadow = true;
  root.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.8, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.scale.set(1, 1, 0.55);
  bow.position.set(0, 1.3, 8.2);
  root.add(bow);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 13.6), deckMat);
  deck.position.set(0, 2.25, -0.3);
  root.add(deck);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.72, 0.24, 13.4), accentMat);
  stripe.position.set(0, 1.85, -0.3);
  root.add(stripe);

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.2, 4.4), bridgeMat);
  bridge.position.set(0, 3.4, -0.6);
  bridge.castShadow = true;
  root.add(bridge);
  const win = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.42, 0.14), winMat);
  win.position.set(0, 4.0, 1.65);
  root.add(win);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.2, 8), turretMat);
  mast.position.set(0, 5.4, -0.6);
  root.add(mast);
  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, 0.2), accentMat);
  radarBar.position.set(0, 6.2, -0.6);
  root.add(radarBar);

  function twinTurret(zOff) {
    const p = new THREE.Group();
    p.position.set(0, 2.75, zOff);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 2.0), turretMat);
    p.add(body);
    for (const sx of [-0.36, 0.36]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 3.1, 8), turretMat);
      b.rotation.x = Math.PI / 2;
      b.position.set(sx, 0.08, 1.9);
      p.add(b);
    }
    root.add(p);
    return p;
  }

  const frontTurretPivot = twinTurret(4.1);
  const rearTurretPivot = twinTurret(-5.2);
  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);
  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return { root, hitbox, frontTurretPivot, rearTurretPivot, radarBar, healthBar, flashMaterials };
}

function createSiegeTankModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `SiegeTank_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.72, metalness = 0.38) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };
  const hullMat = makeMat(c.hull);
  const turretMat = makeMat(c.turret);
  const treadMat = makeMat(c.treads, 0.9, 0.18);
  const barrelMat = makeMat(c.barrel, 0.45, 0.7);
  const accentMat = makeMat(c.accent, 0.58, 0.25);

  for (const side of [-1, 1]) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.3, 7.0), treadMat);
    tread.position.set(side * 2.0, 0.65, 0);
    tread.castShadow = true;
    root.add(tread);
  }
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.25, 6.4), hullMat);
  hull.position.set(0, 1.35, 0);
  hull.castShadow = true;
  root.add(hull);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.24, 6.0), accentMat);
  stripe.position.set(0, 1.72, 0);
  root.add(stripe);

  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 2.52, -0.2);
  const tBody = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.2, 3.4), turretMat);
  tBody.castShadow = true;
  turretPivot.add(tBody);
  for (const sx of [-0.55, 0.55]) {
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 4.4, 10), barrelMat);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(sx, 0.1, 3.2);
    cannon.castShadow = true;
    turretPivot.add(cannon);
  }
  root.add(turretPivot);

  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);
  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return { root, hitbox, turretPivot, healthBar, flashMaterials };
}

function createGunshipModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `Gunship_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.5, metalness = 0.42) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };
  const bodyMat = makeMat(c.fuselage);
  const bellyMat = makeMat(c.belly);
  const glassMat = makeMat(c.glass, 0.18, 0.7);
  const rotorMat = makeMat(c.rotor, 0.4, 0.72);
  const stripeMat = makeMat(c.stripe, 0.5, 0.28);
  const podMat = makeMat(c.pod, 0.65, 0.35);

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.0, 6.4), bodyMat);
  body.castShadow = true;
  root.add(body);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 5.4), bellyMat);
  belly.position.y = -1.05;
  root.add(belly);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.15, 1.7), glassMat);
  canopy.position.set(0, 0.28, 3.0);
  canopy.rotation.x = 0.28;
  root.add(canopy);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.3, 5.4), stripeMat);
  stripe.position.set(0, 0.15, -0.3);
  root.add(stripe);

  // Stub weapon wings + rocket pods
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 1.6), bodyMat);
    wing.position.set(side * 2.2, -0.2, 0.3);
    root.add(wing);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.8, 8), podMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(side * 2.9, -0.45, 0.5);
    root.add(pod);
  }

  // Twin rotors
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.38, 1.8);
  const r1a = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.1, 0.34), rotorMat);
  const r1b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 7.2), rotorMat);
  mainRotor.add(r1a, r1b);
  root.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0, 1.68, -2.5);
  const r2a = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.1, 0.32), rotorMat);
  const r2b = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 6.8), rotorMat);
  tailRotor.add(r2a, r2b);
  root.add(tailRotor);

  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);
  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return { root, hitbox, mainRotor, tailRotor, healthBar, flashMaterials };
}

function createBattleshipModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `Battleship_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];
  const makeMat = (color, roughness = 0.65, metalness = 0.44) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  };
  const hullMat = makeMat(c.hull);
  const waterMat = makeMat(c.waterline, 0.78, 0.18);
  const deckMat = makeMat(c.deck);
  const bridgeMat = makeMat(c.bridge);
  const accentMat = makeMat(c.accent, 0.52, 0.3);
  const winMat = makeMat(c.window, 0.18, 0.7);

  const wl = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.1, 24.4), waterMat);
  wl.position.set(0, 0.4, -0.3);
  root.add(wl);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.3, 23.6), hullMat);
  hull.position.set(0, 1.65, -0.3);
  hull.castShadow = true;
  root.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(4.6, 5.2, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.scale.set(1, 1, 0.58);
  bow.position.set(0, 1.65, 13.6);
  root.add(bow);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.3, 22.8), deckMat);
  deck.position.set(0, 2.88, -0.3);
  root.add(deck);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.95, 0.28, 22.0), accentMat);
  stripe.position.set(0, 2.35, -0.3);
  root.add(stripe);

  // Towering multi-tier bridge + twin smokestacks
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.6, 6.2), bridgeMat);
  b1.position.set(0, 4.2, -0.8);
  b1.castShadow = true;
  root.add(b1);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 3.8), bridgeMat);
  b2.position.set(0, 6.3, -0.2);
  root.add(b2);
  const win = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.5, 0.16), winMat);
  win.position.set(0, 6.5, 1.75);
  root.add(win);
  for (const sz of [-2.4, -4.2]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 2.6, 10), accentMat);
    stack.position.set(0, 5.8, sz);
    root.add(stack);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 2.8, 8), bridgeMat);
  mast.position.set(0, 8.2, -0.2);
  root.add(mast);
  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.22, 0.22), accentMat);
  radarBar.position.set(0, 9.1, -0.2);
  root.add(radarBar);

  // 3 separate destructible main gun turrets (forward, mid-bow, aft)
  const turretOffsets = [8.6, 4.2, -8.8];
  const turrets = [];
  for (let i = 0; i < turretOffsets.length; i++) {
    const zOff = turretOffsets[i];
    const pivot = new THREE.Group();
    pivot.position.set(0, 3.45, zOff);

    const tMat = new THREE.MeshStandardMaterial({
      color: c.turret,
      roughness: 0.48,
      metalness: 0.62,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 2.9), tMat);
    body.castShadow = true;
    pivot.add(body);

    const barrels = [];
    for (const sx of [-0.62, 0, 0.62]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.2, 8), tMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(sx, 0.12, 2.5);
      barrel.castShadow = true;
      pivot.add(barrel);
      barrels.push(barrel);
    }

    const tHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2.0, 3.6),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    tHitbox.position.set(0, 0.45, 0.3);
    tHitbox.userData.enemyId = enemyId;
    tHitbox.userData.turretIndex = i;
    tHitbox.userData.enemyType = 'enemyBoat';
    pivot.add(tHitbox);

    const tHealthBar = createHealthBar(2.6, 0.24, 1.85);
    pivot.add(tHealthBar.group);

    root.add(pivot);
    turrets.push({
      index: i,
      pivot,
      barrels,
      mat: tMat,
      hitbox: tHitbox,
      healthBar: tHealthBar,
      hp: cfg.turretHealth,
      maxHp: cfg.turretHealth,
      destroyed: false,
      flashTimer: 0,
      fireCooldown: 1.0 + i * 0.75,
    });
  }

  const hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
  root.add(hitbox);
  const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
  root.add(healthBar.group);

  return { root, hitbox, radarBar, turrets, healthBar, flashMaterials };
}

export function createEnemyManager({
  scene,
  beach,
  ocean,
  projectiles,
  modelLib = null,
  vehicleLib = null,
  fleetLib = null,
  particles = null,
  onBaseDamage,
  onAircraftWarning,
  onTroopShot,
  onEnemyKilled,
}) {
  function sampleWaterY(x, z, elapsed, fallbackAmp = 0.12, fallbackSpeed = 2.0, phase = 0) {
    if (ocean && ocean.getWaterHeight) {
      return ocean.getWaterHeight(x, z, elapsed);
    }
    return Math.sin(elapsed * fallbackSpeed + phase) * fallbackAmp;
  }
  const enemyGroup = new THREE.Group();
  enemyGroup.name = 'Enemies';
  scene.add(enemyGroup);

  const enemies = new Map();
  const fallingBombs = [];
  const bombGeo = new THREE.SphereGeometry(0.38, 8, 6);
  const bombMat = new THREE.MeshBasicMaterial({ color: 0xff9f38 });
  const IMPLEMENTED_TYPES = new Set([
    'rifle_soldier',
    'paratrooper',
    'speedboat',
    'heavy_gunner',
    'jeep',
    'landing_craft',
    'tank',
    'helicopter',
    'patrol_warship',
    'dogfighter',
    'fighter_jet',
    'armed_warship',
    'siege_tank',
    'gunship',
    'battleship',
  ]);
  let nextId = 1;
  let spawnTimer = STEP3_SPAWN_CONFIG.initialDelay;
  let laneIndex = 0;

  function canSpawn(typeId) {
    return IMPLEMENTED_TYPES.has(typeId);
  }

  function countByKind(kind) {
    let count = 0;
    for (const enemy of enemies.values()) {
      if (enemy.kind === kind && !enemy.dead) count++;
    }
    return count;
  }

  function getAliveCount() {
    let count = 0;
    for (const enemy of enemies.values()) {
      if (!enemy.dead) count++;
    }
    return count;
  }

  function spawnFootUnit(typeId, dropX, dropZ, { hpMultiplier = 1, dmgMultiplier = 1, rewardMultiplier = 1, ignoreCap = false, fromWater = false } = {}) {
    if (typeId === 'rifle_soldier' && !ignoreCap && countByKind('soldier') >= STEP3_SPAWN_CONFIG.maxActiveSoldiers) {
      return null;
    }

    const cfg = ENEMIES[typeId];
    const id = nextId++;
    let model = createOverrideModelWrapper(typeId, cfg, id, 'enemy');
    if (model) {
      const visual = new THREE.Group();
      for (const ch of [...model.root.children]) {
        if (ch !== model.hitbox && ch !== model.healthBar.group) {
          visual.add(ch);
        }
      }
      model.root.add(visual);
      model.visual = visual;
    } else if (typeId === 'heavy_gunner') {
      model = createHeavyGunnerModel(cfg, id);
    } else if (modelLib && modelLib.isEnemySoldierReady()) {
      const animated = modelLib.instantiateEnemySoldier();
      if (animated) {
        const root = new THREE.Group();
        root.name = `RifleSoldierGLTF_${id}`;
        const visual = new THREE.Group();
        visual.add(animated.scene);
        root.add(visual);

        // Keep exact invisible hitbox so raycast hit detection & tracer stops are unchanged!
        const hitbox = makeHitbox(cfg, id, 'enemy');
        root.add(hitbox);

        const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
        root.add(healthBar.group);

        model = {
          root,
          visual,
          hitbox,
          leftLegPivot: null,
          rightLegPivot: null,
          healthBar,
          flashMaterials: animated.flashMaterials,
          anim: animated,
        };
      } else {
        model = createSoldierModel(cfg, id);
      }
    } else {
      model = createSoldierModel(cfg, id);
    }

    disableFrustumCulling(model.root);
    const startX = clampXToTurretArc(dropX, dropZ, cfg.yawSafetyFactor);
    const rawGroundY = beach.getGroundHeight(startX, dropZ);
    const startY = fromWater
      ? Math.max(cfg.wadeMaxDepth, rawGroundY)
      : Math.max(0, rawGroundY);

    const targetZ = randomRange(cfg.stopZMin, cfg.stopZMax);
    const targetX = clampXToTurretArc(
      startX + randomRange(-2.4, 2.4),
      targetZ,
      cfg.yawSafetyFactor,
      cfg.maxTargetX,
    );

    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));
    model.root.position.set(startX, startY, dropZ);
    enemyGroup.add(model.root);

    const entity = {
      id,
      typeId,
      kind: typeId === 'heavy_gunner' ? 'heavy_gunner' : 'soldier',
      hitType: 'enemy',
      hp: scaledHp,
      maxHp: scaledHp,
      dmgMultiplier,
      rewardMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'walking',
      stateTimer: 0,
      hitReactTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      wadeWakeTimer: Math.random() * cfg.wadeWakeInterval,
      fromWater,
      targetX,
      targetZ,
      fireCooldown: randomRange(cfg.initialFireDelayMin, cfg.initialFireDelayMax),
      flashTimer: 0,
      cfg,
      model,
    };

    enemies.set(id, entity);
    return entity;
  }

  function spawnSoldier(dropX, dropZ, opts) {
    return spawnFootUnit('rifle_soldier', dropX, dropZ, opts);
  }

  function createOverrideModelWrapper(typeId, cfg, enemyId, hitType) {
    if (!modelLib || !modelLib.hasOverride || !modelLib.hasOverride(typeId)) return null;
    const inst = modelLib.instantiateOverrideModel(typeId, { cloneMaterials: true });
    if (!inst) return null;

    const hitbox = makeHitbox(cfg, enemyId, hitType);
    inst.root.add(hitbox);

    const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
    inst.root.add(healthBar.group);

    const n = inst.nodes || {};
    return {
      root: inst.root,
      hitbox,
      healthBar,
      flashMaterials: inst.flashMaterials,
      anim: inst.anim || null,
      turretPivot: n.turret || null,
      barrelRecoilGroup: n.barrel || null,
      wheels: n.wheels && n.wheels.length > 0 ? n.wheels : null,
      propPivot: n.propeller || null,
      mainRotor: n.rotor || null,
      tailRotor: n.tailRotor || null,
      radarBar: n.radar || null,
      rampPivot: n.ramp || null,
      muzzleAnchor: n.muzzle || null,
      turrets: null,
      frontTurretPivot: null,
      rearTurretPivot: null,
      flame: null,
      burnerMat: null,
      isOverrideModel: true,
    };
  }

  function createPackModelWrapper(packKey, cfg, enemyId, hitType, { rootName }) {
    const override = createOverrideModelWrapper(packKey, cfg, enemyId, hitType);
    if (override) return override;
    if (!modelLib || !modelLib.isPackReady || !modelLib.isPackReady(packKey)) return null;
    const inst = modelLib.instantiatePackModel(packKey, { cloneMaterials: true });
    if (!inst) return null;

    const root = new THREE.Group();
    root.name = `${rootName}_${enemyId}`;
    root.add(inst.root);

    const hitbox = makeHitbox(cfg, enemyId, hitType);
    root.add(hitbox);

    const healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
    root.add(healthBar.group);

    return {
      root,
      hitbox,
      healthBar,
      flashMaterials: inst.flashMaterials,
      turrets: null,
      rampPivot: null,
      wheels: null,
      turretPivot: null,
      mainRotor: null,
      tailRotor: null,
      frontTurretPivot: null,
      rearTurretPivot: null,
      radarBar: null,
      propPivot: null,
      flame: null,
      burnerMat: null,
      isPackModel: true,
    };
  }

  function createArticulatedFleetWrapper(typeId, cfg, enemyId) {
    if (!fleetLib) return null;
    const built = fleetLib.createFleetModel(typeId, cfg, enemyId);
    if (!built) return null;

    let hitbox = built._cachedHitbox;
    if (!hitbox) {
      hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
      built.root.add(hitbox);
      built._cachedHitbox = hitbox;
    } else {
      hitbox.userData.enemyId = enemyId;
      hitbox.userData.enemyType = 'enemyBoat';
      hitbox.visible = true;
    }

    let healthBar = built._cachedHealthBar;
    if (!healthBar) {
      healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
      built.root.add(healthBar.group);
      built._cachedHealthBar = healthBar;
    } else {
      healthBar.setRatio(1);
    }

    if (built.turrets) {
      for (const t of built.turrets) {
        if (!t.healthBar) {
          const tHealthBar = createHealthBar(2.6, 0.24, 2.05);
          t.pivot.add(tHealthBar.group);
          t.healthBar = tHealthBar;
        } else {
          t.healthBar.setRatio(1);
        }
        if (t.hitbox) {
          t.hitbox.userData.enemyId = enemyId;
          t.hitbox.userData.enemyType = 'enemyBoat';
          t.hitbox.visible = true;
        }
      }
    }

    built.hitbox = hitbox;
    built.healthBar = healthBar;
    built.isPackModel = false;
    return built;
  }

  function spawnVessel(typeId, { hpMultiplier = 1, dmgMultiplier = 1, rewardMultiplier = 1, laneX = null, ignoreCap = false } = {}) {
    if (typeId === 'speedboat' && !ignoreCap && countByKind('boat') >= STEP3_SPAWN_CONFIG.maxActiveBoats) {
      return null;
    }

    const cfg = ENEMIES[typeId];
    const id = nextId++;
    const model =
      createOverrideModelWrapper(typeId, cfg, id, 'enemyBoat') ||
      createArticulatedFleetWrapper(typeId, cfg, id) ||
      createPackModelWrapper(typeId, cfg, id, 'enemyBoat', { rootName: typeId }) ||
      (typeId === 'landing_craft'
        ? createLandingCraftModel(cfg, id)
        : createSpeedboatModel(cfg, id));

    const lanes = STEP3_SPAWN_CONFIG.presetLanes;
    const chosenLane = laneX !== null ? laneX : lanes[laneIndex++ % lanes.length];
    const startX = clampXToTurretArc(chosenLane, cfg.shoreStopZ, ENEMIES.rifle_soldier.yawSafetyFactor);
    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));

    disableFrustumCulling(model.root);
    model.root.position.set(startX, 0, cfg.spawnZ);
    enemyGroup.add(model.root);

    const entity = {
      id,
      typeId,
      kind: typeId === 'landing_craft' ? 'landing_craft' : 'boat',
      hitType: 'enemyBoat',
      hp: scaledHp,
      maxHp: scaledHp,
      hpMultiplier,
      dmgMultiplier,
      rewardMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'approaching',
      dropsRemaining: cfg.dropCount,
      dropTimer: 0.25,
      waitTimer: cfg.dropWaitAfter,
      wakeTimer: 0,
      sinkTimer: 0,
      bobPhase: Math.random() * Math.PI * 2,
      flashTimer: 0,
      cfg,
      model,
    };

    enemies.set(id, entity);
    return entity;
  }

  function spawnSpeedboat(opts) {
    return spawnVessel('speedboat', opts);
  }

  function createArticulatedVehicleWrapper(typeId, cfg, enemyId) {
    if (!vehicleLib) return null;
    const built = vehicleLib.createVehicleModel(typeId, cfg, enemyId);
    if (!built) return null;

    let hitbox = built._cachedHitbox;
    if (!hitbox) {
      hitbox = makeHitbox(cfg, enemyId, 'enemyBoat');
      built.root.add(hitbox);
      built._cachedHitbox = hitbox;
    } else {
      hitbox.userData.enemyId = enemyId;
      hitbox.userData.enemyType = 'enemyBoat';
      hitbox.visible = true;
    }

    let healthBar = built._cachedHealthBar;
    if (!healthBar) {
      healthBar = createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
      built.root.add(healthBar.group);
      built._cachedHealthBar = healthBar;
    } else {
      healthBar.setRatio(1);
    }

    built.hitbox = hitbox;
    built.healthBar = healthBar;
    built.isPackModel = false;
    return built;
  }

  function spawnGroundVehicle(typeId, { hpMultiplier = 1, dmgMultiplier = 1, rewardMultiplier = 1, laneX = null } = {}) {
    const cfg = ENEMIES[typeId];
    const id = nextId++;
    const model =
      createOverrideModelWrapper(typeId, cfg, id, 'enemyBoat') ||
      createArticulatedVehicleWrapper(typeId, cfg, id) ||
      createPackModelWrapper(typeId, cfg, id, 'enemyBoat', { rootName: typeId }) ||
      (typeId === 'tank'
        ? createTankModel(cfg, id)
        : createJeepModel(cfg, id));

    const side = laneX !== null && laneX !== 0 ? Math.sign(laneX) : (Math.random() < 0.5 ? -1 : 1);
    const startX = side * cfg.entryX;
    const startZ = cfg.entryZ;
    const startY = Math.max(0, beach.getGroundHeight(startX, startZ));

    const targetZ = randomRange(cfg.stopZMin, cfg.stopZMax);
    const desiredX = laneX !== null ? laneX : side * randomRange(2.5, cfg.maxTargetX);
    const targetX = clampXToTurretArc(desiredX, targetZ, cfg.yawSafetyFactor, cfg.maxTargetX);
    const initialYaw = Math.atan2(targetX - startX, targetZ - startZ);

    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));
    disableFrustumCulling(model.root);
    model.root.position.set(startX, startY, startZ);
    model.root.rotation.y = initialYaw;
    enemyGroup.add(model.root);

    const entity = {
      id,
      typeId,
      kind: typeId,
      hitType: 'enemyBoat',
      hp: scaledHp,
      maxHp: scaledHp,
      dmgMultiplier,
      rewardMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'driving',
      stateTimer: 0,
      targetX,
      targetZ,
      speed: 0,
      hullYaw: initialYaw,
      turretWorldYaw: initialYaw,
      hullPitch: 0,
      hullRoll: 0,
      recoilPitch: 0,
      brakePitch: 0,
      barrelRecoil: 0,
      barrelBaseZ: model.barrelRecoilGroup ? model.barrelRecoilGroup.position.z : 0,
      muzzleFlashTimer: 0,
      antennaSway: 0,
      antennaVel: 0,
      dustTimer: 0,
      smokeTimer: 0,
      wreckRoll: 0,
      wreckPitch: 0,
      suspensionPhase: Math.random() * Math.PI * 2,
      fireCooldown: randomRange(cfg.initialFireDelayMin, cfg.initialFireDelayMax),
      flashTimer: 0,
      cfg,
      model,
    };

    enemies.set(id, entity);
    return entity;
  }

  function spawnHelicopter({ hpMultiplier = 1, dmgMultiplier = 1, rewardMultiplier = 1, laneX = null } = {}) {
    const cfg = ENEMIES.helicopter;
    const id = nextId++;
    const model =
      createOverrideModelWrapper('helicopter', cfg, id, 'enemyBoat') ||
      createArticulatedFleetWrapper('helicopter', cfg, id) ||
      createPackModelWrapper('helicopter', cfg, id, 'enemyBoat', { rootName: 'helicopter' }) ||
      createHelicopterModel(cfg, id);
    disableFrustumCulling(model.root);
    const startX = laneX !== null ? THREE.MathUtils.clamp(laneX, cfg.strafeXMin, cfg.strafeXMax) : randomRange(cfg.strafeXMin, cfg.strafeXMax);
    const targetZ = randomRange(cfg.strafeZMin, cfg.strafeZMax);
    const targetY = randomRange(cfg.hoverYMin, cfg.hoverYMax);
    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));

    model.root.position.set(startX, cfg.spawnY, cfg.spawnZ);
    enemyGroup.add(model.root);

    const entity = {
      id,
      typeId: 'helicopter',
      kind: 'helicopter',
      hitType: 'enemyBoat',
      hp: scaledHp,
      maxHp: scaledHp,
      dmgMultiplier,
      rewardMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'entering',
      stateTimer: 0,
      targetX: startX,
      targetY,
      targetZ,
      hoverTimer: randomRange(cfg.hoverPauseMin, cfg.hoverPauseMax),
      fireCooldown: randomRange(cfg.initialFireDelayMin, cfg.initialFireDelayMax),
      flashTimer: 0,
      cfg,
      model,
    };

    enemies.set(id, entity);
    return entity;
  }

  function spawnPatrolWarship({ hpMultiplier = 1, dmgMultiplier = 1, rewardMultiplier = 1, laneX = null } = {}) {
    const cfg = ENEMIES.patrol_warship;
    const id = nextId++;
    const model =
      createOverrideModelWrapper('patrol_warship', cfg, id, 'enemyBoat') ||
      createArticulatedFleetWrapper('patrol_warship', cfg, id) ||
      createPackModelWrapper('patrol_warship', cfg, id, 'enemyBoat', { rootName: 'patrol_warship' }) ||
      createPatrolWarshipModel(cfg, id);
    disableFrustumCulling(model.root);
    const startX = laneX !== null
      ? THREE.MathUtils.clamp(laneX, cfg.patrolXMin * 0.7, cfg.patrolXMax * 0.7)
      : randomRange(cfg.patrolXMin * 0.6, cfg.patrolXMax * 0.6);
    const patrolZ = randomRange(cfg.patrolZMin, cfg.patrolZMax);
    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));

    model.root.position.set(startX, 0, cfg.spawnZ);
    enemyGroup.add(model.root);

    const entity = {
      id,
      typeId: 'patrol_warship',
      kind: 'patrol_warship',
      hitType: 'enemyBoat',
      hp: scaledHp,
      maxHp: scaledHp,
      dmgMultiplier,
      rewardMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'approaching',
      patrolZ,
      patrolDir: Math.random() < 0.5 ? -1 : 1,
      wakeTimer: 0,
      sinkTimer: 0,
      bobPhase: Math.random() * Math.PI * 2,
      fireCooldown: randomRange(cfg.initialFireDelayMin, cfg.initialFireDelayMax),
      nextTurret: 0,
      flashTimer: 0,
      cfg,
      model,
    };

    enemies.set(id, entity);
    return entity;
  }

  function spawnEnemy(typeId, opts = {}) {
    const multOpts = {
      hpMultiplier: opts.hpMultiplier ?? 1,
      dmgMultiplier: opts.dmgMultiplier ?? 1,
      rewardMultiplier: opts.rewardMultiplier ?? 1,
    };
    if (typeId === 'rifle_soldier' || typeId === 'heavy_gunner') {
      const sCfg = ENEMIES[typeId];
      const chosenLane = opts.laneX !== undefined && opts.laneX !== null
        ? opts.laneX
        : STEP3_SPAWN_CONFIG.presetLanes[laneIndex++ % STEP3_SPAWN_CONFIG.presetLanes.length];
      return spawnFootUnit(typeId, chosenLane + randomRange(-1.8, 1.8), sCfg.wadeSpawnZ, {
        ...multOpts,
        ignoreCap: true,
        fromWater: true,
      });
    }
    if (typeId === 'paratrooper') {
      return spawnParatrooper({ ...multOpts, laneX: opts.laneX });
    }
    if (typeId === 'speedboat' || typeId === 'landing_craft') {
      return spawnVessel(typeId, { ...opts, ...multOpts, ignoreCap: true });
    }
    if (typeId === 'jeep' || typeId === 'tank') {
      return spawnGroundVehicle(typeId, { ...opts, ...multOpts });
    }
    if (typeId === 'helicopter') {
      return spawnHelicopter({ ...opts, ...multOpts });
    }
    if (typeId === 'patrol_warship') {
      return spawnPatrolWarship({ ...opts, ...multOpts });
    }
    if (typeId === 'dogfighter') {
      return spawnDogfighter({ ...opts, ...multOpts });
    }
    if (typeId === 'fighter_jet') {
      return spawnFighterJet({ ...opts, ...multOpts });
    }
    if (typeId === 'armed_warship') {
      return spawnBossWarship('armed_warship', multOpts);
    }
    if (typeId === 'siege_tank') {
      return spawnSiegeTank({ ...opts, ...multOpts });
    }
    if (typeId === 'gunship') {
      return spawnGunship(multOpts);
    }
    if (typeId === 'battleship') {
      return spawnBossWarship('battleship', multOpts);
    }
    return null;
  }

  function createParachuteGroup(cfg) {
    const chute = new THREE.Group();
    chute.name = 'ParachuteCanopy';
    chute.position.set(0, 2.0, 0);

    const canopyMainMat = new THREE.MeshStandardMaterial({
      color: cfg.colors.canopyMain,
      roughness: 0.85,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const canopyStripeMat = new THREE.MeshStandardMaterial({
      color: cfg.colors.canopyStripe,
      roughness: 0.85,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const cordMat = new THREE.MeshBasicMaterial({ color: cfg.colors.cord });

    // Original ribbed dome canopy made from alternating cream & rust-amber segments
    const panels = 8;
    const radius = 1.45;
    for (let i = 0; i < panels; i++) {
      const segGeo = new THREE.SphereGeometry(
        radius,
        4,
        5,
        (i / panels) * Math.PI * 2,
        (Math.PI * 2) / panels,
        0,
        Math.PI * 0.48,
      );
      const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? canopyMainMat : canopyStripeMat);
      seg.position.y = 1.05;
      seg.scale.set(1, 0.72, 1);
      chute.add(seg);
    }

    // 4 shroud lines connecting canopy rim down to soldier shoulders
    const cordGeo = new THREE.CylinderGeometry(0.015, 0.015, 1.85, 4);
    for (const [cx, cz] of [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.45], [0.55, 0.45]]) {
      const cord = new THREE.Mesh(cordGeo, cordMat);
      cord.position.set(cx, 0.25, cz);
      cord.rotation.z = cx > 0 ? 0.34 : -0.34;
      cord.rotation.x = cz > 0 ? -0.28 : 0.28;
      chute.add(cord);
    }

    return { chute, mats: [canopyMainMat, canopyStripeMat, cordMat] };
  }

  function spawnParatrooper({ hpMultiplier = 1, dmgMultiplier = 1, rewardMultiplier = 1, laneX = null } = {}) {
    const cfg = ENEMIES.paratrooper;
    const id = nextId++;

    let root = new THREE.Group();
    root.name = `Paratrooper_${id}`;
    let visual = new THREE.Group();
    let anim = null;
    let flashMaterials = [];
    let leftLegPivot = null;
    let rightLegPivot = null;

    const override = createOverrideModelWrapper('paratrooper', cfg, id, 'enemy');
    if (override) {
      root = override.root;
      anim = override.anim;
      flashMaterials = override.flashMaterials;
      for (const ch of [...root.children]) {
        if (ch !== override.hitbox && ch !== override.healthBar.group) {
          visual.add(ch);
        }
      }
      root.add(visual);
    } else if (modelLib && modelLib.isEnemySoldierReady()) {
      const animated = modelLib.instantiateEnemySoldier();
      if (animated) {
        visual.add(animated.scene);
        root.add(visual);
        anim = animated;
        flashMaterials = animated.flashMaterials;
      }
    }
    if (!override && !anim) {
      const fallback = createSoldierModel(cfg, id);
      root = fallback.root;
      visual = fallback.visual;
      flashMaterials = fallback.flashMaterials;
      leftLegPivot = fallback.leftLegPivot;
      rightLegPivot = fallback.rightLegPivot;
    }

    const { chute, mats: chuteMats } = createParachuteGroup(cfg);
    root.add(chute);

    const dropZ = randomRange(cfg.dropZMin, cfg.dropZMax);
    const rawX = laneX !== null && laneX !== undefined
      ? THREE.MathUtils.clamp(laneX + randomRange(-2.2, 2.2), -cfg.dropXLimit, cfg.dropXLimit)
      : randomRange(-cfg.dropXLimit, cfg.dropXLimit);
    const startX = clampXToTurretArc(rawX, dropZ, cfg.yawSafetyFactor, cfg.dropXLimit);
    const targetZ = randomRange(cfg.stopZMin, cfg.stopZMax);
    const targetX = clampXToTurretArc(startX + randomRange(-2.0, 2.0), targetZ, cfg.yawSafetyFactor, cfg.maxTargetX);
    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));

    disableFrustumCulling(root);
    root.position.set(startX, cfg.dropY, dropZ);
    enemyGroup.add(root);

    // Enlarged mid-air hitbox covering both soldier and canopy so airborne shots feel crisp
    const hitbox = override ? override.hitbox : makeHitbox(cfg, id, 'enemy');
    if (!override) root.add(hitbox);

    const healthBar = override ? override.healthBar : createHealthBar(cfg.healthBarWidth, cfg.healthBarHeight, cfg.healthBarOffsetY);
    if (!override) root.add(healthBar.group);

    const entity = {
      id,
      typeId: 'paratrooper',
      kind: 'soldier',
      isParatrooper: true,
      hitType: 'enemy',
      hp: scaledHp,
      maxHp: scaledHp,
      dmgMultiplier,
      rewardMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'parachuting',
      stateTimer: 0,
      hitReactTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      swayPhase: Math.random() * Math.PI * 2,
      wadeWakeTimer: 0.25,
      fromWater: false,
      targetX,
      targetZ,
      fireCooldown: randomRange(cfg.initialFireDelayMin, cfg.initialFireDelayMax),
      flashTimer: 0,
      cfg,
      model: { root, visual, hitbox, leftLegPivot, rightLegPivot, healthBar, flashMaterials, anim, chute, chuteMats },
    };

    enemies.set(id, entity);
    return entity;
  }

  function spawnBossWarship(typeId, { hpMultiplier = 1, dmgMultiplier = 1, rewardMultiplier = 1 } = {}) {
    const cfg = ENEMIES[typeId];
    const id = nextId++;
    const model =
      createOverrideModelWrapper(typeId, cfg, id, 'enemyBoat') ||
      createArticulatedFleetWrapper(typeId, cfg, id) ||
      (typeId === 'battleship'
        ? createBattleshipModel(cfg, id)
        : (createPackModelWrapper(typeId, cfg, id, 'enemyBoat', { rootName: typeId }) ||
            createArmedWarshipModel(cfg, id)));

    disableFrustumCulling(model.root);
    model.root.position.set(0, 0, cfg.spawnZ);
    enemyGroup.add(model.root);

    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));
    const entity = {
      id,
      typeId,
      kind: typeId,
      isBoss: true,
      hitType: 'enemyBoat',
      hp: scaledHp,
      maxHp: scaledHp,
      hpMultiplier,
      dmgMultiplier,
      rewardMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'approaching',
      patrolZ: cfg.patrolZ,
      patrolDir: Math.random() < 0.5 ? -1 : 1,
      wakeTimer: 0,
      sinkTimer: 0,
      bobPhase: 0,
      fireCooldown: randomRange(1.0, 1.5),
      nextTurret: 0,
      turrets: model.turrets || null,
      flashTimer: 0,
      cfg,
      model,
    };

    enemies.set(id, entity);
    return entity;
  }

  function spawnSiegeTank({ hpMultiplier = 1, dmgMultiplier = 1, rewardMultiplier = 1, laneX = null } = {}) {
    const cfg = ENEMIES.siege_tank;
    const id = nextId++;
    const model =
      createOverrideModelWrapper('siege_tank', cfg, id, 'enemyBoat') ||
      createArticulatedVehicleWrapper('siege_tank', cfg, id) ||
      createPackModelWrapper('siege_tank', cfg, id, 'enemyBoat', { rootName: 'siege_tank' }) ||
      createSiegeTankModel(cfg, id);
    disableFrustumCulling(model.root);
    const side = laneX !== null && laneX !== 0 ? Math.sign(laneX) : (Math.random() < 0.5 ? -1 : 1);
    const startX = side * cfg.entryX;
    const startY = Math.max(0, beach.getGroundHeight(startX, cfg.entryZ));
    const targetX = side * 2.5;
    const targetZ = cfg.stopZ;
    const initialYaw = Math.atan2(targetX - startX, targetZ - cfg.entryZ);

    model.root.position.set(startX, startY, cfg.entryZ);
    model.root.rotation.y = initialYaw;
    enemyGroup.add(model.root);

    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));
    const entity = {
      id,
      typeId: 'siege_tank',
      kind: 'siege_tank',
      isBoss: true,
      hitType: 'enemyBoat',
      hp: scaledHp,
      maxHp: scaledHp,
      dmgMultiplier,
      rewardMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'driving',
      stateTimer: 0,
      targetX,
      targetZ,
      speed: 0,
      hullYaw: initialYaw,
      turretWorldYaw: initialYaw,
      hullPitch: 0,
      hullRoll: 0,
      recoilPitch: 0,
      brakePitch: 0,
      barrelRecoil: 0,
      barrelBaseZ: model.barrelRecoilGroup ? model.barrelRecoilGroup.position.z : 0,
      muzzleFlashTimer: 0,
      antennaSway: 0,
      antennaVel: 0,
      dustTimer: 0,
      smokeTimer: 0,
      wreckRoll: 0,
      wreckPitch: 0,
      suspensionPhase: Math.random() * Math.PI * 2,
      fireCooldown: randomRange(cfg.initialFireDelayMin, cfg.initialFireDelayMax),
      flashTimer: 0,
      cfg,
      model,
    };

    enemies.set(id, entity);
    return entity;
  }

  function spawnGunship({ hpMultiplier = 1, dmgMultiplier = 1, rewardMultiplier = 1 } = {}) {
    const cfg = ENEMIES.gunship;
    const id = nextId++;
    const model =
      createOverrideModelWrapper('gunship', cfg, id, 'enemyBoat') ||
      createArticulatedFleetWrapper('gunship', cfg, id) ||
      createPackModelWrapper('gunship', cfg, id, 'enemyBoat', { rootName: 'gunship' }) ||
      createGunshipModel(cfg, id);

    disableFrustumCulling(model.root);
    model.root.position.set(0, cfg.spawnY, cfg.spawnZ);
    enemyGroup.add(model.root);

    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));
    const entity = {
      id,
      typeId: 'gunship',
      kind: 'gunship',
      isBoss: true,
      hitType: 'enemyBoat',
      hp: scaledHp,
      maxHp: scaledHp,
      hpMultiplier,
      dmgMultiplier,
      rewardMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'entering',
      stateTimer: 0,
      targetX: 0,
      targetY: (cfg.hoverYMin + cfg.hoverYMax) / 2,
      targetZ: (cfg.strafeZMin + cfg.strafeZMax) / 2,
      hoverTimer: randomRange(cfg.hoverPauseMin, cfg.hoverPauseMax),
      supportTimer: cfg.supportInterval,
      fireCooldown: randomRange(cfg.initialFireDelayMin, cfg.initialFireDelayMax),
      flashTimer: 0,
      cfg,
      model,
    };

    enemies.set(id, entity);
    return entity;
  }

  function spawnDogfighter({ hpMultiplier = 1, dmgMultiplier = 1, rewardMultiplier = 1, laneX = null } = {}) {
    const cfg = ENEMIES.dogfighter;
    const id = nextId++;
    const model =
      createOverrideModelWrapper('dogfighter', cfg, id, 'enemyBoat') ||
      createArticulatedFleetWrapper('dogfighter', cfg, id) ||
      createPackModelWrapper('dogfighter', cfg, id, 'enemyBoat', { rootName: 'dogfighter' }) ||
      createDogfighterModel(cfg, id);
    disableFrustumCulling(model.root);
    const orbitAngle = laneX !== null && laneX !== undefined
      ? Math.PI * 0.5 + THREE.MathUtils.clamp(laneX / cfg.orbitRadiusX, -0.45, 0.45)
      : Math.random() * Math.PI * 2;
    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));

    model.root.position.set(
      Math.cos(orbitAngle) * cfg.orbitRadiusX,
      cfg.baseAltitude,
      cfg.orbitCenterZ + Math.sin(orbitAngle) * cfg.orbitRadiusZ,
    );
    enemyGroup.add(model.root);

    const entity = {
      id,
      typeId: 'dogfighter',
      kind: 'dogfighter',
      hitType: 'enemyBoat',
      hp: scaledHp,
      maxHp: scaledHp,
      dmgMultiplier,
      rewardMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'orbiting',
      stateTimer: 0,
      orbitAngle,
      orbitDir: Math.random() < 0.5 ? 1 : -1,
      contrailTimer: 0,
      fireCooldown: randomRange(cfg.initialFireDelayMin, cfg.initialFireDelayMax),
      flashTimer: 0,
      cfg,
      model,
    };

    enemies.set(id, entity);
    return entity;
  }

  function spawnFighterJet({ hpMultiplier = 1, dmgMultiplier = 1, rewardMultiplier = 1 } = {}) {
    const cfg = ENEMIES.fighter_jet;
    const id = nextId++;
    const model =
      createOverrideModelWrapper('fighter_jet', cfg, id, 'enemyBoat') ||
      createArticulatedFleetWrapper('fighter_jet', cfg, id) ||
      createPackModelWrapper('fighter_jet', cfg, id, 'enemyBoat', { rootName: 'fighter_jet' }) ||
      createFighterJetModel(cfg, id);
    disableFrustumCulling(model.root);
    const direction = Math.random() < 0.5 ? 1 : -1;
    const passY = randomRange(cfg.passYMin, cfg.passYMax);
    const passZ = randomRange(cfg.passZMin, cfg.passZMax);
    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));

    const entryX = -direction * Math.min(cfg.passStartX, 19.5);
    model.root.position.set(entryX, passY, passZ);
    enemyGroup.add(model.root);

    const entity = {
      id,
      typeId: 'fighter_jet',
      kind: 'fighter_jet',
      hitType: 'enemyBoat',
      hp: scaledHp,
      maxHp: scaledHp,
      dmgMultiplier,
      rewardMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'warning',
      stateTimer: cfg.warningDuration,
      direction,
      passY,
      passZ,
      turnStartZ: passZ,
      droppedBomb: false,
      cooldownTimer: 0,
      contrailTimer: 0,
      flashTimer: 0,
      cfg,
      model,
    };

    if (onAircraftWarning) {
      onAircraftWarning('FIGHTER JET INCOMING!', cfg.warningDuration);
    }

    enemies.set(id, entity);
    return entity;
  }

  function removeEnemyMesh(enemy) {
    enemyGroup.remove(enemy.model.root);
    if (enemy.model.isArticulatedVehicle && vehicleLib && vehicleLib.releaseVehicleInstance) {
      vehicleLib.releaseVehicleInstance(enemy.model);
      return;
    }
    if (enemy.model.isArticulatedFleet && fleetLib && fleetLib.releaseFleetInstance) {
      fleetLib.releaseFleetInstance(enemy.model);
      return;
    }
    enemy.model.hitbox.geometry.dispose();
    enemy.model.hitbox.material.dispose();
    enemy.model.healthBar.bgGeo.dispose();
    enemy.model.healthBar.bgMat.dispose();
    enemy.model.healthBar.fillGeo.dispose();
    enemy.model.healthBar.fillMat.dispose();
    for (const mat of enemy.model.flashMaterials) {
      mat.dispose();
    }
    if (enemy.model.isArticulatedVehicle && vehicleLib) {
      vehicleLib.disposeVehicleInstance(enemy.model);
    }
    if (enemy.model.isArticulatedFleet && fleetLib) {
      fleetLib.disposeFleetInstance(enemy.model);
    }
    if (enemy.model.anim && enemy.model.anim.dispose) {
      enemy.model.anim.dispose();
    }
    if (enemy.model.chuteMats) {
      for (const mat of enemy.model.chuteMats) mat.dispose();
    }
    if (enemy.model.burnerMat) {
      enemy.model.burnerMat.dispose();
    }
    if (enemy.turrets) {
      for (const t of enemy.turrets) {
        t.mat.dispose();
        t.hitbox.geometry.dispose();
        t.hitbox.material.dispose();
        t.healthBar.bgGeo.dispose();
        t.healthBar.bgMat.dispose();
        t.healthBar.fillGeo.dispose();
        t.healthBar.fillMat.dispose();
      }
    }
  }

  function damageEnemy(
    enemyId,
    amount,
    hitPoint,
    { damageType = 'bullet', weaponId = null, multiplier = 1, turretIndex } = {},
  ) {
    const enemy = enemies.get(enemyId);
    if (!enemy || enemy.dead) return false;

    const isInfantry = enemy.kind === 'soldier' || enemy.kind === 'heavy_gunner';
    const isJeep = enemy.kind === 'jeep';
    const isHeavyArmor = enemy.kind === 'tank' || enemy.kind === 'siege_tank';
    const isWarship =
      enemy.kind === 'patrol_warship' ||
      enemy.kind === 'armed_warship' ||
      enemy.kind === 'battleship';

    let finalDamage = amount * multiplier;
    let isHeadshot = false;
    let isArmorResist = false;

    if (damageType === 'rocket' && enemy.cfg.rocketDamageMultiplier) {
      finalDamage *= enemy.cfg.rocketDamageMultiplier;
    } else if (damageType === 'anti_air' && multiplier === 1 && enemy.cfg.antiAirVulnerable) {
      finalDamage *= 1.6;
    } else if (damageType === 'airstrike' && enemy.cfg.airstrikeDamageMultiplier) {
      finalDamage *= enemy.cfg.airstrikeDamageMultiplier;
    } else if (damageType === 'bullet') {
      // Infantry & heavy gunner head weak-point bonus
      if (isInfantry && hitPoint && enemy.model && enemy.model.hitbox) {
        const boxH = enemy.isParatrooper && enemy.state === 'parachuting'
          ? 0
          : (enemy.cfg.groundHitboxSize ? enemy.cfg.groundHitboxSize[1] : enemy.cfg.hitboxSize[1]);
        if (boxH > 0) {
          const relY = hitPoint.y - enemy.model.root.position.y;
          if (relY >= boxH * COMBAT_MULTIPLIERS.headshotHeightRatio) {
            finalDamage *= COMBAT_MULTIPLIERS.headshotMultiplier;
            isHeadshot = true;
          }
        }
      } else if (weaponId === 'autocannon' && (isJeep || isHeavyArmor || isWarship)) {
        finalDamage *= COMBAT_MULTIPLIERS.autocannonVsArmor;
      } else if (isHeavyArmor) {
        finalDamage *= COMBAT_MULTIPLIERS.smallArmsVsHeavyArmor;
        isArmorResist = true;
      } else if (isJeep) {
        finalDamage *= COMBAT_MULTIPLIERS.smallArmsVsJeep;
        isArmorResist = true;
      }
    }

    // Store last hit metadata for HUD weak-point feedback (preserves boolean return!)
    enemy.lastHitMeta = { isHeadshot, isArmorResist };

    // Route hit to an individual destructible Battleship turret if targeted
    if (turretIndex !== undefined && enemy.turrets && enemy.turrets[turretIndex]) {
      const t = enemy.turrets[turretIndex];
      if (!t.destroyed) {
        t.hp = Math.max(0, t.hp - finalDamage);
        t.flashTimer = ENEMY_HIT_FX.hitFlashDuration;
        t.healthBar.setRatio(t.hp / t.maxHp);
        t.mat.emissive.setHex(ENEMY_HIT_FX.hitFlashColor);
        t.mat.emissiveIntensity = 0.7;

        if (t.hp <= 0) {
          t.destroyed = true;
          t.hitbox.visible = false;
          t.healthBar.group.visible = false;
          t.mat.color.setHex(enemy.cfg.colors.destroyed);
          t.mat.emissive.setHex(0x000000);
          t.mat.emissiveIntensity = 0;
          for (const b of t.barrels) b.rotation.x = Math.PI / 2 + 0.35;

          const burstPos = hitPoint
            ? hitPoint.clone()
            : t.pivot.getWorldPosition(new THREE.Vector3());
          projectiles.spawnSplash(burstPos, new THREE.Vector3(0, 1, 0), 'enemyBoat');

          if (enemy.cfg.turretKillHullBonus) {
            damageEnemy(enemyId, enemy.cfg.turretKillHullBonus, burstPos, { damageType: 'bullet' });
          }
          return true;
        }
        return false;
      }
    }

    enemy.hp = Math.max(0, enemy.hp - finalDamage);
    enemy.flashTimer = ENEMY_HIT_FX.hitFlashDuration;
    enemy.model.healthBar.setRatio(enemy.hp / enemy.maxHp);
    if (enemy.model.anim && enemy.hp > 0 && (enemy.state === 'shooting' || enemy.state === 'advancing' || enemy.state === 'walking')) {
      enemy.model.anim.play('hit', { force: true });
      enemy.hitReactTimer = enemy.model.anim.hitDuration || 0.28;
    }
    if (isInfantry && enemy.hp > 0 && enemy.model && enemy.model.visual) {
      enemy.flinchZ = -0.14;
      enemy.model.visual.position.z = enemy.flinchZ;
    }

    for (const mat of enemy.model.flashMaterials) {
      mat.emissive.setHex(ENEMY_HIT_FX.hitFlashColor);
      mat.emissiveIntensity = 0.65;
    }

    if (enemy.hp <= 0) {
      enemy.dead = true;
      if (enemy.model.anim) {
        enemy.model.anim.play('death', { force: true });
      }
      enemy.state =
        enemy.kind === 'boat' ||
        enemy.kind === 'landing_craft' ||
        enemy.kind === 'patrol_warship' ||
        enemy.kind === 'armed_warship' ||
        enemy.kind === 'battleship'
          ? 'sinking'
          : 'dying';
      enemy.stateTimer = 0;
      enemy.model.healthBar.group.visible = false;

      if (!enemy.rewardPaid) {
        enemy.rewardPaid = true;
        if (onEnemyKilled) {
          const scaledReward = Math.max(1, Math.round(enemy.cfg.reward * (enemy.rewardMultiplier ?? 1)));
          onEnemyKilled({
            id: enemy.id,
            typeId: enemy.typeId,
            kind: enemy.kind,
            reward: scaledReward,
            position: enemy.model.root.position.clone(),
          });
        }
      }

      const burstPos = hitPoint
        ? hitPoint.clone()
        : enemy.model.root.position.clone().add(new THREE.Vector3(0, 1.0, 0));
      const isBigKill =
        enemy.isBoss ||
        enemy.kind === 'boat' ||
        enemy.kind === 'landing_craft' ||
        enemy.kind === 'jeep' ||
        enemy.kind === 'tank' ||
        enemy.kind === 'patrol_warship' ||
        enemy.kind === 'helicopter' ||
        enemy.kind === 'dogfighter' ||
        enemy.kind === 'fighter_jet';
      if (isBigKill && particles && particles.emitBigExplosion) {
        particles.emitBigExplosion(burstPos, enemy.isBoss ? 2.1 : 1.35, {
          shake: enemy.isBoss ? 0.34 : 0.14,
        });
      } else {
        projectiles.spawnSplash(burstPos, new THREE.Vector3(0, 1, 0), enemy.hitType);
      }
      return true;
    }

    return false;
  }

  function fireEnemyShot(root, startOffsetY, startForward, cfg, dmgMultiplier = 1) {
    const [bx, by, bz] = BASE_CONFIG.hitTargetPos;
    const start = new THREE.Vector3(
      root.position.x + Math.sin(root.rotation.y) * startForward,
      root.position.y + startOffsetY,
      root.position.z + Math.cos(root.rotation.y) * startForward,
    );
    const scaledDamage = Math.max(1, Math.round(cfg.attackDamage * dmgMultiplier));
    const troopHit = onTroopShot ? onTroopShot(scaledDamage) : null;
    const end = troopHit
      ? troopHit.position.clone()
      : new THREE.Vector3(
          bx + randomRange(-BASE_CONFIG.hitSpreadX, BASE_CONFIG.hitSpreadX),
          by + randomRange(-BASE_CONFIG.hitSpreadY, BASE_CONFIG.hitSpreadY),
          bz,
        );
    projectiles.spawnEnemyTracer({
      start,
      end,
      color: cfg.tracerColor,
      speed: cfg.tracerSpeed,
    });
    if (!troopHit && onBaseDamage) {
      onBaseDamage(scaledDamage);
    }
  }

  function updateFootUnit(enemy, dt, elapsed) {
    const root = enemy.model.root;
    const cfg = enemy.cfg;

    if (enemy.model.anim) {
      enemy.model.anim.mixer.update(dt);
      if (!enemy.dead && enemy.hitReactTimer > 0) {
        enemy.hitReactTimer -= dt;
        if (enemy.hitReactTimer <= 0) {
          enemy.hitReactTimer = 0;
          enemy.model.anim.play(enemy.state === 'shooting' ? 'shoot' : 'walk', { force: true });
        }
      }
    }

    if (enemy.dead) {
      enemy.stateTimer += dt;
      if (enemy.model.chute) {
        enemy.model.chute.visible = false;
      }
      const fadeDur = enemy.model.anim ? 1.15 : cfg.deathFadeDuration;
      const t = Math.min(1, enemy.stateTimer / fadeDur);
      const groundY = Math.max(0, beach.getGroundHeight(root.position.x, root.position.z));
      if (root.position.y > groundY + 0.05) {
        root.position.y = Math.max(groundY, root.position.y - dt * 11.5);
        root.rotation.z += dt * 3.0;
      } else if (!enemy.model.anim) {
        root.rotation.x = -t * (Math.PI * 0.48);
        root.position.y -= dt * 0.35;
      } else if (t > 0.7) {
        root.position.y -= dt * 0.45;
      }
      if (t >= 1) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
      return;
    }

    if (enemy.state === 'parachuting') {
      enemy.swayPhase += dt * cfg.swaySpeed;
      root.position.y -= cfg.descentSpeed * dt;
      root.rotation.z = Math.sin(enemy.swayPhase) * cfg.swayAmp;
      const groundY = Math.max(0, beach.getGroundHeight(root.position.x, root.position.z));
      if (root.position.y <= groundY) {
        root.position.y = groundY;
        root.rotation.z = 0;
        enemy.state = 'walking';
        if (enemy.model.chute) {
          enemy.model.chute.visible = false;
        }
        // Shrink hitbox to normal ground soldier size once landed
        if (cfg.groundHitboxSize) {
          enemy.model.hitbox.geometry.dispose();
          enemy.model.hitbox.geometry = new THREE.BoxGeometry(...cfg.groundHitboxSize);
          enemy.model.hitbox.position.y = cfg.groundHitboxCenterY;
        }
        if (cfg.healthBarGroundOffsetY) {
          enemy.model.healthBar.group.position.y = cfg.healthBarGroundOffsetY;
        }
      }
      return;
    }

    if (enemy.state === 'walking') {
      const dx = enemy.targetX - root.position.x;
      const dz = enemy.targetZ - root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= 0.15) {
        enemy.state = 'shooting';
        if (enemy.model.anim) {
          if ((enemy.hitReactTimer ?? 0) <= 0) {
            enemy.model.anim.play('shoot');
          }
        } else {
          enemy.model.leftLegPivot.rotation.x = 0;
          enemy.model.rightLegPivot.rotation.x = 0;
        }
      } else {
        const step = Math.min(dist, cfg.moveSpeed * dt);
        const nx = dx / dist;
        const nz = dz / dist;
        root.position.x += nx * step;
        root.position.z += nz * step;
        root.rotation.y = Math.atan2(nx, nz);

        if (enemy.model.anim) {
          if ((enemy.hitReactTimer ?? 0) <= 0) {
            enemy.model.anim.play('walk');
          }
        } else {
          enemy.walkPhase += dt * cfg.walkSwingSpeed;
          const swing = Math.sin(enemy.walkPhase) * cfg.walkSwingAmp;
          enemy.model.leftLegPivot.rotation.x = swing;
          enemy.model.rightLegPivot.rotation.x = -swing;
        }
      }

      const rawGroundY = beach.getGroundHeight(root.position.x, root.position.z);
      const groundY = enemy.fromWater
        ? Math.max(cfg.wadeMaxDepth, rawGroundY)
        : Math.max(0, rawGroundY);
      const walkBob = enemy.model.anim ? 0 : Math.abs(Math.sin(enemy.walkPhase)) * 0.07;
      root.position.y = groundY + walkBob;
      root.rotation.x = 0.05;

      const waterY = sampleWaterY(root.position.x, root.position.z, elapsed);
      if (groundY < waterY + 0.04) {
        enemy.wadeWakeTimer -= dt;
        if (enemy.wadeWakeTimer <= 0) {
          enemy.wadeWakeTimer = cfg.wadeWakeInterval;
          projectiles.spawnWake(root.position.x, root.position.z, waterY);
        }
      }
    } else if (enemy.state === 'shooting') {
      const [bx, , bz] = BASE_CONFIG.hitTargetPos;
      root.rotation.y = Math.atan2(bx - root.position.x, bz - root.position.z);
      enemy.recoilKick = Math.max(0, (enemy.recoilKick || 0) - dt * 6.0);
      root.rotation.x = 0.035 - enemy.recoilKick * 0.12;

      enemy.fireCooldown -= dt;
      if (enemy.fireCooldown <= 0) {
        enemy.fireCooldown = cfg.fireInterval;
        enemy.recoilKick = 1.0;
        if (enemy.model.anim) {
          enemy.model.anim.play('shoot', { force: true });
        }
        fireEnemyShot(root, 1.2, 0.65, cfg, enemy.dmgMultiplier ?? 1);
      }
    }
  }

  function applyWaveBuoyancy(enemy, dt, elapsed) {
    const root = enemy.model.root;
    const cfg = enemy.cfg;
    const b = enemy.model.buoyancy;
    if (!b || !enemy.model.hullGroup) {
      root.position.y = sampleWaterY(
        root.position.x,
        root.position.z,
        elapsed,
        cfg.bobAmp,
        cfg.bobSpeed,
        enemy.bobPhase || 0,
      );
      return;
    }

    const fwdX = Math.sin(root.rotation.y);
    const fwdZ = Math.cos(root.rotation.y);
    const rightX = fwdZ;
    const rightZ = -fwdX;

    const hBow = sampleWaterY(root.position.x + fwdX * b.halfLength, root.position.z + fwdZ * b.halfLength, elapsed);
    const hStern = sampleWaterY(root.position.x - fwdX * b.halfLength, root.position.z - fwdZ * b.halfLength, elapsed);
    const hStbd = sampleWaterY(root.position.x + rightX * b.halfBeam, root.position.z + rightZ * b.halfBeam, elapsed);
    const hPort = sampleWaterY(root.position.x - rightX * b.halfBeam, root.position.z - rightZ * b.halfBeam, elapsed);

    const avgY = (hBow + hStern + hStbd + hPort) * 0.25 + (b.draftOffset || 0);
    root.position.y += (avgY - root.position.y) * Math.min(1, dt * (b.buoyancyLerp * 1.4));

    const targetPitch = THREE.MathUtils.clamp(-Math.atan2(hBow - hStern, 2 * b.halfLength), -b.maxPitch, b.maxPitch);
    const targetRoll = THREE.MathUtils.clamp(Math.atan2(hStbd - hPort, 2 * b.halfBeam), -b.maxRoll, b.maxRoll);
    const k = Math.min(1, dt * b.buoyancyLerp);
    enemy.model.hullGroup.rotation.x += (targetPitch - enemy.model.hullGroup.rotation.x) * k;
    enemy.model.hullGroup.rotation.z += (targetRoll - enemy.model.hullGroup.rotation.z) * k;
  }

  function emitSinkOrCrashSmoke(enemy, dt, heightOffset = 1.6, scale = 1.0) {
    if (!particles) return;
    enemy.smokeTimer = (enemy.smokeTimer ?? 0) - dt;
    if (enemy.smokeTimer <= 0) {
      enemy.smokeTimer = 0.14;
      tmpMuzzleWorld.set(
        enemy.model.root.position.x + randomRange(-0.8, 0.8),
        enemy.model.root.position.y + heightOffset,
        enemy.model.root.position.z + randomRange(-0.8, 0.8),
      );
      if (particles.emitDamageSmoke) {
        particles.emitDamageSmoke(tmpMuzzleWorld, scale, true);
      } else if (particles.emitSmokePuff) {
        particles.emitSmokePuff(tmpMuzzleWorld, scale);
      }
    }
  }

  function emitLowHpDamageSmoke(enemy, dt, heightOffset = 1.6, scale = 1.0) {
    if (!particles || enemy.dead || enemy.hp <= 0 || enemy.hp / enemy.maxHp >= 0.48) return;
    enemy.smokeTimer = (enemy.smokeTimer ?? 0) - dt;
    if (enemy.smokeTimer <= 0) {
      const ratio = enemy.hp / enemy.maxHp;
      enemy.smokeTimer = ratio < 0.25 ? 0.16 : 0.34;
      tmpMuzzleWorld.set(
        enemy.model.root.position.x + randomRange(-0.5, 0.5),
        enemy.model.root.position.y + heightOffset,
        enemy.model.root.position.z + randomRange(-0.5, 0.5),
      );
      if (particles.emitDamageSmoke) {
        particles.emitDamageSmoke(tmpMuzzleWorld, scale, true);
      } else if (particles.emitSmokePuff) {
        particles.emitSmokePuff(tmpMuzzleWorld, scale);
      }
    }
  }

  function updateVessel(enemy, dt, elapsed) {
    const root = enemy.model.root;
    const cfg = enemy.cfg;
    const b = enemy.model.buoyancy;

    if (enemy.model.radarBar) {
      enemy.model.radarBar.rotation.y += dt * 3.4;
    }

    if (enemy.dead) {
      enemy.sinkTimer += dt;
      const t = Math.min(1, enemy.sinkTimer / cfg.sinkDuration);
      root.position.y = -t * (b ? b.sinkDepth : 2.5);
      root.rotation.z = t * (b ? b.sinkRoll : 0.4);
      root.rotation.x = t * (b ? b.sinkPitch : -0.22);
      emitSinkOrCrashSmoke(enemy, dt, 1.2, enemy.kind === 'landing_craft' ? 1.25 : 0.9);
      if (t >= 1) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
      return;
    }

    applyWaveBuoyancy(enemy, dt, elapsed);
    emitLowHpDamageSmoke(enemy, dt, enemy.kind === 'landing_craft' ? 1.8 : 1.2, enemy.kind === 'landing_craft' ? 1.1 : 0.8);

    if (enemy.model.rampPivot) {
      const desiredAngle = enemy.state === 'dropping' ? Math.PI * 0.48 : 0;
      enemy.model.rampPivot.rotation.x += (desiredAngle - enemy.model.rampPivot.rotation.x) * Math.min(1, dt * 6);
    }

    if (enemy.state === 'approaching') {
      root.position.z += cfg.approachSpeed * dt;
      root.rotation.y = 0;

      enemy.wakeTimer -= dt;
      if (enemy.wakeTimer <= 0) {
        const wakeScale = enemy.model.qCfg && enemy.model.qCfg.wakeIntervalScale ? enemy.model.qCfg.wakeIntervalScale : 1;
        enemy.wakeTimer = cfg.wakeInterval * wakeScale;
        projectiles.spawnWake(root.position.x, root.position.z - (enemy.kind === 'landing_craft' ? 4.8 : 2.6));
      }

      if (root.position.z >= cfg.shoreStopZ) {
        root.position.z = cfg.shoreStopZ;
        enemy.state = 'dropping';
      }
    } else if (enemy.state === 'dropping') {
      if (enemy.dropsRemaining > 0) {
        enemy.dropTimer -= dt;
        if (enemy.dropTimer <= 0) {
          enemy.dropTimer = cfg.dropInterval;
          const idx = cfg.dropCount - enemy.dropsRemaining;
          const spread = cfg.dropLateralSpread || ENEMIES.rifle_soldier.dropLateralSpread;
          const offset = cfg.dropCount > 1
            ? (idx - (cfg.dropCount - 1) / 2) * (spread / (cfg.dropCount - 1))
            : 0;
          spawnSoldier(root.position.x + offset, cfg.dropSpawnZ, {
            hpMultiplier: enemy.hpMultiplier || 1,
            dmgMultiplier: enemy.dmgMultiplier ?? 1,
            rewardMultiplier: enemy.rewardMultiplier ?? 1,
            ignoreCap: true,
            fromWater: false,
          });
          enemy.dropsRemaining -= 1;
        }
      } else {
        enemy.waitTimer -= dt;
        if (enemy.waitTimer <= 0) {
          enemy.state = 'retreating';
        }
      }
    } else if (enemy.state === 'retreating') {
      root.rotation.y = Math.PI;
      root.position.z -= cfg.retreatSpeed * dt;

      enemy.wakeTimer -= dt;
      if (enemy.wakeTimer <= 0) {
        const wakeScale = enemy.model.qCfg && enemy.model.qCfg.wakeIntervalScale ? enemy.model.qCfg.wakeIntervalScale : 1;
        enemy.wakeTimer = cfg.wakeInterval * wakeScale;
        projectiles.spawnWake(root.position.x, root.position.z + (enemy.kind === 'landing_craft' ? 4.8 : 2.6));
      }

      if (root.position.z <= (cfg.retreatDespawnZ ?? -66)) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
    }
  }

  function shortestAngleDelta(from, to) {
    let diff = (to - from + Math.PI) % (Math.PI * 2);
    if (diff < 0) diff += Math.PI * 2;
    return diff - Math.PI;
  }

  const tmpMuzzleWorld = new THREE.Vector3();

  function updateGroundVehicle(enemy, dt, elapsed = 0) {
    const root = enemy.model.root;
    const cfg = enemy.cfg;
    const spec = enemy.model.spec || null;
    const hullGroup = enemy.model.hullGroup || root;

    if (enemy.dead) {
      if (enemy.stateTimer === 0 && enemy.model.isArticulatedVehicle && spec) {
        enemy.wreckRoll = (Math.random() < 0.5 ? -1 : 1) * randomRange(0.08, 0.16);
        enemy.wreckPitch = randomRange(-0.07, 0.08);
        enemy.speed = 0;
        if (enemy.model.muzzleFlash) enemy.model.muzzleFlash.visible = false;
        if (enemy.model.shadow) enemy.model.shadow.mat.opacity = 0.85;
        for (const mat of enemy.model.flashMaterials) {
          mat.color.setHex(spec.palette.charred);
          mat.emissive.setHex(0x6b2208);
          mat.emissiveIntensity = 0.45;
        }
      }

      enemy.stateTimer += dt;
      const t = Math.min(1, enemy.stateTimer / cfg.deathFadeDuration);

      if (enemy.model.isArticulatedVehicle && spec) {
        // Grounded burning wreck settles onto the sand instead of clipping into it
        hullGroup.rotation.z += (enemy.wreckRoll - hullGroup.rotation.z) * Math.min(1, dt * 8);
        hullGroup.rotation.x += (enemy.wreckPitch - hullGroup.rotation.x) * Math.min(1, dt * 8);
        hullGroup.position.y = -0.05 * Math.min(1, t * 3);
        const ember = Math.max(0, 1 - t * 1.15);
        for (const mat of enemy.model.flashMaterials) {
          mat.emissive.setHex(0x7a2a0a);
          mat.emissiveIntensity = 0.45 * ember;
        }
        enemy.smokeTimer -= dt;
        if (enemy.smokeTimer <= 0 && particles && particles.emitSmokePuff) {
          enemy.smokeTimer = 0.14;
          tmpMuzzleWorld.set(
            root.position.x + randomRange(-0.5, 0.5),
            root.position.y + spec.smokePointY,
            root.position.z + randomRange(-0.5, 0.5),
          );
          particles.emitSmokePuff(tmpMuzzleWorld, enemy.isBoss ? 1.55 : 1.15);
        }
        if (t > 0.78 && enemy.model.shadow) {
          const fade = 1 - (t - 0.78) / 0.22;
          enemy.model.shadow.mat.opacity = 0.85 * fade;
        }
      } else {
        root.position.y -= dt * 0.45;
        root.rotation.z = t * 0.18;
      }

      if (t >= 1) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
      return;
    }

    // Escalating dark engine smoke + embers when alive vehicle armor drops below 48%
    if (enemy.hp > 0 && enemy.hp / enemy.maxHp < 0.48) {
      const smokeY = spec ? spec.smokePointY : (enemy.isBoss ? 2.4 : 1.6);
      emitLowHpDamageSmoke(enemy, dt, smokeY, enemy.isBoss ? 1.15 : 0.82);
    }

    // Smooth steering, acceleration, braking, and wheel/track contact travel
    let step = 0;
    const dx = enemy.targetX - root.position.x;
    const dz = enemy.targetZ - root.position.z;
    const dist = Math.hypot(dx, dz);

    if (enemy.state === 'driving') {
      const stopRadius = spec ? 0.45 : 0.35;
      if (dist <= stopRadius && (!spec || enemy.speed <= 0.6)) {
        enemy.state = 'shooting';
        enemy.speed = 0;
      } else {
        const desiredHeading = Math.atan2(dx, dz);
        if (spec) {
          const headingDelta = shortestAngleDelta(enemy.hullYaw, desiredHeading);
          const maxTurn = spec.turnRate * dt;
          enemy.hullYaw += THREE.MathUtils.clamp(headingDelta, -maxTurn, maxTurn);
          root.rotation.y = enemy.hullYaw;

          // Ease into stop using braking distance v^2 / (2a)
          const brakingSpeed = Math.sqrt(Math.max(0, 2 * spec.deceleration * Math.max(0, dist - 0.2)));
          const targetSpeed = Math.min(cfg.moveSpeed, brakingSpeed);
          if (targetSpeed > enemy.speed) {
            enemy.speed = Math.min(targetSpeed, enemy.speed + spec.acceleration * dt);
          } else {
            const decelStep = spec.deceleration * dt;
            if (enemy.speed - targetSpeed > 0.4 && enemy.brakePitch !== undefined) {
              enemy.brakePitch += (spec.brakePitchImpulse - enemy.brakePitch) * Math.min(1, dt * 6);
            }
            enemy.speed = Math.max(targetSpeed, enemy.speed - decelStep);
          }
          step = Math.min(dist, enemy.speed * dt);
          const nx = dist > 0.001 ? dx / dist : Math.sin(enemy.hullYaw);
          const nz = dist > 0.001 ? dz / dist : Math.cos(enemy.hullYaw);
          root.position.x += nx * step;
          root.position.z += nz * step;

          if (dist <= stopRadius) {
            enemy.state = 'shooting';
            enemy.speed = 0;
            enemy.brakePitch = spec.brakePitchImpulse;
          }
        } else {
          step = Math.min(dist, cfg.moveSpeed * dt);
          const nx = dx / dist;
          const nz = dz / dist;
          root.position.x += nx * step;
          root.position.z += nz * step;
          root.rotation.y = desiredHeading;
        }
      }
    } else if (spec) {
      enemy.speed = Math.max(0, enemy.speed - spec.deceleration * dt);
    }

    // Distance-synced wheel spin & looping track belt UV scrolling (zero wheel sliding!)
    if (spec && step > 0.0001) {
      if (enemy.model.wheels) {
        const angleDelta = step / spec.wheelRadius;
        for (const w of enemy.model.wheels) {
          w.rotation.x += angleDelta;
        }
        if (enemy.model.syncWheels) {
          enemy.model.syncWheels();
        }
      }
      if (enemy.model.treadMapClone && spec.treadCircumference) {
        const uvDelta = step / spec.treadCircumference;
        enemy.model.treadMapClone.offset.x -= uvDelta;
        if (enemy.model.treadNormalClone) {
          enemy.model.treadNormalClone.offset.x -= uvDelta;
        }
      }
      // Sandy dust kick-up trail behind moving tires / treads (scaled by VEHICLE_QUALITY)
      if (particles && particles.emitSmokePuff) {
        enemy.dustTimer -= dt;
        if (enemy.dustTimer <= 0) {
          const dustScale = enemy.model.qCfg && enemy.model.qCfg.dustIntervalScale ? enemy.model.qCfg.dustIntervalScale : 1;
          enemy.dustTimer = spec.dustInterval * dustScale;
          const backX = -Math.sin(root.rotation.y);
          const backZ = -Math.cos(root.rotation.y);
          const sideX = backZ;
          const sideZ = -backX;
          for (const side of [-1, 1]) {
            tmpMuzzleWorld.set(
              root.position.x + backX * (spec.halfWheelbase * 1.1) + sideX * side * (spec.halfTrack * 0.9),
              root.position.y + 0.16,
              root.position.z + backZ * (spec.halfWheelbase * 1.1) + sideZ * side * (spec.halfTrack * 0.9),
            );
            particles.emitSmokePuff(tmpMuzzleWorld, enemy.isBoss ? 0.85 : (enemy.kind === 'jeep' ? 0.42 : 0.6));
          }
        }
      }
    } else if (!spec && enemy.model.wheels && step > 0) {
      for (const w of enemy.model.wheels) {
        w.rotation.x += dt * cfg.wheelSpinSpeed;
      }
    }

    // 4-point terrain-normal alignment so all wheels/treads hug the beach slope
    if (spec && enemy.model.isArticulatedVehicle) {
      const fwdX = Math.sin(root.rotation.y);
      const fwdZ = Math.cos(root.rotation.y);
      const rightX = fwdZ;
      const rightZ = -fwdX;
      const hwb = spec.halfWheelbase;
      const htr = spec.halfTrack;

      const hFront = Math.max(-0.08, beach.getGroundHeight(root.position.x + fwdX * hwb, root.position.z + fwdZ * hwb));
      const hBack = Math.max(-0.08, beach.getGroundHeight(root.position.x - fwdX * hwb, root.position.z - fwdZ * hwb));
      const hRight = Math.max(-0.08, beach.getGroundHeight(root.position.x + rightX * htr, root.position.z + rightZ * htr));
      const hLeft = Math.max(-0.08, beach.getGroundHeight(root.position.x - rightX * htr, root.position.z - rightZ * htr));

      const avgGroundY = Math.max(0, (hFront + hBack + hRight + hLeft) * 0.25);
      root.position.y = avgGroundY;

      const targetPitch = THREE.MathUtils.clamp(
        -Math.atan2(hFront - hBack, 2 * hwb),
        -spec.maxSlopePitch,
        spec.maxSlopePitch,
      );
      const targetRoll = THREE.MathUtils.clamp(
        Math.atan2(hRight - hLeft, 2 * htr),
        -spec.maxSlopeRoll,
        spec.maxSlopeRoll,
      );

      const tiltFactor = Math.min(1, dt * spec.tiltLerp);
      enemy.hullPitch += (targetPitch - enemy.hullPitch) * tiltFactor;
      enemy.hullRoll += (targetRoll - enemy.hullRoll) * tiltFactor;

      // Damped braking dive & cannon recoil kick + subtle engine/sand vibration
      enemy.brakePitch += (0 - enemy.brakePitch) * Math.min(1, dt * 5.2);
      enemy.recoilPitch += (0 - enemy.recoilPitch) * Math.min(1, dt * 5.6);
      const moveRatio = Math.min(1, enemy.speed / Math.max(0.1, cfg.moveSpeed));
      const bounce = moveRatio * Math.sin(elapsed * spec.suspensionFreq + enemy.suspensionPhase) * spec.suspensionAmp;

      hullGroup.position.y = bounce;
      hullGroup.rotation.x = enemy.hullPitch + enemy.brakePitch + enemy.recoilPitch;
      hullGroup.rotation.z = enemy.hullRoll;

      if (enemy.model.shadow) {
        enemy.model.shadow.mesh.rotation.x = enemy.hullPitch;
        enemy.model.shadow.mesh.rotation.z = enemy.hullRoll;
      }

      // Spring-damped radio whip antenna sway
      if (enemy.model.antennaPivot) {
        const targetSway = moveRatio * -0.22 - enemy.brakePitch * 2.8 - enemy.recoilPitch * 2.2;
        enemy.antennaVel += (targetSway - enemy.antennaSway) * 38 * dt;
        enemy.antennaVel *= Math.max(0, 1 - 6.5 * dt);
        enemy.antennaSway += enemy.antennaVel * dt;
        enemy.model.antennaPivot.rotation.x = enemy.antennaSway;
      }

      // Hydraulic barrel recoil recovery + muzzle flash decay
      if (enemy.model.barrelRecoilGroup) {
        enemy.barrelRecoil += (0 - enemy.barrelRecoil) * Math.min(1, dt * spec.fireBarrelRecovery);
        enemy.model.barrelRecoilGroup.position.z = enemy.barrelBaseZ - enemy.barrelRecoil;
      }
      if (enemy.muzzleFlashTimer > 0) {
        enemy.muzzleFlashTimer -= dt;
        if (enemy.muzzleFlashTimer <= 0 && enemy.model.muzzleFlash) {
          enemy.model.muzzleFlash.visible = false;
        }
      }
    } else {
      root.position.y = Math.max(0, beach.getGroundHeight(root.position.x, root.position.z));
    }

    // Independent smooth turret traversal toward bunker (hull never snaps!)
    const [bx, by, bz] = BASE_CONFIG.hitTargetPos;
    const aimYaw = Math.atan2(bx - root.position.x, bz - root.position.z);

    if (spec && enemy.model.turretPivot) {
      const turretDelta = shortestAngleDelta(enemy.turretWorldYaw, aimYaw);
      const maxTurretStep = spec.turretTurnRate * dt;
      enemy.turretWorldYaw += THREE.MathUtils.clamp(turretDelta, -maxTurretStep, maxTurretStep);
      enemy.model.turretPivot.rotation.y = shortestAngleDelta(root.rotation.y, enemy.turretWorldYaw);

      const alignedToFire = Math.abs(shortestAngleDelta(enemy.turretWorldYaw, aimYaw)) < 0.28;
      if (enemy.state === 'shooting' && alignedToFire) {
        enemy.fireCooldown -= dt;
        if (enemy.fireCooldown <= 0) {
          enemy.fireCooldown = cfg.fireInterval;
          enemy.barrelRecoil = spec.fireRecoilKick;
          enemy.recoilPitch = spec.fireHullPitchKick;
          enemy.antennaVel -= enemy.isBoss ? 2.4 : 1.1;
          enemy.muzzleFlashTimer = spec.muzzleFlashDuration;
          if (enemy.model.muzzleFlash) {
            enemy.model.muzzleFlash.visible = true;
            enemy.model.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
          }

          root.updateMatrixWorld(true);
          if (enemy.model.muzzleAnchor) {
            enemy.model.muzzleAnchor.getWorldPosition(tmpMuzzleWorld);
          } else {
            tmpMuzzleWorld.set(root.position.x, root.position.y + 1.85, root.position.z);
          }

          const scaledDamage = Math.max(1, Math.round(cfg.attackDamage * (enemy.dmgMultiplier ?? 1)));
          const troopHit = onTroopShot ? onTroopShot(scaledDamage) : null;
          const end = troopHit
            ? troopHit.position.clone()
            : new THREE.Vector3(
                bx + randomRange(-BASE_CONFIG.hitSpreadX, BASE_CONFIG.hitSpreadX),
                by + randomRange(-BASE_CONFIG.hitSpreadY, BASE_CONFIG.hitSpreadY),
                bz,
              );
          projectiles.spawnEnemyTracer({
            start: tmpMuzzleWorld.clone(),
            end,
            color: cfg.tracerColor,
            speed: cfg.tracerSpeed,
          });
          if (particles && particles.emitSmokePuff) {
            particles.emitSmokePuff(tmpMuzzleWorld, enemy.isBoss ? 1.2 : (enemy.kind === 'jeep' ? 0.38 : 0.85));
            if (enemy.kind !== 'jeep') {
              const blastDust = root.position.clone();
              blastDust.y += 0.25;
              particles.emitSmokePuff(blastDust, enemy.isBoss ? 1.35 : 0.9);
            }
          }
          if (!troopHit && onBaseDamage) {
            onBaseDamage(scaledDamage);
          }
        }
      }
    } else if (enemy.state === 'shooting') {
      if (enemy.model.turretPivot) {
        enemy.model.turretPivot.rotation.y = aimYaw - root.rotation.y;
      } else {
        root.rotation.y = aimYaw;
      }

      enemy.fireCooldown -= dt;
      if (enemy.fireCooldown <= 0) {
        enemy.fireCooldown = cfg.fireInterval;
        const startY = enemy.kind === 'siege_tank' ? 2.65 : (enemy.kind === 'tank' ? 1.85 : 1.9);
        const fwd = enemy.kind === 'siege_tank' ? 3.5 : (enemy.kind === 'tank' ? 2.4 : 1.2);
        const prevY = root.rotation.y;
        root.rotation.y = aimYaw;
        fireEnemyShot(root, startY, fwd, cfg, enemy.dmgMultiplier ?? 1);
        if (particles && particles.emitSmokePuff) {
          tmpMuzzleWorld.set(
            root.position.x + Math.sin(aimYaw) * fwd,
            root.position.y + startY,
            root.position.z + Math.cos(aimYaw) * fwd,
          );
          particles.emitSmokePuff(tmpMuzzleWorld, enemy.isBoss ? 1.2 : (enemy.kind === 'jeep' ? 0.38 : 0.85));
          if (enemy.kind !== 'jeep') {
            particles.emitSmokePuff(new THREE.Vector3(root.position.x, root.position.y + 0.25, root.position.z), enemy.isBoss ? 1.35 : 0.9);
          }
        }
        root.rotation.y = prevY;
      }
    }
  }

  function updateHelicopter(enemy, dt, elapsed) {
    const root = enemy.model.root;
    const cfg = enemy.cfg;

    if (enemy.model.mainRotor) {
      enemy.model.mainRotor.rotation.y += dt * cfg.rotorSpeed;
    }
    if (enemy.model.tailRotor) {
      enemy.model.tailRotor.rotation.x += dt * cfg.rotorSpeed * 1.4;
    }

    if (enemy.dead) {
      enemy.stateTimer += dt;
      const t = Math.min(1, enemy.stateTimer / cfg.crashDuration);
      root.position.y -= dt * 8.5;
      root.rotation.y += dt * 4.5;
      root.rotation.z = t * 0.65;
      emitSinkOrCrashSmoke(enemy, dt, 0.2, enemy.isBoss ? 1.5 : 1.0);
      if (t >= 1 || root.position.y < -1.5) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
      return;
    }

    const dx = enemy.targetX - root.position.x;
    const dy = enemy.targetY - root.position.y;
    const dz = enemy.targetZ - root.position.z;
    const dist = Math.hypot(dx, dy, dz);
    let moveVx = 0;
    let moveVz = 0;

    if (dist > 0.6) {
      const step = Math.min(dist, cfg.moveSpeed * dt);
      moveVx = (dx / dist) * (step / Math.max(dt, 0.001));
      moveVz = (dz / dist) * (step / Math.max(dt, 0.001));
      root.position.x += (dx / dist) * step;
      root.position.y += (dy / dist) * step;
      root.position.z += (dz / dist) * step;
    } else {
      enemy.state = 'hovering';
      enemy.hoverTimer -= dt;
      root.position.y = enemy.targetY + Math.sin(elapsed * 2.2 + enemy.id) * 0.25;
      if (enemy.hoverTimer <= 0) {
        enemy.hoverTimer = randomRange(cfg.hoverPauseMin, cfg.hoverPauseMax);
        enemy.targetX = randomRange(cfg.strafeXMin, cfg.strafeXMax);
        enemy.targetY = randomRange(cfg.hoverYMin, cfg.hoverYMax);
        enemy.targetZ = randomRange(cfg.strafeZMin, cfg.strafeZMax);
      }
    }

    const [bx, , bz] = BASE_CONFIG.hitTargetPos;
    root.rotation.y = Math.atan2(bx - root.position.x, bz - root.position.z);

    // Helicopter forward nose-down pitch & lateral bank when translating
    if (enemy.model.bodyGroup) {
      const cosY = Math.cos(root.rotation.y);
      const sinY = Math.sin(root.rotation.y);
      const localFwd = moveVx * sinY + moveVz * cosY;
      const localRight = moveVx * cosY - moveVz * sinY;
      const targetPitch = THREE.MathUtils.clamp((localFwd / Math.max(1, cfg.moveSpeed)) * 0.22, -0.22, 0.24);
      const targetRoll = THREE.MathUtils.clamp((-localRight / Math.max(1, cfg.moveSpeed)) * 0.2, -0.22, 0.22);
      const k = Math.min(1, dt * 5.0);
      enemy.model.bodyGroup.rotation.x += (targetPitch - enemy.model.bodyGroup.rotation.x) * k;
      enemy.model.bodyGroup.rotation.z += (targetRoll - enemy.model.bodyGroup.rotation.z) * k;
    }

    if (enemy.state === 'hovering' || root.position.z > -48) {
      enemy.fireCooldown -= dt;
      if (enemy.fireCooldown <= 0) {
        enemy.fireCooldown = cfg.fireInterval;
        fireEnemyShot(root, -0.35, 1.8, cfg, enemy.dmgMultiplier ?? 1);
      }
    }
  }

  function updatePatrolWarship(enemy, dt, elapsed) {
    const root = enemy.model.root;
    const cfg = enemy.cfg;

    if (enemy.model.radarBar) {
      enemy.model.radarBar.rotation.y += dt * 3.0;
    }

    if (enemy.dead) {
      enemy.sinkTimer += dt;
      const t = Math.min(1, enemy.sinkTimer / cfg.sinkDuration);
      const b = enemy.model.buoyancy;
      root.position.y = -t * (b ? b.sinkDepth : 5.2);
      root.rotation.z = t * (b ? b.sinkRoll : 0.32);
      root.rotation.x = t * (b ? b.sinkPitch : -0.16);
      emitSinkOrCrashSmoke(enemy, dt, 2.2, enemy.isBoss ? 1.65 : 1.2);
      if (t >= 1) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
      return;
    }

    applyWaveBuoyancy(enemy, dt, elapsed);
    emitLowHpDamageSmoke(enemy, dt, enemy.isBoss ? 3.2 : 2.2, enemy.isBoss ? 1.35 : 1.0);

    if (enemy.state === 'approaching') {
      root.position.z += cfg.approachSpeed * dt;
      root.rotation.y = 0;
      if (root.position.z >= enemy.patrolZ) {
        root.position.z = enemy.patrolZ;
        enemy.state = 'patrolling';
      }
    } else if (enemy.state === 'patrolling') {
      root.position.x += enemy.patrolDir * cfg.patrolSpeed * dt;
      if (root.position.x >= cfg.patrolXMax) {
        root.position.x = cfg.patrolXMax;
        enemy.patrolDir = -1;
      } else if (root.position.x <= cfg.patrolXMin) {
        root.position.x = cfg.patrolXMin;
        enemy.patrolDir = 1;
      }
      const targetYaw = enemy.patrolDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      root.rotation.y += (targetYaw - root.rotation.y) * Math.min(1, dt * 3.2);
    }

    enemy.wakeTimer -= dt;
    if (enemy.wakeTimer <= 0) {
      enemy.wakeTimer = cfg.wakeInterval;
      const sternX = root.position.x - Math.sin(root.rotation.y) * 7.0;
      const sternZ = root.position.z - Math.cos(root.rotation.y) * 7.0;
      projectiles.spawnWake(sternX, sternZ, sampleWaterY(sternX, sternZ, elapsed));
    }

    // Smooth turret tracking + recoil recovery on deck turrets
    const [bx, by, bz] = BASE_CONFIG.hitTargetPos;
    const worldAimYaw = Math.atan2(bx - root.position.x, bz - root.position.z);
    const localAimYaw = shortestAngleDelta(root.rotation.y, worldAimYaw);
    const b = enemy.model.buoyancy;
    const deckTurrets = enemy.model.deckTurrets;

    if (deckTurrets) {
      for (const dtObj of deckTurrets) {
        const delta = shortestAngleDelta(dtObj.pivot.rotation.y, localAimYaw);
        const maxStep = (b?.turretTurnRate || 1.6) * dt;
        dtObj.pivot.rotation.y += THREE.MathUtils.clamp(delta, -maxStep, maxStep);
        if (dtObj.recoil > 0) {
          dtObj.recoil = Math.max(0, dtObj.recoil - dt * (b?.recoilRecovery || 5.0));
          dtObj.recoilGroup.position.z = dtObj.baseRecoilZ - dtObj.recoil;
        }
        if (dtObj.flashTimer > 0) {
          dtObj.flashTimer -= dt;
          if (dtObj.flashTimer <= 0 && dtObj.muzzleFlash) {
            dtObj.muzzleFlash.visible = false;
          }
        }
      }
    } else {
      if (enemy.model.frontTurretPivot) {
        enemy.model.frontTurretPivot.rotation.y = worldAimYaw - root.rotation.y;
      }
      if (enemy.model.rearTurretPivot) {
        enemy.model.rearTurretPivot.rotation.y = worldAimYaw - root.rotation.y;
      }
    }

    if (enemy.state === 'patrolling' || root.position.z > -72) {
      enemy.fireCooldown -= dt;
      if (enemy.fireCooldown <= 0) {
        enemy.fireCooldown = cfg.fireInterval;
        const idx = enemy.nextTurret % 2;
        enemy.nextTurret += 1;
        root.updateMatrixWorld(true);
        const muzzleStart = new THREE.Vector3(0, 0.15, 2.7);
        if (deckTurrets && deckTurrets[idx]) {
          const dtObj = deckTurrets[idx];
          dtObj.recoil = b?.recoilKick || 0.36;
          dtObj.flashTimer = b?.flashDuration || 0.12;
          if (dtObj.muzzleFlash) {
            dtObj.muzzleFlash.visible = true;
            dtObj.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
          }
          dtObj.muzzleAnchor.getWorldPosition(muzzleStart);
        } else {
          const activeTurret = idx === 0
            ? enemy.model.frontTurretPivot
            : enemy.model.rearTurretPivot;
          if (activeTurret) {
            activeTurret.localToWorld(muzzleStart);
          } else {
            muzzleStart.set(root.position.x, root.position.y + 3.2, root.position.z);
          }
        }

        const scaledDamage = Math.max(1, Math.round(cfg.attackDamage * (enemy.dmgMultiplier ?? 1)));
        const troopHit = onTroopShot ? onTroopShot(scaledDamage) : null;
        const end = troopHit
          ? troopHit.position.clone()
          : new THREE.Vector3(
              bx + randomRange(-BASE_CONFIG.hitSpreadX, BASE_CONFIG.hitSpreadX),
              by + randomRange(-BASE_CONFIG.hitSpreadY, BASE_CONFIG.hitSpreadY),
              bz,
            );
        projectiles.spawnEnemyTracer({
          start: muzzleStart,
          end,
          color: cfg.tracerColor,
          speed: cfg.tracerSpeed,
        });
        if (particles && particles.emitSmokePuff) {
          particles.emitSmokePuff(muzzleStart, enemy.isBoss ? 1.25 : 0.85);
        }
        if (!troopHit && onBaseDamage) {
          onBaseDamage(scaledDamage);
        }
      }
    }
  }

  function enforceLiveDomainBounds(enemy, elapsed) {
    if (!enemy || enemy.dead || !enemies.has(enemy.id)) return;
    const pos = enemy.model.root.position;
    const cfg = enemy.cfg;
    if (enemy.kind === 'soldier' || enemy.kind === 'heavy_gunner') {
      if (enemy.state !== 'parachuting') {
        const rawGroundY = beach.getGroundHeight(pos.x, pos.z);
        const minY = enemy.fromWater
          ? Math.max(cfg.wadeMaxDepth ?? -0.75, rawGroundY)
          : Math.max(0, rawGroundY);
        if (pos.y < minY) pos.y = minY;
      }
      pos.x = THREE.MathUtils.clamp(pos.x, -22, 22);
    } else if (enemy.kind === 'jeep' || enemy.kind === 'tank' || enemy.kind === 'siege_tank') {
      const minY = Math.max(0, beach.getGroundHeight(pos.x, pos.z));
      if (pos.y < minY) pos.y = minY;
      pos.x = THREE.MathUtils.clamp(pos.x, -22, 22);
    } else if (
      enemy.kind === 'boat' ||
      enemy.kind === 'landing_craft' ||
      enemy.kind === 'patrol_warship' ||
      enemy.kind === 'armed_warship' ||
      enemy.kind === 'battleship'
    ) {
      const waterY = sampleWaterY(pos.x, pos.z, elapsed);
      if (Math.abs(pos.y - waterY) > 1.5) {
        pos.y = waterY;
      }
      pos.x = THREE.MathUtils.clamp(pos.x, -30, 30);
    } else if (
      enemy.kind === 'dogfighter' ||
      enemy.kind === 'fighter_jet' ||
      enemy.kind === 'helicopter' ||
      enemy.kind === 'gunship'
    ) {
      if (pos.y < 6.5) pos.y = 6.5;
      pos.x = THREE.MathUtils.clamp(pos.x, -26, 26);
    }
  }

  function update(dt, elapsed, { spawningEnabled = true, camera = null } = {}) {
    if (spawningEnabled) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnSpeedboat();
        spawnTimer = STEP3_SPAWN_CONFIG.interval;
      }
    }

    for (const enemy of [...enemies.values()]) {
      if (enemy.flashTimer > 0) {
        enemy.flashTimer -= dt;
        if (enemy.flashTimer <= 0 && !(enemy.dead && enemy.model.isArticulatedVehicle)) {
          for (const mat of enemy.model.flashMaterials) {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
        }
      }
      if (enemy.flinchZ) {
        enemy.flinchZ *= Math.max(0, 1 - dt * 12);
        if (Math.abs(enemy.flinchZ) < 0.002) enemy.flinchZ = 0;
        if (enemy.model && enemy.model.visual) {
          enemy.model.visual.position.z = enemy.flinchZ;
        }
      }

      if (camera && enemy.model.healthBar.group.visible) {
        enemy.model.healthBar.group.lookAt(camera.position);
      }

      if (enemy.kind === 'soldier' || enemy.kind === 'heavy_gunner') {
        updateFootUnit(enemy, dt, elapsed);
      } else if (enemy.kind === 'boat' || enemy.kind === 'landing_craft') {
        updateVessel(enemy, dt, elapsed);
      } else if (enemy.kind === 'jeep' || enemy.kind === 'tank' || enemy.kind === 'siege_tank') {
        updateGroundVehicle(enemy, dt, elapsed);
      } else if (enemy.kind === 'helicopter') {
        updateHelicopter(enemy, dt, elapsed);
      } else if (enemy.kind === 'patrol_warship' || enemy.kind === 'armed_warship') {
        updatePatrolWarship(enemy, dt, elapsed);
      } else if (enemy.kind === 'dogfighter') {
        updateDogfighter(enemy, dt, elapsed);
      } else if (enemy.kind === 'fighter_jet') {
        updateFighterJet(enemy, dt, elapsed);
      } else if (enemy.kind === 'gunship') {
        updateGunship(enemy, dt, elapsed);
      } else if (enemy.kind === 'battleship') {
        updateBattleship(enemy, dt, elapsed, camera);
      }

      enforceLiveDomainBounds(enemy, elapsed);
    }

    // Update falling jet bombs
    for (let i = fallingBombs.length - 1; i >= 0; i--) {
      const b = fallingBombs[i];
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y -= b.fallSpeed * dt;
      b.mesh.position.z += b.vz * dt;
      if (b.mesh.position.y <= b.targetY) {
        const hitPos = b.mesh.position.clone();
        if (particles && particles.emitBigExplosion) {
          particles.emitBigExplosion(hitPos, 1.3, { shake: 0.18 });
        } else {
          projectiles.spawnSplash(hitPos, new THREE.Vector3(0, 1, 0), 'enemyBoat');
        }
        if (particles && particles.emitGroundDecal) {
          particles.emitGroundDecal(hitPos, 2.2);
        }
        const troopHit = onTroopShot ? onTroopShot(b.damage) : null;
        if (!troopHit && onBaseDamage) {
          onBaseDamage(b.damage);
        }
        enemyGroup.remove(b.mesh);
        fallingBombs.splice(i, 1);
      }
    }
  }

  function updateDogfighter(enemy, dt, elapsed) {
    const root = enemy.model.root;
    const cfg = enemy.cfg;

    if (enemy.model.propPivot) {
      enemy.model.propPivot.rotation.z += dt * cfg.propSpeed;
    }

    if (enemy.dead) {
      enemy.stateTimer += dt;
      const t = Math.min(1, enemy.stateTimer / cfg.crashDuration);
      root.position.y -= dt * 9.5;
      root.rotation.z += dt * 3.8;
      root.rotation.x = t * 0.65;
      emitSinkOrCrashSmoke(enemy, dt, 0.1, 1.0);
      if (t >= 1 || root.position.y < -1.5) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
      return;
    }

    const prevX = root.position.x;
    const prevZ = root.position.z;
    enemy.orbitAngle += dt * cfg.orbitSpeed * enemy.orbitDir;

    const nextX = Math.cos(enemy.orbitAngle) * cfg.orbitRadiusX;
    const nextZ = cfg.orbitCenterZ + Math.sin(enemy.orbitAngle) * cfg.orbitRadiusZ;
    const nextY = cfg.baseAltitude + Math.sin(elapsed * 1.4 + enemy.id) * cfg.altitudeAmp;

    root.position.set(nextX, nextY, nextZ);
    const vx = nextX - prevX;
    const vz = nextZ - prevZ;
    if (Math.hypot(vx, vz) > 0.001) {
      root.rotation.y = Math.atan2(vx, vz);
    }
    root.rotation.z = enemy.orbitDir * cfg.bankAngle;

    enemy.contrailTimer = (enemy.contrailTimer ?? 0) - dt;
    if (enemy.contrailTimer <= 0 && particles && particles.emitContrail) {
      enemy.contrailTimer = 0.09;
      tmpMuzzleWorld.set(
        root.position.x - Math.sin(root.rotation.y) * 2.1,
        root.position.y,
        root.position.z - Math.cos(root.rotation.y) * 2.1,
      );
      particles.emitContrail(tmpMuzzleWorld, 0.45);
    }

    enemy.fireCooldown -= dt;
    if (enemy.fireCooldown <= 0) {
      enemy.fireCooldown = cfg.fireInterval;
      fireEnemyShot(root, -0.35, 1.4, cfg, enemy.dmgMultiplier ?? 1);
    }
  }

  function updateFighterJet(enemy, dt, elapsed) {
    const root = enemy.model.root;
    const cfg = enemy.cfg;

    if (enemy.model.flame) {
      enemy.model.flame.scale.y = 0.85 + Math.sin(elapsed * 42) * 0.2;
    }

    if (enemy.dead) {
      enemy.stateTimer += dt;
      const t = Math.min(1, enemy.stateTimer / cfg.crashDuration);
      root.position.x += enemy.direction * cfg.passSpeed * 0.4 * dt;
      root.position.y -= dt * 11.0;
      root.rotation.z += dt * 3.5;
      root.rotation.x = t * 0.55;
      emitSinkOrCrashSmoke(enemy, dt, 0.1, 1.25);
      if (t >= 1 || root.position.y < -1.5) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
      return;
    }

    enemy.contrailTimer = (enemy.contrailTimer ?? 0) - dt;
    if (enemy.contrailTimer <= 0 && particles && particles.emitContrail) {
      enemy.contrailTimer = 0.055;
      tmpMuzzleWorld.set(
        root.position.x - Math.sin(root.rotation.y) * 3.0,
        root.position.y,
        root.position.z - Math.cos(root.rotation.y) * 3.0,
      );
      particles.emitContrail(tmpMuzzleWorld, 0.72);
    }

    if (enemy.state === 'warning') {
      enemy.stateTimer -= dt;
      const u = 1 - Math.max(0, enemy.stateTimer) / Math.max(0.1, cfg.warningDuration);
      const startX = -enemy.direction * Math.min(cfg.passStartX, 20.0);
      const approachX = startX + enemy.direction * u * 2.0;
      root.position.set(approachX, enemy.passY, enemy.passZ);
      root.rotation.set(0, enemy.direction > 0 ? Math.PI / 2 : -Math.PI / 2, enemy.direction * 0.18);
      if (enemy.stateTimer <= 0) {
        enemy.state = 'bombing_run';
        enemy.droppedBomb = false;
      }
    } else if (enemy.state === 'bombing_run') {
      root.position.x += enemy.direction * cfg.passSpeed * dt;
      root.position.y = enemy.passY + Math.sin(elapsed * 2.5 + enemy.id) * 0.3;
      root.rotation.set(0, enemy.direction > 0 ? Math.PI / 2 : -Math.PI / 2, enemy.direction * 0.14);

      if (!enemy.droppedBomb && Math.abs(root.position.x) <= cfg.bombDropXRange) {
        enemy.droppedBomb = true;
        const bombMesh = new THREE.Mesh(bombGeo, bombMat);
        bombMesh.position.set(root.position.x, root.position.y - 0.7, root.position.z);
        enemyGroup.add(bombMesh);
        const [bx, by, bz] = BASE_CONFIG.hitTargetPos;
        const fallTime = Math.max(0.5, (bombMesh.position.y - by) / cfg.bombFallSpeed);
        fallingBombs.push({
          mesh: bombMesh,
          vx: (bx - bombMesh.position.x) / fallTime,
          vz: (bz - bombMesh.position.z) / fallTime,
          fallSpeed: cfg.bombFallSpeed,
          targetY: by,
          damage: Math.max(1, Math.round(cfg.bombDamage * (enemy.dmgMultiplier ?? 1))),
        });
      }

      if (Math.abs(root.position.x) >= cfg.passStartX) {
        enemy.state = 'cooldown';
        enemy.cooldownTimer = cfg.cooldownBetweenRuns;
        enemy.turnStartZ = THREE.MathUtils.clamp(root.position.z, -54, -42);
      }
    } else if (enemy.state === 'cooldown') {
      enemy.cooldownTimer -= dt;
      const dur = Math.max(0.2, cfg.cooldownBetweenRuns);
      const u = THREE.MathUtils.clamp(1 - enemy.cooldownTimer / dur, 0, 1);
      const turnX = enemy.direction * (cfg.passStartX - Math.sin(u * Math.PI) * 3.5);
      const turnZ = THREE.MathUtils.clamp(
        (enemy.turnStartZ ?? -46) - Math.sin(u * Math.PI) * 12.0,
        -61.5,
        -42.0,
      );
      const turnY = enemy.passY + Math.sin(u * Math.PI) * 1.4;
      const startYaw = enemy.direction > 0 ? Math.PI / 2 : -Math.PI / 2;
      const turnYaw = startYaw + enemy.direction * Math.PI * u;
      root.position.set(turnX, turnY, turnZ);
      root.rotation.set(0, turnYaw, enemy.direction * Math.sin(u * Math.PI) * 0.85);

      if (enemy.cooldownTimer <= 0) {
        enemy.direction = -enemy.direction;
        enemy.passY = randomRange(cfg.passYMin, cfg.passYMax);
        enemy.passZ = randomRange(cfg.passZMin, cfg.passZMax);
        enemy.state = 'warning';
        enemy.stateTimer = cfg.warningDuration;
        if (onAircraftWarning) {
          onAircraftWarning('FIGHTER JET INCOMING!', cfg.warningDuration);
        }
      }
    }
  }

  function updateGunship(enemy, dt, elapsed) {
    updateHelicopter(enemy, dt, elapsed);
    if (enemy.dead) return;
    const cfg = enemy.cfg;
    enemy.supportTimer -= dt;
    if (enemy.supportTimer <= 0) {
      enemy.supportTimer = cfg.supportInterval;
      if (countByKind('soldier') < cfg.supportMaxAlive) {
        for (let i = 0; i < cfg.supportCount; i++) {
          const lane = randomRange(-12, 12);
          spawnFootUnit('rifle_soldier', lane, ENEMIES.rifle_soldier.wadeSpawnZ, {
            hpMultiplier: enemy.hpMultiplier || 1,
            dmgMultiplier: enemy.dmgMultiplier ?? 1,
            rewardMultiplier: enemy.rewardMultiplier ?? 1,
            ignoreCap: true,
            fromWater: true,
          });
        }
      }
    }
  }

  function updateBattleship(enemy, dt, elapsed, camera) {
    const root = enemy.model.root;
    const cfg = enemy.cfg;

    if (enemy.model.radarBar) {
      enemy.model.radarBar.rotation.y += dt * 2.2;
    }

    if (enemy.dead) {
      enemy.sinkTimer += dt;
      const t = Math.min(1, enemy.sinkTimer / cfg.sinkDuration);
      const b = enemy.model.buoyancy;
      root.position.y = -t * (b ? b.sinkDepth : 8.5);
      root.rotation.z = t * (b ? b.sinkRoll : 0.25);
      root.rotation.x = t * (b ? b.sinkPitch : -0.14);
      emitSinkOrCrashSmoke(enemy, dt, 3.6, 2.0);
      if (t >= 1) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
      return;
    }

    applyWaveBuoyancy(enemy, dt, elapsed);
    emitLowHpDamageSmoke(enemy, dt, 4.2, 1.85);

    if (enemy.state === 'approaching') {
      root.position.z += cfg.approachSpeed * dt;
      root.rotation.y = 0;
      if (root.position.z >= enemy.patrolZ) {
        root.position.z = enemy.patrolZ;
        enemy.state = 'patrolling';
      }
    } else if (enemy.state === 'patrolling') {
      root.position.x += enemy.patrolDir * cfg.patrolSpeed * dt;
      if (root.position.x >= cfg.patrolXMax) {
        root.position.x = cfg.patrolXMax;
        enemy.patrolDir = -1;
      } else if (root.position.x <= cfg.patrolXMin) {
        root.position.x = cfg.patrolXMin;
        enemy.patrolDir = 1;
      }
      const targetYaw = enemy.patrolDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      root.rotation.y += (targetYaw - root.rotation.y) * Math.min(1, dt * 2.5);
    }

    enemy.wakeTimer -= dt;
    if (enemy.wakeTimer <= 0) {
      enemy.wakeTimer = cfg.wakeInterval;
      const sternX = root.position.x - Math.sin(root.rotation.y) * 12.2;
      const sternZ = root.position.z - Math.cos(root.rotation.y) * 12.2;
      projectiles.spawnWake(sternX, sternZ, sampleWaterY(sternX, sternZ, elapsed));
    }

    const [bx, by, bz] = BASE_CONFIG.hitTargetPos;
    const worldAimYaw = Math.atan2(bx - root.position.x, bz - root.position.z);

    if (enemy.turrets) {
      root.updateMatrixWorld(true);
      for (const t of enemy.turrets) {
        if (t.flashTimer > 0) {
          t.flashTimer -= dt;
          if (t.flashTimer <= 0 && !t.destroyed) {
            t.mat.emissive.setHex(0x000000);
            t.mat.emissiveIntensity = 0;
          }
        }
        if (camera && t.healthBar.group.visible) {
          t.healthBar.group.lookAt(camera.position);
        }
        if (t.destroyed) continue;

        t.pivot.rotation.y = worldAimYaw - root.rotation.y;
        if (t.recoilGroup && t.recoil > 0) {
          t.recoil = Math.max(0, t.recoil - dt * 4.0);
          t.recoilGroup.position.z = t.baseRecoilZ - t.recoil;
        }
        if (t.flashTimer > 0) {
          t.flashTimer -= dt;
          if (t.flashTimer <= 0 && t.muzzleFlash) {
            t.muzzleFlash.visible = false;
          }
        }
        if (enemy.state === 'patrolling' || root.position.z > -82) {
          t.fireCooldown -= dt;
          if (t.fireCooldown <= 0) {
            t.fireCooldown = cfg.turretFireInterval;
            const muzzleStart = new THREE.Vector3(0, 0.15, 4.4);
            if (t.muzzleAnchor) {
              t.recoil = 0.54;
              t.flashTimer = 0.16;
              if (t.muzzleFlash) {
                t.muzzleFlash.visible = true;
                t.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
              }
              t.muzzleAnchor.getWorldPosition(muzzleStart);
            } else {
              t.pivot.localToWorld(muzzleStart);
            }
            const scaledTurretDmg = Math.max(1, Math.round(cfg.turretDamage * (enemy.dmgMultiplier ?? 1)));
            const troopHit = onTroopShot ? onTroopShot(scaledTurretDmg) : null;
            const end = troopHit
              ? troopHit.position.clone()
              : new THREE.Vector3(
                  bx + randomRange(-BASE_CONFIG.hitSpreadX, BASE_CONFIG.hitSpreadX),
                  by + randomRange(-BASE_CONFIG.hitSpreadY, BASE_CONFIG.hitSpreadY),
                  bz,
                );
            projectiles.spawnEnemyTracer({
              start: muzzleStart,
              end,
              color: cfg.tracerColor,
              speed: cfg.tracerSpeed,
            });
            if (particles && particles.emitSmokePuff) {
              particles.emitSmokePuff(muzzleStart, 1.45);
            }
            if (!troopHit && onBaseDamage) {
              onBaseDamage(scaledTurretDmg);
            }
          }
        }
      }
    }
  }

  function getHitMeshes() {
    const list = [];
    for (const enemy of enemies.values()) {
      if (enemy.dead) continue;
      if (enemy.turrets) {
        for (const t of enemy.turrets) {
          if (!t.destroyed) list.push(t.hitbox);
        }
      }
      list.push(enemy.model.hitbox);
    }
    return list;
  }

  function getBossState() {
    for (const enemy of enemies.values()) {
      if (!enemy.dead && enemy.isBoss) {
        const turretsTotal = enemy.turrets ? enemy.turrets.length : 0;
        const turretsAlive = enemy.turrets
          ? enemy.turrets.filter((t) => !t.destroyed).length
          : 0;
        return {
          active: true,
          id: enemy.id,
          typeId: enemy.typeId,
          name: enemy.cfg.name,
          hp: enemy.hp,
          maxHp: enemy.maxHp,
          turretsAlive,
          turretsTotal,
        };
      }
    }
    return null;
  }

  function getActiveEnemies() {
    const list = [];
    for (const enemy of enemies.values()) {
      if (enemy.dead) continue;
      list.push({
        id: enemy.id,
        typeId: enemy.typeId,
        kind: enemy.kind,
        hp: enemy.hp,
        maxHp: enemy.maxHp,
        position: enemy.model.root.position.clone(),
        dead: false,
      });
    }
    return list;
  }

  function clearAll() {
    for (const enemy of enemies.values()) {
      removeEnemyMesh(enemy);
    }
    enemies.clear();
    for (const b of fallingBombs) {
      enemyGroup.remove(b.mesh);
    }
    fallingBombs.length = 0;
  }

  function reset() {
    clearAll();
    spawnTimer = STEP3_SPAWN_CONFIG.initialDelay;
    laneIndex = 0;
  }

  function getActiveCounts() {
    return {
      boats: countByKind('boat') + countByKind('landing_craft') + countByKind('patrol_warship'),
      soldiers: countByKind('soldier') + countByKind('heavy_gunner'),
      vehicles: countByKind('jeep') + countByKind('tank'),
      aircraft: countByKind('helicopter') + countByKind('dogfighter') + countByKind('fighter_jet'),
    };
  }

  function getEnemyLastHitMeta(enemyId) {
    const enemy = enemies.get(enemyId);
    return enemy ? enemy.lastHitMeta || null : null;
  }

  return {
    update,
    damageEnemy,
    getEnemyLastHitMeta,
    getHitMeshes,
    getActiveEnemies,
    getBossState,
    canSpawn,
    spawnEnemy,
    spawnSpeedboat,
    spawnSoldier,
    getAliveCount,
    clearAll,
    reset,
    getActiveCounts,
  };
}
