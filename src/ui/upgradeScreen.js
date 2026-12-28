import { ECONOMY_CONFIG } from '../data/economy.js';
import {
  ALL_WEAPON_ORDER,
  SKINS,
  SKIN_ORDER,
  STAT_BAR_MAX,
  UPGRADE_CONFIG,
  WEAPONS,
} from '../data/weapons.js';

export function createUpgradeScreen({
  save,
  loadout,
  economy,
  onBuyWeapon,
  onEquipWeapon,
  onBuyUpgrade,
  onBuySkin,
  onEquipSkin,
  onBack,
} = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'menu-overlay upgrade-overlay';
  overlay.id = 'upgrade-screen';
  overlay.hidden = true;

  overlay.innerHTML = `
    <div class="menu-panel-card upgrade-card">
      <div class="menu-panel-header">
        <div>
          <h2 class="menu-panel-title">GUN UPGRADES</h2>
          <div class="menu-panel-sub">Upgrade Damage &amp; Fire Rate up to Level 10 · New weapon tier every 5 campaigns</div>
        </div>
        <div class="upgrade-header-right">
          <div class="shop-money">
            <img src="/assets/icons/money.svg" alt="" class="hud-icon" />
            <span id="upg-money-value">$0</span>
          </div>
          <button type="button" class="menu-back-btn" id="upg-back-btn">Back</button>
        </div>
      </div>

      <div class="upgrade-layout">
        <div class="upgrade-gun-list" id="upg-gun-list"></div>
        <div class="upgrade-detail" id="upg-detail"></div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  for (const evt of ['pointerdown', 'pointerup', 'click', 'contextmenu']) {
    overlay.addEventListener(evt, (event) => {
      event.stopPropagation();
      if (evt === 'contextmenu') event.preventDefault();
    });
  }

  const moneyEl = overlay.querySelector('#upg-money-value');
  const gunListEl = overlay.querySelector('#upg-gun-list');
  const detailEl = overlay.querySelector('#upg-detail');
  const backBtn = overlay.querySelector('#upg-back-btn');

  let selectedWeaponId = 'light_mg';

  backBtn.addEventListener('click', () => {
    if (onBack) onBack();
  });

  function fmtMoney(amount) {
    return `${ECONOMY_CONFIG.currencySymbol}${amount}`;
  }

  function makeStatBar(label, valueText, pct, previewPct = null) {
    const clamped = Math.max(0, Math.min(100, pct));
    const pClamped = previewPct !== null ? Math.max(clamped, Math.min(100, previewPct)) : clamped;
    return `
      <div class="upg-stat-row">
        <span class="upg-stat-label">${label}</span>
        <div class="upg-stat-track">
          ${pClamped > clamped ? `<div class="upg-stat-preview" style="width:${pClamped.toFixed(1)}%"></div>` : ''}
          <div class="upg-stat-fill" style="width:${clamped.toFixed(1)}%"></div>
        </div>
        <span class="upg-stat-value">${valueText}</span>
      </div>
    `;
  }

  function render() {
    if (overlay.hidden) return;
    const money = economy.getState().money;
    const maxCampaign = save.getData().unlocked.maxCampaign || 1;
    const loadoutState = loadout.getState();

    if (!WEAPONS[selectedWeaponId]) selectedWeaponId = loadoutState.equippedWeaponId;
    moneyEl.textContent = fmtMoney(money);

    // Left column: weapon selector (Campaign 1 guns + Campaign 5/10/15/20/25 unlock tiers)
    const gunFrag = document.createDocumentFragment();
    for (const id of ALL_WEAPON_ORDER) {
      const w = WEAPONS[id];
      const owned = loadoutState.ownedWeapons.includes(id);
      const equipped = loadoutState.equippedWeaponId === id;
      const reqCampaign = w.unlockCampaign || 1;
      const unlockedByCampaign = reqCampaign <= maxCampaign;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = [
        'upg-gun-item',
        id === selectedWeaponId ? 'is-selected' : '',
        equipped ? 'is-equipped' : '',
        !unlockedByCampaign ? 'is-future-locked' : '',
      ].filter(Boolean).join(' ');
      btn.dataset.weapon = id;

      let badge = fmtMoney(w.price);
      if (equipped) badge = 'EQUIPPED';
      else if (owned) badge = 'OWNED';
      else if (!unlockedByCampaign) badge = `C${reqCampaign}`;

      btn.innerHTML = `
        ${w.image ? `<img src="${w.image}" alt="" class="upg-gun-thumb" loading="lazy" />` : ''}
        <div class="upg-gun-info">
          <div class="upg-gun-top">
            <span class="upg-gun-name">${w.name}</span>
            <span class="upg-gun-badge">${badge}</span>
          </div>
          <div class="upg-gun-sub">${w.strength}</div>
        </div>
      `;

      btn.addEventListener('click', () => {
        selectedWeaponId = id;
        render();
      });

      gunFrag.appendChild(btn);
    }
    gunListEl.replaceChildren(gunFrag);

    // Right column: stat bars, upgrades (Damage/Fire Rate 0-10, others 0-3), and skins
    const base = WEAPONS[selectedWeaponId];
    const eff = loadout.getEffectiveWeapon(selectedWeaponId);
    const owned = loadoutState.ownedWeapons.includes(selectedWeaponId);
    const equipped = loadoutState.equippedWeaponId === selectedWeaponId;
    const reqCampaign = base.unlockCampaign || 1;
    const unlockedByCampaign = reqCampaign <= maxCampaign;

    const lvls = loadout.getUpgrades(selectedWeaponId);
    const nextDmg = lvls.damage < UPGRADE_CONFIG.damage.maxLevel
      ? Math.round(base.damage * (1 + UPGRADE_CONFIG.damage.bonusPerLevel * (lvls.damage + 1)))
      : eff.damage;
    const nextRof = lvls.fireRate < UPGRADE_CONFIG.fireRate.maxLevel
      ? Number((base.shotsPerSecond * (1 + UPGRADE_CONFIG.fireRate.bonusPerLevel * (lvls.fireRate + 1))).toFixed(1))
      : eff.shotsPerSecond;
    const nextMag = lvls.ammo < UPGRADE_CONFIG.ammo.maxLevel
      ? Math.round(base.ammoCapacity * (1 + UPGRADE_CONFIG.ammo.bonusPerLevel * (lvls.ammo + 1)))
      : eff.ammoCapacity;

    const reloadPct =
      ((STAT_BAR_MAX.reloadMax - eff.reloadTime) / (STAT_BAR_MAX.reloadMax - STAT_BAR_MAX.reloadMin)) * 100;

    const detailWrap = document.createElement('div');
    detailWrap.className = 'upg-detail-inner';

    const topRow = document.createElement('div');
    topRow.className = 'upg-detail-top';
    topRow.innerHTML = `
      <div>
        <h3 class="upg-detail-title">${base.name}</h3>
        <div class="upg-detail-desc">${base.strength}</div>
      </div>
    `;

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'menu-primary-btn upg-action-btn';
    if (equipped) {
      actionBtn.textContent = 'Equipped';
      actionBtn.disabled = true;
    } else if (owned) {
      actionBtn.textContent = 'Equip';
      actionBtn.addEventListener('click', () => {
        if (onEquipWeapon) onEquipWeapon(selectedWeaponId);
        render();
      });
    } else if (!unlockedByCampaign) {
      actionBtn.textContent = `Unlocks Campaign ${reqCampaign}`;
      actionBtn.disabled = true;
    } else {
      actionBtn.textContent = `Buy · ${fmtMoney(base.price)}`;
      actionBtn.disabled = money < base.price;
      actionBtn.addEventListener('click', () => {
        if (onBuyWeapon) onBuyWeapon(selectedWeaponId);
        render();
      });
    }
    topRow.appendChild(actionBtn);
    detailWrap.appendChild(topRow);

    if (base.image) {
      const heroWrap = document.createElement('div');
      heroWrap.className = 'upg-weapon-hero';
      heroWrap.innerHTML = `<img src="${base.image}" alt="${base.name}" class="upg-weapon-hero-img" />`;
      detailWrap.appendChild(heroWrap);
    }

    const barsBox = document.createElement('div');
    barsBox.className = 'upg-stats-box';
    barsBox.innerHTML = [
      makeStatBar(
        'Damage',
        `${eff.damage}${nextDmg > eff.damage ? ` → ${nextDmg}` : ''}`,
        (eff.damage / STAT_BAR_MAX.damage) * 100,
        (nextDmg / STAT_BAR_MAX.damage) * 100,
      ),
      makeStatBar(
        'Fire Rate',
        `${eff.shotsPerSecond}/s${nextRof > eff.shotsPerSecond ? ` → ${nextRof}` : ''}`,
        (eff.shotsPerSecond / STAT_BAR_MAX.fireRate) * 100,
        (nextRof / STAT_BAR_MAX.fireRate) * 100,
      ),
      makeStatBar(
        'Magazine',
        `${eff.ammoCapacity}${nextMag > eff.ammoCapacity ? ` → ${nextMag}` : ''}`,
        (eff.ammoCapacity / STAT_BAR_MAX.magazine) * 100,
        (nextMag / STAT_BAR_MAX.magazine) * 100,
      ),
      makeStatBar('Reload', `${eff.reloadTime.toFixed(1)}s`, reloadPct),
    ].join('');
    detailWrap.appendChild(barsBox);

    const upgGrid = document.createElement('div');
    upgGrid.className = 'upg-grid';

    for (const key of UPGRADE_CONFIG.order) {
      const cfg = UPGRADE_CONFIG[key];
      const maxLvl = cfg.maxLevel ?? UPGRADE_CONFIG.maxLevel;
      const lvl = lvls[key] || 0;
      const maxed = lvl >= maxLvl;
      const cost = maxed ? null : loadout.getUpgradeCost(selectedWeaponId, key);

      const card = document.createElement('div');
      card.className = 'shop-item upg-item';
      const pips = Array.from({ length: maxLvl }, (_, i) =>
        `<span class="lvl-pip${i < lvl ? ' is-filled' : ''}"></span>`,
      ).join('');
      card.innerHTML = `
        <div class="shop-item-top">
          <div class="shop-item-title">${cfg.label}</div>
          <span class="upg-lvl-text">${lvl}/${maxLvl}</span>
        </div>
        <div class="lvl-pips upg-pips">${pips}</div>
        <div class="shop-item-desc">${cfg.desc}</div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-btn';
      btn.dataset.upgrade = key;
      if (!owned) {
        btn.textContent = unlockedByCampaign ? 'Buy gun first' : `C${reqCampaign} locked`;
        btn.disabled = true;
      } else if (maxed) {
        btn.textContent = 'Maxed';
        btn.disabled = true;
        btn.classList.add('is-owned');
      } else {
        btn.textContent = `Upgrade · ${fmtMoney(cost)}`;
        btn.disabled = money < cost;
        btn.addEventListener('click', () => {
          if (onBuyUpgrade) onBuyUpgrade(selectedWeaponId, key);
          render();
        });
      }

      card.appendChild(btn);
      upgGrid.appendChild(card);
    }

    detailWrap.appendChild(upgGrid);

    const skinHeader = document.createElement('div');
    skinHeader.className = 'shop-section-title';
    skinHeader.textContent = 'Turret Skins (look only)';
    detailWrap.appendChild(skinHeader);

    const skinRow = document.createElement('div');
    skinRow.className = 'shop-grid shop-grid-skins';
    for (const skinId of SKIN_ORDER) {
      const skin = SKINS[skinId];
      const skinOwned = loadoutState.ownedSkins.includes(skinId);
      const skinEquipped = loadoutState.equippedSkinId === skinId;

      const card = document.createElement('div');
      card.className = skinEquipped ? 'shop-item is-equipped' : 'shop-item';
      card.innerHTML = `
        <div class="shop-item-top">
          <span class="skin-swatch" style="background:${skin.swatch}"></span>
          <div class="shop-item-title">${skin.name}</div>
        </div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-btn';
      if (skinEquipped) {
        btn.textContent = 'Active';
        btn.disabled = true;
        btn.classList.add('is-owned');
      } else if (skinOwned) {
        btn.textContent = 'Apply';
        btn.classList.add('is-equip');
        btn.addEventListener('click', () => {
          if (onEquipSkin) onEquipSkin(skinId);
          render();
        });
      } else {
        btn.textContent = `Buy · ${fmtMoney(skin.price)}`;
        btn.disabled = money < skin.price;
        btn.addEventListener('click', () => {
          if (onBuySkin) onBuySkin(skinId);
          render();
        });
      }
      card.appendChild(btn);
      skinRow.appendChild(card);
    }
    detailWrap.appendChild(skinRow);

    detailEl.replaceChildren(detailWrap);
  }

  function setVisible(visible) {
    overlay.hidden = !visible;
    if (visible) {
      selectedWeaponId = loadout.getState().equippedWeaponId;
      render();
    }
  }

  return { setVisible, render };
}
