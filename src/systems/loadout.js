import {
  ALL_WEAPON_ORDER,
  SKINS,
  UPGRADE_CONFIG,
  WEAPONS,
} from '../data/weapons.js';

function makeEmptyUpgrades() {
  return { damage: 0, fireRate: 0, cooling: 0, ammo: 0, scope: 0 };
}

function getMaxLevelForKey(upgradeKey) {
  return UPGRADE_CONFIG[upgradeKey]?.maxLevel ?? UPGRADE_CONFIG.maxLevel;
}

export function createLoadoutSystem({ turret } = {}) {
  const ownedWeapons = new Set(['light_mg']);
  let equippedWeaponId = 'light_mg';

  const ownedSkins = new Set(['standard']);
  let equippedSkinId = 'standard';

  const upgradesByWeapon = {};
  for (const id of ALL_WEAPON_ORDER) {
    upgradesByWeapon[id] = makeEmptyUpgrades();
  }

  function getUpgrades(weaponId = equippedWeaponId) {
    return upgradesByWeapon[weaponId] || makeEmptyUpgrades();
  }

  function getEffectiveWeapon(weaponId = equippedWeaponId) {
    const base = WEAPONS[weaponId] || WEAPONS.light_mg;
    const lvl = getUpgrades(base.id);

    const damage = Math.round(
      base.damage * (1 + UPGRADE_CONFIG.damage.bonusPerLevel * lvl.damage),
    );
    const shotsPerSecond = Number(
      (base.shotsPerSecond * (1 + UPGRADE_CONFIG.fireRate.bonusPerLevel * lvl.fireRate)).toFixed(1),
    );
    const heatPerShot =
      base.heatPerShot * Math.pow(1 - UPGRADE_CONFIG.cooling.heatReductionPerLevel, lvl.cooling);
    const ammoCapacity = Math.round(
      base.ammoCapacity * (1 + UPGRADE_CONFIG.ammo.bonusPerLevel * lvl.ammo),
    );
    const spreadScale = Math.max(
      0.25,
      1 - UPGRADE_CONFIG.scope.spreadReductionPerLevel * lvl.scope,
    );
    const zoomFov =
      UPGRADE_CONFIG.scope.zoomFovs[lvl.scope] ?? UPGRADE_CONFIG.scope.zoomFovs[0];

    return {
      ...base,
      damage,
      shotsPerSecond,
      heatPerShot,
      ammoCapacity,
      baseSpread: base.baseSpread * spreadScale,
      heatSpreadBonus: base.heatSpreadBonus * spreadScale,
      scopeLevel: lvl.scope,
      zoomFov,
      upgrades: { ...lvl },
    };
  }

  function getActiveWeapon() {
    return getEffectiveWeapon(equippedWeaponId);
  }

  function applyToTurret() {
    if (!turret) return;
    const skin = SKINS[equippedSkinId] || SKINS.standard;
    const weapon = WEAPONS[equippedWeaponId] || WEAPONS.light_mg;

    if (turret.skinTargets) {
      const st = turret.skinTargets;
      const sc = skin.colors;
      for (const mat of st.darkSteel) mat.color.setHex(sc.darkSteel);
      for (const mat of st.gunmetal) mat.color.setHex(sc.gunmetal);
      for (const mat of st.oliveDrab) mat.color.setHex(sc.oliveDrab);
      for (const mat of st.shield) mat.color.setHex(sc.shield);
    }

    if (turret.scaleTargets && !turret.usesBespokeTwinRigs && weapon.modelScale) {
      const { barrel, shroud, muzzle } = weapon.modelScale;
      if (turret.scaleTargets.barrels) {
        for (const mesh of turret.scaleTargets.barrels) mesh.scale.set(barrel[0], barrel[2], barrel[1]);
        for (const mesh of turret.scaleTargets.shrouds) mesh.scale.set(shroud[0], shroud[2], shroud[1]);
        for (const mesh of turret.scaleTargets.muzzles) mesh.scale.set(muzzle[0], muzzle[2], muzzle[1]);
      } else {
        turret.scaleTargets.barrel.scale.set(barrel[0], barrel[2], barrel[1]);
        turret.scaleTargets.shroud.scale.set(shroud[0], shroud[2], shroud[1]);
        turret.scaleTargets.muzzle.scale.set(muzzle[0], muzzle[2], muzzle[1]);
      }
    }
  }

  function ownsWeapon(weaponId) {
    return ownedWeapons.has(weaponId);
  }

  function unlockWeapon(weaponId) {
    if (!WEAPONS[weaponId] || ownedWeapons.has(weaponId)) return false;
    ownedWeapons.add(weaponId);
    equippedWeaponId = weaponId;
    applyToTurret();
    return true;
  }

  function equipWeapon(weaponId) {
    if (!ownedWeapons.has(weaponId)) return false;
    equippedWeaponId = weaponId;
    applyToTurret();
    return true;
  }

  function getUpgradeCost(weaponId, upgradeKey) {
    const cfg = UPGRADE_CONFIG[upgradeKey];
    const lvl = getUpgrades(weaponId)[upgradeKey];
    const maxLvl = getMaxLevelForKey(upgradeKey);
    if (!cfg || lvl === undefined || lvl >= maxLvl) return null;
    return cfg.costs[lvl] ?? null;
  }

  function applyUpgrade(weaponId, upgradeKey) {
    if (!ownedWeapons.has(weaponId)) return false;
    const lvlMap = upgradesByWeapon[weaponId];
    const maxLvl = getMaxLevelForKey(upgradeKey);
    if (!lvlMap || lvlMap[upgradeKey] === undefined) return false;
    if (lvlMap[upgradeKey] >= maxLvl) return false;
    lvlMap[upgradeKey] += 1;
    return true;
  }

  function ownsSkin(skinId) {
    return ownedSkins.has(skinId);
  }

  function unlockSkin(skinId) {
    if (!SKINS[skinId] || ownedSkins.has(skinId)) return false;
    ownedSkins.add(skinId);
    equippedSkinId = skinId;
    applyToTurret();
    return true;
  }

  function equipSkin(skinId) {
    if (!ownedSkins.has(skinId)) return false;
    equippedSkinId = skinId;
    applyToTurret();
    return true;
  }

  function serialize() {
    const upgOut = {};
    for (const id of ALL_WEAPON_ORDER) {
      upgOut[id] = { ...getUpgrades(id) };
    }
    return {
      ownedWeapons: Array.from(ownedWeapons),
      equippedWeaponId,
      ownedSkins: Array.from(ownedSkins),
      equippedSkinId,
      upgradesByWeapon: upgOut,
    };
  }

  function hydrate(saved) {
    ownedWeapons.clear();
    ownedWeapons.add('light_mg');
    if (saved && Array.isArray(saved.ownedWeapons)) {
      for (const id of saved.ownedWeapons) {
        if (WEAPONS[id]) ownedWeapons.add(id);
      }
    }
    equippedWeaponId = saved && ownedWeapons.has(saved.equippedWeaponId)
      ? saved.equippedWeaponId
      : 'light_mg';

    ownedSkins.clear();
    ownedSkins.add('standard');
    if (saved && Array.isArray(saved.ownedSkins)) {
      for (const id of saved.ownedSkins) {
        if (SKINS[id]) ownedSkins.add(id);
      }
    }
    equippedSkinId = saved && ownedSkins.has(saved.equippedSkinId)
      ? saved.equippedSkinId
      : 'standard';

    for (const id of ALL_WEAPON_ORDER) {
      const next = makeEmptyUpgrades();
      const src = saved && saved.upgradesByWeapon ? saved.upgradesByWeapon[id] : null;
      if (src && typeof src === 'object') {
        for (const key of Object.keys(next)) {
          const val = Number(src[key]);
          if (Number.isInteger(val) && val >= 0) {
            next[key] = Math.min(getMaxLevelForKey(key), val);
          }
        }
        // Migrate legacy Step 6A "barrel" damage upgrade smoothly into "damage"
        const legacyBarrel = Number(src.barrel);
        if (Number.isInteger(legacyBarrel) && legacyBarrel > next.damage) {
          next.damage = Math.min(getMaxLevelForKey('damage'), legacyBarrel);
        }
      }
      upgradesByWeapon[id] = next;
    }

    applyToTurret();
  }

  function reset() {
    ownedWeapons.clear();
    ownedWeapons.add('light_mg');
    equippedWeaponId = 'light_mg';

    ownedSkins.clear();
    ownedSkins.add('standard');
    equippedSkinId = 'standard';

    for (const id of ALL_WEAPON_ORDER) {
      upgradesByWeapon[id] = makeEmptyUpgrades();
    }

    applyToTurret();
  }

  function getState() {
    return {
      equippedWeaponId,
      ownedWeapons: Array.from(ownedWeapons),
      equippedSkinId,
      ownedSkins: Array.from(ownedSkins),
      activeUpgrades: { ...getUpgrades(equippedWeaponId) },
    };
  }

  applyToTurret();

  return {
    getEffectiveWeapon,
    getActiveWeapon,
    getUpgrades,
    ownsWeapon,
    unlockWeapon,
    equipWeapon,
    getUpgradeCost,
    applyUpgrade,
    ownsSkin,
    unlockSkin,
    equipSkin,
    applyToTurret,
    serialize,
    hydrate,
    reset,
    getState,
  };
}
