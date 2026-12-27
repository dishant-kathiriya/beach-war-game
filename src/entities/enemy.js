import * as THREE from 'three';
import { SCENE_CONFIG } from '../data/scene.js';
import { AIM_CONFIG } from '../data/weapons.js';
import {
  BASE_CONFIG,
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

function createSoldierModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `RifleSoldier_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];

  function makeMat(color, roughness = 0.85, metalness = 0.08) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  }

  const uniformMat = makeMat(c.uniform);
  const helmetMat = makeMat(c.helmet, 0.72, 0.22);
  const skinMat = makeMat(c.skin, 0.78, 0.02);
  const bootsMat = makeMat(c.boots, 0.9, 0.05);
  const rifleMat = makeMat(c.rifle, 0.48, 0.62);

  // Legs with hip pivots for walk animation
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.14, 0.78, 0);
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 0.18), uniformMat);
  leftLeg.position.y = -0.34;
  leftLeg.castShadow = true;
  leftLegPivot.add(leftLeg);
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.28), bootsMat);
  leftBoot.position.set(0, -0.7, 0.04);
  leftLegPivot.add(leftBoot);
  root.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.14, 0.78, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 0.18), uniformMat);
  rightLeg.position.y = -0.34;
  rightLeg.castShadow = true;
  rightLegPivot.add(rightLeg);
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.28), bootsMat);
  rightBoot.position.set(0, -0.7, 0.04);
  rightLegPivot.add(rightBoot);
  root.add(rightLegPivot);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.26), uniformMat);
  torso.position.y = 1.09;
  torso.castShadow = true;
  torso.receiveShadow = true;
  root.add(torso);

  // Arms + Rifle (aimed forward along +Z toward bunker)
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.42), uniformMat);
  rightArm.position.set(0.26, 1.2, 0.18);
  root.add(rightArm);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.46), uniformMat);
  leftArm.position.set(-0.2, 1.18, 0.22);
  leftArm.rotation.y = 0.22;
  root.add(leftArm);

  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.92), rifleMat);
  rifle.position.set(0.14, 1.18, 0.44);
  rifle.castShadow = true;
  root.add(rifle);

  // Head + Helmet
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skinMat);
  head.position.y = 1.54;
  head.castShadow = true;
  root.add(head);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.36), helmetMat);
  helmet.position.y = 1.68;
  helmet.castShadow = true;
  root.add(helmet);

  // Invisible generous raycast hitbox
  const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitbox = new THREE.Mesh(new THREE.BoxGeometry(...cfg.hitboxSize), hitboxMat);
  hitbox.position.y = cfg.hitboxCenterY;
  hitbox.userData.enemyId = enemyId;
  hitbox.userData.enemyType = 'enemy';
  root.add(hitbox);

  const healthBar = createHealthBar(
    cfg.healthBarWidth,
    cfg.healthBarHeight,
    cfg.healthBarOffsetY,
  );
  root.add(healthBar.group);

  return {
    root,
    hitbox,
    leftLegPivot,
    rightLegPivot,
    healthBar,
    flashMaterials,
  };
}

function createSpeedboatModel(cfg, enemyId) {
  const root = new THREE.Group();
  root.name = `Speedboat_${enemyId}`;
  const c = cfg.colors;
  const flashMaterials = [];

  function makeMat(color, roughness = 0.65, metalness = 0.25) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    flashMaterials.push(mat);
    return mat;
  }

  const hullMat = makeMat(c.hull, 0.55, 0.35);
  const deckMat = makeMat(c.deck, 0.72, 0.2);
  const cabinMat = makeMat(c.cabin, 0.6, 0.3);
  const stripeMat = makeMat(c.stripe, 0.58, 0.2);
  const windowMat = makeMat(c.window, 0.2, 0.65);
  const motorMat = makeMat(c.motor, 0.45, 0.65);

  // Main hull facing +Z toward the beach
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.78, 4.4), hullMat);
  hull.position.set(0, 0.36, -0.2);
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  // Angled bow wedge
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.78, 1.9, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.scale.set(1, 1, 0.44);
  bow.position.set(0, 0.38, 2.55);
  bow.castShadow = true;
  root.add(bow);

  // High-contrast accent stripe for silhouette readability
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.16, 4.2), stripeMat);
  stripe.position.set(0, 0.54, -0.2);
  root.add(stripe);

  // Deck + Cabin + Windshield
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

  // Outboard motor block
  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.8, 0.55), motorMat);
  motor.position.set(0, 0.55, -2.55);
  motor.castShadow = true;
  root.add(motor);

  // Invisible generous raycast hitbox
  const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitbox = new THREE.Mesh(new THREE.BoxGeometry(...cfg.hitboxSize), hitboxMat);
  hitbox.position.y = cfg.hitboxCenterY;
  hitbox.userData.enemyId = enemyId;
  hitbox.userData.enemyType = 'enemyBoat';
  root.add(hitbox);

  const healthBar = createHealthBar(
    cfg.healthBarWidth,
    cfg.healthBarHeight,
    cfg.healthBarOffsetY,
  );
  root.add(healthBar.group);

  return { root, hitbox, healthBar, flashMaterials };
}

export function createEnemyManager({
  scene,
  beach,
  projectiles,
  onBaseDamage,
  onTroopShot,
  onEnemyKilled,
}) {
  const enemyGroup = new THREE.Group();
  enemyGroup.name = 'Enemies';
  scene.add(enemyGroup);

  const enemies = new Map();
  const IMPLEMENTED_TYPES = new Set(['rifle_soldier', 'speedboat']);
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

  function spawnSoldier(dropX, dropZ, { hpMultiplier = 1, ignoreCap = false, fromWater = false } = {}) {
    if (!ignoreCap && countByKind('soldier') >= STEP3_SPAWN_CONFIG.maxActiveSoldiers) return null;

    const cfg = ENEMIES.rifle_soldier;
    const id = nextId++;
    const model = createSoldierModel(cfg, id);

    const startX = clampXToTurretArc(dropX, dropZ, cfg.yawSafetyFactor);
    const startZ = dropZ;
    const rawGroundY = beach.getGroundHeight(startX, startZ);
    const startY = fromWater
      ? Math.max(cfg.wadeMaxDepth, rawGroundY)
      : Math.max(0, rawGroundY);

    // Pick a firing line position guaranteed inside the gun's yaw & pitch limits
    const targetZ = randomRange(cfg.stopZMin, cfg.stopZMax);
    const targetX = clampXToTurretArc(
      startX + randomRange(-2.4, 2.4),
      targetZ,
      cfg.yawSafetyFactor,
      cfg.maxTargetX,
    );

    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));

    model.root.position.set(startX, startY, startZ);
    enemyGroup.add(model.root);

    const entity = {
      id,
      kind: 'soldier',
      hitType: 'enemy',
      hp: scaledHp,
      maxHp: scaledHp,
      dead: false,
      rewardPaid: false,
      state: 'walking',
      stateTimer: 0,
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

  function spawnSpeedboat({ hpMultiplier = 1, laneX = null, ignoreCap = false } = {}) {
    if (!ignoreCap && countByKind('boat') >= STEP3_SPAWN_CONFIG.maxActiveBoats) return null;

    const cfg = ENEMIES.speedboat;
    const id = nextId++;
    const model = createSpeedboatModel(cfg, id);

    const lanes = STEP3_SPAWN_CONFIG.presetLanes;
    const chosenLane = laneX !== null ? laneX : lanes[laneIndex++ % lanes.length];

    const startX = clampXToTurretArc(
      chosenLane,
      cfg.shoreStopZ,
      ENEMIES.rifle_soldier.yawSafetyFactor,
    );

    const scaledHp = Math.max(1, Math.round(cfg.health * hpMultiplier));

    model.root.position.set(startX, 0, cfg.spawnZ);
    enemyGroup.add(model.root);

    const entity = {
      id,
      kind: 'boat',
      hitType: 'enemyBoat',
      hp: scaledHp,
      maxHp: scaledHp,
      hpMultiplier,
      dead: false,
      rewardPaid: false,
      state: 'approaching',
      dropsRemaining: cfg.dropCount,
      dropTimer: 0.25,
      waitTimer: cfg.dropWaitAfter,
      wakeTimer: 0,
      sinkTimer: 0,
      laneX: startX,
      bobPhase: Math.random() * Math.PI * 2,
      flashTimer: 0,
      cfg,
      model,
    };

    enemies.set(id, entity);
    return entity;
  }

  function spawnEnemy(typeId, { hpMultiplier = 1, laneX = null } = {}) {
    if (typeId === 'rifle_soldier') {
      const sCfg = ENEMIES.rifle_soldier;
      const chosenLane =
        laneX !== null
          ? laneX
          : STEP3_SPAWN_CONFIG.presetLanes[laneIndex++ % STEP3_SPAWN_CONFIG.presetLanes.length];
      return spawnSoldier(chosenLane + randomRange(-1.8, 1.8), sCfg.wadeSpawnZ, {
        hpMultiplier,
        ignoreCap: true,
        fromWater: true,
      });
    }
    if (typeId === 'speedboat') {
      return spawnSpeedboat({ hpMultiplier, laneX, ignoreCap: true });
    }
    return null;
  }

  function removeEnemyMesh(enemy) {
    enemyGroup.remove(enemy.model.root);
    enemy.model.hitbox.geometry.dispose();
    enemy.model.hitbox.material.dispose();
    enemy.model.healthBar.bgGeo.dispose();
    enemy.model.healthBar.bgMat.dispose();
    enemy.model.healthBar.fillGeo.dispose();
    enemy.model.healthBar.fillMat.dispose();
    for (const mat of enemy.model.flashMaterials) {
      mat.dispose();
    }
  }

  function damageEnemy(enemyId, amount, hitPoint) {
    const enemy = enemies.get(enemyId);
    if (!enemy || enemy.dead) return false;

    enemy.hp = Math.max(0, enemy.hp - amount);
    enemy.flashTimer = ENEMY_HIT_FX.hitFlashDuration;
    enemy.model.healthBar.setRatio(enemy.hp / enemy.maxHp);

    for (const mat of enemy.model.flashMaterials) {
      mat.emissive.setHex(ENEMY_HIT_FX.hitFlashColor);
      mat.emissiveIntensity = 0.65;
    }

    if (enemy.hp <= 0) {
      enemy.dead = true;
      enemy.state = enemy.kind === 'boat' ? 'sinking' : 'dying';
      enemy.stateTimer = 0;
      enemy.model.healthBar.group.visible = false;

      if (!enemy.rewardPaid) {
        enemy.rewardPaid = true;
        if (onEnemyKilled) {
          onEnemyKilled({
            id: enemy.id,
            kind: enemy.kind,
            reward: enemy.cfg.reward,
            position: enemy.model.root.position.clone(),
          });
        }
      }

      const burstPos = hitPoint
        ? hitPoint.clone()
        : enemy.model.root.position.clone().add(new THREE.Vector3(0, 1.0, 0));
      projectiles.spawnSplash(burstPos, new THREE.Vector3(0, 1, 0), enemy.hitType);
      return true;
    }

    return false;
  }

  function getHitMeshes() {
    const list = [];
    for (const enemy of enemies.values()) {
      if (!enemy.dead) {
        list.push(enemy.model.hitbox);
      }
    }
    return list;
  }

  function updateSoldier(enemy, dt) {
    const root = enemy.model.root;
    const cfg = enemy.cfg;

    if (enemy.dead) {
      enemy.stateTimer += dt;
      const t = Math.min(1, enemy.stateTimer / cfg.deathFadeDuration);
      root.rotation.x = -t * (Math.PI * 0.48);
      root.position.y -= dt * 0.35;
      if (t >= 1) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
      return;
    }

    if (enemy.state === 'walking') {
      const dx = enemy.targetX - root.position.x;
      const dz = enemy.targetZ - root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= 0.15) {
        enemy.state = 'shooting';
        enemy.model.leftLegPivot.rotation.x = 0;
        enemy.model.rightLegPivot.rotation.x = 0;
      } else {
        const step = Math.min(dist, cfg.moveSpeed * dt);
        const nx = dx / dist;
        const nz = dz / dist;
        root.position.x += nx * step;
        root.position.z += nz * step;
        root.rotation.y = Math.atan2(nx, nz);

        enemy.walkPhase += dt * cfg.walkSwingSpeed;
        const swing = Math.sin(enemy.walkPhase) * cfg.walkSwingAmp;
        enemy.model.leftLegPivot.rotation.x = swing;
        enemy.model.rightLegPivot.rotation.x = -swing;
      }

      const rawGroundY = beach.getGroundHeight(root.position.x, root.position.z);
      const groundY = enemy.fromWater
        ? Math.max(cfg.wadeMaxDepth, rawGroundY)
        : Math.max(0, rawGroundY);
      root.position.y = groundY;

      // Subtle wake ripple while wading through shallow water
      if (groundY < 0.04) {
        enemy.wadeWakeTimer -= dt;
        if (enemy.wadeWakeTimer <= 0) {
          enemy.wadeWakeTimer = cfg.wadeWakeInterval;
          projectiles.spawnWake(root.position.x, root.position.z);
        }
      }
    } else if (enemy.state === 'shooting') {
      const [bx, by, bz] = BASE_CONFIG.hitTargetPos;
      root.rotation.y = Math.atan2(bx - root.position.x, bz - root.position.z);

      enemy.fireCooldown -= dt;
      if (enemy.fireCooldown <= 0) {
        enemy.fireCooldown = cfg.fireInterval;
        const start = new THREE.Vector3(
          root.position.x + Math.sin(root.rotation.y) * 0.65,
          root.position.y + 1.2,
          root.position.z + Math.cos(root.rotation.y) * 0.65,
        );
        const troopHit = onTroopShot ? onTroopShot(cfg.attackDamage) : null;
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
          onBaseDamage(cfg.attackDamage);
        }
      }
    }
  }

  function updateBoat(enemy, dt, elapsed) {
    const root = enemy.model.root;
    const cfg = enemy.cfg;

    if (enemy.dead) {
      enemy.sinkTimer += dt;
      const t = Math.min(1, enemy.sinkTimer / cfg.sinkDuration);
      root.position.y = -t * 2.2;
      root.rotation.z = t * 0.42;
      root.rotation.x = -t * 0.25;
      if (t >= 1) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
      return;
    }

    root.position.y = Math.sin(elapsed * cfg.bobSpeed + enemy.bobPhase) * cfg.bobAmp;

    if (enemy.state === 'approaching') {
      root.position.z += cfg.approachSpeed * dt;
      root.rotation.y = 0;

      enemy.wakeTimer -= dt;
      if (enemy.wakeTimer <= 0) {
        enemy.wakeTimer = cfg.wakeInterval;
        projectiles.spawnWake(root.position.x, root.position.z - 2.6);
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
          const offset = (idx - (cfg.dropCount - 1) / 2) * (ENEMIES.rifle_soldier.dropLateralSpread / (cfg.dropCount - 1));
          spawnSoldier(root.position.x + offset, cfg.dropSpawnZ, {
            hpMultiplier: enemy.hpMultiplier || 1,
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
        enemy.wakeTimer = cfg.wakeInterval;
        projectiles.spawnWake(root.position.x, root.position.z + 2.6);
      }

      if (root.position.z <= cfg.spawnZ) {
        removeEnemyMesh(enemy);
        enemies.delete(enemy.id);
      }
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
        if (enemy.flashTimer <= 0) {
          for (const mat of enemy.model.flashMaterials) {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
        }
      }

      if (camera && enemy.model.healthBar.group.visible) {
        enemy.model.healthBar.group.lookAt(camera.position);
      }

      if (enemy.kind === 'soldier') {
        updateSoldier(enemy, dt);
      } else {
        updateBoat(enemy, dt, elapsed);
      }
    }
  }

  function reset() {
    for (const enemy of enemies.values()) {
      removeEnemyMesh(enemy);
    }
    enemies.clear();
    spawnTimer = STEP3_SPAWN_CONFIG.initialDelay;
    laneIndex = 0;
  }

  function getActiveEnemies() {
    const list = [];
    for (const enemy of enemies.values()) {
      if (enemy.dead) continue;
      list.push({
        id: enemy.id,
        kind: enemy.kind,
        hp: enemy.hp,
        maxHp: enemy.maxHp,
        position: enemy.model.root.position.clone(),
        dead: false,
      });
    }
    return list;
  }

  function getActiveCounts() {
    return {
      boats: countByKind('boat'),
      soldiers: countByKind('soldier'),
    };
  }

  return {
    update,
    damageEnemy,
    getHitMeshes,
    getActiveEnemies,
    canSpawn,
    spawnEnemy,
    spawnSpeedboat,
    spawnSoldier,
    getAliveCount,
    reset,
    getActiveCounts,
  };
}
