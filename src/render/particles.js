import * as THREE from 'three';
import { PARTICLE_PRESETS, PARTICLE_QUALITY } from '../data/particles.js';
import { SCENE_CONFIG } from '../data/scene.js';

const MAX_DECALS = 48;

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function getBeachGroundY(x, z) {
  const cfg = SCENE_CONFIG.beach;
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
  const flankDist = Math.max(0, Math.abs(x) - cfg.flankStartX);
  const flankRise =
    Math.min(1, flankDist / 50) ** 1.7 * cfg.flankHeight * (z > cfg.shorelineZ - 8 ? 1 : 0.3);
  const ripple = Math.sin(x * 0.14) * Math.cos(z * 0.16) * 0.11;
  const rippleMask = z < cfg.bunkerFrontZ - 2 ? 1 : 0.15;
  return height + flankRise + ripple * rippleMask;
}

function buildScorchDecalTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;

  const grad = ctx.createRadialGradient(cx, cx, size * 0.04, cx, cx, size * 0.48);
  grad.addColorStop(0, 'rgba(18, 13, 10, 0.92)');
  grad.addColorStop(0.32, 'rgba(34, 24, 17, 0.78)');
  grad.addColorStop(0.62, 'rgba(68, 50, 34, 0.42)');
  grad.addColorStop(0.85, 'rgba(92, 72, 48, 0.14)');
  grad.addColorStop(1, 'rgba(92, 72, 48, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Radial blast scorch streaks
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.17;
    const len = size * (0.28 + ((i * 37) % 10) * 0.018);
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(a);
    const sg = ctx.createLinearGradient(0, 0, len, 0);
    sg.addColorStop(0, 'rgba(20, 14, 10, 0.55)');
    sg.addColorStop(1, 'rgba(20, 14, 10, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(len, -1);
    ctx.lineTo(len, 1);
    ctx.lineTo(0, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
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

export function createParticleSystem({ scene, ocean, beach = null }) {
  const group = new THREE.Group();
  group.name = 'ParticleSystem';
  scene.add(group);

  const decalTex = buildScorchDecalTexture();
  const decalGeo = new THREE.PlaneGeometry(1, 1);
  decalGeo.rotateX(-Math.PI / 2);
  const decalMat = new THREE.MeshBasicMaterial({
    map: decalTex,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const decalMesh = new THREE.InstancedMesh(decalGeo, decalMat, MAX_DECALS);
  decalMesh.name = 'GroundScorchDecals';
  decalMesh.frustumCulled = false;
  decalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const decalHiddenMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const decalSlots = [];
  for (let i = 0; i < MAX_DECALS; i++) {
    decalMesh.setMatrixAt(i, decalHiddenMat);
    decalSlots.push({
      active: false,
      age: 0,
      life: 16,
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      baseScale: 1,
    });
  }
  decalMesh.instanceMatrix.needsUpdate = true;
  group.add(decalMesh);
  let decalCursor = 0;
  let maxDecalsActive = MAX_DECALS;
  const decalDummy = new THREE.Object3D();
  const decalNormal = new THREE.Vector3();
  const decalUp = new THREE.Vector3(0, 1, 0);
  const decalSpinQuat = new THREE.Quaternion();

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
    PARTICLE_QUALITY.ultra.maxShockwaves ?? 24,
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
    maxDecalsActive = Math.min(MAX_DECALS, activeTier.maxDecals ?? MAX_DECALS);
    for (let i = maxDecalsActive; i < MAX_DECALS; i++) {
      decalSlots[i].active = false;
      decalMesh.setMatrixAt(i, decalHiddenMat);
    }
    decalMesh.instanceMatrix.needsUpdate = true;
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

  function sampleGroundY(x, z) {
    return beach && beach.getGroundHeight ? beach.getGroundHeight(x, z) : getBeachGroundY(x, z);
  }

  function emitGroundDecal(pos, radius = 1.6) {
    if (!pos || maxDecalsActive <= 0) return;
    if (pos.z <= SCENE_CONFIG.beach.shorelineZ) return;
    const groundY = sampleGroundY(pos.x, pos.z);
    const waterY = ocean && ocean.getWaterHeight ? ocean.getWaterHeight(pos.x, pos.z) : 0;
    if (groundY <= waterY) return;

    const idx = decalCursor;
    decalCursor = (decalCursor + 1) % maxDecalsActive;
    const slot = decalSlots[idx];
    slot.active = true;
    slot.age = 0;
    slot.life = 15.0;
    slot.baseScale = Math.max(0.45, radius * 2.0);
    slot.pos.set(pos.x, groundY + 0.04, pos.z);

    // Align decal to local beach slope normal
    const eps = 0.6;
    const hx = sampleGroundY(pos.x + eps, pos.z) - sampleGroundY(pos.x - eps, pos.z);
    const hz = sampleGroundY(pos.x, pos.z + eps) - sampleGroundY(pos.x, pos.z - eps);
    decalNormal.set(-hx, 2 * eps, -hz).normalize();
    slot.quat.setFromUnitVectors(decalUp, decalNormal);
    decalSpinQuat.setFromAxisAngle(decalUp, Math.random() * Math.PI * 2);
    slot.quat.multiply(decalSpinQuat);

    decalDummy.position.copy(slot.pos);
    decalDummy.quaternion.copy(slot.quat);
    decalDummy.scale.setScalar(slot.baseScale);
    decalDummy.updateMatrix();
    decalMesh.setMatrixAt(idx, decalDummy.matrix);
    decalMesh.instanceMatrix.needsUpdate = true;
  }

  function emitDamageSmoke(pos, scale = 1, includeEmbers = true) {
    if (!pools) return;
    const sCfg = PARTICLE_PRESETS.smoke;
    tmpPos.set(pos.x + rand(-0.25, 0.25), pos.y + rand(0, 0.2), pos.z + rand(-0.25, 0.25));
    tmpVel.set(rand(-0.7, 0.7), rand(1.9, 3.3), rand(-0.7, 0.7));
    pools.smoke.spawn({
      pos: tmpPos,
      vel: tmpVel,
      life: rand(sCfg.minLife, sCfg.maxLife * 1.15),
      startScale: sCfg.startScale * scale * 0.9,
      peakScale: sCfg.peakScale * scale * 1.15,
      color: 0x3b3733,
    });
    if (includeEmbers && Math.random() < 0.55) {
      const fCfg = PARTICLE_PRESETS.fire;
      tmpVel.set(rand(-1.2, 1.2), rand(1.6, 3.6), rand(-1.2, 1.2));
      pools.fire.spawn({
        pos: tmpPos,
        vel: tmpVel,
        life: rand(0.18, 0.36),
        startScale: 0.24 * scale,
        peakScale: 0.65 * scale,
        color: fCfg.colors[Math.floor(Math.random() * fCfg.colors.length)],
      });
    }
  }

  function emitContrail(pos, scale = 0.55) {
    if (!pools) return;
    tmpVel.set(rand(-0.25, 0.25), rand(0.1, 0.45), rand(-0.25, 0.25));
    pools.smoke.spawn({
      pos,
      vel: tmpVel,
      life: rand(0.55, 0.95),
      startScale: 0.22 * scale,
      peakScale: 0.72 * scale,
      color: 0xdad5cd,
    });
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

    let decalDirty = false;
    for (let i = 0; i < maxDecalsActive; i++) {
      const d = decalSlots[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.life) {
        d.active = false;
        decalMesh.setMatrixAt(i, decalHiddenMat);
        decalDirty = true;
      } else if (d.age > d.life - 2.5) {
        const fade = Math.max(0.01, (d.life - d.age) / 2.5);
        decalDummy.position.copy(d.pos);
        decalDummy.quaternion.copy(d.quat);
        decalDummy.scale.setScalar(d.baseScale * fade);
        decalDummy.updateMatrix();
        decalMesh.setMatrixAt(i, decalDummy.matrix);
        decalDirty = true;
      }
    }
    if (decalDirty) {
      decalMesh.instanceMatrix.needsUpdate = true;
    }
  }

  function reset() {
    if (!pools) return;
    for (const p of Object.values(pools)) p.clear();
    for (let i = 0; i < shockwavePool.length; i++) {
      shockwavePool[i].active = false;
      shockwavePool[i].mesh.visible = false;
    }
    for (let i = 0; i < MAX_DECALS; i++) {
      decalSlots[i].active = false;
      decalMesh.setMatrixAt(i, decalHiddenMat);
    }
    decalMesh.instanceMatrix.needsUpdate = true;
    decalCursor = 0;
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
    group.remove(decalMesh);
    decalMesh.dispose();
    decalGeo.dispose();
    decalMat.dispose();
    decalTex.dispose();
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
    emitDamageSmoke,
    emitContrail,
    emitGroundDecal,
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
