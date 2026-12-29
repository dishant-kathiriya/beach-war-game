import * as THREE from 'three';
import { SCENE_CONFIG } from '../data/scene.js';
import { AIM_CONFIG, EFFECTS_CONFIG, UPGRADE_CONFIG, WEAPONS } from '../data/weapons.js';
import { TWIN_TURRET_CONFIG } from '../data/models.js';

const LOCAL_FORWARD = new THREE.Vector3(0, 0, -1);
const LOCAL_MUZZLE_OFFSET = new THREE.Vector3(0, TWIN_TURRET_CONFIG.mountY + 0.02, TWIN_TURRET_CONFIG.muzzleZ);
const UP = new THREE.Vector3(0, 1, 0);

export function createCombatSystem({
  camera,
  domElement,
  turret,
  beach,
  ocean,
  enemies,
  projectiles,
  loadout,
  onHit,
  onShot,
  onReload,
}) {
  const baseFov = SCENE_CONFIG.camera.fov;
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2(0, 0);

  const rockSet = new Set(beach.rocks.children);
  const staticTargets = [beach.terrain, ocean.mesh, ...beach.rocks.children];

  function getWeapon() {
    return loadout ? loadout.getActiveWeapon() : WEAPONS.light_mg;
  }

  // Weapon & control state
  let enabled = true;
  let enableGuardTimer = 0;
  let ammo = getWeapon().ammoCapacity;
  let heat = 0;
  let overheated = false;
  let reloading = false;
  let reloadTimer = 0;
  let fireCooldown = 0;
  let firing = false;
  let zooming = false;
  let recoilOffset = 0;
  const barrelRecoils = turret.gunUnits ? turret.gunUnits.map(() => 0) : [];
  let nextBarrelIndex = 0;
  let crosshairRecoil = 0;
  let clamped = false;
  let targetOnEnemy = false;

  // Reusable math objects
  const targetPoint = new THREE.Vector3();
  const pivotWorldPos = new THREE.Vector3();
  const muzzleWorldPos = new THREE.Vector3();
  const muzzleSteadyPos = new THREE.Vector3();
  const muzzleDir = new THREE.Vector3();
  const shotDir = new THREE.Vector3();
  const barrelQuat = new THREE.Quaternion();
  const screenPos = new THREE.Vector3();
  const rightAxis = new THREE.Vector3();
  const upAxis = new THREE.Vector3();
  const glowColor = new THREE.Color(getWeapon().barrelGlowColor);
  const reducedMotionQuery = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  let swayPhase = 0;

  let targetYaw = 0;
  let targetPitch = 0;
  let crosshairX = window.innerWidth * 0.5;
  let crosshairY = window.innerHeight * 0.5;

  function getHitTargets() {
    if (!enemies) return staticTargets;
    const enemyMeshes = enemies.getHitMeshes();
    return enemyMeshes.length > 0 ? enemyMeshes.concat(staticTargets) : staticTargets;
  }

  function classifyHit(object) {
    if (object.userData && object.userData.enemyId !== undefined) {
      return object.userData.enemyType || 'enemy';
    }
    if (object === ocean.mesh) return 'water';
    if (object === beach.terrain) return 'sand';
    if (rockSet.has(object)) return 'rock';
    return 'sand';
  }

  function updatePointer(event) {
    const rect = domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function startReload() {
    const weapon = getWeapon();
    if (!enabled || reloading || ammo >= weapon.ammoCapacity) return;
    reloading = true;
    reloadTimer = weapon.reloadTime;
    if (onReload) onReload();
  }

  function syncWeapon({ refillAmmo = true } = {}) {
    const weapon = getWeapon();
    glowColor.setHex(weapon.barrelGlowColor);
    reloading = false;
    reloadTimer = 0;
    overheated = false;
    fireCooldown = 0;
    if (refillAmmo) {
      ammo = weapon.ammoCapacity;
    } else {
      ammo = Math.min(ammo, weapon.ammoCapacity);
    }
    if (loadout) loadout.applyToTurret();
  }

  function onPointerMove(event) {
    updatePointer(event);
  }

  function onPointerDown(event) {
    if (event.button === 2) {
      if (enabled) zooming = true;
      return;
    }
    if (!enabled || enableGuardTimer > 0 || event.button !== 0) return;
    updatePointer(event);
    firing = true;
  }

  function onPointerUp(event) {
    if (event.button === 2) {
      zooming = false;
      return;
    }
    if (event.button !== 0) return;
    firing = false;
  }

  function onBlur() {
    firing = false;
    zooming = false;
  }

  function onKeyDown(event) {
    if (event.code === 'KeyR') {
      startReload();
    }
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('keydown', onKeyDown);
  // Prevent browser menu anywhere in the game window (including right-click zoom)
  window.addEventListener('contextmenu', onContextMenu);

  function updateZoom(dt, weapon) {
    const desiredFov = enabled && zooming && weapon.scopeLevel > 0 ? weapon.zoomFov : baseFov;
    if (Math.abs(camera.fov - desiredFov) > 0.05) {
      const blend = 1 - Math.exp(-UPGRADE_CONFIG.scope.zoomSpeed * dt);
      camera.fov += (desiredFov - camera.fov) * blend;
      camera.updateProjectionMatrix();
    }
  }

  function updateAim(dt, weapon) {
    const hitTargets = getHitTargets();

    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(hitTargets, false);

    if (hits.length > 0) {
      targetPoint.copy(hits[0].point);
    } else {
      raycaster.ray.at(AIM_CONFIG.defaultTargetDistance, targetPoint);
    }

    turret.yawPivot.getWorldPosition(pivotWorldPos);
    const dx = targetPoint.x - pivotWorldPos.x;
    const dy = targetPoint.y - pivotWorldPos.y;
    const dz = targetPoint.z - pivotWorldPos.z;
    const horizontalDist = Math.hypot(dx, dz);

    const rawYaw = Math.atan2(-dx, -dz);
    const rawPitch = Math.atan2(dy, Math.max(0.001, horizontalDist));

    targetYaw = THREE.MathUtils.clamp(rawYaw, AIM_CONFIG.minYaw, AIM_CONFIG.maxYaw);
    targetPitch = THREE.MathUtils.clamp(rawPitch, AIM_CONFIG.minPitch, AIM_CONFIG.maxPitch);
    clamped = Math.abs(rawYaw - targetYaw) > 0.005 || Math.abs(rawPitch - targetPitch) > 0.005;

    const blend = 1 - Math.exp(-AIM_CONFIG.smoothSpeed * dt);
    turret.yawPivot.rotation.y += (targetYaw - turret.yawPivot.rotation.y) * blend;
    turret.pitchPivot.rotation.x += (targetPitch - turret.pitchPivot.rotation.x) * blend;

    turret.root.updateMatrixWorld(true);

    turret.pitchPivot.getWorldQuaternion(barrelQuat);
    muzzleDir.copy(LOCAL_FORWARD).applyQuaternion(barrelQuat).normalize();
    muzzleSteadyPos.copy(LOCAL_MUZZLE_OFFSET).applyMatrix4(turret.pitchPivot.matrixWorld);

    raycaster.set(muzzleSteadyPos, muzzleDir);
    raycaster.far = weapon.maxRange;
    const aimHits = raycaster.intersectObjects(hitTargets, false);
    raycaster.far = Infinity;

    if (aimHits.length > 0) {
      screenPos.copy(aimHits[0].point);
      targetOnEnemy = aimHits[0].object.userData?.enemyId !== undefined;
    } else {
      screenPos.copy(muzzleSteadyPos).addScaledVector(muzzleDir, AIM_CONFIG.defaultTargetDistance);
      targetOnEnemy = false;
    }

    screenPos.project(camera);
    crosshairX = (screenPos.x * 0.5 + 0.5) * window.innerWidth;
    crosshairY = (-screenPos.y * 0.5 + 0.5) * window.innerHeight;
  }

  function fireShot(weapon) {
    const anchors = turret.muzzleAnchors && turret.muzzleAnchors.length > 0
      ? turret.muzzleAnchors
      : [turret.muzzleAnchor];
    const barrelIndex = nextBarrelIndex % anchors.length;
    nextBarrelIndex = (nextBarrelIndex + 1) % anchors.length;
    anchors[barrelIndex].getWorldPosition(muzzleWorldPos);

    const spread = weapon.baseSpread + heat * weapon.heatSpreadBonus;
    rightAxis.crossVectors(muzzleDir, UP).normalize();
    upAxis.crossVectors(rightAxis, muzzleDir).normalize();
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.random() * spread;

    shotDir
      .copy(muzzleDir)
      .addScaledVector(rightAxis, Math.cos(angle) * radius)
      .addScaledVector(upAxis, Math.sin(angle) * radius)
      .normalize();

    raycaster.set(muzzleWorldPos, shotDir);
    raycaster.far = weapon.maxRange;
    const hits = raycaster.intersectObjects(getHitTargets(), false);
    raycaster.far = Infinity;

    let endPoint;
    let hitType = 'sky';
    let hitNormal = null;
    let hitEnemyId = null;
    let hitTurretIndex;

    if (hits.length > 0) {
      const hit = hits[0];
      endPoint = hit.point;
      hitType = classifyHit(hit.object);
      if (hit.object.userData && hit.object.userData.enemyId !== undefined) {
        hitEnemyId = hit.object.userData.enemyId;
        hitTurretIndex = hit.object.userData.turretIndex;
      }
      if (hit.face) {
        hitNormal = hit.face.normal
          .clone()
          .transformDirection(hit.object.matrixWorld)
          .normalize();
      }
    } else {
      endPoint = muzzleWorldPos.clone().addScaledVector(shotDir, weapon.maxRange);
    }

    if (hitEnemyId !== null && enemies) {
      enemies.damageEnemy(hitEnemyId, weapon.damage, endPoint, {
        damageType: 'bullet',
        weaponId: weapon.id,
        turretIndex: hitTurretIndex,
      });
    }

    projectiles.spawnShot({
      start: muzzleWorldPos,
      end: endPoint,
      dir: shotDir,
      hitType,
      hitNormal,
      weapon,
      barrelIndex,
    });

    if (onHit) {
      onHit({
        type: hitType,
        enemyId: hitEnemyId,
        turretIndex: hitTurretIndex,
        point: endPoint,
        normal: hitNormal,
        damage: weapon.damage,
      });
    }
    if (onShot) onShot(weapon.id);

    ammo -= 1;
    heat = Math.min(weapon.maxHeat, heat + weapon.heatPerShot);
    if (heat >= weapon.maxHeat) {
      overheated = true;
    }

    recoilOffset = weapon.recoilKick * 0.38;
    if (barrelRecoils.length > barrelIndex) {
      barrelRecoils[barrelIndex] = Math.max(TWIN_TURRET_CONFIG.recoilKick, weapon.recoilKick * 1.15);
    }
    crosshairRecoil = Math.min(1, crosshairRecoil + 0.55);

    if (ammo <= 0) {
      startReload();
    }
  }

  function updateBarrelVisuals(dt, weapon) {
    recoilOffset = Math.max(0, recoilOffset - recoilOffset * Math.min(1, weapon.recoilRecovery * dt));
    const reducedMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);
    let swayX = 0;
    let swayY = 0;
    if (enabled && !reducedMotion) {
      swayPhase += dt * (zooming ? 1.15 : 1.85);
      const amp = zooming ? 0.0025 : 0.007;
      swayX = Math.sin(swayPhase * 0.8) * amp;
      swayY = Math.sin(swayPhase * 1.6) * amp * 0.65;
    }
    turret.recoilGroup.position.set(swayX, swayY, recoilOffset);

    if (turret.gunUnits) {
      const recovery = Math.max(weapon.recoilRecovery, TWIN_TURRET_CONFIG.recoilRecovery);
      for (let i = 0; i < turret.gunUnits.length; i++) {
        barrelRecoils[i] = Math.max(0, barrelRecoils[i] - barrelRecoils[i] * Math.min(1, recovery * dt));
        turret.gunUnits[i].position.z = barrelRecoils[i];
      }
    }

    const glowStrength = Math.pow(heat, 1.8) * weapon.barrelGlowMaxIntensity;
    for (const part of turret.heatedParts) {
      part.material.emissive.copy(glowColor);
      part.material.emissiveIntensity = glowStrength;
    }

    crosshairRecoil = Math.max(
      0,
      crosshairRecoil - EFFECTS_CONFIG.crosshair.recoilDecay * dt * 0.25,
    );
  }

  function update(dt) {
    const weapon = getWeapon();
    glowColor.setHex(weapon.barrelGlowColor);

    if (enableGuardTimer > 0) {
      enableGuardTimer = Math.max(0, enableGuardTimer - dt);
    }

    updateZoom(dt, weapon);

    if (!enabled) {
      updateBarrelVisuals(dt, weapon);
      return;
    }

    updateAim(dt, weapon);

    if (reloading) {
      reloadTimer -= dt;
      if (reloadTimer <= 0) {
        reloading = false;
        reloadTimer = 0;
        ammo = weapon.ammoCapacity;
      }
    }

    if (fireCooldown > 0) {
      fireCooldown -= dt;
    }

    const canFire = firing && !overheated && !reloading && ammo > 0;
    if (canFire) {
      const interval = 1 / weapon.shotsPerSecond;
      if (fireCooldown <= 0) {
        fireShot(weapon);
        fireCooldown = Math.max(-interval, fireCooldown) + interval;
      }
    } else if (fireCooldown < 0) {
      fireCooldown = 0;
    }

    if (!canFire) {
      const coolRate = overheated ? weapon.overheatCoolRate : weapon.coolRate;
      heat = Math.max(0, heat - coolRate * dt);
      if (overheated && heat <= weapon.overheatResumeThreshold) {
        overheated = false;
      }
    }

    updateBarrelVisuals(dt, weapon);
  }

  function setEnabled(value) {
    const next = Boolean(value);
    if (next === enabled) return;
    enabled = next;
    firing = false;
    zooming = false;
    if (enabled) {
      enableGuardTimer = 0.2;
    }
  }

  function reset() {
    const weapon = getWeapon();
    enabled = true;
    enableGuardTimer = 0.12;
    ammo = weapon.ammoCapacity;
    heat = 0;
    overheated = false;
    reloading = false;
    reloadTimer = 0;
    fireCooldown = 0;
    firing = false;
    zooming = false;
    recoilOffset = 0;
    for (let i = 0; i < barrelRecoils.length; i++) {
      barrelRecoils[i] = 0;
      if (turret.gunUnits && turret.gunUnits[i]) turret.gunUnits[i].position.z = 0;
    }
    nextBarrelIndex = 0;
    crosshairRecoil = 0;
    clamped = false;
    targetOnEnemy = false;
    targetYaw = 0;
    targetPitch = 0;
    turret.yawPivot.rotation.y = 0;
    turret.pitchPivot.rotation.x = 0;
    turret.recoilGroup.position.z = 0;
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    for (const part of turret.heatedParts) {
      part.material.emissiveIntensity = 0;
    }
  }

  function getState() {
    const weapon = getWeapon();
    const chCfg = EFFECTS_CONFIG.crosshair;
    const spreadPx =
      chCfg.baseGapPx + heat * chCfg.heatGapPx + crosshairRecoil * chCfg.recoilGapPx;

    return {
      weaponName: weapon.name,
      ammo,
      maxAmmo: weapon.ammoCapacity,
      heat,
      maxHeat: weapon.maxHeat,
      overheated,
      reloading,
      reloadProgress: reloading ? 1 - reloadTimer / weapon.reloadTime : 0,
      clamped,
      targetOnEnemy,
      zoomed: zooming && weapon.scopeLevel > 0,
      firing: firing && !overheated && !reloading,
      crosshairX,
      crosshairY,
      spreadPx,
    };
  }

  function dispose() {
    window.removeEventListener('pointermove', onPointerMove);
    domElement.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('contextmenu', onContextMenu);
  }

  return { update, getState, startReload, syncWeapon, setEnabled, reset, dispose };
}
