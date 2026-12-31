import './style.css';
import * as THREE from 'three';
import { SCENE_CONFIG } from './data/scene.js';
import { CAMPAIGN_CONFIG, isPlayableSlice, generateCampaign } from './data/campaigns.js';
import { THEATRE_THEMES, getTheatreTheme } from './data/themes.js';
import { BASE_CONFIG, COMBAT_MULTIPLIERS, ENEMIES } from './data/enemies.js';
import { BASE_PURCHASES, DEV_TEST_MONEY, SHOP_CONFIG, TROOP_TYPES } from './data/shop.js';
import { QUALITY_PRESETS, getEffectiveMaxPixelRatio } from './data/quality.js';
import { SKINS, WEAPONS, WEAPON_ORDER } from './data/weapons.js';
import { createSky } from './world/sky.js';
import { createOcean } from './world/ocean.js';
import { createBeach } from './world/beach.js';
import { createLights } from './world/lights.js';
import { createPBRMaterialLibrary } from './render/textures.js';
import { createEnvironmentLighting } from './render/environment.js';
import { createTerrainAndFoliage } from './render/instancing.js';
import { createParticleSystem } from './render/particles.js';
import { createModelLibrary } from './render/models.js';
import { createVehicleLibrary } from './render/vehicles.js';
import { createFleetLibrary } from './render/fleet.js';
import { createPostProcessing } from './render/postprocessing.js';
import { createPlayerTurret } from './entities/player.js';
import { createProjectiles } from './entities/projectile.js';
import { createEnemyManager } from './entities/enemy.js';
import { createTroopManager } from './entities/troop.js';
import { createCombatSystem } from './systems/combat.js';
import { createEconomySystem } from './systems/economy.js';
import { createLoadoutSystem } from './systems/loadout.js';
import { createSaveSystem } from './systems/save.js';
import { createWaveSystem, GAME_STATES } from './systems/waves.js';
import { createAirStrikeSystem } from './systems/airstrike.js';
import { createRocketSystem } from './systems/rockets.js';
import { createAudioSystem } from './systems/audio.js';
import { createHud } from './ui/hud.js';
import { createMenusUI } from './ui/menus.js';
import { createShopUI } from './ui/shop.js';
import { createUpgradeScreen } from './ui/upgradeScreen.js';
import { createWeaponPanel } from './ui/weaponPanel.js';

function init() {
  const { renderer: rCfg, camera: cCfg } = SCENE_CONFIG;

  const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const urlQuality = urlParams ? urlParams.get('quality') : null;
  const urlTheme = urlParams ? urlParams.get('theme') : null;
  const startTestWaveOnBoot = Boolean(
    urlParams && (urlParams.get('testWave') === '1' || urlParams.get('testWave') === 'true'),
  );

  const save = createSaveSystem({ allowTestSlot: import.meta.env.DEV });
  const initialSave = save.getData();
  const audio = createAudioSystem({ initialMuted: initialSave.muted });

  let currentQualityId = initialSave.qualityId;
  const initialPreset = QUALITY_PRESETS[currentQualityId];

  let activeCampaign = 1;
  let activeLevel = 1;
  let inMenu = true;
  let paused = false;
  let gameState = GAME_STATES.menu;
  let defeatPaid = false;
  let isHydrating = false;
  let testWaveActive = false;
  let testWavePersistProgress = false;

  // Unlock Web Audio on first user interaction
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  const renderer = new THREE.WebGLRenderer({ antialias: rCfg.antialias });
  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, getEffectiveMaxPixelRatio(currentQualityId)),
  );
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = rCfg.exposure;
  renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(rCfg.fogColor, rCfg.fogNear, rCfg.fogFar);

  const camera = new THREE.PerspectiveCamera(
    cCfg.fov,
    window.innerWidth / window.innerHeight,
    cCfg.near,
    cCfg.far,
  );
  const baseCameraPos = new THREE.Vector3(...cCfg.position);
  camera.position.copy(baseCameraPos);
  camera.lookAt(...cCfg.lookAt);

  const lastPointerNDC = new THREE.Vector2(0, 0);
  window.addEventListener('pointermove', (event) => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    lastPointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    lastPointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  });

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
  const modelLib = createModelLibrary({ qualityId: currentQualityId });
  const vehicleLib = createVehicleLibrary({ qualityId: currentQualityId });
  const fleetLib = createFleetLibrary({ qualityId: currentQualityId });
  const postprocessing = createPostProcessing(renderer, scene, camera, currentQualityId);
  modelLib.onPackReady(() => {
    if (loadout) turret.setWeaponVisual(loadout.getState().equippedWeaponId, modelLib);
  });
  modelLib.preloadAll();
  beach.applyPBR(textureLib);
  turret.applyPBR(textureLib);
  terrainFoliage.applyQuality(currentQualityId, textureLib);
  ocean.applyQuality(currentQualityId);
  sky.applyQuality(currentQualityId);
  particles.applyQuality(currentQualityId);
  lights.applyQuality(initialPreset);
  const directOutputInitial = !postprocessing.isEnabled();
  sky.setDirectOutput(directOutputInitial);
  ocean.setDirectOutput(directOutputInitial);

  let economy = null;
  let loadout = null;
  let hud = null;
  let menus = null;
  let upgradeScreen = null;
  let weaponPanel = null;
  let upgradeReturnScreen = 'main_menu';
  let projectiles = null;

  function buildSaveSnapshot() {
    const existing = save.getData();
    return {
      ...existing,
      money: economy ? economy.getState().money : existing.money,
      loadout: loadout ? loadout.serialize() : existing.loadout,
      qualityId: currentQualityId,
      muted: audio.isMuted(),
      autoFire: combat ? combat.isAutoFire() : (existing.autoFire !== false),
    };
  }

  function persistProgress() {
    if (isHydrating || (testWaveActive && !testWavePersistProgress) || !economy || !loadout) return;
    save.persist(buildSaveSnapshot());
  }

  function setQuality(qualityId, { persist = true } = {}) {
    const preset = QUALITY_PRESETS[qualityId];
    if (!preset) return;
    currentQualityId = qualityId;
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, getEffectiveMaxPixelRatio(qualityId)),
    );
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
    modelLib.setQuality(qualityId);
    vehicleLib.applyQuality(qualityId);
    fleetLib.applyQuality(qualityId);
    postprocessing.applyQuality(qualityId);
    const directOutput = !postprocessing.isEnabled();
    sky.setDirectOutput(directOutput);
    ocean.setDirectOutput(directOutput);
    if (projectiles) projectiles.applyQuality(qualityId);
    if (hud) hud.setQualitySelection(qualityId);
    if (persist) persistProgress();
  }

  projectiles = createProjectiles(scene, turret.muzzleAnchors || turret.muzzleAnchor, ocean, particles);
  projectiles.applyQuality(currentQualityId);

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
    if (inMenu || baseState.gameOver || waves.getState().victory) return;
    baseState.health = Math.max(0, baseState.health - amount);
    baseState.damageFlash = BASE_CONFIG.damageFlashDuration;

    if (baseState.health <= 0) {
      baseState.gameOver = true;
      gameState = GAME_STATES.defeat;
      if (!defeatPaid) {
        defeatPaid = true;
        const wState = waves.getState();
        const consolation = Math.round(
          (COMBAT_MULTIPLIERS.defeatConsolationBase + COMBAT_MULTIPLIERS.defeatConsolationPerWave * (wState.wave || 1)) *
            (wState.rewardMultiplier || 1),
        );
        economy.awardBonus(consolation);
        persistProgress();
      }
      document.body.classList.add('is-gameover');
      document.body.classList.remove('is-break', 'is-victory');
      combat.setEnabled(false);
    }
  }

  economy = createEconomySystem({
    onChange() {
      persistProgress();
    },
  });
  loadout = createLoadoutSystem({ turret });

  function hydrateFromSave(data) {
    isHydrating = true;
    economy.setMoney(data.money);
    loadout.hydrate(data.loadout);
    if (data.qualityId && data.qualityId !== currentQualityId) {
      setQuality(data.qualityId, { persist: false });
    } else if (hud) {
      hud.setQualitySelection(currentQualityId);
    }
    audio.setMuted(Boolean(data.muted));
    if (hud) hud.setMutedState(audio.isMuted());
    const nextAutoFire = data.autoFire !== false;
    combat.setAutoFire(nextAutoFire);
    if (hud && hud.setAutoFireState) hud.setAutoFireState(nextAutoFire);
    combat.syncWeapon({ refillAmmo: true });
    isHydrating = false;
  }

  let troops = null;

  const enemies = createEnemyManager({
    scene,
    beach,
    ocean,
    projectiles,
    modelLib,
    vehicleLib,
    fleetLib,
    particles,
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
        if (hud.triggerHitMarker) hud.triggerHitMarker('kill');
        const isBig = kind !== 'soldier';
        audio.playKill(isBig);
        if (isBig) audio.playExplosion(1.1);
      }
    },
  });

  troops = createTroopManager({ scene, enemies, projectiles, modelLib });

  const combat = createCombatSystem({
    camera,
    domElement: renderer.domElement,
    turret,
    beach,
    ocean,
    enemies,
    projectiles,
    loadout,
    onHit({ type, enemyId, turretIndex }) {
      if (enemyId !== null && hud && hud.triggerHitMarker) {
        const meta = enemies.getEnemyLastHitMeta ? enemies.getEnemyLastHitMeta(enemyId) : null;
        const isWeakOrArmor =
          type === 'enemyBoat' ||
          turretIndex !== undefined ||
          Boolean(meta && meta.isHeadshot);
        hud.triggerHitMarker(isWeakOrArmor ? 'armor' : 'hit');
      }
    },
    onShot(weaponId) {
      audio.playShot(weaponId);
    },
    onReload() {
      audio.playReload();
    },
    initialAutoFire: initialSave.autoFire !== false,
  });

  hydrateFromSave(initialSave);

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

  const rockets = createRocketSystem({
    scene,
    camera,
    turret,
    beach,
    ocean,
    enemies,
    particles,
    onDetonate() {
      audio.playExplosion(1.35);
    },
  });

  const waves = createWaveSystem({
    enemies,
    economy,
    onWaveStart({ bossId }) {
      if (bossId && ENEMIES[bossId]) {
        onAircraftWarning(`BOSS WARNING · ${ENEMIES[bossId].name.toUpperCase()}!`, 3.0);
      }
    },
    onLevelComplete({ campaign, level }) {
      audio.playVictory();
      if (testWaveActive && !testWavePersistProgress) return;
      persistProgress();
      save.markLevelCleared(campaign, level);
      if (menus) menus.refresh();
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
    turret.setWeaponVisual(weaponId, modelLib);
    combat.syncWeapon({ refillAmmo: true });
    persistProgress();
    return true;
  }

  function applyTheatreTheme(themeId) {
    const theme = getTheatreTheme(themeId);
    sky.applyTheme(theme);
    lights.applyTheme(theme);
    beach.applyTheme(theme);
    ocean.applyTheme(theme);
    terrainFoliage.applyTheme(theme);
    if (environment && environment.applyTheme) environment.applyTheme(theme);
    postprocessing.applyTheme(theme);
    if (theme.fog) {
      scene.fog.color.setHex(theme.fog.color);
      scene.fog.near = theme.fog.near;
      scene.fog.far = theme.fog.far;
    }
    if (theme.exposure !== undefined) {
      renderer.toneMappingExposure = theme.exposure;
    }
  }

  function equipWeapon(weaponId) {
    if (!loadout.equipWeapon(weaponId)) return false;
    turret.setWeaponVisual(weaponId, modelLib);
    combat.syncWeapon({ refillAmmo: true, switched: true });
    persistProgress();
    return true;
  }

  function switchWeaponLive(weaponId) {
    if (!loadout.ownsWeapon(weaponId)) return false;
    if (loadout.getState().equippedWeaponId === weaponId) return false;
    const ok = equipWeapon(weaponId);
    if (ok && !inMenu && hud) {
      const waveState = waves.getState();
      const isBreak = !baseState.gameOver && !waveState.victory && waveState.phase === 'break';
      hud.update(
        combat.getState(),
        baseState,
        economy.getState(),
        waveState,
        warningState,
        enemies.getBossState(),
        airstrike.getState(),
        { hasNextPlayable: false, nextLabel: 'Next Level' },
        rockets.getState(),
      );
      if (weaponPanel) {
        weaponPanel.update({
          loadoutState: loadout.getState(),
          visible: !baseState.gameOver && !waveState.victory && !isBreak,
        });
      }
    }
    return ok;
  }

  function buyUpgrade(weaponId, upgradeKey) {
    if (!loadout.ownsWeapon(weaponId)) return false;
    const cost = loadout.getUpgradeCost(weaponId, upgradeKey);
    if (cost === null || !economy.spend(cost)) return false;
    loadout.applyUpgrade(weaponId, upgradeKey);
    combat.syncWeapon({ refillAmmo: upgradeKey === 'ammo' });
    persistProgress();
    return true;
  }

  function buySkin(skinId) {
    const skin = SKINS[skinId];
    if (!skin || loadout.ownsSkin(skinId)) return false;
    if (!economy.spend(skin.price)) return false;
    loadout.unlockSkin(skinId);
    persistProgress();
    return true;
  }

  function equipSkin(skinId) {
    const ok = loadout.equipSkin(skinId);
    if (ok) persistProgress();
    return ok;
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

  function setPaused(nextPaused) {
    if (inMenu || baseState.gameOver || waves.getState().victory) {
      paused = false;
    } else {
      paused = Boolean(nextPaused);
    }
    audio.setPaused(paused);
    document.body.classList.toggle('is-paused', paused);
    if (hud) hud.setPausedVisible(paused);
    if (paused) combat.setEnabled(false);
  }

  function togglePause() {
    if (inMenu || baseState.gameOver || waves.getState().victory) return;
    audio.playClick();
    setPaused(!paused);
  }

  function toggleMute() {
    const nextMuted = audio.toggleMute();
    if (hud) hud.setMutedState(nextMuted);
    persistProgress();
  }

  function clearBattlefield() {
    paused = false;
    audio.setPaused(false);
    document.body.classList.remove('is-paused');
    if (hud) hud.setPausedVisible(false);
    baseState.maxHealth = BASE_CONFIG.maxHealth;
    baseState.health = BASE_CONFIG.maxHealth;
    baseState.damageFlash = 0;
    baseState.gameOver = false;
    defeatPaid = false;
    warningState.text = '';
    warningState.timer = 0;
    document.body.classList.remove('is-gameover', 'is-break', 'is-victory', 'is-airstrike-targeting');

    economy.resetLevelStats();
    troops.reset();
    enemies.reset();
    projectiles.reset();
    particles.reset();
    airstrike.reset();
    rockets.reset();
    camera.position.copy(baseCameraPos);
    combat.reset();
    shop.reset();
    if (hud) hud.clearPopups();
  }

  function launchLevel(campaign, level) {
    testWaveActive = false;
    testWavePersistProgress = false;
    activeCampaign = campaign;
    activeLevel = level;
    inMenu = false;
    const campData = generateCampaign(campaign);
    const chosenTheme =
      (urlTheme && THEATRE_THEMES[urlTheme] ? urlTheme : null) ||
      (campData ? campData.themeId : 'beach');
    applyTheatreTheme(chosenTheme);
    clearBattlefield();
    if (menus) menus.setScreen('playing');
    waves.startLevel({ campaign, level });
  }

  function launchTestWave({ persistProgress = false, theme = null } = {}) {
    testWaveActive = true;
    testWavePersistProgress = Boolean(persistProgress);
    inMenu = false;
    const chosenTheme =
      (theme && THEATRE_THEMES[theme] ? theme : null) ||
      (urlTheme && THEATRE_THEMES[urlTheme] ? urlTheme : 'beach');
    applyTheatreTheme(chosenTheme);
    clearBattlefield();
    if (menus) menus.setScreen('playing');
    waves.startTestWave();
    // Flush the deterministic showcase queue immediately so infantry, tank, boat, and aircraft
    // are simultaneously active even on slow software WebGL renderers.
    for (let i = 0; i < 8; i++) {
      waves.update(0.2);
    }
    for (let step = 0; step < 40; step++) {
      enemies.update(0.05, step * 0.05, { spawningEnabled: false, camera });
    }
    return true;
  }

  function retryCurrentLevel() {
    if (testWaveActive) {
      launchTestWave({ persistProgress: testWavePersistProgress });
    } else {
      launchLevel(activeCampaign, activeLevel);
    }
  }

  function playNextLevel() {
    if (testWaveActive) {
      returnToMainMenu();
      return;
    }
    if (activeLevel < CAMPAIGN_CONFIG.specialBossLevel) {
      const nextLevel = activeLevel + 1;
      if (isPlayableSlice(activeCampaign, nextLevel) && save.isLevelUnlocked(activeCampaign, nextLevel)) {
        launchLevel(activeCampaign, nextLevel);
        return;
      }
    } else if (activeCampaign < CAMPAIGN_CONFIG.totalCampaigns) {
      const nextCampaign = activeCampaign + 1;
      if (isPlayableSlice(nextCampaign, 1) && save.isLevelUnlocked(nextCampaign, 1)) {
        launchLevel(nextCampaign, 1);
        return;
      }
    }
    returnToLevelMap();
  }

  function returnToLevelMap() {
    testWaveActive = false;
    testWavePersistProgress = false;
    inMenu = true;
    clearBattlefield();
    waves.stopToMenu();
    combat.setEnabled(false);
    if (menus) menus.openLevelMap(activeCampaign);
  }

  function resetAllProgress() {
    const clean = save.resetSave();
    testWaveActive = false;
    testWavePersistProgress = false;
    activeCampaign = 1;
    activeLevel = 1;
    inMenu = true;
    clearBattlefield();
    waves.stopToMenu();
    combat.setEnabled(false);
    hydrateFromSave(clean);
    turret.setWeaponVisual(loadout.getState().equippedWeaponId, modelLib);
    if (weaponPanel) weaponPanel.reset();
    if (menus) menus.refresh();
  }

  function toggleAirStrikeTargeting() {
    if (inMenu) return;
    const waveState = waves.getState();
    if (baseState.gameOver || waveState.victory || waveState.phase !== 'fighting') return;
    airstrike.toggleTargeting();
  }

  function returnToMainMenu() {
    testWaveActive = false;
    testWavePersistProgress = false;
    inMenu = true;
    applyTheatreTheme(urlTheme && THEATRE_THEMES[urlTheme] ? urlTheme : 'beach');
    clearBattlefield();
    waves.stopToMenu();
    combat.setEnabled(false);
    if (menus) menus.setScreen('main_menu');
  }

  function launchRocketSalvo() {
    if (inMenu || paused) return;
    const waveState = waves.getState();
    if (baseState.gameOver || waveState.victory || waveState.phase !== 'fighting') return;
    if (rockets.launch(lastPointerNDC)) {
      audio.playRocket();
    }
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code === 'KeyP') {
      togglePause();
    } else if (event.code === 'KeyQ' && !paused) {
      toggleAirStrikeTargeting();
    } else if (event.code === 'KeyE' && !paused) {
      launchRocketSalvo();
    } else if (event.code === 'Escape') {
      if (airstrike.getState().targeting) {
        airstrike.cancelTargeting();
      } else if (!inMenu) {
        togglePause();
      }
    } else if (!inMenu && !paused && /^Digit[1-5]$/.test(event.code)) {
      const idx = Number(event.code.replace('Digit', '')) - 1;
      const wId = WEAPON_ORDER[idx];
      if (wId) switchWeaponLive(wId);
    }
  });

  function openUpgrades(fromScreen = 'main_menu') {
    upgradeReturnScreen = fromScreen;
    inMenu = true;
    combat.setEnabled(false);
    document.body.classList.add('is-menu');
    if (menus) menus.setScreen('playing'); // hide menu shell beneath upgrade overlay
    document.body.classList.add('is-menu');
    if (upgradeScreen) upgradeScreen.setVisible(true);
  }

  function closeUpgrades() {
    if (upgradeScreen) upgradeScreen.setVisible(false);
    if (menus) menus.setScreen(upgradeReturnScreen === 'levels' ? 'levels' : 'main_menu');
    if (upgradeReturnScreen === 'levels') {
      menus.openLevelMap(activeCampaign);
    }
  }

  hud = createHud({
    onRestart: retryCurrentLevel,
    onNextLevel: playNextLevel,
    onReturnToLevels: returnToLevelMap,
    onReturnToMainMenu: returnToMainMenu,
    onTogglePause: togglePause,
    onToggleMute: toggleMute,
    onOpenUpgrades: () => {
      clearBattlefield();
      waves.stopToMenu();
      openUpgrades('levels');
    },
    onStartEarly: startNextWave,
    onRocketClick: launchRocketSalvo,
    onAirStrikeClick: toggleAirStrikeTargeting,
    onQualityChange: (id) => setQuality(id, { persist: true }),
    onToggleAutoFire: () => {
      const next = !combat.isAutoFire();
      combat.setAutoFire(next);
      if (hud) hud.setAutoFireState(next);
      persistProgress();
    },
    initialQuality: currentQualityId,
    initialMuted: audio.isMuted(),
    initialAutoFire: combat.isAutoFire(),
  });

  menus = createMenusUI({
    save,
    onPlayLevel: launchLevel,
    onOpenUpgrades: (from) => openUpgrades(from),
    onResetProgress: resetAllProgress,
  });

  upgradeScreen = createUpgradeScreen({
    save,
    loadout,
    economy,
    onBuyWeapon: buyWeapon,
    onEquipWeapon: equipWeapon,
    onBuyUpgrade: buyUpgrade,
    onBuySkin: buySkin,
    onEquipSkin: equipSkin,
    onBack: closeUpgrades,
  });

  weaponPanel = createWeaponPanel({
    onSelectWeapon: switchWeaponLive,
  });
  turret.setWeaponVisual(loadout.getState().equippedWeaponId, modelLib);

  if (urlQuality && QUALITY_PRESETS[urlQuality]) {
    setQuality(urlQuality, { persist: false });
  }
  if (urlTheme && THEATRE_THEMES[urlTheme]) {
    applyTheatreTheme(urlTheme);
  }

  if (typeof window !== 'undefined') {
    window.__SBS_DEBUG__ = {
      triggerTestWave({ persistProgress = false, theme = null } = {}) {
        return launchTestWave({ persistProgress, theme });
      },
      getState() {
        const wState = waves.getState();
        const activeList = enemies.getActiveEnemies();
        return {
          gameState,
          inMenu,
          paused,
          testWaveActive,
          qualityId: currentQualityId,
          activeCampaign,
          activeLevel,
          waveState: wState,
          activeCount: activeList.length,
          enemiesRemaining: wState.enemiesRemaining,
          activeEnemyTypes: [...new Set(activeList.map((e) => e.typeId))],
          activeEnemies: activeList.map((e) => ({
            id: e.id,
            typeId: e.typeId,
            kind: e.kind,
            hp: e.hp,
            position: { x: e.position.x, y: e.position.y, z: e.position.z },
          })),
        };
      },
    };
  }

  if (startTestWaveOnBoot) {
    launchTestWave({ persistProgress: false, theme: urlTheme });
  }

  // Dev-only test keys & separate test-save badge (stripped from production builds)
  let devSaveBadge = null;
  if (import.meta.env.DEV) {
    devSaveBadge = document.createElement('button');
    devSaveBadge.type = 'button';
    devSaveBadge.className = 'dev-save-badge';
    devSaveBadge.id = 'dev-save-badge';
    devSaveBadge.textContent = 'TEST SAVE · Switch to Real';
    devSaveBadge.hidden = save.getActiveSlot() !== 'test';
    devSaveBadge.addEventListener('click', (event) => {
      event.stopPropagation();
      const realData = save.switchToRealSlot();
      devSaveBadge.hidden = true;
      if (upgradeScreen) upgradeScreen.setVisible(false);
      inMenu = true;
      clearBattlefield();
      waves.stopToMenu();
      combat.setEnabled(false);
      hydrateFromSave(realData);
      turret.setWeaponVisual(loadout.getState().equippedWeaponId, modelLib);
      if (weaponPanel) weaponPanel.reset();
      menus.setScreen('main_menu');
    });
    document.body.appendChild(devSaveBadge);

    function ensureTestSaveSlot() {
      if (save.getActiveSlot() !== 'test') {
        save.enterTestSlot(buildSaveSnapshot());
        devSaveBadge.hidden = false;
      }
    }

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      if (event.code === 'KeyM') {
        ensureTestSaveSlot();
        economy.awardBonus(DEV_TEST_MONEY);
        menus.refresh();
        if (upgradeScreen) upgradeScreen.render();
      } else if (event.code === 'KeyN') {
        if (inMenu || baseState.gameOver || waves.getState().victory) return;
        ensureTestSaveSlot();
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

  let rafId = null;
  let yieldTimerId = null;
  let docVisible = !document.hidden;
  let panelVisible = true;
  let isAppVisible = docVisible && panelVisible;
  let perfSampleStart = performance.now();
  let perfFrames = 0;

  function stopLoop() {
    if (yieldTimerId !== null) {
      clearTimeout(yieldTimerId);
      yieldTimerId = null;
    }
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function startLoop() {
    if (rafId === null && yieldTimerId === null && isAppVisible) {
      timer.reset();
      perfSampleStart = performance.now();
      perfFrames = 0;
      rafId = requestAnimationFrame(animate);
    }
  }

  function applyVisibility() {
    const nextVisible = docVisible && panelVisible;
    if (nextVisible === isAppVisible) return;
    isAppVisible = nextVisible;
    audio.setBackgroundHidden(!isAppVisible);
    if (!isAppVisible) {
      stopLoop();
      save.flush();
    } else {
      startLoop();
    }
  }

  document.addEventListener('visibilitychange', () => {
    docVisible = !document.hidden;
    applyVisibility();
  });

  window.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'sbs:visibility') {
      panelVisible = Boolean(event.data.visible);
      applyVisibility();
    }
  });

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, getEffectiveMaxPixelRatio(currentQualityId)),
    );
    renderer.setSize(window.innerWidth, window.innerHeight);
    ocean.onResize();
    postprocessing.onResize();
  }
  window.addEventListener('resize', onResize);

  function animate() {
    rafId = null;
    if (!isAppVisible) return;
    const frameStartMs = performance.now();

    timer.update();
    const rawDt = timer.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const combatDt = Math.min(rawDt, 2.5);
    const elapsed = timer.getElapsed();

    sky.update(elapsed);
    ocean.update(elapsed);
    beach.update(elapsed);
    terrainFoliage.update(elapsed);

    if (baseState.damageFlash > 0) {
      baseState.damageFlash = Math.max(0, baseState.damageFlash - dt);
    }
    if (warningState.timer > 0) {
      warningState.timer = Math.max(0, warningState.timer - dt);
    }

    if (!inMenu && !paused) {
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
      rockets.update(dt);

      combat.update(combatDt);
      projectiles.update(dt);
      particles.update(dt);
      economy.update(dt);
      hud.updatePopups(dt, camera);

      document.body.classList.toggle('is-break', isBreak);
      document.body.classList.toggle('is-victory', !baseState.gameOver && waveState.victory);
      document.body.classList.toggle('is-airstrike-targeting', airStrikeState.targeting);

      if (baseState.gameOver) gameState = GAME_STATES.defeat;
      else if (waveState.victory) gameState = GAME_STATES.victory;
      else if (isBreak) gameState = GAME_STATES.shop_break;
      else gameState = GAME_STATES.combat;

      let hasNextPlayable = false;
      let nextLabel = 'Next Level';
      if (!testWaveActive) {
        if (activeLevel < CAMPAIGN_CONFIG.specialBossLevel) {
          const nextLvl = activeLevel + 1;
          hasNextPlayable =
            isPlayableSlice(activeCampaign, nextLvl) &&
            save.isLevelUnlocked(activeCampaign, nextLvl);
        } else if (activeCampaign < CAMPAIGN_CONFIG.totalCampaigns) {
          hasNextPlayable =
            isPlayableSlice(activeCampaign + 1, 1) &&
            save.isLevelUnlocked(activeCampaign + 1, 1);
          nextLabel = 'Next Campaign';
        }
      }
      hud.update(
        combat.getState(),
        baseState,
        economy.getState(),
        waveState,
        warningState,
        enemies.getBossState(),
        airStrikeState,
        {
          hasNextPlayable,
          nextLabel,
        },
        rockets.getState(),
      );
      shop.update({
        waveState,
        economyState: economy.getState(),
        baseState,
        loadout,
        troopState: troops.getState(),
        visible: isBreak,
      });
      weaponPanel.update({
        loadoutState: loadout.getState(),
        visible: !baseState.gameOver && !waveState.victory && !isBreak,
      });
    } else {
      if (paused) gameState = GAME_STATES.paused;
      else if (menus) {
        const scr = menus.getScreen();
        if (scr === 'campaigns') gameState = GAME_STATES.campaign_select;
        else if (scr === 'levels') gameState = GAME_STATES.level_map;
        else gameState = GAME_STATES.menu;
      }
      combat.setEnabled(false);
      shop.update({
        waveState: waves.getState(),
        economyState: economy.getState(),
        baseState,
        loadout,
        troopState: troops.getState(),
        visible: false,
      });
      weaponPanel.update({ loadoutState: loadout.getState(), visible: false });
    }

    const shake = particles.getShakeOffset();
    const kick = combat.getCameraKick ? combat.getCameraKick() : 0;
    camera.position.copy(baseCameraPos).add(shake);
    camera.position.z += kick;
    camera.position.y += kick * 0.25;
    renderer.info.reset();
    postprocessing.render();
    camera.position.copy(baseCameraPos);

    if (hud && hud.isPerfVisible()) {
      perfFrames += 1;
      const now = performance.now();
      const elapsedMs = now - perfSampleStart;
      if (elapsedMs >= 350) {
        const fps = Math.round((perfFrames * 1000) / elapsedMs);
        hud.updatePerf({
          fps,
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
        });
        perfSampleStart = now;
        perfFrames = 0;
      }
    } else {
      perfFrames = 0;
      perfSampleStart = performance.now();
    }

    if (isAppVisible) {
      const frameCostMs = performance.now() - frameStartMs;
      if (frameCostMs > 120) {
        yieldTimerId = setTimeout(() => {
          yieldTimerId = null;
          if (isAppVisible && rafId === null) {
            rafId = requestAnimationFrame(animate);
          }
        }, 16);
      } else {
        rafId = requestAnimationFrame(animate);
      }
    }
  }

  audio.setBackgroundHidden(!isAppVisible);
  if (isAppVisible) {
    startLoop();
  }
}

init();
