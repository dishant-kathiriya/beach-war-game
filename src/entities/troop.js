import * as THREE from 'three';
import { SHOP_CONFIG, TROOP_SLOTS, TROOP_TYPES } from '../data/shop.js';

const PRIORITY_VEHICLE_KINDS = new Set([
  'boat',
  'jeep',
  'landing_craft',
  'tank',
  'patrol_warship',
  'dogfighter',
  'fighter_jet',
  'helicopter',
  'armed_warship',
  'siege_tank',
  'gunship',
  'battleship',
]);

function createTroopHealthBar(width = 0.85, height = 0.12, offsetY = 2.15) {
  const group = new THREE.Group();
  group.position.set(0, offsetY, 0);
  group.visible = false;

  const bgGeo = new THREE.PlaneGeometry(width + 0.06, height + 0.05);
  const bgMat = new THREE.MeshBasicMaterial({
    color: 0x16191f,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const bg = new THREE.Mesh(bgGeo, bgMat);
  group.add(bg);

  const fillGeo = new THREE.PlaneGeometry(width, height);
  fillGeo.translate(width / 2, 0, 0);
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0x5be370,
    side: THREE.DoubleSide,
  });
  const fill = new THREE.Mesh(fillGeo, fillMat);
  fill.position.set(-width / 2, 0, 0.01);
  group.add(fill);

  function setRatio(ratio) {
    const clamped = THREE.MathUtils.clamp(ratio, 0, 1);
    group.visible = clamped < 1 && clamped > 0;
    fill.scale.x = Math.max(0.001, clamped);
    if (clamped > 0.55) {
      fillMat.color.setHex(0x5be370);
    } else if (clamped > 0.25) {
      fillMat.color.setHex(0xf4b942);
    } else {
      fillMat.color.setHex(0xff5242);
    }
  }

  return { group, setRatio, bgGeo, bgMat, fillGeo, fillMat };
}

function createTroopModel(cfg, id) {
  const root = new THREE.Group();
  root.name = `AlliedTroop_${cfg.id}_${id}`;
  const c = cfg.colors;
  const mats = [];

  function mat(color, roughness = 0.8, metalness = 0.1) {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    mats.push(m);
    return m;
  }

  const uniformMat = mat(c.uniform);
  const helmetMat = mat(c.helmet, 0.65, 0.25);
  const skinMat = mat(c.skin, 0.78, 0.02);
  const bootMat = mat(0x2d2926, 0.9, 0.05);

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.24), uniformMat);
  legs.position.y = 0.36;
  legs.castShadow = true;
  root.add(legs);

  const boots = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.3), bootMat);
  boots.position.y = 0.07;
  root.add(boots);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.28), uniformMat);
  torso.position.y = 1.03;
  torso.castShadow = true;
  torso.receiveShadow = true;
  root.add(torso);

  // Tactical plate carrier vest, shoulder pads & field backpack for stronger silhouette
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.33), helmetMat);
  vest.position.set(0, 1.06, 0);
  root.add(vest);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.18), bootMat);
  pack.position.set(0, 1.08, 0.21);
  root.add(pack);

  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.22), helmetMat);
    pad.position.set(side * 0.29, 1.24, 0);
    root.add(pad);
  }

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skinMat);
  head.position.y = 1.48;
  head.castShadow = true;
  root.add(head);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.36), helmetMat);
  helmet.position.y = 1.63;
  helmet.castShadow = true;
  root.add(helmet);

  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.1), helmetMat);
  brim.position.set(0, 1.56, -0.2);
  root.add(brim);

  // Role-specific silhouette prop facing -Z (toward the sea)
  if (cfg.id === 'rocket_soldier') {
    const tubeMat = mat(c.weapon, 0.55, 0.4);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.08, 8), tubeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0.28, 1.28, -0.15);
    tube.castShadow = true;
    root.add(tube);
  } else if (cfg.id === 'medic') {
    const badgeMat = mat(c.badge, 0.4, 0.1);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.05), badgeMat);
    crossV.position.set(0, 1.1, 0.16);
    root.add(crossV);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.05), badgeMat);
    crossH.position.set(0, 1.1, 0.16);
    root.add(crossH);
    const helmetCross = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.04), badgeMat);
    helmetCross.position.set(0, 1.63, -0.19);
    root.add(helmetCross);
  } else {
    const weaponLen = cfg.id === 'sniper' ? 1.25 : 0.88;
    const weaponMat = mat(c.weapon, 0.45, 0.65);
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.09, weaponLen), weaponMat);
    gun.position.set(0.18, 1.14, -weaponLen * 0.42);
    gun.castShadow = true;
    root.add(gun);
  }

  const healthBar = createTroopHealthBar();
  root.add(healthBar.group);

  return { root, healthBar, mats };
}

export function createTroopManager({ scene, enemies, projectiles, modelLib = null }) {
  const troopGroup = new THREE.Group();
  troopGroup.name = 'AlliedTroops';
  scene.add(troopGroup);

  // Fixed slot array — null means the slot is free
  const slots = TROOP_SLOTS.map(() => null);
  const dyingTroops = [];
  const healPulses = [];
  let nextId = 1;

  const healRingGeo = new THREE.RingGeometry(0.42, 0.68, 20);
  healRingGeo.rotateX(-Math.PI / 2);

  function findFreeSlotIndex() {
    for (let i = 0; i < slots.length; i++) {
      if (slots[i] === null) return i;
    }
    return -1;
  }

  function hasFreeSlot() {
    return findFreeSlotIndex() !== -1;
  }

  function getOccupiedSlots() {
    let count = 0;
    for (const t of slots) {
      if (t !== null) count++;
    }
    return count;
  }

  function getFreeSlotCount() {
    return slots.length - getOccupiedSlots();
  }

  function getMaxSlots() {
    return slots.length;
  }

  function disposeTroopModel(troop) {
    troopGroup.remove(troop.model.root);
    troop.model.healthBar.bgGeo.dispose();
    troop.model.healthBar.bgMat.dispose();
    troop.model.healthBar.fillGeo.dispose();
    troop.model.healthBar.fillMat.dispose();
    for (const m of troop.model.mats) m.dispose();
    if (troop.model.anim && troop.model.anim.dispose) {
      troop.model.anim.dispose();
    }
  }

  function spawnHealPulse(position) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x5be370,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(healRingGeo, mat);
    mesh.position.set(position.x, position.y + 0.14, position.z);
    troopGroup.add(mesh);
    healPulses.push({ mesh, age: 0, life: 0.65 });
  }

  function hireTroop(typeId) {
    const cfg = TROOP_TYPES[typeId];
    if (!cfg) return null;
    const slotIndex = findFreeSlotIndex();
    if (slotIndex === -1) return null;

    const id = nextId++;
    let model;
    if (modelLib && modelLib.isAlliedSoldierReady && modelLib.isAlliedSoldierReady()) {
      const animated = modelLib.instantiateAlliedSoldier(typeId);
      if (animated) {
        const root = new THREE.Group();
        root.name = `AlliedTroopGLTF_${cfg.id}_${id}`;
        // Rotate PI so allied soldier faces -Z toward the sea
        animated.scene.rotation.y = Math.PI;
        root.add(animated.scene);
        const healthBar = createTroopHealthBar();
        root.add(healthBar.group);
        model = { root, healthBar, mats: animated.flashMaterials, anim: animated };
      } else {
        model = createTroopModel(cfg, id);
      }
    } else {
      model = createTroopModel(cfg, id);
    }
    const [x, y, z] = TROOP_SLOTS[slotIndex];
    model.root.traverse((obj) => {
      if (obj.isMesh) obj.frustumCulled = false;
    });
    model.root.position.set(x, y, z);
    troopGroup.add(model.root);

    const troop = {
      id,
      typeId,
      slotIndex,
      cfg,
      hp: cfg.health,
      maxHp: cfg.health,
      dead: false,
      actionCooldown: 0.3 + Math.random() * 0.4,
      flashTimer: 0,
      deathTimer: 0,
      baseY: y,
      breathPhase: Math.random() * Math.PI * 2,
      recoilKick: 0,
      model,
    };

    slots[slotIndex] = troop;
    return troop;
  }

  function damageTroop(troopId, amount) {
    let found = null;
    for (let i = 0; i < slots.length; i++) {
      if (slots[i] && slots[i].id === troopId) {
        found = slots[i];
        break;
      }
    }
    if (!found || found.dead) return false;

    found.hp = Math.max(0, found.hp - amount);
    found.flashTimer = 0.1;
    found.model.healthBar.setRatio(found.hp / found.maxHp);

    for (const m of found.model.mats) {
      m.emissive.setHex(0xff5a4a);
      m.emissiveIntensity = 0.5;
    }

    if (found.hp <= 0) {
      found.dead = true;
      found.deathTimer = 0;
      found.model.healthBar.group.visible = false;
      if (found.model.anim) {
        found.model.anim.play('death', { force: true });
      }
      // Free the slot immediately when the troop dies
      slots[found.slotIndex] = null;
      dyingTroops.push(found);
      return true;
    }

    return false;
  }

  function damageRandomTroop(amount) {
    const alive = slots.filter((t) => t !== null && !t.dead);
    if (alive.length === 0) return null;
    const pick = alive[Math.floor(Math.random() * alive.length)];
    const hitPos = pick.model.root.position.clone();
    hitPos.y += 1.15;
    damageTroop(pick.id, amount);
    return { id: pick.id, position: hitPos };
  }

  function pickEnemyTarget(troop, list) {
    const myPos = troop.model.root.position;
    const maxRange = troop.cfg.range || 60;
    const inRange = [];

    for (const e of list) {
      if (e.dead) continue;
      const dist = myPos.distanceTo(e.position);
      if (dist <= maxRange) {
        inRange.push({ enemy: e, dist });
      }
    }
    if (inRange.length === 0) return null;

    if (troop.cfg.targetMode === 'nearest_soldier') {
      const soldiers = inRange.filter((i) => i.enemy.kind === 'soldier');
      const pool = soldiers.length > 0 ? soldiers : inRange;
      pool.sort((a, b) => a.dist - b.dist);
      return pool[0].enemy;
    }

    if (troop.cfg.targetMode === 'gunner_then_threat') {
      const gunners = inRange.filter((i) => i.enemy.kind === 'heavy_gunner');
      const pool = gunners.length > 0 ? gunners : inRange;
      pool.sort((a, b) => b.enemy.hp - a.enemy.hp || a.dist - b.dist);
      return pool[0].enemy;
    }

    if (troop.cfg.targetMode === 'boat_then_vehicle') {
      const heavy = inRange.filter((i) => PRIORITY_VEHICLE_KINDS.has(i.enemy.kind));
      const pool = heavy.length > 0 ? heavy : inRange;
      pool.sort((a, b) => a.dist - b.dist);
      return pool[0].enemy;
    }

    inRange.sort((a, b) => a.dist - b.dist);
    return inRange[0].enemy;
  }

  function performMedicHeal(medic) {
    const myPos = medic.model.root.position;
    let best = null;
    let bestRatio = 1;

    for (const t of slots) {
      if (!t || t.dead || t.hp >= t.maxHp) continue;
      const dist = myPos.distanceTo(t.model.root.position);
      if (dist > medic.cfg.healRadius) continue;
      const ratio = t.hp / t.maxHp;
      if (ratio < bestRatio) {
        bestRatio = ratio;
        best = t;
      }
    }

    if (!best) return false;
    best.hp = Math.min(best.maxHp, best.hp + medic.cfg.healAmount);
    best.model.healthBar.setRatio(best.hp / best.maxHp);
    spawnHealPulse(best.model.root.position);
    return true;
  }

  function update(dt, _elapsed, { active = true, camera = null } = {}) {
    const activeEnemies = active && enemies && enemies.getActiveEnemies
      ? enemies.getActiveEnemies()
      : [];

    for (const troop of slots) {
      if (!troop || troop.dead) continue;
      if (troop.model.anim) {
        troop.model.anim.mixer.update(dt);
      }

      if (troop.flashTimer > 0) {
        troop.flashTimer -= dt;
        if (troop.flashTimer <= 0) {
          for (const m of troop.model.mats) {
            m.emissive.setHex(0x000000);
            m.emissiveIntensity = 0;
          }
        }
      }

      if (camera && troop.model.healthBar.group.visible) {
        troop.model.healthBar.group.lookAt(camera.position);
      }

      // Procedural breathing idle bob & firing recoil recovery so troops feel alive
      troop.breathPhase += dt * 2.4;
      troop.recoilKick = Math.max(0, troop.recoilKick - dt * 6.5);
      troop.model.root.position.y = troop.baseY + Math.sin(troop.breathPhase) * 0.018;
      troop.model.root.rotation.x = active ? (-0.045 + troop.recoilKick * 0.14) : 0;

      if (!active) continue;

      troop.actionCooldown -= dt;
      if (troop.actionCooldown > 0) continue;

      if (troop.cfg.targetMode === 'heal') {
        if (performMedicHeal(troop)) {
          troop.actionCooldown = troop.cfg.healInterval;
        } else {
          troop.actionCooldown = 0.4;
        }
        continue;
      }

      const target = pickEnemyTarget(troop, activeEnemies);
      if (!target) {
        troop.actionCooldown = 0.25;
        continue;
      }

      troop.actionCooldown = troop.cfg.fireInterval;
      troop.recoilKick = 1.0;
      if (troop.model.anim) {
        troop.model.anim.play('shoot', { force: true });
      }
      const myPos = troop.model.root.position;
      const targetPos = target.position.clone();
      targetPos.y += target.kind === 'boat' ? 0.9 : 1.05;

      const aimYaw = Math.atan2(myPos.x - targetPos.x, myPos.z - targetPos.z);
      troop.model.root.rotation.y = aimYaw;

      const start = new THREE.Vector3(
        myPos.x - Math.sin(aimYaw) * 0.6,
        myPos.y + 1.22,
        myPos.z - Math.cos(aimYaw) * 0.6,
      );
      if (projectiles && projectiles.spawnEnemyTracer) {
        projectiles.spawnEnemyTracer({
          start,
          end: targetPos,
          color: troop.cfg.tracerColor,
          speed: troop.cfg.tracerSpeed,
        });
      }

      if (enemies && enemies.damageEnemy) {
        let damageType = 'bullet';
        let multiplier = 1;
        if (troop.cfg.id === 'rocket_soldier') {
          const isAir =
            target.kind === 'dogfighter' ||
            target.kind === 'fighter_jet' ||
            target.kind === 'helicopter' ||
            target.kind === 'gunship';
          damageType = isAir ? 'anti_air' : 'rocket';
          if (isAir && troop.cfg.antiAirMultiplier) {
            multiplier = troop.cfg.antiAirMultiplier;
          }
        }
        enemies.damageEnemy(target.id, troop.cfg.damage, targetPos, { damageType, multiplier });
      }
    }

    for (let i = dyingTroops.length - 1; i >= 0; i--) {
      const troop = dyingTroops[i];
      troop.deathTimer += dt;
      const t = Math.min(1, troop.deathTimer / SHOP_CONFIG.troopDeathFadeDuration);
      troop.model.root.rotation.x = t * (Math.PI * 0.48);
      troop.model.root.position.y -= dt * 0.25;
      if (t >= 1) {
        disposeTroopModel(troop);
        dyingTroops.splice(i, 1);
      }
    }

    for (let i = healPulses.length - 1; i >= 0; i--) {
      const p = healPulses[i];
      p.age += dt;
      if (p.age >= p.life) {
        troopGroup.remove(p.mesh);
        p.mesh.material.dispose();
        healPulses.splice(i, 1);
        continue;
      }
      const t = p.age / p.life;
      p.mesh.scale.setScalar(1 + t * 1.9);
      p.mesh.material.opacity = 0.85 * (1 - t);
    }
  }

  function reset() {
    for (let i = 0; i < slots.length; i++) {
      if (slots[i]) {
        disposeTroopModel(slots[i]);
        slots[i] = null;
      }
    }
    for (const troop of dyingTroops) disposeTroopModel(troop);
    dyingTroops.length = 0;

    for (const p of healPulses) {
      troopGroup.remove(p.mesh);
      p.mesh.material.dispose();
    }
    healPulses.length = 0;
  }

  function getState() {
    const alive = slots
      .filter((t) => t !== null && !t.dead)
      .map((t) => ({ id: t.id, typeId: t.typeId, slotIndex: t.slotIndex, hp: t.hp, maxHp: t.maxHp }));
    return {
      occupied: alive.length,
      free: slots.length - alive.length,
      maxSlots: slots.length,
      troops: alive,
    };
  }

  return {
    hireTroop,
    damageTroop,
    damageRandomTroop,
    hasFreeSlot,
    getOccupiedSlots,
    getFreeSlotCount,
    getMaxSlots,
    update,
    reset,
    getState,
  };
}
