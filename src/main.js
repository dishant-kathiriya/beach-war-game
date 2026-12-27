import './style.css';
import * as THREE from 'three';
import { SCENE_CONFIG } from './data/scene.js';
import { BASE_CONFIG, ENEMIES } from './data/enemies.js';
import { BASE_PURCHASES, DEV_TEST_MONEY, SHOP_CONFIG, TROOP_TYPES } from './data/shop.js';
import { DEFAULT_QUALITY, QUALITY_PRESETS } from './data/quality.js';
import { SKINS, WEAPONS } from './data/weapons.js';
import { createSky } from './world/sky.js';
import { createOcean } from './world/ocean.js';
import { createBeach } from './world/beach.js';
import { createLights } from './world/lights.js';
import { createPBRMaterialLibrary } from './render/textures.js';
import { createEnvironmentLighting } from './render/environment.js';
import { createTerrainAndFoliage } from './render/instancing.js';
import { createParticleSystem } from './render/particles.js';
import { createPlayerTurret } from './entities/player.js';
import { createProjectiles } from './entities/projectile.js';
import { createEnemyManager } from './entities/enemy.js';
import { createTroopManager } from './entities/troop.js';
import { createCombatSystem } from './systems/combat.js';
import { createEconomySystem } from './systems/economy.js';
import { createLoadoutSystem } from './systems/loadout.js';
import { createWaveSystem } from './systems/waves.js';
import { createAirStrikeSystem } from './systems/airstrike.js';
import { createHud } from './ui/hud.js';
import { createShopUI } from './ui/shop.js';

function init() {
  const { renderer: rCfg, camera: cCfg } = SCENE_CONFIG;

  let currentQualityId = DEFAULT_QUALITY;
  const initialPreset = QUALITY_PRESETS[currentQualityId];

  const renderer = new THREE.WebGLRenderer({ antialias: rCfg.antialias });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, initialPreset.maxPixelRatio));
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

  const lights = createLights(scene);

  const beach = createBeach();
  scene.add(beach.group);

  const ocean = createOcean();
  scene.add(ocean.group);

  const turret = createPlayerTurret();
  scene.add(turret.root);

  const environment = createEnvironmentLighting(renderer, scene, initialPreset);
  const textureLib = createPBRMaterialLibrary(renderer, initialPreset);
  const terrainFoliage = createTerrainAndFoliage({ scene, beach });
  const particles = createParticleSystem({ scene, ocean });
  beach.applyPBR(textureLib);
  turret.applyPBR(textureLib);
  terrainFoliage.applyQuality(currentQualityId, textureLib);
  ocean.applyQuality(currentQualityId);
  sky.applyQuality(currentQualityId);
  particles.applyQuality(currentQualityId);
  lights.applyQuality(initialPreset);

  function setQuality(qualityId) {
    const preset = QUALITY_PRESETS[qualityId];
    if (!preset) return;
    currentQualityId = qualityId;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.maxPixelRatio));
    renderer.setSize(window.innerWidth, window.innerHeight);
    lights.applyQuality(preset);
    environment.applyQuality(preset);
    textureLib.applyQuality(preset);
    beach.applyPBR(textureLib);
    turret.applyPBR(textureLib);
    terrainFoliage.applyQuality(qualityId, textureLib);
    ocean.applyQuality(qualityId);
    sky.applyQuality(qualityId);
    particles.applyQuality(qualityId);
  }

  const projectiles = createProjectiles(scene, turret.muzzleAnchor, ocean, particles);

  const baseState = {
    health: BASE_CONFIG.maxHealth,
    maxHealth: BASE_CONFIG.maxHealth,
    damageFlash: 0,
    gameOver: false,
  };

  const warningState = {
    text: '',
    timer: 0,
  };

  function onAircraftWarning(text, duration = 1.8) {
    warningState.text = text;
    warningState.timer = Math.max(warningState.timer, duration);
  }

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
  const loadout = createLoadoutSystem({ turret });

  let troops = null;

  const enemies = createEnemyManager({
    scene,
    beach,
    ocean,
    projectiles,
    onBaseDamage,
    onAircraftWarning,
    onTroopShot(damage) {
      if (!troops || troops.getOccupiedSlots() === 0) return null;
      if (Math.random() < SHOP_CONFIG.strayEnemyShotChanceToTroop) {
        return troops.damageRandomTroop(damage);
      }
      return null;
    },
    onEnemyKilled({ id, kind, reward, position }) {
      if (economy.awardKill(id, reward)) {
        hud.spawnMoneyPopup(position, reward, kind);
      }
    },
  });

  troops = createTroopManager({ scene, enemies, projectiles });

  const combat = createCombatSystem({
    camera,
    domElement: renderer.domElement,
    turret,
    beach,
    ocean,
    enemies,
    projectiles,
    loadout,
  });

  const airstrike = createAirStrikeSystem({
    scene,
    camera,
    domElement: renderer.domElement,
    beach,
    ocean,
    enemies,
    economy,
    projectiles,
    particles,
  });

  const waves = createWaveSystem({
    enemies,
    economy,
    onWaveStart({ bossId }) {
      if (bossId && ENEMIES[bossId]) {
        onAircraftWarning(`BOSS WARNING · ${ENEMIES[bossId].name.toUpperCase()}!`, 3.0);
      }
    },
  });

  function startNextWave() {
    if (waves.startNextWaveEarly()) {
      document.body.classList.remove('is-break');
      combat.setEnabled(true);
    }
  }

  function buyWeapon(weaponId) {
    const weapon = WEAPONS[weaponId];
    if (!weapon || loadout.ownsWeapon(weaponId)) return false;
    if (!economy.spend(weapon.price)) return false;
    loadout.unlockWeapon(weaponId);
    combat.syncWeapon({ refillAmmo: true });
    return true;
  }

  function equipWeapon(weaponId) {
    if (!loadout.equipWeapon(weaponId)) return false;
    combat.syncWeapon({ refillAmmo: true });
    return true;
  }

  function buyUpgrade(weaponId, upgradeKey) {
    if (!loadout.ownsWeapon(weaponId)) return false;
    const cost = loadout.getUpgradeCost(weaponId, upgradeKey);
    if (cost === null || !economy.spend(cost)) return false;
    loadout.applyUpgrade(weaponId, upgradeKey);
    combat.syncWeapon({ refillAmmo: upgradeKey === 'ammo' });
    return true;
  }

  function buySkin(skinId) {
    const skin = SKINS[skinId];
    if (!skin || loadout.ownsSkin(skinId)) return false;
    if (!economy.spend(skin.price)) return false;
    loadout.unlockSkin(skinId);
    return true;
  }

  function equipSkin(skinId) {
    return loadout.equipSkin(skinId);
  }

  function buyTroop(typeId) {
    const cfg = TROOP_TYPES[typeId];
    if (!cfg || !troops.hasFreeSlot()) return false;
    if (!economy.spend(cfg.price)) return false;
    if (!troops.hireTroop(typeId)) {
      economy.awardBonus(cfg.price);
      return false;
    }
    return true;
  }

  function buyRepair() {
    const cfg = BASE_PURCHASES.repair;
    if (baseState.health >= baseState.maxHealth) return false;
    if (!economy.spend(cfg.price)) return false;
    baseState.health = Math.min(baseState.maxHealth, baseState.health + cfg.healAmount);
    return true;
  }

  function buyArmour() {
    const cfg = BASE_PURCHASES.armour;
    if (!economy.spend(cfg.price)) return false;
    baseState.maxHealth += cfg.maxHealthBonus;
    baseState.health += cfg.maxHealthBonus;
    return true;
  }

  const shop = createShopUI({
    onStartEarly: startNextWave,
    onBuyWeapon: buyWeapon,
    onEquipWeapon: equipWeapon,
    onBuyUpgrade: buyUpgrade,
    onBuySkin: buySkin,
    onEquipSkin: equipSkin,
    onBuyTroop: buyTroop,
    onBuyRepair: buyRepair,
    onBuyArmour: buyArmour,
  });

  function restartGame() {
    baseState.maxHealth = BASE_CONFIG.maxHealth;
    baseState.health = BASE_CONFIG.maxHealth;
    baseState.damageFlash = 0;
    baseState.gameOver = false;
    warningState.text = '';
    warningState.timer = 0;
    document.body.classList.remove('is-gameover', 'is-break', 'is-victory');

    economy.reset();
    loadout.reset();
    troops.reset();
    enemies.reset();
    projectiles.reset();
    particles.reset();
    airstrike.reset();
    combat.reset();
    waves.reset();
    shop.reset();
    hud.clearPopups();
  }

  function toggleAirStrikeTargeting() {
    const waveState = waves.getState();
    if (baseState.gameOver || waveState.victory || waveState.phase !== 'fighting') return;
    airstrike.toggleTargeting();
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code === 'KeyQ') {
      toggleAirStrikeTargeting();
    } else if (event.code === 'Escape') {
      airstrike.cancelTargeting();
    }
  });

  const hud = createHud({
    onRestart: restartGame,
    onStartEarly: startNextWave,
    onAirStrikeClick: toggleAirStrikeTargeting,
    onQualityChange: setQuality,
    initialQuality: currentQualityId,
  });

  // Dev-only test keys & FPS counter (stripped completely from production builds)
  let devFpsEl = null;
  let devFpsFrames = 0;
  let devFpsElapsed = 0;
  if (import.meta.env.DEV) {
    devFpsEl = document.createElement('div');
    devFpsEl.className = 'dev-fps-badge';
    devFpsEl.id = 'dev-fps-counter';
    devFpsEl.textContent = 'FPS --';
    document.body.appendChild(devFpsEl);

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      if (event.code === 'KeyM') {
        economy.awardBonus(DEV_TEST_MONEY);
      } else if (event.code === 'KeyN') {
        if (baseState.gameOver || waves.getState().victory) return;
        const phase = waves.getState().phase;
        if (phase === 'fighting') {
          enemies.clearAll();
          waves.forceClearWave();
        } else if (phase === 'break') {
          startNextWave();
        }
      }
    });
  }

  const timer = new THREE.Timer();
  timer.connect(document);

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    ocean.onResize();
  }
  window.addEventListener('resize', onResize);

  function animate() {
    requestAnimationFrame(animate);
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const elapsed = timer.getElapsed();

    sky.update(elapsed);
    ocean.update(elapsed);
    beach.update(elapsed);

    if (baseState.damageFlash > 0) {
      baseState.damageFlash = Math.max(0, baseState.damageFlash - dt);
    }
    if (warningState.timer > 0) {
      warningState.timer = Math.max(0, warningState.timer - dt);
    }

    const waveStateBefore = waves.getState();
    if (!baseState.gameOver && !waveStateBefore.victory) {
      enemies.update(dt, elapsed, { spawningEnabled: false, camera });
      waves.update(dt);
    }

    const waveState = waves.getState();
    const isBreak = !baseState.gameOver && !waveState.victory && waveState.phase === 'break';
    if (baseState.gameOver || waveState.victory || isBreak) {
      airstrike.cancelTargeting();
    }
    const airStrikeState = airstrike.getState();
    const canCombatRun =
      !baseState.gameOver &&
      !waveState.victory &&
      waveState.phase === 'fighting' &&
      !airStrikeState.targeting;
    combat.setEnabled(canCombatRun);

    troops.update(dt, elapsed, {
      active: !baseState.gameOver && !waveState.victory && waveState.phase === 'fighting',
      camera,
    });
    airstrike.update(dt, elapsed);

    document.body.classList.toggle('is-break', isBreak);
    document.body.classList.toggle('is-victory', !baseState.gameOver && waveState.victory);
    document.body.classList.toggle('is-airstrike-targeting', airStrikeState.targeting);

    combat.update(dt);
    projectiles.update(dt);
    particles.update(dt);
    economy.update(dt);
    hud.updatePopups(dt, camera);
    hud.update(
      combat.getState(),
      baseState,
      economy.getState(),
      waveState,
      warningState,
      enemies.getBossState(),
      airStrikeState,
    );
    shop.update({
      waveState,
      economyState: economy.getState(),
      baseState,
      loadout,
      troopState: troops.getState(),
      visible: isBreak,
    });

    renderer.render(scene, camera);

    if (import.meta.env.DEV && devFpsEl) {
      devFpsFrames += 1;
      devFpsElapsed += dt;
      if (devFpsElapsed >= 0.4) {
        const fps = Math.round(devFpsFrames / devFpsElapsed);
        devFpsEl.textContent = `FPS ${fps}`;
        devFpsFrames = 0;
        devFpsElapsed = 0;
      }
    }
  }

  animate();
}

init();
