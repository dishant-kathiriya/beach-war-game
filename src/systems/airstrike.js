import * as THREE from 'three';
import { AIRSTRIKE_CONFIG } from '../data/airstrike.js';

function createTargetMarker(cfg) {
  const group = new THREE.Group();
  group.name = 'AirStrikeTargetMarker';
  group.visible = false;

  const outerRingGeo = new THREE.RingGeometry(
    cfg.markerOuterRadius - 0.38,
    cfg.markerOuterRadius,
    40,
  );
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: cfg.colors.marker,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  group.add(outerRing);

  const innerRingGeo = new THREE.RingGeometry(
    cfg.markerInnerRadius - 0.28,
    cfg.markerInnerRadius,
    24,
  );
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerRingMat = new THREE.MeshBasicMaterial({
    color: cfg.colors.markerInner,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.position.y = 0.04;
  group.add(innerRing);

  const beamGeo = new THREE.CylinderGeometry(0.18, 0.45, cfg.markerBeamHeight, 12, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: cfg.colors.marker,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = cfg.markerBeamHeight / 2;
  group.add(beam);

  return { group, outerRing, innerRing, outerRingMat, beamMat };
}

function createStrikePlane(cfg) {
  const root = new THREE.Group();
  const c = cfg.colors;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: c.planeBody,
    roughness: 0.5,
    metalness: 0.45,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: c.planeWing,
    roughness: 0.55,
    metalness: 0.4,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: c.planeStripe,
    roughness: 0.4,
    metalness: 0.3,
  });
  const burnerMat = new THREE.MeshBasicMaterial({
    color: c.afterburner,
    transparent: true,
    opacity: 0.85,
  });

  // Faces +X
  const body = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.9, 1.35), bodyMat);
  root.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.2, 4), bodyMat);
  nose.rotation.z = -Math.PI / 2;
  nose.rotation.x = Math.PI / 4;
  nose.position.set(4.5, 0, 0);
  root.add(nose);

  const wings = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 8.8), wingMat);
  wings.position.set(-0.3, -0.08, 0);
  root.add(wings);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 8.6), stripeMat);
  stripe.position.set(-0.3, 0.02, 0);
  root.add(stripe);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 0.2), stripeMat);
  tail.position.set(-2.9, 0.8, 0);
  root.add(tail);

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.4, 8), burnerMat);
  flame.rotation.z = Math.PI / 2;
  flame.position.set(-4.6, 0, 0);
  root.add(flame);

  return { root, mats: [bodyMat, wingMat, stripeMat, burnerMat] };
}

export function createAirStrikeSystem({
  scene,
  camera,
  domElement,
  beach,
  ocean,
  enemies,
  economy,
  projectiles,
  particles,
}) {
  const cfg = AIRSTRIKE_CONFIG;
  const fxGroup = new THREE.Group();
  fxGroup.name = 'AirStrikeSystem';
  scene.add(fxGroup);

  const marker = createTargetMarker(cfg);
  fxGroup.add(marker.group);

  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2(0, 0);
  const targetPoint = new THREE.Vector3(0, 0, -24);
  const groundTargets = [beach.terrain, ocean.mesh];

  let targeting = false;
  let cooldownTimer = 0;

  const planes = [];
  const bombs = [];
  const explosions = [];

  const bombGeo = new THREE.SphereGeometry(0.42, 8, 6);
  const bombMat = new THREE.MeshBasicMaterial({ color: cfg.colors.bomb });
  const fireballGeo = new THREE.SphereGeometry(1, 10, 8);
  const shockwaveGeo = new THREE.RingGeometry(0.85, 1.0, 28);
  shockwaveGeo.rotateX(-Math.PI / 2);

  function canEnterTargeting() {
    if (cooldownTimer > 0) return false;
    return economy.getState().money >= cfg.price;
  }

  function enterTargeting() {
    if (!canEnterTargeting()) return false;
    targeting = true;
    marker.group.visible = true;
    return true;
  }

  function cancelTargeting() {
    targeting = false;
    marker.group.visible = false;
  }

  function toggleTargeting() {
    if (targeting) {
      cancelTargeting();
      return false;
    }
    return enterTargeting();
  }

  function getSurfaceHeight(x, z, fallbackY = 0) {
    const groundY = beach && beach.getGroundHeight ? beach.getGroundHeight(x, z) : fallbackY;
    const waterY = ocean && ocean.getWaterHeight ? ocean.getWaterHeight(x, z) : 0;
    return Math.max(groundY, waterY);
  }

  function updateMarkerFromPointer() {
    if (!targeting) return;
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(groundTargets, false);
    if (hits.length > 0) {
      targetPoint.copy(hits[0].point);
    }
    const surfaceY = getSurfaceHeight(targetPoint.x, targetPoint.z, targetPoint.y);
    marker.group.position.set(
      targetPoint.x,
      surfaceY + cfg.markerYOffset,
      targetPoint.z,
    );
  }

  function spawnExplosion(point) {
    const fireMat = new THREE.MeshBasicMaterial({
      color: cfg.colors.fireball,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fireball = new THREE.Mesh(fireballGeo, fireMat);
    fireball.position.copy(point);
    fireball.position.y = Math.max(0.4, fireball.position.y + 0.5);
    fireball.scale.setScalar(cfg.explosionStartScale);
    fxGroup.add(fireball);

    const ringMat = new THREE.MeshBasicMaterial({
      color: cfg.colors.shockwave,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(shockwaveGeo, ringMat);
    ring.position.set(point.x, Math.max(0.18, point.y + 0.16), point.z);
    ring.scale.setScalar(1.2);
    fxGroup.add(ring);

    explosions.push({
      fireball,
      ring,
      age: 0,
      life: cfg.explosionDuration,
    });

    if (projectiles && projectiles.spawnSplash) {
      projectiles.spawnSplash(point, new THREE.Vector3(0, 1, 0), 'enemyBoat');
    }
    if (particles) {
      if (particles.emitBigExplosion) {
        particles.emitBigExplosion(point, 1.8, { shake: 0.28 });
      } else if (particles.emitExplosion) {
        particles.emitExplosion(point, 1.55);
      }
      if (particles.emitGroundDecal) {
        particles.emitGroundDecal(point, 3.6);
      }
      const waterY = ocean && ocean.getWaterHeight ? ocean.getWaterHeight(point.x, point.z) : 0;
      const groundY = beach && beach.getGroundHeight ? beach.getGroundHeight(point.x, point.z) : 0;
      if (groundY < waterY && particles.emitWaterSpray) {
        particles.emitWaterSpray(point, 1.65);
      }
    }

    // Damage ENEMIES ONLY within blastRadius — strictly ZERO friendly fire
    if (enemies && enemies.getActiveEnemies && enemies.damageEnemy) {
      const list = enemies.getActiveEnemies();
      for (const e of list) {
        if (e.dead) continue;
        const dx = e.position.x - point.x;
        const dz = e.position.z - point.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= cfg.blastRadius) {
          enemies.damageEnemy(e.id, cfg.damage, e.position, { damageType: 'airstrike' });
        }
      }
    }
  }

  function callStrike(point) {
    // Hard guard: cannot call twice during cooldown or without enough money
    if (cooldownTimer > 0) return false;
    if (!economy.spend(cfg.price)) return false;

    cooldownTimer = cfg.cooldown;
    cancelTargeting();

    const strikeZ = point.z;
    const strikeX = point.x;
    const groundY = Math.max(0, beach.getGroundHeight ? beach.getGroundHeight(strikeX, strikeZ) : point.y);

    for (let p = 0; p < cfg.planeCount; p++) {
      const zOffset = (p - (cfg.planeCount - 1) / 2) * cfg.planeSpacingZ;
      const planeModel = createStrikePlane(cfg);
      const planeZ = strikeZ + zOffset;
      const planeY = cfg.planeAltitude + p * 1.4;
      planeModel.root.position.set(-cfg.planeStartX, planeY, planeZ);
      fxGroup.add(planeModel.root);

      const dropXs = [];
      for (let b = 0; b < cfg.bombCountPerPlane; b++) {
        const bx = strikeX + (b - (cfg.bombCountPerPlane - 1) / 2) * cfg.bombSpacingX;
        dropXs.push({ x: bx, dropped: false });
      }

      planes.push({
        model: planeModel,
        y: planeY,
        z: planeZ,
        dropXs,
        targetY: groundY,
        contrailTimer: 0,
      });
    }

    return true;
  }

  function onPointerMove(event) {
    if (!domElement) return;
    const rect = domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    updateMarkerFromPointer();
  }

  function onPointerDown(event) {
    if (!targeting) return;
    if (event.button === 2) {
      cancelTargeting();
      return;
    }
    if (event.button === 0) {
      onPointerMove(event);
      callStrike(targetPoint.clone());
    }
  }

  if (typeof window !== 'undefined' && domElement) {
    window.addEventListener('pointermove', onPointerMove);
    domElement.addEventListener('pointerdown', onPointerDown);
  }

  function update(dt, elapsed = 0) {
    if (cooldownTimer > 0) {
      cooldownTimer = Math.max(0, cooldownTimer - dt);
    }

    if (targeting) {
      updateMarkerFromPointer();
      const pulse = 1 + Math.sin(elapsed * 7.5) * 0.08;
      marker.outerRing.scale.setScalar(pulse);
      marker.innerRing.rotation.z = elapsed * 2.5;
      marker.beamMat.opacity = 0.24 + Math.sin(elapsed * 7.5) * 0.1;
    }

    for (let i = planes.length - 1; i >= 0; i--) {
      const pl = planes[i];
      pl.model.root.position.x += cfg.planeSpeed * dt;
      pl.contrailTimer -= dt;
      if (pl.contrailTimer <= 0 && particles && particles.emitContrail) {
        pl.contrailTimer = 0.06;
        particles.emitContrail(
          new THREE.Vector3(pl.model.root.position.x - 4.2, pl.y, pl.z),
          0.75,
        );
      }

      for (const drop of pl.dropXs) {
        if (!drop.dropped && pl.model.root.position.x >= drop.x) {
          drop.dropped = true;
          const bMesh = new THREE.Mesh(bombGeo, bombMat);
          bMesh.position.set(drop.x, pl.y - 0.6, pl.z);
          fxGroup.add(bMesh);
          const fallGroundY = getSurfaceHeight(drop.x, pl.z, pl.targetY);
          bombs.push({
            mesh: bMesh,
            fallSpeed: cfg.bombFallSpeed,
            targetY: fallGroundY,
          });
        }
      }

      if (pl.model.root.position.x > cfg.planeStartX) {
        fxGroup.remove(pl.model.root);
        for (const m of pl.model.mats) m.dispose();
        planes.splice(i, 1);
      }
    }

    for (let i = bombs.length - 1; i >= 0; i--) {
      const b = bombs[i];
      b.mesh.position.y -= b.fallSpeed * dt;
      if (b.mesh.position.y <= b.targetY) {
        const hitPos = b.mesh.position.clone();
        hitPos.y = b.targetY;
        fxGroup.remove(b.mesh);
        bombs.splice(i, 1);
        spawnExplosion(hitPos);
      }
    }

    for (let i = explosions.length - 1; i >= 0; i--) {
      const ex = explosions[i];
      ex.age += dt;
      if (ex.age >= ex.life) {
        fxGroup.remove(ex.fireball);
        fxGroup.remove(ex.ring);
        ex.fireball.material.dispose();
        ex.ring.material.dispose();
        explosions.splice(i, 1);
        continue;
      }
      const t = ex.age / ex.life;
      const easeOut = 1 - (1 - t) * (1 - t);
      ex.fireball.scale.setScalar(
        cfg.explosionStartScale + easeOut * (cfg.explosionEndScale - cfg.explosionStartScale),
      );
      ex.fireball.position.y += dt * 2.2;
      ex.fireball.material.opacity = 0.92 * (1 - t);

      ex.ring.scale.setScalar(1.2 + easeOut * cfg.blastRadius * 0.9);
      ex.ring.material.opacity = 0.8 * (1 - t);
    }
  }

  function reset() {
    cancelTargeting();
    cooldownTimer = 0;

    for (const pl of planes) {
      fxGroup.remove(pl.model.root);
      for (const m of pl.model.mats) m.dispose();
    }
    planes.length = 0;

    for (const b of bombs) fxGroup.remove(b.mesh);
    bombs.length = 0;

    for (const ex of explosions) {
      fxGroup.remove(ex.fireball);
      fxGroup.remove(ex.ring);
      ex.fireball.material.dispose();
      ex.ring.material.dispose();
    }
    explosions.length = 0;
  }

  function getState() {
    return {
      targeting,
      cooldownTimer,
      cooldownDuration: cfg.cooldown,
      ready: cooldownTimer <= 0,
      canAfford: economy.getState().money >= cfg.price,
      price: cfg.price,
    };
  }

  function dispose() {
    if (typeof window !== 'undefined' && domElement) {
      window.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerdown', onPointerDown);
    }
  }

  return {
    toggleTargeting,
    enterTargeting,
    cancelTargeting,
    callStrike,
    update,
    reset,
    getState,
    dispose,
  };
}
