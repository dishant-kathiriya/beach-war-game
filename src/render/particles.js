import * as THREE from 'three';
import { PARTICLE_PRESETS, PARTICLE_QUALITY } from '../data/particles.js';

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function createPool(maxCount, geometry, material, name) {
  const mesh = new THREE.InstancedMesh(geometry, material, maxCount);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const items = [];
  const hiddenMat = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < maxCount; i++) {
    mesh.setMatrixAt(i, hiddenMat);
    items.push({
      active: false,
      age: 0,
      life: 1,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      rotVel: new THREE.Vector3(),
      startScale: 0.2,
      peakScale: 0.5,
    });
  }
  mesh.instanceMatrix.needsUpdate = true;

  let cursor = 0;
  const tmpColor = new THREE.Color();

  function spawn({ pos, vel, life, startScale, peakScale, color }) {
    const idx = cursor;
    const p = items[idx];
    cursor = (cursor + 1) % maxCount;
    p.active = true;
    p.age = 0;
    p.life = life;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.rot.set(rand(0, Math.PI), rand(0, Math.PI), rand(0, Math.PI));
    p.rotVel.set(rand(-4, 4), rand(-4, 4), rand(-4, 4));
    p.startScale = startScale;
    p.peakScale = peakScale;
    if (color !== undefined && mesh.instanceColor) {
      tmpColor.set(color);
      mesh.setColorAt(idx, tmpColor);
      mesh.instanceColor.needsUpdate = true;
    }
  }

  function clear() {
    for (let i = 0; i < maxCount; i++) {
      items[i].active = false;
      mesh.setMatrixAt(i, hiddenMat);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh, items, hiddenMat, spawn, clear, maxCount };
}

export function createParticleSystem({ scene, ocean }) {
  const group = new THREE.Group();
  group.name = 'ParticleSystem';
  scene.add(group);

  const smokeGeo = new THREE.IcosahedronGeometry(0.5, 0);
  const fireGeo = new THREE.IcosahedronGeometry(0.45, 0);
  const sprayGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const debrisGeo = new THREE.BoxGeometry(0.6, 0.35, 0.6);
  const shockwaveGeo = new THREE.RingGeometry(0.62, 1.0, 28);
  shockwaveGeo.rotateX(-Math.PI / 2);

  const maxShockwaveCap = Math.max(
    PARTICLE_QUALITY.low.maxShockwaves ?? 4,
    PARTICLE_QUALITY.medium.maxShockwaves ?? 10,
    PARTICLE_QUALITY.high.maxShockwaves ?? 16,
  );
  const shockwavePool = [];
  for (let i = 0; i < maxShockwaveCap; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffe0a8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(shockwaveGeo, mat);
    ring.visible = false;
    group.add(ring);
    shockwavePool.push({
      mesh: ring,
      mat,
      active: false,
      age: 0,
      life: 0.42,
      endScale: 4.8,
    });
  }
  let maxShockwaves = PARTICLE_QUALITY.medium.maxShockwaves;
  let shockwaveCursor = 0;
  let shakeAmount = 0;
  const shakeOffset = new THREE.Vector3();
  const reducedMotionQuery = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  const flashLight = new THREE.PointLight(0xffb85c, 0, 28);
  flashLight.name = 'ExplosionFlashLight';
  group.add(flashLight);
  let flashTimer = 0;

  const smokeMat = new THREE.MeshBasicMaterial({
    color: PARTICLE_PRESETS.smoke.color,
    transparent: true,
    opacity: PARTICLE_PRESETS.smoke.maxOpacity,
    depthWrite: false,
  });
  const fireMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: PARTICLE_PRESETS.fire.maxOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprayMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: PARTICLE_PRESETS.spray.maxOpacity,
    depthWrite: false,
  });
  const debrisMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });

  let activeTier = PARTICLE_QUALITY.medium;
  let pools = null;

  const dummy = new THREE.Object3D();
  const tmpPos = new THREE.Vector3();
  const tmpVel = new THREE.Vector3();

  function disposePools() {
    if (!pools) return;
    for (const p of Object.values(pools)) {
      group.remove(p.mesh);
      p.mesh.dispose();
    }
    pools = null;
  }

  function applyQuality(qualityId) {
    activeTier = PARTICLE_QUALITY[qualityId] || PARTICLE_QUALITY.medium;
    maxShockwaves = Math.min(maxShockwaveCap, activeTier.maxShockwaves ?? 8);
    for (let i = maxShockwaves; i < shockwavePool.length; i++) {
      shockwavePool[i].active = false;
      shockwavePool[i].mesh.visible = false;
    }
    disposePools();

    pools = {
      smoke: createPool(activeTier.maxSmoke, smokeGeo, smokeMat, 'SmokeParticles'),
      fire: createPool(activeTier.maxFire, fireGeo, fireMat, 'FireParticles'),
      spray: createPool(activeTier.maxSpray, sprayGeo, sprayMat, 'SprayParticles'),
      debris: createPool(activeTier.maxDebris, debrisGeo, debrisMat, 'DebrisParticles'),
    };
    for (const p of Object.values(pools)) {
      group.add(p.mesh);
    }
  }

  function emitMuzzleSmoke(pos, dir) {
    if (!pools || Math.random() > activeTier.muzzleSmokeChance) return;
    const cfg = PARTICLE_PRESETS.smoke;
    tmpVel.copy(dir).multiplyScalar(rand(1.2, 2.6));
    tmpVel.y += rand(0.6, 1.4);
    pools.smoke.spawn({
      pos,
      vel: tmpVel,
      life: rand(0.32, 0.56),
      startScale: 0.14,
      peakScale: 0.48,
      color: cfg.color,
    });
  }

  function emitSmokePuff(pos, scale = 1) {
    if (!pools) return;
    const cfg = PARTICLE_PRESETS.smoke;
    tmpPos.copy(pos);
    tmpVel.set(rand(-1.1, 1.1), rand(1.4, 2.8), rand(-1.1, 1.1));
    pools.smoke.spawn({
      pos: tmpPos,
      vel: tmpVel,
      life: rand(cfg.minLife, cfg.maxLife),
      startScale: cfg.startScale * scale,
      peakScale: cfg.peakScale * scale,
      color: cfg.color,
    });
  }

  function emitWaterSpray(pos, scale = 1) {
    if (!pools) return;
    const cfg = PARTICLE_PRESETS.spray;
    const count = activeTier === PARTICLE_QUALITY.low ? 3 : 6;
    const baseY = ocean && ocean.getWaterHeight ? ocean.getWaterHeight(pos.x, pos.z) : pos.y;
    for (let i = 0; i < count; i++) {
      tmpPos.set(pos.x + rand(-0.3, 0.3), Math.max(pos.y, baseY) + 0.08, pos.z + rand(-0.3, 0.3));
      tmpVel.set(rand(-2.4, 2.4) * scale, rand(3.2, 6.8) * scale, rand(-2.4, 2.4) * scale);
      pools.spray.spawn({
        pos: tmpPos,
        vel: tmpVel,
        life: rand(cfg.minLife, cfg.maxLife),
        startScale: cfg.startScale * scale,
        peakScale: cfg.peakScale * scale,
        color: cfg.colors[Math.floor(Math.random() * cfg.colors.length)],
      });
    }
  }

  function emitExplosion(pos, scale = 1) {
    if (!pools) return;
    const fCfg = PARTICLE_PRESETS.fire;
    const sCfg = PARTICLE_PRESETS.smoke;
    const dCfg = PARTICLE_PRESETS.debris;

    const fireCount = activeTier === PARTICLE_QUALITY.low ? 3 : 6;
    const smokeCount = activeTier === PARTICLE_QUALITY.low ? 2 : 5;
    const debrisCount = activeTier === PARTICLE_QUALITY.low ? 3 : 7;

    for (let i = 0; i < fireCount; i++) {
      tmpPos.set(pos.x + rand(-0.4, 0.4) * scale, pos.y + rand(0.1, 0.6), pos.z + rand(-0.4, 0.4) * scale);
      tmpVel.set(rand(-3.2, 3.2) * scale, rand(2.2, 5.5) * scale, rand(-3.2, 3.2) * scale);
      pools.fire.spawn({
        pos: tmpPos,
        vel: tmpVel,
        life: rand(fCfg.minLife, fCfg.maxLife),
        startScale: fCfg.startScale * scale,
        peakScale: fCfg.peakScale * scale,
        color: fCfg.colors[Math.floor(Math.random() * fCfg.colors.length)],
      });
    }

    for (let i = 0; i < smokeCount; i++) {
      tmpPos.set(pos.x + rand(-0.6, 0.6) * scale, pos.y + rand(0.4, 1.1), pos.z + rand(-0.6, 0.6) * scale);
      tmpVel.set(rand(-1.8, 1.8) * scale, rand(2.2, 4.2), rand(-1.8, 1.8) * scale);
      pools.smoke.spawn({
        pos: tmpPos,
        vel: tmpVel,
        life: rand(sCfg.minLife, sCfg.maxLife),
        startScale: sCfg.startScale * scale,
        peakScale: sCfg.peakScale * scale,
        color: sCfg.color,
      });
    }

    for (let i = 0; i < debrisCount; i++) {
      tmpPos.set(pos.x + rand(-0.3, 0.3), pos.y + 0.35, pos.z + rand(-0.3, 0.3));
      tmpVel.set(rand(-5.5, 5.5) * scale, rand(4.5, 9.5) * scale, rand(-5.5, 5.5) * scale);
      pools.debris.spawn({
        pos: tmpPos,
        vel: tmpVel,
        life: rand(dCfg.minLife, dCfg.maxLife),
        startScale: dCfg.startScale * scale,
        peakScale: dCfg.peakScale * scale,
        color: dCfg.colors[Math.floor(Math.random() * dCfg.colors.length)],
      });
    }
  }

  function emitShockwave(pos, scale = 1) {
    if (maxShockwaves <= 0) return;
    let sw = null;
    for (let i = 0; i < maxShockwaves; i++) {
      const idx = (shockwaveCursor + i) % maxShockwaves;
      if (!shockwavePool[idx].active) {
        sw = shockwavePool[idx];
        shockwaveCursor = (idx + 1) % maxShockwaves;
        break;
      }
    }
    if (!sw) {
      let oldestIdx = 0;
      let maxAge = -1;
      for (let i = 0; i < maxShockwaves; i++) {
        if (shockwavePool[i].age > maxAge) {
          maxAge = shockwavePool[i].age;
          oldestIdx = i;
        }
      }
      sw = shockwavePool[oldestIdx];
      shockwaveCursor = (oldestIdx + 1) % maxShockwaves;
    }
    sw.active = true;
    sw.age = 0;
    sw.life = 0.42;
    sw.endScale = 4.8 * scale;
    sw.mat.opacity = 0.72;
    sw.mesh.position.set(pos.x, pos.y + 0.14, pos.z);
    sw.mesh.scale.setScalar(0.5 * scale);
    sw.mesh.visible = true;
  }

  function triggerShake(intensity = 0.18) {
    if (reducedMotionQuery && reducedMotionQuery.matches) return;
    shakeAmount = Math.min(0.42, Math.max(shakeAmount, intensity));
  }

  function emitBigExplosion(pos, scale = 1.4, { shake = 0.2 } = {}) {
    emitExplosion(pos, scale);
    emitShockwave(pos, scale);
    flashLight.position.set(pos.x, pos.y + 1.2, pos.z);
    flashLight.intensity = 10 * Math.min(1.8, scale);
    flashTimer = 0.18;
    if (shake > 0) triggerShake(shake);
  }

  function getShakeOffset() {
    if (shakeAmount <= 0.002 || (reducedMotionQuery && reducedMotionQuery.matches)) {
      return shakeOffset.set(0, 0, 0);
    }
    return shakeOffset.set(
      (Math.random() - 0.5) * 2 * shakeAmount,
      (Math.random() - 0.5) * 1.4 * shakeAmount,
      0,
    );
  }

  function updatePool(pool, cfg, dt, isBuoyant) {
    let dirty = false;
    const items = pool.items;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p.active) continue;
      dirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        pool.mesh.setMatrixAt(i, pool.hiddenMat);
        continue;
      }

      const dragFactor = Math.max(0, 1 - cfg.drag * dt);
      p.vel.multiplyScalar(dragFactor);
      if (isBuoyant) {
        p.vel.y += cfg.buoyancy * dt;
      } else {
        p.vel.y -= cfg.gravity * dt;
      }
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      const t = p.age / p.life;
      let scale;
      if (isBuoyant) {
        scale = t < 0.32
          ? THREE.MathUtils.lerp(p.startScale, p.peakScale, t / 0.32)
          : THREE.MathUtils.lerp(p.peakScale, 0.0, (t - 0.32) / 0.68);
      } else {
        scale = p.peakScale * (1 - t * 0.72);
      }

      dummy.position.copy(p.pos);
      dummy.rotation.copy(p.rot);
      dummy.scale.setScalar(Math.max(0.001, scale));
      dummy.updateMatrix();
      pool.mesh.setMatrixAt(i, dummy.matrix);
    }
    if (dirty) pool.mesh.instanceMatrix.needsUpdate = true;
  }

  function update(dt) {
    if (!pools) return;
    updatePool(pools.smoke, PARTICLE_PRESETS.smoke, dt, true);
    updatePool(pools.fire, PARTICLE_PRESETS.fire, dt, true);
    updatePool(pools.spray, PARTICLE_PRESETS.spray, dt, false);
    updatePool(pools.debris, PARTICLE_PRESETS.debris, dt, false);

    for (let i = 0; i < shockwavePool.length; i++) {
      const sw = shockwavePool[i];
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age >= sw.life) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const t = sw.age / sw.life;
      const ease = 1 - (1 - t) * (1 - t);
      sw.mesh.scale.setScalar(0.5 + ease * sw.endScale);
      sw.mat.opacity = 0.72 * (1 - t);
    }

    if (flashTimer > 0) {
      flashTimer -= dt;
      if (flashTimer <= 0) {
        flashLight.intensity = 0;
      } else {
        flashLight.intensity *= Math.max(0, 1 - dt * 11);
      }
    }

    if (shakeAmount > 0) {
      shakeAmount = Math.max(0, shakeAmount - dt * 1.45);
    }
  }

  function reset() {
    if (!pools) return;
    for (const p of Object.values(pools)) p.clear();
    for (let i = 0; i < shockwavePool.length; i++) {
      shockwavePool[i].active = false;
      shockwavePool[i].mesh.visible = false;
    }
    flashTimer = 0;
    flashLight.intensity = 0;
    shakeAmount = 0;
  }

  function getCaps() {
    return {
      smoke: activeTier.maxSmoke,
      fire: activeTier.maxFire,
      spray: activeTier.maxSpray,
      debris: activeTier.maxDebris,
    };
  }

  function dispose() {
    disposePools();
    for (let i = 0; i < shockwavePool.length; i++) {
      group.remove(shockwavePool[i].mesh);
      shockwavePool[i].mat.dispose();
    }
    smokeGeo.dispose();
    fireGeo.dispose();
    sprayGeo.dispose();
    debrisGeo.dispose();
    shockwaveGeo.dispose();
    smokeMat.dispose();
    fireMat.dispose();
    sprayMat.dispose();
    debrisMat.dispose();
  }

  applyQuality('medium');

  return {
    group,
    emitMuzzleSmoke,
    emitSmokePuff,
    emitWaterSpray,
    emitExplosion,
    emitBigExplosion,
    emitShockwave,
    triggerShake,
    getShakeOffset,
    applyQuality,
    update,
    reset,
    getCaps,
    dispose,
  };
}
