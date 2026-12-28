export const WAVE_CONFIG = {
  startWave: 1,
  maxWave: 20,
  budgetBase: 100,
  budgetPerWave: 60,
  hpGrowthRate: 0.08,
  bonusBase: 100,
  bonusPerWave: 25,
  breakDuration: 60,
  bossInterval: 5,
  spawnIntervalBase: 1.45,
  spawnIntervalMin: 0.55,
  spawnIntervalStep: 0.04,
  waveBannerDuration: 2.2,
  firstBoatWave: 2,
  // Preset lane pattern for variety across far-left, center, and far-right
  lanes: [-15.5, 0, 15.5, -8.5, 8.5],
};

// Threat budget costs and unlock waves (future enemies stay listed safely and are filtered by canSpawn)
export const WAVE_ENEMY_COSTS = {
  rifle_soldier: { firstWave: 1, cost: 20 },
  speedboat: { firstWave: 2, cost: 75 },
  paratrooper: { firstWave: 3, cost: 45 },
  heavy_gunner: { firstWave: 4, cost: 55 },
  jeep: { firstWave: 5, cost: 90 },
  landing_craft: { firstWave: 7, cost: 160 },
  dogfighter: { firstWave: 8, cost: 110 },
  patrol_warship: { firstWave: 9, cost: 210 },
  tank: { firstWave: 10, cost: 240 },
  fighter_jet: { firstWave: 11, cost: 150 },
  helicopter: { firstWave: 12, cost: 170 },
};

// Hook map for Step 10 boss waves (safely ignored until boss types exist)
export const BOSS_WAVES = {
  5: 'armed_warship',
  10: 'siege_tank',
  15: 'gunship',
  20: 'battleship',
};
