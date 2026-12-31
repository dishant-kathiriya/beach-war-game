import { getLevelData } from '../data/campaigns.js';
import { BOSS_WAVES, WAVE_CONFIG, WAVE_ENEMY_COSTS } from '../data/waves.js';

export const GAME_STATES = {
  menu: 'menu',
  campaign_select: 'campaign_select',
  level_map: 'level_map',
  combat: 'combat',
  shop_break: 'shop_break',
  paused: 'paused',
  victory: 'victory',
  defeat: 'defeat',
};

export function getWaveBudget(wave) {
  return WAVE_CONFIG.budgetBase + WAVE_CONFIG.budgetPerWave * wave;
}

export function getWaveHpMultiplier(wave) {
  return Math.pow(1 + WAVE_CONFIG.hpGrowthRate, Math.max(0, wave - 1));
}

export function getWaveBonus(wave) {
  return WAVE_CONFIG.bonusBase + WAVE_CONFIG.bonusPerWave * wave;
}

export function getWaveSpawnInterval(wave) {
  return Math.max(
    WAVE_CONFIG.spawnIntervalMin,
    WAVE_CONFIG.spawnIntervalBase - (wave - 1) * WAVE_CONFIG.spawnIntervalStep,
  );
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function createWaveSystem({
  enemies,
  economy,
  onWaveStart,
  onWaveClear,
  onLevelComplete,
  onVictory,
} = {}) {
  let wave = WAVE_CONFIG.startWave;
  let maxWave = WAVE_CONFIG.maxWave;
  let phase = 'idle'; // 'idle' | 'fighting' | 'break' | 'victory'
  let spawnQueue = [];
  let spawnTimer = 0;
  let spawnInterval = getWaveSpawnInterval(wave);
  let breakTimeLeft = 0;
  let lastBonus = 0;
  let bannerText = '';
  let bannerTimer = 0;
  let laneCursor = 0;
  let bonusPaidForWave = 0;
  let activeLevel = null; // Campaign level mode (applies GAME_RULES.md +8% HP/wave & $100+$25*w bonus)

  function getActiveHpMultiplier(waveNumber) {
    if (activeLevel) return Number((activeLevel.enemyStatMult * getWaveHpMultiplier(waveNumber)).toFixed(4));
    return getWaveHpMultiplier(waveNumber);
  }

  function getActiveDmgMultiplier() {
    if (activeLevel) return activeLevel.enemyStatMult;
    return 1;
  }

  function getActiveRewardMultiplier() {
    if (activeLevel) return activeLevel.rewardMult;
    return 1;
  }

  function getActiveBudget(waveNumber) {
    if (activeLevel) {
      return activeLevel.waveBudgets[waveNumber - 1] ?? activeLevel.waveBudgets[activeLevel.waveBudgets.length - 1];
    }
    return getWaveBudget(waveNumber);
  }

  function getActiveBonus(waveNumber) {
    if (activeLevel) {
      const baseBonus = WAVE_CONFIG.bonusBase + WAVE_CONFIG.bonusPerWave * waveNumber;
      const clearExtra = waveNumber >= activeLevel.waveCount ? activeLevel.levelClearBonus : 0;
      return Math.round(baseBonus * activeLevel.rewardMult) + clearExtra;
    }
    return getWaveBonus(waveNumber);
  }

  function getActiveSpawnInterval(waveNumber) {
    if (activeLevel) {
      return activeLevel.spawnIntervalByWave[waveNumber - 1] ?? WAVE_CONFIG.spawnIntervalMin;
    }
    return getWaveSpawnInterval(waveNumber);
  }

  function getBossForWave(waveNumber) {
    if (activeLevel) {
      return activeLevel.bossId && waveNumber === activeLevel.bossWave ? activeLevel.bossId : null;
    }
    return BOSS_WAVES[waveNumber] || null;
  }

  function buildCampaignSpawnQueue(levelData, waveNumber) {
    const budget = levelData.waveBudgets[waveNumber - 1] ?? levelData.waveBudgets[levelData.waveBudgets.length - 1];
    let remaining = budget;
    const queue = [];

    const bossId = levelData.bossId && waveNumber === levelData.bossWave ? levelData.bossId : null;
    const hasBoss = Boolean(bossId && enemies.canSpawn && enemies.canSpawn(bossId));

    const allowedTypes = levelData.enemyTypes.filter((typeId) => {
      if (!enemies.canSpawn || !enemies.canSpawn(typeId)) return false;
      if (typeId === 'speedboat' && waveNumber < levelData.firstBoatWave) return false;
      if (typeId === 'heavy_gunner' && waveNumber < (levelData.heavyFromWave ?? 1)) return false;
      if (typeId === 'paratrooper' && waveNumber < (levelData.paratrooperFromWave ?? 2)) return false;
      if (typeId === 'jeep' && waveNumber < (levelData.jeepFromWave ?? 1)) return false;
      return Boolean(WAVE_ENEMY_COSTS[typeId]);
    });

    const available = allowedTypes.map((typeId) => ({
      typeId,
      cost: WAVE_ENEMY_COSTS[typeId].cost,
    }));

    if (available.length === 0) {
      return hasBoss ? [bossId] : queue;
    }

    // Guarantee one speedboat once unlocked in the level (and cap easy Level 1 to 1 boat/wave)
    const boatEntry = available.find((item) => item.typeId === 'speedboat');
    if (boatEntry && waveNumber >= levelData.firstBoatWave && remaining >= boatEntry.cost) {
      queue.push('speedboat');
      remaining -= boatEntry.cost;
    }

    // Guarantee one heavy gunner, paratrooper, or jeep on its intro wave for variety
    for (const typeId of ['heavy_gunner', 'paratrooper', 'jeep']) {
      const entry = available.find((item) => item.typeId === typeId);
      const introWave = typeId === 'heavy_gunner'
        ? (levelData.heavyFromWave ?? 1)
        : typeId === 'paratrooper'
          ? (levelData.paratrooperFromWave ?? 2)
          : (levelData.jeepFromWave ?? 1);
      if (entry && waveNumber === introWave && remaining >= entry.cost) {
        queue.push(typeId);
        remaining -= entry.cost;
      }
    }

    const fillerPool = levelData.campaignNumber === 1 && levelData.levelNumber === 1
      ? available.filter((item) => item.typeId === 'rifle_soldier')
      : available;
    const pool = fillerPool.length > 0 ? fillerPool : available;

    const cheapest = Math.min(...pool.map((item) => item.cost));
    let safety = 0;
    while (remaining >= cheapest && safety < 200) {
      safety += 1;
      const affordable = pool.filter((item) => item.cost <= remaining);
      if (affordable.length === 0) break;
      const pick = affordable[Math.floor(Math.random() * affordable.length)];
      queue.push(pick.typeId);
      remaining -= pick.cost;
    }

    shuffle(queue);
    if (hasBoss) {
      queue.unshift(bossId);
    }
    return queue;
  }

  function buildSpawnQueue(waveNumber) {
    if (activeLevel) {
      return buildCampaignSpawnQueue(activeLevel, waveNumber);
    }

    const budget = getWaveBudget(waveNumber);
    let remaining = budget;
    const queue = [];

    const bossId = BOSS_WAVES[waveNumber];
    const hasBoss = Boolean(bossId && enemies.canSpawn && enemies.canSpawn(bossId));

    const available = Object.entries(WAVE_ENEMY_COSTS)
      .filter(([typeId, info]) => {
        if (info.firstWave > waveNumber) return false;
        if (!enemies.canSpawn || !enemies.canSpawn(typeId)) return false;
        return info.cost > 0;
      })
      .map(([typeId, info]) => ({ typeId, cost: info.cost }));

    if (available.length === 0) {
      return hasBoss ? [bossId] : queue;
    }

    if (waveNumber >= WAVE_CONFIG.firstBoatWave) {
      const boatEntry = available.find((item) => item.typeId === 'speedboat');
      if (boatEntry && remaining >= boatEntry.cost) {
        queue.push('speedboat');
        remaining -= boatEntry.cost;
      }
    }

    for (const item of available) {
      const info = WAVE_ENEMY_COSTS[item.typeId];
      if (info && info.firstWave === waveNumber && item.typeId !== 'rifle_soldier' && item.typeId !== 'speedboat') {
        if (remaining >= item.cost) {
          queue.push(item.typeId);
          remaining -= item.cost;
        }
      }
    }

    const cheapest = Math.min(...available.map((item) => item.cost));
    let safety = 0;
    while (remaining >= cheapest && safety < 200) {
      safety += 1;
      const affordable = available.filter((item) => item.cost <= remaining);
      if (affordable.length === 0) break;
      const pick = affordable[Math.floor(Math.random() * affordable.length)];
      queue.push(pick.typeId);
      remaining -= pick.cost;
    }

    shuffle(queue);
    if (hasBoss) {
      queue.unshift(bossId);
    }
    return queue;
  }

  function showBanner(text) {
    bannerText = text;
    bannerTimer = WAVE_CONFIG.waveBannerDuration;
  }

  function startWave(waveNumber) {
    wave = Math.max(WAVE_CONFIG.startWave, Math.min(maxWave, waveNumber));
    phase = 'fighting';
    spawnQueue = buildSpawnQueue(wave);
    spawnInterval = getActiveSpawnInterval(wave);
    spawnTimer = 0;
    breakTimeLeft = 0;

    const bossId = getBossForWave(wave);
    const bossAvailable = Boolean(bossId && enemies.canSpawn && enemies.canSpawn(bossId));
    const label = activeLevel ? `C${activeLevel.campaignNumber} · L${activeLevel.levelNumber} · W${wave}/${maxWave}` : `WAVE ${wave}`;
    showBanner(bossAvailable ? `${label} · BOSS` : label);

    if (onWaveStart) {
      onWaveStart({
        wave,
        maxWave,
        campaign: activeLevel ? activeLevel.campaignNumber : null,
        level: activeLevel ? activeLevel.levelNumber : null,
        isBossWave: Boolean(bossId),
        bossId: bossAvailable ? bossId : null,
        bossAvailable,
        budget: getActiveBudget(wave),
      });
    }
  }

  function startLevel({ campaign, level }) {
    const data = getLevelData(campaign, level);
    if (!data) return false;
    activeLevel = data;
    maxWave = data.waveCount;
    laneCursor = 0;
    bonusPaidForWave = 0;
    lastBonus = 0;
    startWave(1);
    return true;
  }

  function startTestWave() {
    activeLevel = null;
    wave = 1;
    maxWave = 1;
    phase = 'fighting';
    laneCursor = 0;
    bonusPaidForWave = 0;
    lastBonus = 0;
    spawnInterval = 0.15;
    spawnTimer = 0;
    breakTimeLeft = 0;
    spawnQueue = [
      { typeId: 'rifle_soldier', laneX: -6 },
      { typeId: 'rifle_soldier', laneX: 0 },
      { typeId: 'rifle_soldier', laneX: 6 },
      { typeId: 'heavy_gunner', laneX: -3 },
      { typeId: 'tank', laneX: 6 },
      { typeId: 'dogfighter', laneX: 0 },
      { typeId: 'helicopter', laneX: 0 },
      { typeId: 'speedboat', laneX: -10 },
    ];
    showBanner('TEST WAVE · SHOWCASE');

    if (onWaveStart) {
      onWaveStart({
        wave: 1,
        maxWave: 1,
        campaign: null,
        level: null,
        isBossWave: false,
        bossId: null,
        bossAvailable: false,
        budget: 0,
        isTestWave: true,
      });
    }
    return true;
  }

  function stopToMenu() {
    phase = 'idle';
    spawnQueue = [];
    breakTimeLeft = 0;
    bannerTimer = 0;
    bannerText = '';
  }

  function clearCurrentWave() {
    const bonus = getActiveBonus(wave);
    if (bonusPaidForWave !== wave) {
      bonusPaidForWave = wave;
      lastBonus = bonus;
      if (economy && economy.awardBonus) {
        economy.awardBonus(bonus);
      }
    }

    if (wave >= maxWave) {
      phase = 'victory';
      breakTimeLeft = 0;
      showBanner(activeLevel ? `LEVEL ${activeLevel.levelNumber} CLEAR · +$${bonus}` : `VICTORY · +$${bonus}`);
      if (activeLevel && onLevelComplete) {
        onLevelComplete({
          campaign: activeLevel.campaignNumber,
          level: activeLevel.levelNumber,
          wave,
          bonus,
          levelClearBonus: activeLevel.levelClearBonus,
        });
      }
      if (onVictory) {
        onVictory({
          campaign: activeLevel ? activeLevel.campaignNumber : null,
          level: activeLevel ? activeLevel.levelNumber : null,
          wave,
          bonus,
        });
      }
      return;
    }

    phase = 'break';
    breakTimeLeft = WAVE_CONFIG.breakDuration;
    showBanner(`WAVE ${wave} CLEAR · +$${bonus}`);
    if (onWaveClear) onWaveClear({ wave, bonus, nextWave: wave + 1 });
  }

  function startNextWaveEarly() {
    if (phase !== 'break') return false;
    startWave(wave + 1);
    return true;
  }

  function forceClearWave() {
    if (phase !== 'fighting') return false;
    spawnQueue = [];
    clearCurrentWave();
    return true;
  }

  function update(dt) {
    if (bannerTimer > 0) {
      bannerTimer = Math.max(0, bannerTimer - dt);
    }

    if (phase === 'idle' || phase === 'victory') return;

    if (phase === 'break') {
      breakTimeLeft -= dt;
      if (breakTimeLeft <= 0) {
        startWave(wave + 1);
      }
      return;
    }

    if (spawnQueue.length > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        const nextEntry = spawnQueue.shift();
        const isObj = typeof nextEntry === 'object' && nextEntry !== null;
        const nextType = isObj ? nextEntry.typeId : nextEntry;
        const laneX = isObj && nextEntry.laneX !== undefined
          ? nextEntry.laneX
          : WAVE_CONFIG.lanes[laneCursor++ % WAVE_CONFIG.lanes.length];

        if (enemies.spawnEnemy) {
          enemies.spawnEnemy(nextType, {
            hpMultiplier: getActiveHpMultiplier(wave),
            dmgMultiplier: getActiveDmgMultiplier(),
            rewardMultiplier: getActiveRewardMultiplier(),
            laneX,
          });
        }
        spawnTimer = spawnInterval;
      }
    }

    const alive = enemies.getAliveCount ? enemies.getAliveCount() : 0;
    if (spawnQueue.length === 0 && alive === 0) {
      clearCurrentWave();
    }
  }

  function reset() {
    laneCursor = 0;
    bonusPaidForWave = 0;
    lastBonus = 0;
    if (activeLevel) {
      maxWave = activeLevel.waveCount;
      startWave(1);
    } else {
      maxWave = WAVE_CONFIG.maxWave;
      startWave(WAVE_CONFIG.startWave);
    }
  }

  function getState() {
    const alive = enemies.getAliveCount ? enemies.getAliveCount() : 0;
    return {
      wave,
      maxWave,
      campaign: activeLevel ? activeLevel.campaignNumber : null,
      level: activeLevel ? activeLevel.levelNumber : null,
      levelTitle: activeLevel ? activeLevel.title : null,
      phase,
      isBossWave: Boolean(getBossForWave(wave)),
      enemiesRemaining: alive + spawnQueue.length,
      aliveCount: alive,
      queuedCount: spawnQueue.length,
      breakTimeLeft: Math.max(0, breakTimeLeft),
      breakDuration: WAVE_CONFIG.breakDuration,
      lastBonus,
      bannerText,
      bannerActive: bannerTimer > 0,
      victory: phase === 'victory',
      hpMultiplier: getActiveHpMultiplier(wave),
      dmgMultiplier: getActiveDmgMultiplier(),
      rewardMultiplier: getActiveRewardMultiplier(),
    };
  }

  return {
    update,
    startWave,
    startLevel,
    startTestWave,
    stopToMenu,
    startNextWaveEarly,
    forceClearWave,
    buildSpawnQueue,
    reset,
    getState,
  };
}
