import './style.css';
import * as THREE from 'three';
import { SCENE_CONFIG } from './data/scene.js';
import { BASE_CONFIG } from './data/enemies.js';
import { createSky } from './world/sky.js';
import { createOcean } from './world/ocean.js';
import { createBeach } from './world/beach.js';
import { createLights } from './world/lights.js';
import { createPlayerTurret } from './entities/player.js';
import { createProjectiles } from './entities/projectile.js';
import { createEnemyManager } from './entities/enemy.js';
import { createCombatSystem } from './systems/combat.js';
import { createEconomySystem } from './systems/economy.js';
import { createWaveSystem } from './systems/waves.js';
import { createHud } from './ui/hud.js';

function init() {
  const { renderer: rCfg, camera: cCfg } = SCENE_CONFIG;

  const renderer = new THREE.WebGLRenderer({ antialias: rCfg.antialias });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, rCfg.maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = rCfg.exposure;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(rCfg.fogColor, rCfg.fogNear, rCfg.fogFar);

  const camera = new THREE.PerspectiveCamera(
    cCfg.fov,
    window.innerWidth / window.innerHeight,
    cCfg.near,
    cCfg.far,
  );
  camera.position.set(...cCfg.position);
  camera.lookAt(...cCfg.lookAt);

  const sky = createSky();
  scene.add(sky.mesh);

  createLights(scene);

  const beach = createBeach();
  scene.add(beach.group);

  const ocean = createOcean();
  scene.add(ocean.mesh);

  const turret = createPlayerTurret();
  scene.add(turret.root);

  const projectiles = createProjectiles(scene, turret.muzzleAnchor);

  const baseState = {
    health: BASE_CONFIG.maxHealth,
    maxHealth: BASE_CONFIG.maxHealth,
    damageFlash: 0,
    gameOver: false,
  };

  function onBaseDamage(amount) {
    if (baseState.gameOver || waves.getState().victory) return;
    baseState.health = Math.max(0, baseState.health - amount);
    baseState.damageFlash = BASE_CONFIG.damageFlashDuration;

    if (baseState.health <= 0) {
      baseState.gameOver = true;
      document.body.classList.add('is-gameover');
      document.body.classList.remove('is-break', 'is-victory');
      combat.setEnabled(false);
    }
  }

  const economy = createEconomySystem();

  const enemies = createEnemyManager({
    scene,
    beach,
    projectiles,
    onBaseDamage,
    onEnemyKilled({ id, kind, reward, position }) {
      if (economy.awardKill(id, reward)) {
        hud.spawnMoneyPopup(position, reward, kind);
      }
    },
  });

  const combat = createCombatSystem({
    camera,
    domElement: renderer.domElement,
    turret,
    beach,
    ocean,
    enemies,
    projectiles,
  });

  const waves = createWaveSystem({
    enemies,
    economy,
  });

  function restartGame() {
    baseState.health = BASE_CONFIG.maxHealth;
    baseState.damageFlash = 0;
    baseState.gameOver = false;
    document.body.classList.remove('is-gameover', 'is-break', 'is-victory');

    economy.reset();
    enemies.reset();
    projectiles.reset();
    combat.reset();
    waves.reset();
    hud.clearPopups();
  }

  const hud = createHud({
    onRestart: restartGame,
    onStartEarly: () => {
      if (waves.startNextWaveEarly()) {
        document.body.classList.remove('is-break');
        combat.setEnabled(true);
      }
    },
  });

  const timer = new THREE.Timer();
  timer.connect(document);

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

  function animate() {
    requestAnimationFrame(animate);
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const elapsed = timer.getElapsed();

    ocean.update(elapsed);
    beach.update(elapsed);

    if (baseState.damageFlash > 0) {
      baseState.damageFlash = Math.max(0, baseState.damageFlash - dt);
    }

    const waveStateBefore = waves.getState();
    if (!baseState.gameOver && !waveStateBefore.victory) {
      enemies.update(dt, elapsed, { spawningEnabled: false, camera });
      waves.update(dt);
    }

    const waveState = waves.getState();
    const canCombatRun = !baseState.gameOver && !waveState.victory && waveState.phase === 'fighting';
    combat.setEnabled(canCombatRun);

    document.body.classList.toggle('is-break', !baseState.gameOver && !waveState.victory && waveState.phase === 'break');
    document.body.classList.toggle('is-victory', !baseState.gameOver && waveState.victory);

    combat.update(dt);
    projectiles.update(dt);
    economy.update(dt);
    hud.updatePopups(dt, camera);
    hud.update(combat.getState(), baseState, economy.getState(), waveState);

    renderer.render(scene, camera);
  }

  animate();
}

init();
