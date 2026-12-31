import * as THREE from 'three';
import { EFFECTS_CONFIG } from '../data/weapons.js';
import { CASING_CONFIG } from '../data/postprocessing.js';

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD_Z = new THREE.Vector3(0, 0, 1);

const MAX_TRACERS = 160;
const MAX_IMPACT_PARTICLES = 320;
const MAX_RIPPLES = 48;
const MAX_PUFFS = 32;

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

function createMuzzleFlash(muzzleAnchor) {
  const group = new THREE.Group();
  group.name = 'MuzzleFlash';
  group.visible = false;

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xff9d3b,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 6), outerMat);
  cone.rotation.x = -Math.PI / 2;
  cone.position.z = -0.34;
  group.add(cone);

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), coreMat);
  core.scale.set(1, 1, 1.35);
  core.position.z = -0.14;
  group.add(core);

  const finGeo = new THREE.PlaneGeometry(0.38, 0.11);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(finGeo, outerMat);
    fin.position.z = -0.18;
    fin.rotation.z = (i * Math.PI) / 4;
    group.add(fin);
  }

  const light = new THREE.PointLight(0xffbd5e, 0, 7.0);
  light.position.set(0, 0.04, -0.26);
  group.add(light);

  muzzleAnchor.add(group);
  return { group, light };
}

export function createProjectiles(scene, muzzleAnchorOrAnchors, oceanRef = null, particlesRef = null) {
  let ocean = oceanRef;
  let particleSys = particlesRef;
  const fxGroup = new THREE.Group();
  fxGroup.name = 'ProjectilesAndFX';
  scene.add(fxGroup);

  const anchors = Array.isArray(muzzleAnchorOrAnchors)
    ? muzzleAnchorOrAnchors
    : [muzzleAnchorOrAnchors];
  const flashes = anchors.map((anchor) => createMuzzleFlash(anchor));
  const flashTimers = flashes.map(() => 0);

  const tracerGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  tracerGeo.rotateX(Math.PI / 2);

  const particleGeo = new THREE.BoxGeometry(1, 1, 1);
  const puffGeo = new THREE.SphereGeometry(1, 7, 5);
  const rippleGeo = new THREE.RingGeometry(
    EFFECTS_CONFIG.water.rippleInnerRadius,
    EFFECTS_CONFIG.water.rippleOuterRadius,
    24,
  );
  rippleGeo.rotateX(-Math.PI / 2);

  const hiddenMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const tmpColor = new THREE.Color();
  const tmpPos = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpNormal = new THREE.Vector3();
  const tmpSurfacePoint = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();
  const tmpMat4 = new THREE.Matrix4();
  const tmpRight = new THREE.Vector3();
  const tempDummy = new THREE.Object3D();

  // Fixed-cap InstancedMesh ring-buffer pool for tracers
  const tracerMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tracerMesh = new THREE.InstancedMesh(tracerGeo, tracerMat, MAX_TRACERS);
  tracerMesh.name = 'TracerPool';
  tracerMesh.frustumCulled = false;
  tracerMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const tracerSlots = [];
  for (let i = 0; i < MAX_TRACERS; i++) {
    tracerMesh.setMatrixAt(i, hiddenMat);
    tracerMesh.setColorAt(i, tmpColor.setHex(0xffffff));
    tracerSlots.push({
      active: false,
      start: new THREE.Vector3(),
      end: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      distance: 0,
      traveled: 0,
      speed: 0,
      radius: 0.04,
      length: 1.5,
      hitType: 'sand',
      hasHitNormal: false,
      hitNormal: new THREE.Vector3(0, 1, 0),
      isHeavyImpact: false,
      quat: new THREE.Quaternion(),
    });
  }
  tracerMesh.instanceMatrix.needsUpdate = true;
  if (tracerMesh.instanceColor) tracerMesh.instanceColor.needsUpdate = true;
  fxGroup.add(tracerMesh);
  let tracerCursor = 0;

  // Fixed-cap InstancedMesh ring-buffer pool for impact particles
  const impactMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const impactMesh = new THREE.InstancedMesh(particleGeo, impactMat, MAX_IMPACT_PARTICLES);
  impactMesh.name = 'ImpactParticlePool';
  impactMesh.frustumCulled = false;
  impactMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const impactSlots = [];
  for (let i = 0; i < MAX_IMPACT_PARTICLES; i++) {
    impactMesh.setMatrixAt(i, hiddenMat);
    impactMesh.setColorAt(i, tmpColor.setHex(0xffffff));
    impactSlots.push({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      gravity: 15,
      age: 0,
      life: 0.5,
      baseSize: 0.1,
    });
  }
  impactMesh.instanceMatrix.needsUpdate = true;
  if (impactMesh.instanceColor) impactMesh.instanceColor.needsUpdate = true;
  fxGroup.add(impactMesh);
  let impactCursor = 0;

  // Fixed-cap pre-allocated Mesh pools for water ripples/wakes and sand puffs
  const ripplePool = [];
  for (let i = 0; i < MAX_RIPPLES; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: EFFECTS_CONFIG.water.rippleColor,
      transparent: true,
      opacity: EFFECTS_CONFIG.water.rippleOpacity,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.visible = false;
    fxGroup.add(mesh);
    ripplePool.push({
      mesh,
      mat,
      active: false,
      age: 0,
      life: 1,
      endScale: 1,
      startOpacity: 1,
    });
  }
  let rippleCursor = 0;

  const puffPool = [];
  for (let i = 0; i < MAX_PUFFS; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: EFFECTS_CONFIG.sand.puffColor,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(puffGeo, mat);
    mesh.visible = false;
    fxGroup.add(mesh);
    puffPool.push({
      mesh,
      mat,
      active: false,
      age: 0,
      life: 1,
      baseSize: 0.34,
    });
  }
  let puffCursor = 0;

  // Pooled InstancedMesh brass shell casings (zero per-frame geometry/material allocation!)
  const maxCasingsCap = CASING_CONFIG.ultra || CASING_CONFIG.high;
  let activeCasingLimit = CASING_CONFIG.medium;
  const casingGeo = new THREE.CylinderGeometry(0.012, 0.013, 0.068, 6);
  const casingMat = new THREE.MeshStandardMaterial({
    color: 0xd8b25c,
    roughness: 0.28,
    metalness: 0.9,
  });
  const casingMesh = new THREE.InstancedMesh(casingGeo, casingMat, maxCasingsCap);
  casingMesh.name = 'BrassShellCasings';
  casingMesh.count = 0;
  casingMesh.frustumCulled = false;
  fxGroup.add(casingMesh);
  const casings = [];

  function spawnCasing(muzzlePos, dir, barrelIndex, ejectPos = null) {
    if (activeCasingLimit <= 0) return;
    if (casings.length >= activeCasingLimit) {
      casings.shift();
    }
    const side = barrelIndex === 0 ? -1 : 1;
    tmpRight.crossVectors(dir, UP).normalize();
    const spawnPos = ejectPos
      ? ejectPos.clone()
      : muzzlePos.clone().addScaledVector(dir, -1.75).addScaledVector(tmpRight, side * 0.14);
    const vel = tmpRight
      .clone()
      .multiplyScalar(side * randomRange(CASING_CONFIG.speedMin, CASING_CONFIG.speedMax))
      .add(tmpVec.set(0, randomRange(1.8, 3.0), randomRange(-0.4, 0.6)));
    casings.push({
      pos: spawnPos,
      vel,
      rot: new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI),
      spin: new THREE.Vector3(randomRange(8, 16), randomRange(6, 14), randomRange(8, 16)),
      age: 0,
      life: randomRange(CASING_CONFIG.lifeMin, CASING_CONFIG.lifeMax),
    });
  }

  function applyQuality(qualityId) {
    activeCasingLimit = CASING_CONFIG[qualityId] ?? CASING_CONFIG.medium;
    if (casings.length > activeCasingLimit) {
      casings.length = activeCasingLimit;
    }
  }

  function claimRippleSlot() {
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const idx = (rippleCursor + i) % MAX_RIPPLES;
      if (!ripplePool[idx].active) {
        rippleCursor = (idx + 1) % MAX_RIPPLES;
        return ripplePool[idx];
      }
    }
    const slot = ripplePool[rippleCursor];
    rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
    return slot;
  }

  function claimPuffSlot() {
    for (let i = 0; i < MAX_PUFFS; i++) {
      const idx = (puffCursor + i) % MAX_PUFFS;
      if (!puffPool[idx].active) {
        puffCursor = (idx + 1) % MAX_PUFFS;
        return puffPool[idx];
      }
    }
    const slot = puffPool[puffCursor];
    puffCursor = (puffCursor + 1) % MAX_PUFFS;
    return slot;
  }

  function spawnSplash(point, normal, hitType, { isHeavyImpact = false } = {}) {
    if (hitType === 'sky') return;

    const cfg = EFFECTS_CONFIG[hitType] || EFFECTS_CONFIG.sand;
    if (normal) {
      tmpNormal.copy(normal).normalize();
    } else {
      tmpNormal.copy(UP);
    }
    tmpSurfacePoint.copy(point);
    if (hitType === 'water' && ocean && ocean.getWaterHeight) {
      tmpSurfacePoint.y = ocean.getWaterHeight(tmpSurfacePoint.x, tmpSurfacePoint.z);
    }

    for (let i = 0; i < cfg.count; i++) {
      const idx = impactCursor;
      const p = impactSlots[idx];
      impactCursor = (impactCursor + 1) % MAX_IMPACT_PARTICLES;

      const color = cfg.colors[Math.floor(Math.random() * cfg.colors.length)];
      const size = randomRange(cfg.minSize, cfg.maxSize);
      p.active = true;
      p.age = 0;
      p.life = randomRange(cfg.minLife, cfg.maxLife);
      p.gravity = cfg.gravity;
      p.baseSize = size;
      p.pos.copy(tmpSurfacePoint);
      if (hitType === 'water') {
        p.pos.y += 0.04;
      }
      p.rot.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI,
      );

      const speed = randomRange(cfg.minSpeed, cfg.maxSpeed);
      const vx = (Math.random() - 0.5) * 2 * cfg.spread;
      const vz = (Math.random() - 0.5) * 2 * cfg.spread;
      const vy = randomRange(0.7, 1.15);
      p.vel
        .copy(tmpNormal)
        .multiplyScalar(0.6)
        .add(tmpVec.set(vx, vy, vz))
        .normalize()
        .multiplyScalar(speed);

      if (impactMesh.instanceColor) {
        impactMesh.setColorAt(idx, tmpColor.setHex(color));
        impactMesh.instanceColor.needsUpdate = true;
      }
      tempDummy.position.copy(p.pos);
      tempDummy.rotation.copy(p.rot);
      tempDummy.scale.setScalar(size);
      tempDummy.updateMatrix();
      impactMesh.setMatrixAt(idx, tempDummy.matrix);
    }
    impactMesh.instanceMatrix.needsUpdate = true;

    if (hitType === 'water') {
      const r = claimRippleSlot();
      r.active = true;
      r.age = 0;
      r.life = EFFECTS_CONFIG.water.rippleLife;
      r.endScale = EFFECTS_CONFIG.water.rippleEndScale;
      r.startOpacity = EFFECTS_CONFIG.water.rippleOpacity;
      r.mat.color.setHex(EFFECTS_CONFIG.water.rippleColor);
      r.mat.opacity = r.startOpacity;
      r.mesh.position.set(
        tmpSurfacePoint.x,
        tmpSurfacePoint.y + EFFECTS_CONFIG.water.rippleY,
        tmpSurfacePoint.z,
      );
      r.mesh.scale.setScalar(1);
      r.mesh.visible = true;
      if (particleSys && particleSys.emitWaterSpray) {
        particleSys.emitWaterSpray(tmpSurfacePoint, 0.75);
      }
    } else if (hitType === 'enemyBoat') {
      if (particleSys && particleSys.emitExplosion) {
        particleSys.emitExplosion(tmpSurfacePoint, 0.85);
      }
    } else if (hitType === 'sand') {
      const pf = claimPuffSlot();
      pf.active = true;
      pf.age = 0;
      pf.life = EFFECTS_CONFIG.sand.puffLife;
      pf.baseSize = EFFECTS_CONFIG.sand.puffSize * (isHeavyImpact ? 1.55 : 1.0);
      pf.mat.color.setHex(EFFECTS_CONFIG.sand.puffColor);
      pf.mat.opacity = 0.58;
      pf.mesh.position.copy(point).addScaledVector(tmpNormal, 0.14);
      pf.mesh.scale.setScalar(pf.baseSize);
      pf.mesh.visible = true;
      if (isHeavyImpact && particleSys) {
        if (particleSys.emitSmokePuff) particleSys.emitSmokePuff(point, 0.72);
        if (particleSys.emitGroundDecal) particleSys.emitGroundDecal(point, 0.95);
      }
    }
  }

  function spawnTracerSlot({ start, end, dir, distance, speed, radius, length, color, hitType, hitNormal, isHeavyImpact = false }) {
    let idx = tracerCursor;
    for (let i = 0; i < MAX_TRACERS; i++) {
      const candidate = (tracerCursor + i) % MAX_TRACERS;
      if (!tracerSlots[candidate].active) {
        idx = candidate;
        break;
      }
    }
    tracerCursor = (idx + 1) % MAX_TRACERS;
    const slot = tracerSlots[idx];
    slot.active = true;
    slot.start.copy(start);
    slot.end.copy(end);
    slot.dir.copy(dir);
    slot.distance = distance;
    slot.traveled = 0;
    slot.speed = speed;
    slot.radius = radius;
    slot.length = length;
    slot.hitType = hitType;
    slot.isHeavyImpact = isHeavyImpact;
    if (hitNormal) {
      slot.hasHitNormal = true;
      slot.hitNormal.copy(hitNormal);
    } else {
      slot.hasHitNormal = false;
    }
    slot.quat.setFromUnitVectors(FORWARD_Z, slot.dir);

    if (tracerMesh.instanceColor) {
      tracerMesh.setColorAt(idx, tmpColor.setHex(color));
      tracerMesh.instanceColor.needsUpdate = true;
    }
    tmpScale.set(radius, radius, length);
    tmpMat4.compose(slot.start, slot.quat, tmpScale);
    tracerMesh.setMatrixAt(idx, tmpMat4);
    tracerMesh.instanceMatrix.needsUpdate = true;
  }

  function spawnShot({ start, end, dir, hitType, hitNormal, weapon, barrelIndex = 0, ejectPos = null }) {
    const fIdx = flashes.length > 0 ? barrelIndex % flashes.length : 0;
    const flash = flashes[fIdx];
    flash.group.visible = true;
    flash.group.rotation.z = Math.random() * Math.PI * 2;
    const s = weapon.muzzleFlashScale * randomRange(0.85, 1.2);
    flash.group.scale.set(s, s, s * randomRange(0.9, 1.25));
    flash.light.color.setHex(weapon.muzzleLightColor);
    flash.light.intensity = weapon.muzzleLightIntensity;
    flash.light.distance = weapon.muzzleLightDistance;
    flashTimers[fIdx] = weapon.muzzleFlashDuration;
    if (particleSys && particleSys.emitMuzzleSmoke) {
      particleSys.emitMuzzleSmoke(start, dir);
    }
    spawnCasing(start, dir, fIdx, ejectPos);

    const isHeavyImpact = Boolean(
      weapon &&
      (weapon.tracerRadius >= 0.055 ||
        weapon.id === 'autocannon' ||
        weapon.id === 'ironcrest_cannon' ||
        weapon.id === 'tidefall_flak' ||
        weapon.id === 'solstice_railgun'),
    );
    const distance = start.distanceTo(end);
    spawnTracerSlot({
      start,
      end,
      dir,
      distance,
      speed: weapon.tracerSpeed,
      radius: weapon.tracerRadius,
      length: weapon.tracerLength,
      color: weapon.tracerColor,
      hitType,
      hitNormal,
      isHeavyImpact,
    });
  }

  function spawnEnemyTracer({ start, end, color, speed }) {
    tmpDir.subVectors(end, start).normalize();
    const distance = start.distanceTo(end);
    tmpNormal.set(0, 0.5, 1).normalize();
    spawnTracerSlot({
      start,
      end,
      dir: tmpDir,
      distance,
      speed,
      radius: 0.04,
      length: 1.5,
      color,
      hitType: 'sand',
      hitNormal: tmpNormal,
    });
  }

  function spawnWake(x, z, y) {
    const wakeY = y !== undefined
      ? y + 0.04
      : (ocean && ocean.getWaterHeight ? ocean.getWaterHeight(x, z) + 0.04 : 0.04);
    const r = claimRippleSlot();
    r.active = true;
    r.age = 0;
    r.life = 0.65;
    r.endScale = 2.35;
    r.startOpacity = 0.36;
    r.mat.color.setHex(EFFECTS_CONFIG.water.rippleColor);
    r.mat.opacity = 0.36;
    r.mesh.position.set(x, wakeY, z);
    r.mesh.scale.setScalar(0.85);
    r.mesh.visible = true;
  }

  function update(dt) {
    for (let i = 0; i < flashes.length; i++) {
      if (flashTimers[i] > 0) {
        flashTimers[i] -= dt;
        if (flashTimers[i] <= 0) {
          flashes[i].group.visible = false;
          flashes[i].light.intensity = 0;
        }
      }
    }

    let tracerDirty = false;
    for (let i = 0; i < MAX_TRACERS; i++) {
      const tr = tracerSlots[i];
      if (!tr.active) continue;
      tracerDirty = true;
      tr.traveled += tr.speed * dt;
      if (tr.traveled >= tr.distance) {
        tr.active = false;
        tracerMesh.setMatrixAt(i, hiddenMat);
        spawnSplash(tr.end, tr.hasHitNormal ? tr.hitNormal : null, tr.hitType, {
          isHeavyImpact: tr.isHeavyImpact,
        });
      } else {
        tmpPos.copy(tr.start).addScaledVector(tr.dir, tr.traveled);
        tmpScale.set(tr.radius, tr.radius, tr.length);
        tmpMat4.compose(tmpPos, tr.quat, tmpScale);
        tracerMesh.setMatrixAt(i, tmpMat4);
      }
    }
    if (tracerDirty) tracerMesh.instanceMatrix.needsUpdate = true;

    let impactDirty = false;
    for (let i = 0; i < MAX_IMPACT_PARTICLES; i++) {
      const p = impactSlots[i];
      if (!p.active) continue;
      impactDirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        impactMesh.setMatrixAt(i, hiddenMat);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      const scale = p.baseSize * (1 - (p.age / p.life) * 0.65);
      tempDummy.position.copy(p.pos);
      tempDummy.rotation.copy(p.rot);
      tempDummy.scale.setScalar(scale);
      tempDummy.updateMatrix();
      impactMesh.setMatrixAt(i, tempDummy.matrix);
    }
    if (impactDirty) impactMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_RIPPLES; i++) {
      const r = ripplePool[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = r.age / r.life;
      r.mesh.scale.setScalar(1 + t * (r.endScale - 1));
      r.mat.opacity = r.startOpacity * (1 - t);
    }

    for (let i = 0; i < MAX_PUFFS; i++) {
      const pf = puffPool[i];
      if (!pf.active) continue;
      pf.age += dt;
      if (pf.age >= pf.life) {
        pf.active = false;
        pf.mesh.visible = false;
        continue;
      }
      const t = pf.age / pf.life;
      pf.mesh.scale.setScalar(pf.baseSize * (1 + t * 2.2));
      pf.mesh.position.y += dt * 0.7;
      pf.mat.opacity = 0.52 * (1 - t);
    }

    // Update pooled brass shell casings
    for (let i = casings.length - 1; i >= 0; i--) {
      const c = casings[i];
      c.age += dt;
      if (c.age >= c.life) {
        casings.splice(i, 1);
        continue;
      }
      c.vel.y -= CASING_CONFIG.gravity * dt;
      c.pos.addScaledVector(c.vel, dt);
      if (c.pos.y < CASING_CONFIG.deckY) {
        c.pos.y = CASING_CONFIG.deckY;
        c.vel.y = -c.vel.y * 0.36;
        c.vel.x *= 0.65;
        c.vel.z *= 0.65;
        c.spin.multiplyScalar(0.55);
      }
      c.rot.x += c.spin.x * dt;
      c.rot.y += c.spin.y * dt;
      c.rot.z += c.spin.z * dt;
    }
    casingMesh.count = casings.length;
    for (let i = 0; i < casings.length; i++) {
      const c = casings[i];
      tempDummy.position.copy(c.pos);
      tempDummy.rotation.copy(c.rot);
      tempDummy.scale.setScalar(c.age > c.life * 0.8 ? 1 - (c.age - c.life * 0.8) / (c.life * 0.2) : 1);
      tempDummy.updateMatrix();
      casingMesh.setMatrixAt(i, tempDummy.matrix);
    }
    if (casings.length > 0) casingMesh.instanceMatrix.needsUpdate = true;
  }

  function reset() {
    for (let i = 0; i < flashes.length; i++) {
      flashTimers[i] = 0;
      flashes[i].group.visible = false;
      flashes[i].light.intensity = 0;
    }

    for (let i = 0; i < MAX_TRACERS; i++) {
      tracerSlots[i].active = false;
      tracerMesh.setMatrixAt(i, hiddenMat);
    }
    tracerMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_IMPACT_PARTICLES; i++) {
      impactSlots[i].active = false;
      impactMesh.setMatrixAt(i, hiddenMat);
    }
    impactMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_RIPPLES; i++) {
      ripplePool[i].active = false;
      ripplePool[i].mesh.visible = false;
    }

    for (let i = 0; i < MAX_PUFFS; i++) {
      puffPool[i].active = false;
      puffPool[i].mesh.visible = false;
    }

    casings.length = 0;
    casingMesh.count = 0;
  }

  function setOcean(nextOcean) {
    ocean = nextOcean;
  }

  function setParticles(nextParticles) {
    particleSys = nextParticles;
  }

  return {
    spawnShot,
    spawnSplash,
    spawnEnemyTracer,
    spawnWake,
    applyQuality,
    setOcean,
    setParticles,
    update,
    reset,
  };
}
