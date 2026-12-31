export const CAMPAIGN_THEMES = {
  beach: {
    id: 'beach',
    label: 'Beach',
    image: '/assets/images/theme-beach.jpg',
    badgeColor: '#ffd27a',
    accentBg: 'rgba(255, 210, 122, 0.16)',
  },
  desert: {
    id: 'desert',
    label: 'Desert',
    image: '/assets/images/theme-desert.jpg',
    badgeColor: '#f4a261',
    accentBg: 'rgba(244, 162, 97, 0.18)',
  },
  snow: {
    id: 'snow',
    label: 'Snow',
    image: '/assets/images/theme-snow.jpg',
    badgeColor: '#a8dfff',
    accentBg: 'rgba(168, 223, 255, 0.16)',
  },
  harbor: {
    id: 'harbor',
    label: 'Harbor',
    image: '/assets/images/theme-harbor.jpg',
    badgeColor: '#98c3a5',
    accentBg: 'rgba(152, 195, 165, 0.16)',
  },
};

export const THEME_CYCLE = ['beach', 'desert', 'snow', 'harbor'];

export const CAMPAIGN_NAMES = [
  'Sunward Shoals',
  'Amber Dunes',
  'Frostbite Bay',
  'Iron Quay',
  'Coral Outpost',
  'Scorched Flats',
  'Glacier Sound',
  'Harbor Gate',
  'Driftwood Reef',
  'Redrock Basin',
  'Whitecap Reach',
  'Dockyard Wall',
  'Pelican Point',
  'Dustwind Ridge',
  'Icebreaker Cove',
  'Steel Pier',
  'Golden Inlet',
  'Mirage Approach',
  'Northwind Channel',
  'Anchor Bastion',
  'Saffron Sandbar',
  'Sunburst Mesa',
  'Polar Watch',
  'Seawall Citadel',
  'Horizon Command',
];

export const CAMPAIGN_CONFIG = {
  totalCampaigns: 25,
  standardLevels: 10,
  specialBossLevel: 11,
  wavesPerLevel: 5,
  playableSlice: {
    maxCampaign: 25,
    maxLevel: 11,
  },
  campaignDifficultyStep: 0.15,
  levelDifficultyStep: 0.05,
  campaignRewardStep: 0.10,
  bossLevels: {
    3: 'armed_warship',
    6: 'siege_tank',
    10: 'gunship',
    11: 'battleship',
  },
  waveBonusBase: 75,
  waveBonusPerWave: 20,
  levelClearBonusBase: 120,
  levelClearBonusPerLevel: 35,
  specialBossRewardBonus: 1200,
  spawnIntervalBase: 1.75,
  spawnIntervalMin: 0.72,
  spawnIntervalStep: 0.1,
  easyLevel1: {
    waveBudgets: [80, 100, 120, 135, 155],
    spawnIntervalByWave: [2.05, 1.85, 1.7, 1.55, 1.4],
    firstBoatWave: 3,
    enemyTypes: ['rifle_soldier', 'speedboat'],
    waveBonusBase: 60,
    waveBonusPerWave: 15,
    levelClearBonus: 120,
  },
  levelOverrides: {
    '1-2': {
      waveBudgets: [130, 165, 200, 235, 270],
      spawnIntervalByWave: [1.65, 1.5, 1.4, 1.28, 1.18],
      firstBoatWave: 2,
      enemyTypes: ['rifle_soldier', 'speedboat', 'heavy_gunner', 'paratrooper'],
      heavyFromWave: 3,
      paratrooperFromWave: 4,
      waveBonusBase: 70,
      waveBonusPerWave: 20,
      levelClearBonus: 160,
    },
    '1-3': {
      waveBudgets: [165, 205, 250, 295, 240],
      spawnIntervalByWave: [1.5, 1.38, 1.26, 1.15, 1.25],
      firstBoatWave: 2,
      enemyTypes: ['rifle_soldier', 'speedboat', 'heavy_gunner', 'paratrooper', 'jeep'],
      heavyFromWave: 2,
      paratrooperFromWave: 3,
      jeepFromWave: 3,
      waveBonusBase: 85,
      waveBonusPerWave: 25,
      levelClearBonus: 260,
    },
  },
  levelEnemyPools: [
    { maxLevel: 1, types: ['rifle_soldier', 'speedboat'] },
    { maxLevel: 2, types: ['rifle_soldier', 'speedboat', 'heavy_gunner', 'paratrooper'] },
    { maxLevel: 4, types: ['rifle_soldier', 'speedboat', 'heavy_gunner', 'paratrooper', 'jeep'] },
    { maxLevel: 6, types: ['rifle_soldier', 'speedboat', 'heavy_gunner', 'paratrooper', 'jeep', 'landing_craft'] },
    { maxLevel: 8, types: ['rifle_soldier', 'speedboat', 'heavy_gunner', 'paratrooper', 'jeep', 'landing_craft', 'dogfighter', 'patrol_warship'] },
    { maxLevel: 11, types: ['rifle_soldier', 'speedboat', 'heavy_gunner', 'paratrooper', 'jeep', 'landing_craft', 'dogfighter', 'patrol_warship', 'tank', 'fighter_jet', 'helicopter'] },
  ],
};

export function getCampaignDifficultyMult(campaignNumber) {
  return Number((1 + CAMPAIGN_CONFIG.campaignDifficultyStep * Math.max(0, campaignNumber - 1)).toFixed(4));
}

export function getLevelDifficultyMult(levelNumber) {
  return Number((1 + CAMPAIGN_CONFIG.levelDifficultyStep * Math.max(0, levelNumber - 1)).toFixed(4));
}

export function getEnemyStatMult(campaignNumber, levelNumber) {
  return Number((getCampaignDifficultyMult(campaignNumber) * getLevelDifficultyMult(levelNumber)).toFixed(4));
}

export function getRewardMult(campaignNumber) {
  return Number((1 + CAMPAIGN_CONFIG.campaignRewardStep * Math.max(0, campaignNumber - 1)).toFixed(4));
}

export function isPlayableSlice(campaignNumber, levelNumber) {
  return (
    campaignNumber <= CAMPAIGN_CONFIG.playableSlice.maxCampaign &&
    levelNumber <= CAMPAIGN_CONFIG.playableSlice.maxLevel
  );
}

function getPoolForLevel(levelNumber) {
  for (const band of CAMPAIGN_CONFIG.levelEnemyPools) {
    if (levelNumber <= band.maxLevel) return [...band.types];
  }
  return ['rifle_soldier', 'speedboat'];
}

function generateLevel(campaignNumber, levelNumber) {
  const overrideKey = `${campaignNumber}-${levelNumber}`;
  const isEasyC1L1 = campaignNumber === 1 && levelNumber === 1;
  const override = isEasyC1L1
    ? CAMPAIGN_CONFIG.easyLevel1
    : CAMPAIGN_CONFIG.levelOverrides[overrideKey] || null;

  const isSpecialBoss = levelNumber === CAMPAIGN_CONFIG.specialBossLevel;
  const bossId = CAMPAIGN_CONFIG.bossLevels[levelNumber] || null;
  const waveCount = CAMPAIGN_CONFIG.wavesPerLevel;
  const enemyStatMult = getEnemyStatMult(campaignNumber, levelNumber);
  const rewardMult = getRewardMult(campaignNumber);

  const waveBudgets = override
    ? [...override.waveBudgets]
    : Array.from({ length: waveCount }, (_, idx) => {
        const w = idx + 1;
        const base = 110 + levelNumber * 38 + (campaignNumber - 1) * 18;
        const waveStep = w * (28 + levelNumber * 4);
        const bossTrim = bossId && w === waveCount ? 0.72 : 1;
        return Math.round((base + waveStep) * bossTrim);
      });

  const spawnIntervalByWave = override
    ? [...override.spawnIntervalByWave]
    : Array.from({ length: waveCount }, (_, idx) =>
        Math.max(
          CAMPAIGN_CONFIG.spawnIntervalMin,
          CAMPAIGN_CONFIG.spawnIntervalBase - levelNumber * 0.04 - idx * CAMPAIGN_CONFIG.spawnIntervalStep,
        ),
      );

  const waveBonusBase = override ? override.waveBonusBase : CAMPAIGN_CONFIG.waveBonusBase + (levelNumber - 1) * 10;
  const waveBonusPerWave = override ? override.waveBonusPerWave : CAMPAIGN_CONFIG.waveBonusPerWave;
  const levelClearBonusRaw = override
    ? override.levelClearBonus
    : isSpecialBoss
      ? CAMPAIGN_CONFIG.specialBossRewardBonus
      : CAMPAIGN_CONFIG.levelClearBonusBase + (levelNumber - 1) * CAMPAIGN_CONFIG.levelClearBonusPerLevel;

  return {
    campaignNumber,
    levelNumber,
    title: isSpecialBoss ? 'Special Boss' : `Level ${levelNumber}`,
    waveCount,
    bossId,
    bossWave: bossId ? waveCount : null,
    isSpecialBoss,
    playable: isPlayableSlice(campaignNumber, levelNumber),
    enemyStatMult,
    rewardMult,
    waveBudgets,
    spawnIntervalByWave,
    enemyTypes: override ? [...override.enemyTypes] : getPoolForLevel(levelNumber),
    firstBoatWave: override ? override.firstBoatWave : (levelNumber === 1 ? 3 : 2),
    heavyFromWave: override?.heavyFromWave ?? 1,
    paratrooperFromWave: override?.paratrooperFromWave ?? 2,
    jeepFromWave: override?.jeepFromWave ?? 1,
    waveBonusBase,
    waveBonusPerWave,
    levelClearBonus: Math.round(levelClearBonusRaw * rewardMult),
  };
}

export function generateCampaign(campaignNumber) {
  const clamped = Math.max(1, Math.min(CAMPAIGN_CONFIG.totalCampaigns, campaignNumber));
  const themeId = THEME_CYCLE[(clamped - 1) % THEME_CYCLE.length];
  const levels = [];
  const totalLevels = CAMPAIGN_CONFIG.standardLevels + 1; // 1..10 + special 11

  for (let lvl = 1; lvl <= totalLevels; lvl++) {
    levels.push(generateLevel(clamped, lvl));
  }

  return {
    number: clamped,
    name: CAMPAIGN_NAMES[clamped - 1] || `Sector ${clamped}`,
    themeId,
    theme: CAMPAIGN_THEMES[themeId],
    difficultyMult: getCampaignDifficultyMult(clamped),
    rewardMult: getRewardMult(clamped),
    playable: clamped <= CAMPAIGN_CONFIG.playableSlice.maxCampaign,
    levels,
  };
}

export function generateAllCampaigns() {
  const list = [];
  for (let c = 1; c <= CAMPAIGN_CONFIG.totalCampaigns; c++) {
    list.push(generateCampaign(c));
  }
  return list;
}

export function getLevelData(campaignNumber, levelNumber) {
  const campaign = generateCampaign(campaignNumber);
  return campaign.levels[levelNumber - 1] || null;
}
