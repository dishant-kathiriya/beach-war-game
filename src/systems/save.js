import { CAMPAIGN_CONFIG } from '../data/campaigns.js';
import { QUALITY_PRESETS, getDefaultQuality } from '../data/quality.js';

export const SAVE_KEYS = {
  real: 'sea_beach_security_save_v1',
  test: 'sea_beach_security_test_save_v1',
  devSlotSession: 'sea_beach_security_dev_slot_v1',
};

export const SAVE_VERSION = 1;

export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    money: 0,
    unlocked: {
      maxCampaign: 1,
      levelsByCampaign: {
        1: 1,
      },
    },
    cleared: {},
    loadout: {
      ownedWeapons: ['light_mg'],
      equippedWeaponId: 'light_mg',
      ownedSkins: ['standard'],
      equippedSkinId: 'standard',
      upgradesByWeapon: {},
    },
    qualityId: getDefaultQuality(),
    muted: false,
    autoFire: true,
  };
}

function getSafeStorage(storage) {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function getSafeSessionStorage(session) {
  if (session) return session;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeSave(raw) {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;

  const money = Number.isFinite(raw.money) && raw.money >= 0 ? Math.floor(raw.money) : 0;

  const rawUnlocked = raw.unlocked && typeof raw.unlocked === 'object' ? raw.unlocked : {};
  let maxCampaign = Math.max(
    1,
    Math.min(
      CAMPAIGN_CONFIG.totalCampaigns,
      Number.isInteger(rawUnlocked.maxCampaign) ? rawUnlocked.maxCampaign : 1,
    ),
  );

  const levelsByCampaign = { 1: 1 };
  if (rawUnlocked.levelsByCampaign && typeof rawUnlocked.levelsByCampaign === 'object') {
    for (const [cKey, lvlVal] of Object.entries(rawUnlocked.levelsByCampaign)) {
      const cNum = Number(cKey);
      const lNum = Number(lvlVal);
      if (Number.isInteger(cNum) && cNum >= 1 && cNum <= CAMPAIGN_CONFIG.totalCampaigns) {
        levelsByCampaign[cNum] = Math.max(
          1,
          Math.min(CAMPAIGN_CONFIG.specialBossLevel, Number.isInteger(lNum) ? lNum : 1),
        );
      }
    }
  }

  const cleared = {};
  if (raw.cleared && typeof raw.cleared === 'object') {
    for (const [cKey, list] of Object.entries(raw.cleared)) {
      const cNum = Number(cKey);
      if (!Number.isInteger(cNum) || cNum < 1 || cNum > CAMPAIGN_CONFIG.totalCampaigns || !Array.isArray(list)) continue;
      const valid = [...new Set(list.filter((n) => Number.isInteger(n) && n >= 1 && n <= CAMPAIGN_CONFIG.specialBossLevel))];
      if (valid.length > 0) {
        cleared[cNum] = valid.sort((a, b) => a - b);
        const maxCleared = cleared[cNum][cleared[cNum].length - 1];
        const minUnlockedLevel = Math.min(CAMPAIGN_CONFIG.specialBossLevel, maxCleared + 1);
        levelsByCampaign[cNum] = Math.max(levelsByCampaign[cNum] || 1, minUnlockedLevel);
        maxCampaign = Math.max(maxCampaign, cNum);
        if (cleared[cNum].includes(CAMPAIGN_CONFIG.standardLevels) && cNum < CAMPAIGN_CONFIG.totalCampaigns) {
          const nextCampaign = cNum + 1;
          maxCampaign = Math.max(maxCampaign, nextCampaign);
          levelsByCampaign[nextCampaign] = Math.max(levelsByCampaign[nextCampaign] || 1, 1);
        }
      }
    }
  }

  const rawLoadout = raw.loadout && typeof raw.loadout === 'object' ? raw.loadout : {};
  const ownedWeapons = Array.isArray(rawLoadout.ownedWeapons) && rawLoadout.ownedWeapons.length > 0
    ? [...new Set(['light_mg', ...rawLoadout.ownedWeapons.filter((x) => typeof x === 'string')])]
    : ['light_mg'];
  const equippedWeaponId = typeof rawLoadout.equippedWeaponId === 'string' && ownedWeapons.includes(rawLoadout.equippedWeaponId)
    ? rawLoadout.equippedWeaponId
    : 'light_mg';

  const ownedSkins = Array.isArray(rawLoadout.ownedSkins) && rawLoadout.ownedSkins.length > 0
    ? [...new Set(['standard', ...rawLoadout.ownedSkins.filter((x) => typeof x === 'string')])]
    : ['standard'];
  const equippedSkinId = typeof rawLoadout.equippedSkinId === 'string' && ownedSkins.includes(rawLoadout.equippedSkinId)
    ? rawLoadout.equippedSkinId
    : 'standard';

  const upgradesByWeapon = {};
  if (rawLoadout.upgradesByWeapon && typeof rawLoadout.upgradesByWeapon === 'object') {
    for (const [wId, upg] of Object.entries(rawLoadout.upgradesByWeapon)) {
      if (!upg || typeof upg !== 'object') continue;
      upgradesByWeapon[wId] = {};
      for (const [k, v] of Object.entries(upg)) {
        if (Number.isInteger(v) && v >= 0) {
          upgradesByWeapon[wId][k] = v;
        }
      }
    }
  }

  const qualityId = typeof raw.qualityId === 'string' && QUALITY_PRESETS[raw.qualityId]
    ? raw.qualityId
    : getDefaultQuality();
  const muted = Boolean(raw.muted);
  const autoFire = raw.autoFire === undefined ? true : Boolean(raw.autoFire);

  return {
    version: SAVE_VERSION,
    money,
    unlocked: {
      maxCampaign,
      levelsByCampaign,
    },
    cleared,
    loadout: {
      ownedWeapons,
      equippedWeaponId,
      ownedSkins,
      equippedSkinId,
      upgradesByWeapon,
    },
    qualityId,
    muted,
    autoFire,
  };
}

export function createSaveSystem({ storage = null, sessionStorage = null, allowTestSlot = false, debounceMs = 250 } = {}) {
  const store = getSafeStorage(storage);
  const sess = getSafeSessionStorage(sessionStorage);

  let activeSlot = 'real';
  if (allowTestSlot && sess) {
    try {
      if (sess.getItem(SAVE_KEYS.devSlotSession) === 'test') {
        activeSlot = 'test';
      }
    } catch {
      activeSlot = 'real';
    }
  }

  function getActiveKey() {
    return activeSlot === 'test' ? SAVE_KEYS.test : SAVE_KEYS.real;
  }

  function readSlot(slot) {
    if (!store) return createDefaultSave();
    const key = slot === 'test' ? SAVE_KEYS.test : SAVE_KEYS.real;
    try {
      const rawText = store.getItem(key);
      if (!rawText) return createDefaultSave();
      return sanitizeSave(JSON.parse(rawText));
    } catch {
      return createDefaultSave();
    }
  }

  function writeSlot(slot, data) {
    const clean = sanitizeSave(data);
    if (!store) return clean;
    const key = slot === 'test' ? SAVE_KEYS.test : SAVE_KEYS.real;
    try {
      store.setItem(key, JSON.stringify(clean));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    return clean;
  }

  let current = readSlot(activeSlot);
  let dirty = false;
  let flushTimer = null;

  function cancelPendingFlush() {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    dirty = false;
  }

  function flush() {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (!dirty) return current;
    dirty = false;
    current = writeSlot(activeSlot, current);
    return current;
  }

  function load() {
    cancelPendingFlush();
    current = readSlot(activeSlot);
    return current;
  }

  function persist(nextData = current) {
    current = sanitizeSave(nextData);
    if (debounceMs <= 0) {
      cancelPendingFlush();
      current = writeSlot(activeSlot, current);
      return current;
    }
    dirty = true;
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
    }
    flushTimer = setTimeout(() => {
      flushTimer = null;
      if (!dirty) return;
      dirty = false;
      current = writeSlot(activeSlot, current);
    }, debounceMs);
    return current;
  }

  function isLevelUnlocked(campaignNumber, levelNumber) {
    if (campaignNumber < 1 || campaignNumber > CAMPAIGN_CONFIG.totalCampaigns) return false;
    if (levelNumber < 1 || levelNumber > CAMPAIGN_CONFIG.specialBossLevel) return false;
    if (campaignNumber > current.unlocked.maxCampaign) return false;
    const unlockedMaxLevel = current.unlocked.levelsByCampaign[campaignNumber] || (campaignNumber === 1 ? 1 : 0);
    return levelNumber <= unlockedMaxLevel;
  }

  function isLevelCleared(campaignNumber, levelNumber) {
    const list = current.cleared[campaignNumber];
    return Array.isArray(list) && list.includes(levelNumber);
  }

  function markLevelCleared(campaignNumber, levelNumber) {
    const next = sanitizeSave(current);
    const list = Array.isArray(next.cleared[campaignNumber]) ? [...next.cleared[campaignNumber]] : [];
    if (!list.includes(levelNumber)) {
      list.push(levelNumber);
      list.sort((a, b) => a - b);
    }
    next.cleared[campaignNumber] = list;

    const currentMaxLvl = next.unlocked.levelsByCampaign[campaignNumber] || 1;
    if (levelNumber < CAMPAIGN_CONFIG.specialBossLevel && levelNumber >= currentMaxLvl) {
      next.unlocked.levelsByCampaign[campaignNumber] = levelNumber + 1;
    }

    if (
      levelNumber >= CAMPAIGN_CONFIG.standardLevels &&
      campaignNumber < CAMPAIGN_CONFIG.totalCampaigns &&
      next.unlocked.maxCampaign <= campaignNumber
    ) {
      next.unlocked.maxCampaign = campaignNumber + 1;
      if (!next.unlocked.levelsByCampaign[campaignNumber + 1]) {
        next.unlocked.levelsByCampaign[campaignNumber + 1] = 1;
      }
    }

    cancelPendingFlush();
    current = writeSlot(activeSlot, next);
    return current;
  }

  function resetSave() {
    cancelPendingFlush();
    current = createDefaultSave();
    if (store) {
      try {
        store.removeItem(getActiveKey());
      } catch {
        // Ignore storage errors
      }
    }
    return current;
  }

  function enterTestSlot(snapshotData) {
    if (!allowTestSlot) return current;
    if (activeSlot === 'test') return current;
    flush();
    activeSlot = 'test';
    if (sess) {
      try {
        sess.setItem(SAVE_KEYS.devSlotSession, 'test');
      } catch {
        // Ignore sessionStorage errors
      }
    }
    // Copy current state into the separate test save slot so real progress stays untouched
    current = writeSlot('test', snapshotData || current);
    return current;
  }

  function switchToRealSlot() {
    if (!allowTestSlot) return current;
    flush();
    activeSlot = 'real';
    if (sess) {
      try {
        sess.removeItem(SAVE_KEYS.devSlotSession);
      } catch {
        // Ignore sessionStorage errors
      }
    }
    current = readSlot('real');
    return current;
  }

  function getActiveSlot() {
    return activeSlot;
  }

  function getData() {
    return current;
  }

  function getTotalCleared() {
    let total = 0;
    for (const list of Object.values(current.cleared)) {
      if (Array.isArray(list)) total += list.length;
    }
    return total;
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush();
    });
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', () => {
      flush();
    });
  }

  return {
    load,
    persist,
    flush,
    getData,
    getTotalCleared,
    isLevelUnlocked,
    isLevelCleared,
    markLevelCleared,
    resetSave,
    enterTestSlot,
    switchToRealSlot,
    getActiveSlot,
  };
}
