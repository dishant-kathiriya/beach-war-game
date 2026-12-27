import * as THREE from 'three';
import { EFFECTS_CONFIG } from '../data/weapons.js';

const UP = new THREE.Vector3(0, 1, 0);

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
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xff9d3b,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.62, 6), outerMat);
  cone.rotation.x = -Math.PI / 2;
  cone.position.z = -0.3;
  group.add(cone);

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), coreMat);
  core.scale.set(1, 1, 1.5);
  group.add(core);

  const finGeo = new THREE.PlaneGeometry(0.46, 0.14);
  const finA = new THREE.Mesh(finGeo, outerMat);
  finA.position.z = -0.12;
  group.add(finA);

  const finB = new THREE.Mesh(finGeo, outerMat);
  finB.position.z = -0.12;
  finB.rotation.z = Math.PI / 2;
  group.add(finB);

  const light = new THREE.PointLight(0xffbd5e, 0, 7.5);
  light.position.set(0, 0.04, -0.22);
  group.add(light);

  muzzleAnchor.add(group);
  return { group, light };
}

export function createProjectiles(scene, muzzleAnchor, oceanRef = null, particlesRef = null) {
  let ocean = oceanRef;
  let particleSys = particlesRef;
  const fxGroup = new THREE.Group();
  fxGroup.name = 'ProjectilesAndFX';
  scene.add(fxGroup);

  const flash = createMuzzleFlash(muzzleAnchor);
  let flashTimer = 0;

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

  const tracers = [];
  const particles = [];
  const ripples = [];
  const puffs = [];

  const colorCache = new Map();
  function getBasicMaterial(hex, opacity = 1, additive = false) {
    const key = `${hex}_${opacity.toFixed(2)}_${additive ? 1 : 0}`;
    if (!colorCache.has(key)) {
      colorCache.set(
        key,
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: opacity < 1 || additive,
          opacity,
          blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
          depthWrite: opacity >= 1 && !additive,
        }),
      );
    }
    return colorCache.get(key);
  }

  function spawnSplash(point, normal, hitType) {
    if (hitType === 'sky') return;

    const cfg = EFFECTS_CONFIG[hitType] || EFFECTS_CONFIG.sand;
    const baseNormal = normal ? normal.clone().normalize() : UP.clone();
    const surfacePoint = point.clone();
    if (hitType === 'water' && ocean && ocean.getWaterHeight) {
      surfacePoint.y = ocean.getWaterHeight(surfacePoint.x, surfacePoint.z);
    }

    for (let i = 0; i < cfg.count; i++) {
      const color = cfg.colors[Math.floor(Math.random() * cfg.colors.length)];
      const size = randomRange(cfg.minSize, cfg.maxSize);
      const mesh = new THREE.Mesh(particleGeo, getBasicMaterial(color, 0.92, false));
      mesh.position.copy(surfacePoint);
      if (hitType === 'water') {
        mesh.position.y += 0.04;
      }
      mesh.scale.setScalar(size);
      mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI,
      );

      const speed = randomRange(cfg.minSpeed, cfg.maxSpeed);
      const vx = (Math.random() - 0.5) * 2 * cfg.spread;
      const vz = (Math.random() - 0.5) * 2 * cfg.spread;
      const vy = randomRange(0.7, 1.15);
      const vel = baseNormal
        .clone()
        .multiplyScalar(0.6)
        .add(new THREE.Vector3(vx, vy, vz))
        .normalize()
        .multiplyScalar(speed);

      fxGroup.add(mesh);
      particles.push({
        mesh,
        vel,
        gravity: cfg.gravity,
        age: 0,
        life: randomRange(cfg.minLife, cfg.maxLife),
        baseSize: size,
      });
    }

    if (hitType === 'water') {
      const mat = new THREE.MeshBasicMaterial({
        color: EFFECTS_CONFIG.water.rippleColor,
        transparent: true,
        opacity: EFFECTS_CONFIG.water.rippleOpacity,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(rippleGeo, mat);
      ring.position.set(surfacePoint.x, surfacePoint.y + EFFECTS_CONFIG.water.rippleY, surfacePoint.z);
      fxGroup.add(ring);
      ripples.push({
        mesh: ring,
        age: 0,
        life: EFFECTS_CONFIG.water.rippleLife,
        endScale: EFFECTS_CONFIG.water.rippleEndScale,
        startOpacity: EFFECTS_CONFIG.water.rippleOpacity,
      });
      if (particleSys && particleSys.emitWaterSpray) {
        particleSys.emitWaterSpray(surfacePoint, 0.75);
      }
    } else if (hitType === 'enemyBoat') {
      if (particleSys && particleSys.emitExplosion) {
        particleSys.emitExplosion(surfacePoint, 0.85);
      }
    } else if (hitType === 'sand') {
      const mat = new THREE.MeshBasicMaterial({
        color: EFFECTS_CONFIG.sand.puffColor,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(puffGeo, mat);
      puff.position.copy(point).addScaledVector(baseNormal, 0.14);
      puff.scale.setScalar(EFFECTS_CONFIG.sand.puffSize);
      fxGroup.add(puff);
      puffs.push({
        mesh: puff,
        age: 0,
        life: EFFECTS_CONFIG.sand.puffLife,
        baseSize: EFFECTS_CONFIG.sand.puffSize,
      });
    }
  }

  function spawnShot({ start, end, dir, hitType, hitNormal, weapon }) {
    flash.group.visible = true;
    flash.group.rotation.z = Math.random() * Math.PI * 2;
    const s = weapon.muzzleFlashScale * randomRange(0.85, 1.2);
    flash.group.scale.set(s, s, s * randomRange(0.9, 1.25));
    flash.light.color.setHex(weapon.muzzleLightColor);
    flash.light.intensity = weapon.muzzleLightIntensity;
    flash.light.distance = weapon.muzzleLightDistance;
    flashTimer = weapon.muzzleFlashDuration;
    if (particleSys && particleSys.emitMuzzleSmoke) {
      particleSys.emitMuzzleSmoke(start, dir);
    }

    const distance = start.distanceTo(end);
    const mesh = new THREE.Mesh(
      tracerGeo,
      getBasicMaterial(weapon.tracerColor, 0.96, true),
    );
    mesh.scale.set(weapon.tracerRadius, weapon.tracerRadius, weapon.tracerLength);
    mesh.position.copy(start);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    fxGroup.add(mesh);

    tracers.push({
      mesh,
      start: start.clone(),
      end: end.clone(),
      dir: dir.clone(),
      distance,
      traveled: 0,
      speed: weapon.tracerSpeed,
      hitType,
      hitNormal: hitNormal ? hitNormal.clone() : null,
    });
  }

  function spawnEnemyTracer({ start, end, color, speed }) {
    const dir = new THREE.Vector3().subVectors(end, start).normalize();
    const distance = start.distanceTo(end);
    const mesh = new THREE.Mesh(tracerGeo, getBasicMaterial(color, 0.95, true));
    mesh.scale.set(0.04, 0.04, 1.5);
    mesh.position.copy(start);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    fxGroup.add(mesh);

    tracers.push({
      mesh,
      start: start.clone(),
      end: end.clone(),
      dir,
      distance,
      traveled: 0,
      speed,
      hitType: 'sand',
      hitNormal: new THREE.Vector3(0, 0.5, 1).normalize(),
    });
  }

  function spawnWake(x, z, y) {
    const mat = new THREE.MeshBasicMaterial({
      color: EFFECTS_CONFIG.water.rippleColor,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const wakeY = y !== undefined
      ? y + 0.08
      : (ocean && ocean.getWaterHeight ? ocean.getWaterHeight(x, z) + 0.08 : 0.08);
    const puff = new THREE.Mesh(puffGeo, mat);
    puff.position.set(x, wakeY, z);
    puff.scale.set(0.65, 0.14, 0.65);
    fxGroup.add(puff);
    puffs.push({
      mesh: puff,
      age: 0,
      life: 0.55,
      baseSize: 0.65,
    });
  }

  function update(dt) {
    if (flashTimer > 0) {
      flashTimer -= dt;
      if (flashTimer <= 0) {
        flash.group.visible = false;
        flash.light.intensity = 0;
      }
    }

    for (let i = tracers.length - 1; i >= 0; i--) {
      const tr = tracers[i];
      tr.traveled += tr.speed * dt;
      if (tr.traveled >= tr.distance) {
        spawnSplash(tr.end, tr.hitNormal, tr.hitType);
        fxGroup.remove(tr.mesh);
        tracers.splice(i, 1);
      } else {
        tr.mesh.position.copy(tr.start).addScaledVector(tr.dir, tr.traveled);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        fxGroup.remove(p.mesh);
        particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const scale = p.baseSize * (1 - (p.age / p.life) * 0.65);
      p.mesh.scale.setScalar(scale);
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.age += dt;
      if (r.age >= r.life) {
        fxGroup.remove(r.mesh);
        r.mesh.material.dispose();
        ripples.splice(i, 1);
        continue;
      }
      const t = r.age / r.life;
      r.mesh.scale.setScalar(1 + t * (r.endScale - 1));
      r.mesh.material.opacity = r.startOpacity * (1 - t);
    }

    for (let i = puffs.length - 1; i >= 0; i--) {
      const pf = puffs[i];
      pf.age += dt;
      if (pf.age >= pf.life) {
        fxGroup.remove(pf.mesh);
        pf.mesh.material.dispose();
        puffs.splice(i, 1);
        continue;
      }
      const t = pf.age / pf.life;
      pf.mesh.scale.setScalar(pf.baseSize * (1 + t * 2.2));
      pf.mesh.position.y += dt * 0.7;
      pf.mesh.material.opacity = 0.52 * (1 - t);
    }
  }

  function reset() {
    flashTimer = 0;
    flash.group.visible = false;
    flash.light.intensity = 0;

    for (const tr of tracers) fxGroup.remove(tr.mesh);
    tracers.length = 0;

    for (const p of particles) fxGroup.remove(p.mesh);
    particles.length = 0;

    for (const r of ripples) {
      fxGroup.remove(r.mesh);
      r.mesh.material.dispose();
    }
    ripples.length = 0;

    for (const pf of puffs) {
      fxGroup.remove(pf.mesh);
      pf.mesh.material.dispose();
    }
    puffs.length = 0;
  }

  function setOcean(nextOcean) {
    ocean = nextOcean;
  }

  function setParticles(nextParticles) {
    particleSys = nextParticles;
  }

  return { spawnShot, spawnSplash, spawnEnemyTracer, spawnWake, setOcean, setParticles, update, reset };
}
