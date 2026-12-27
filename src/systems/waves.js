import { BOSS_WAVES, WAVE_CONFIG, WAVE_ENEMY_COSTS } from '../data/waves.js';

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
  onVictory,
} = {}) {
  let wave = WAVE_CONFIG.startWave;
  let phase = 'fighting'; // 'fighting' | 'break' | 'victory'
  let spawnQueue = [];
  let spawnTimer = 0;
  let spawnInterval = getWaveSpawnInterval(wave);
  let breakTimeLeft = 0;
  let lastBonus = 0;
  let bannerText = '';
  let bannerTimer = 0;
  let laneCursor = 0;
  let bonusPaidForWave = 0;

  function buildSpawnQueue(waveNumber) {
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

    // Guarantee at least one speedboat from wave 2 onward when available and affordable
    if (waveNumber >= WAVE_CONFIG.firstBoatWave) {
      const boatEntry = available.find((item) => item.typeId === 'speedboat');
      if (boatEntry && remaining >= boatEntry.cost) {
        queue.push('speedboat');
        remaining -= boatEntry.cost;
      }
    }

    // Guarantee at least one of any enemy unlocking on this exact wave so players always see it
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
    // Always place the wave boss first so its entrance, warning, and health bar lead the wave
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
    wave = Math.max(WAVE_CONFIG.startWave, Math.min(WAVE_CONFIG.maxWave, waveNumber));
    phase = 'fighting';
    spawnQueue = buildSpawnQueue(wave);
    spawnInterval = getWaveSpawnInterval(wave);
    spawnTimer = 0.55;
    breakTimeLeft = 0;
    const isBoss = Boolean(BOSS_WAVES[wave]);
    const bossId = BOSS_WAVES[wave] || null;
    const bossAvailable = isBoss && enemies.canSpawn && enemies.canSpawn(bossId);
    showBanner(bossAvailable ? `WAVE ${wave} · BOSS` : `WAVE ${wave}`);
    if (onWaveStart) {
      onWaveStart({
        wave,
        isBossWave: isBoss,
        bossId: bossAvailable ? bossId : null,
        bossAvailable,
        budget: getWaveBudget(wave),
      });
    }
  }

  function clearCurrentWave() {
    const bonus = getWaveBonus(wave);
    if (bonusPaidForWave !== wave) {
      bonusPaidForWave = wave;
      lastBonus = bonus;
      if (economy && economy.awardBonus) {
        economy.awardBonus(bonus);
      }
    }

    if (wave >= WAVE_CONFIG.maxWave) {
      phase = 'victory';
      breakTimeLeft = 0;
      showBanner(`VICTORY · +$${bonus}`);
      if (onVictory) onVictory({ wave, bonus });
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

    if (phase === 'victory') return;

    if (phase === 'break') {
      breakTimeLeft -= dt;
      if (breakTimeLeft <= 0) {
        startWave(wave + 1);
      }
      return;
    }

    // Fighting phase: spawn queued enemies gradually
    if (spawnQueue.length > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        const nextType = spawnQueue.shift();
        const laneX = WAVE_CONFIG.lanes[laneCursor % WAVE_CONFIG.lanes.length];
        laneCursor += 1;

        if (enemies.spawnEnemy) {
          enemies.spawnEnemy(nextType, {
            hpMultiplier: getWaveHpMultiplier(wave),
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
    wave = WAVE_CONFIG.startWave;
    laneCursor = 0;
    bonusPaidForWave = 0;
    lastBonus = 0;
    startWave(WAVE_CONFIG.startWave);
  }

  function getState() {
    const alive = enemies.getAliveCount ? enemies.getAliveCount() : 0;
    return {
      wave,
      maxWave: WAVE_CONFIG.maxWave,
      phase,
      isBossWave: Boolean(BOSS_WAVES[wave]),
      enemiesRemaining: alive + spawnQueue.length,
      aliveCount: alive,
      queuedCount: spawnQueue.length,
      breakTimeLeft: Math.max(0, breakTimeLeft),
      breakDuration: WAVE_CONFIG.breakDuration,
      lastBonus,
      bannerText,
      bannerActive: bannerTimer > 0,
      victory: phase === 'victory',
      hpMultiplier: getWaveHpMultiplier(wave),
    };
  }

  // Initialize Wave 1 immediately
  startWave(WAVE_CONFIG.startWave);

  return {
    update,
    startWave,
    startNextWaveEarly,
    forceClearWave,
    buildSpawnQueue,
    reset,
    getState,
  };
}
