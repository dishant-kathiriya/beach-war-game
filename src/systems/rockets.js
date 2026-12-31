import * as THREE from 'three';
import { ROCKET_CONFIG } from '../data/rockets.js';

function createRocketMesh(cfg) {
  const group = new THREE.Group();
  const c = cfg.colors;

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.85, 8),
    new THREE.MeshStandardMaterial({ color: c.body, roughness: 0.55, metalness: 0.45 }),
  );
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.085, 0.28, 8),
    new THREE.MeshStandardMaterial({ color: c.nose, roughness: 0.45, metalness: 0.25 }),
  );
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -0.56;
  group.add(nose);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.55, 6),
    new THREE.MeshBasicMaterial({
      color: c.flame,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  flame.rotation.x = Math.PI / 2;
  flame.position.z = 0.65;
  group.add(flame);

  return { group, flame };
}

export function createRocketSystem({
  scene,
  camera,
  turret,
  beach,
  ocean,
  enemies,
  particles,
  onDetonate,
}) {
  const cfg = ROCKET_CONFIG;
  const rocketGroup = new THREE.Group();
  rocketGroup.name = 'PlayerRockets';
  scene.add(rocketGroup);

  const raycaster = new THREE.Raycaster();
  const activeRockets = [];
  const pendingLaunches = [];
  let cooldownTimer = 0;

  const tmpVec = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();
  const tmpStart = new THREE.Vector3();
  const tmpNDC = new THREE.Vector2(0, 0);

  function computeAimTarget(pointerNDC) {
    const targets = [
      ...(enemies ? enemies.getHitMeshes() : []),
      beach.terrain,
      ocean.mesh,
      ...beach.rocks.children,
    ];
    raycaster.setFromCamera(pointerNDC || tmpNDC, camera);
    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      return hits[0].point.clone();
    }
    return raycaster.ray.at(cfg.maxRange * 0.45, new THREE.Vector3());
  }

  function spawnSingleRocket(targetPoint, index) {
    const offset = cfg.launchOffsets[index % cfg.launchOffsets.length];
    tmpStart.set(offset[0], offset[1], offset[2]);
    turret.pitchPivot.localToWorld(tmpStart);

    const spreadAngle = (index - (cfg.salvoCount - 1) / 2) * 0.85;
    const end = targetPoint.clone();
    end.x += Math.sin(spreadAngle) * cfg.spread;
    end.z += Math.cos(spreadAngle) * cfg.spread * 0.6;

    // Ensure rockets hitting water land on the live Gerstner surface
    if (end.z <= -28 && ocean && ocean.getWaterHeight) {
      end.y = Math.max(end.y, ocean.getWaterHeight(end.x, end.z));
    }

    const totalDist = Math.max(4, tmpStart.distanceTo(end));
    const flightDuration = Math.max(0.28, totalDist / cfg.speed);
    const { group, flame } = createRocketMesh(cfg);
    group.position.copy(tmpStart);
    group.lookAt(end);
    rocketGroup.add(group);

    activeRockets.push({
      mesh: group,
      flame,
      start: tmpStart.clone(),
      end,
      age: 0,
      duration: flightDuration,
      smokeTimer: 0,
    });
  }

  function launch(pointerNDC = null) {
    if (cooldownTimer > 0) return false;
    cooldownTimer = cfg.cooldown;
    const baseTarget = computeAimTarget(pointerNDC);
    for (let i = 0; i < cfg.salvoCount; i++) {
      pendingLaunches.push({
        delay: i * cfg.salvoInterval,
        target: baseTarget.clone(),
        index: i,
      });
    }
    return true;
  }

  function detonate(pos) {
    const blastPos = pos.clone();
    if (blastPos.z <= -28 && ocean && ocean.getWaterHeight) {
      blastPos.y = Math.max(blastPos.y, ocean.getWaterHeight(blastPos.x, blastPos.z));
    }

    if (particles && particles.emitBigExplosion) {
      particles.emitBigExplosion(blastPos, 1.45, { shake: 0.22 });
    }
    if (particles && particles.emitGroundDecal) {
      particles.emitGroundDecal(blastPos, 2.3);
    }
    if (onDetonate) onDetonate(blastPos);
    if (blastPos.z <= -28 && particles && particles.emitWaterSpray) {
      particles.emitWaterSpray(blastPos, 1.5);
    }

    if (enemies) {
      const list = enemies.getActiveEnemies();
      for (const enemy of list) {
        const dist = enemy.position.distanceTo(blastPos);
        if (dist <= cfg.blastRadius) {
          const falloff = 1 - (dist / cfg.blastRadius) * 0.45;
          enemies.damageEnemy(enemy.id, cfg.damage * falloff, enemy.position, {
            damageType: 'rocket',
          });
        }
      }
    }
  }

  function update(dt) {
    if (cooldownTimer > 0) {
      cooldownTimer = Math.max(0, cooldownTimer - dt);
    }

    for (let i = pendingLaunches.length - 1; i >= 0; i--) {
      const p = pendingLaunches[i];
      p.delay -= dt;
      if (p.delay <= 0) {
        spawnSingleRocket(p.target, p.index);
        pendingLaunches.splice(i, 1);
      }
    }

    for (let i = activeRockets.length - 1; i >= 0; i--) {
      const r = activeRockets[i];
      r.age += dt;
      const t = Math.min(1, r.age / r.duration);
      const prevPos = tmpTarget.copy(r.mesh.position);

      tmpVec.lerpVectors(r.start, r.end, t);
      tmpVec.y += Math.sin(t * Math.PI) * cfg.arcLift;
      r.mesh.position.copy(tmpVec);
      r.mesh.lookAt(prevPos.clone().add(tmpVec.clone().sub(prevPos).multiplyScalar(2)));
      r.flame.scale.setScalar(0.85 + Math.random() * 0.35);

      r.smokeTimer -= dt;
      if (r.smokeTimer <= 0 && particles && particles.emitSmokePuff) {
        r.smokeTimer = cfg.smokeTrailInterval;
        particles.emitSmokePuff(r.mesh.position, 0.52);
      }

      if (t >= 1) {
        detonate(r.end);
        rocketGroup.remove(r.mesh);
        r.mesh.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) obj.material.dispose();
        });
        activeRockets.splice(i, 1);
      }
    }
  }

  function reset() {
    cooldownTimer = 0;
    pendingLaunches.length = 0;
    for (const r of activeRockets) {
      rocketGroup.remove(r.mesh);
      r.mesh.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
    }
    activeRockets.length = 0;
  }

  function getState() {
    return {
      cooldownTimer,
      cooldownDuration: cfg.cooldown,
      ready: cooldownTimer <= 0,
      salvoCount: cfg.salvoCount,
    };
  }

  return { launch, update, reset, getState };
}
