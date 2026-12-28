import { ECONOMY_CONFIG } from '../data/economy.js';
import { BASE_PURCHASES, TROOP_ORDER, TROOP_TYPES } from '../data/shop.js';
import {
  SKINS,
  SKIN_ORDER,
  UPGRADE_CONFIG,
  WEAPONS,
  WEAPON_ORDER,
} from '../data/weapons.js';

export function createShopUI({
  onStartEarly,
  onBuyWeapon,
  onEquipWeapon,
  onBuyUpgrade,
  onBuySkin,
  onEquipSkin,
  onBuyTroop,
  onBuyRepair,
  onBuyArmour,
} = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'shop-overlay';
  overlay.hidden = true;

  overlay.innerHTML = `
    <div class="shop-card">
      <div class="shop-header">
        <div>
          <h2 class="shop-title" id="shop-title">WAVE 1 CLEAR · SHOP</h2>
          <div class="shop-subtitle" id="shop-subtitle">Next wave in 60s</div>
        </div>
        <div class="shop-header-right">
          <div class="shop-money">
            <img src="/assets/icons/money.svg" alt="" class="hud-icon" />
            <span id="shop-money-value">$0</span>
          </div>
          <button type="button" class="start-early-btn" id="shop-start-early">Start Early</button>
        </div>
      </div>

      <div class="shop-tabs">
        <button type="button" class="shop-tab is-active" data-tab="weapons">Weapons</button>
        <button type="button" class="shop-tab" data-tab="upgrades">Upgrades &amp; Skins</button>
        <button type="button" class="shop-tab" data-tab="troops">Troops</button>
        <button type="button" class="shop-tab" data-tab="base">Base</button>
      </div>

      <div class="shop-body" id="shop-body"></div>
      <div class="shop-footer-note" id="shop-footer-note"></div>
    </div>
  `;

  document.body.appendChild(overlay);

  // Stop any click/pointerdown inside the shop from reaching the WebGL canvas
  for (const evt of ['pointerdown', 'pointerup', 'click', 'contextmenu']) {
    overlay.addEventListener(evt, (event) => {
      event.stopPropagation();
      if (evt === 'contextmenu') event.preventDefault();
    });
  }

  const titleEl = overlay.querySelector('#shop-title');
  const subtitleEl = overlay.querySelector('#shop-subtitle');
  const moneyEl = overlay.querySelector('#shop-money-value');
  const startEarlyBtn = overlay.querySelector('#shop-start-early');
  const bodyEl = overlay.querySelector('#shop-body');
  const footerNoteEl = overlay.querySelector('#shop-footer-note');
  const tabBtns = Array.from(overlay.querySelectorAll('.shop-tab'));

  let activeTab = 'weapons';
  let lastRenderKey = '';

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      for (const b of tabBtns) b.classList.toggle('is-active', b === btn);
      lastRenderKey = '';
    });
  }

  startEarlyBtn.addEventListener('click', (event) => {
    event.preventDefault();
    if (onStartEarly) onStartEarly();
  });

  function fmtMoney(amount) {
    return `${ECONOMY_CONFIG.currencySymbol}${amount}`;
  }

  function renderWeapons(money, loadoutState) {
    const grid = document.createElement('div');
    grid.className = 'shop-grid';

    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id];
      const owned = loadoutState.ownedWeapons.includes(id);
      const equipped = loadoutState.equippedWeaponId === id;
      const canAfford = money >= w.price;

      const card = document.createElement('div');
      card.className = equipped ? 'shop-item is-equipped' : 'shop-item';
      card.innerHTML = `
        ${w.image ? `<div class="shop-weapon-thumb-wrap"><img src="${w.image}" alt="${w.name}" class="shop-weapon-thumb" loading="lazy" /></div>` : ''}
        <div class="shop-item-top">
          <div class="shop-item-title">${w.name}</div>
        </div>
        <div class="shop-item-stats">
          DMG ${w.damage} · ${w.shotsPerSecond}/s · MAG ${w.ammoCapacity}
        </div>
        <div class="shop-item-desc">${w.strength}</div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-btn';
      if (equipped) {
        btn.textContent = 'Equipped';
        btn.disabled = true;
        btn.classList.add('is-owned');
      } else if (owned) {
        btn.textContent = 'Equip';
        btn.classList.add('is-equip');
        btn.addEventListener('click', () => {
          if (onEquipWeapon) onEquipWeapon(id);
          lastRenderKey = '';
        });
      } else {
        btn.textContent = `Buy · ${fmtMoney(w.price)}`;
        btn.disabled = !canAfford;
        btn.addEventListener('click', () => {
          if (onBuyWeapon) onBuyWeapon(id);
          lastRenderKey = '';
        });
      }

      card.appendChild(btn);
      grid.appendChild(card);
    }

    bodyEl.replaceChildren(grid);
    footerNoteEl.textContent = 'Bought weapons auto-equip with a full magazine.';
  }

  function renderUpgrades(money, loadoutState, loadout) {
    const wrap = document.createElement('div');
    wrap.className = 'shop-sections';

    const activeId = loadoutState.equippedWeaponId;
    const activeWeapon = WEAPONS[activeId];
    const lvls = loadoutState.activeUpgrades;

    const upgTitle = document.createElement('div');
    upgTitle.className = 'shop-section-title';
    upgTitle.textContent = `Upgrades for ${activeWeapon.name}`;
    wrap.appendChild(upgTitle);

    const upgGrid = document.createElement('div');
    upgGrid.className = 'shop-grid';

    for (const key of UPGRADE_CONFIG.order) {
      const cfg = UPGRADE_CONFIG[key];
      const maxLvl = cfg.maxLevel ?? UPGRADE_CONFIG.maxLevel;
      const lvl = lvls[key] || 0;
      const maxed = lvl >= maxLvl;
      const cost = maxed ? null : loadout.getUpgradeCost(activeId, key);
      const canAfford = cost !== null && money >= cost;

      const pips = maxLvl <= 5
        ? Array.from({ length: maxLvl }, (_, i) =>
            `<span class="lvl-pip${i < lvl ? ' is-filled' : ''}"></span>`,
          ).join('')
        : `<span class="shop-item-stats">LVL ${lvl}/${maxLvl}</span>`;

      const card = document.createElement('div');
      card.className = 'shop-item';
      card.innerHTML = `
        <div class="shop-item-top">
          <div class="shop-item-title">${cfg.label}</div>
          <div class="lvl-pips">${pips}</div>
        </div>
        <div class="shop-item-desc">${cfg.desc}</div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-btn';
      if (maxed) {
        btn.textContent = 'Maxed';
        btn.disabled = true;
        btn.classList.add('is-owned');
      } else {
        btn.textContent = `Upgrade · ${fmtMoney(cost)}`;
        btn.disabled = !canAfford;
        btn.addEventListener('click', () => {
          if (onBuyUpgrade) onBuyUpgrade(activeId, key);
          lastRenderKey = '';
        });
      }

      card.appendChild(btn);
      upgGrid.appendChild(card);
    }

    wrap.appendChild(upgGrid);

    const skinTitle = document.createElement('div');
    skinTitle.className = 'shop-section-title';
    skinTitle.textContent = 'Skins (look only)';
    wrap.appendChild(skinTitle);

    const skinGrid = document.createElement('div');
    skinGrid.className = 'shop-grid shop-grid-skins';

    for (const skinId of SKIN_ORDER) {
      const skin = SKINS[skinId];
      const owned = loadoutState.ownedSkins.includes(skinId);
      const equipped = loadoutState.equippedSkinId === skinId;
      const canAfford = money >= skin.price;

      const card = document.createElement('div');
      card.className = equipped ? 'shop-item is-equipped' : 'shop-item';
      card.innerHTML = `
        <div class="shop-item-top">
          <span class="skin-swatch" style="background:${skin.swatch}"></span>
          <div class="shop-item-title">${skin.name}</div>
        </div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-btn';
      if (equipped) {
        btn.textContent = 'Active';
        btn.disabled = true;
        btn.classList.add('is-owned');
      } else if (owned) {
        btn.textContent = 'Apply';
        btn.classList.add('is-equip');
        btn.addEventListener('click', () => {
          if (onEquipSkin) onEquipSkin(skinId);
          lastRenderKey = '';
        });
      } else {
        btn.textContent = `Buy · ${fmtMoney(skin.price)}`;
        btn.disabled = !canAfford;
        btn.addEventListener('click', () => {
          if (onBuySkin) onBuySkin(skinId);
          lastRenderKey = '';
        });
      }

      card.appendChild(btn);
      skinGrid.appendChild(card);
    }

    wrap.appendChild(skinGrid);
    bodyEl.replaceChildren(wrap);
    footerNoteEl.textContent = 'Hold right mouse button during waves to zoom with an upgraded Scope.';
  }

  function renderTroops(money, troopState) {
    const wrap = document.createElement('div');
    wrap.className = 'shop-sections';

    const header = document.createElement('div');
    header.className = 'shop-section-title';
    header.textContent = `Bunker Slots: ${troopState.occupied} / ${troopState.maxSlots} occupied`;
    wrap.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'shop-grid';

    const slotsFull = troopState.free <= 0;
    for (const id of TROOP_ORDER) {
      const t = TROOP_TYPES[id];
      const countOfType = troopState.troops.filter((item) => item.typeId === id).length;
      const canAfford = money >= t.price;

      const statText = t.targetMode === 'heal'
        ? `HP ${t.health} · +${t.healAmount} heal / ${t.healInterval}s`
        : `HP ${t.health} · DMG ${t.damage} / ${t.fireInterval}s`;

      const card = document.createElement('div');
      card.className = 'shop-item';
      card.innerHTML = `
        <div class="shop-item-top">
          <img src="${t.icon}" alt="" class="shop-item-icon" />
          <div class="shop-item-title">${t.name}</div>
          <span class="shop-item-stats">×${countOfType}</span>
        </div>
        <div class="shop-item-stats">${statText}</div>
        <div class="shop-item-desc">${t.desc}</div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-btn';
      if (slotsFull) {
        btn.textContent = 'All slots full';
        btn.disabled = true;
      } else {
        btn.textContent = `Hire · ${fmtMoney(t.price)}`;
        btn.disabled = !canAfford;
        btn.addEventListener('click', () => {
          if (onBuyTroop) onBuyTroop(id);
          lastRenderKey = '';
        });
      }

      card.appendChild(btn);
      grid.appendChild(card);
    }

    wrap.appendChild(grid);
    bodyEl.replaceChildren(wrap);
    footerNoteEl.textContent = 'Troops persist across waves until killed; dead troops free their slot.';
  }

  function renderBase(money, baseState) {
    const grid = document.createElement('div');
    grid.className = 'shop-grid shop-grid-2';

    const repair = BASE_PURCHASES.repair;
    const needsRepair = baseState.health < baseState.maxHealth;
    const repairCard = document.createElement('div');
    repairCard.className = 'shop-item';
    repairCard.innerHTML = `
      <div class="shop-item-top">
        <img src="${repair.icon}" alt="" class="shop-item-icon" />
        <div class="shop-item-title">${repair.name}</div>
      </div>
      <div class="shop-item-stats">Base HP: ${Math.ceil(baseState.health)}/${baseState.maxHealth}</div>
      <div class="shop-item-desc">${repair.desc}</div>
    `;
    const repairBtn = document.createElement('button');
    repairBtn.type = 'button';
    repairBtn.className = 'shop-btn';
    if (!needsRepair) {
      repairBtn.textContent = 'Full Health';
      repairBtn.disabled = true;
      repairBtn.classList.add('is-owned');
    } else {
      repairBtn.textContent = `Buy · ${fmtMoney(repair.price)}`;
      repairBtn.disabled = money < repair.price;
      repairBtn.addEventListener('click', () => {
        if (onBuyRepair) onBuyRepair();
        lastRenderKey = '';
      });
    }
    repairCard.appendChild(repairBtn);
    grid.appendChild(repairCard);

    const armour = BASE_PURCHASES.armour;
    const armourCard = document.createElement('div');
    armourCard.className = 'shop-item';
    armourCard.innerHTML = `
      <div class="shop-item-top">
        <img src="${armour.icon}" alt="" class="shop-item-icon" />
        <div class="shop-item-title">${armour.name}</div>
      </div>
      <div class="shop-item-stats">Max HP: ${baseState.maxHealth} → ${baseState.maxHealth + armour.maxHealthBonus}</div>
      <div class="shop-item-desc">${armour.desc}</div>
    `;
    const armourBtn = document.createElement('button');
    armourBtn.type = 'button';
    armourBtn.className = 'shop-btn';
    armourBtn.textContent = `Buy · ${fmtMoney(armour.price)}`;
    armourBtn.disabled = money < armour.price;
    armourBtn.addEventListener('click', () => {
      if (onBuyArmour) onBuyArmour();
      lastRenderKey = '';
    });
    armourCard.appendChild(armourBtn);
    grid.appendChild(armourCard);

    bodyEl.replaceChildren(grid);
    footerNoteEl.textContent = 'Armour upgrades increase both max health and current health.';
  }

  function update({ waveState, economyState, baseState, loadout, troopState, visible }) {
    overlay.hidden = !visible;
    if (!visible) {
      lastRenderKey = '';
      return;
    }

    const secs = Math.ceil(waveState.breakTimeLeft);
    titleEl.textContent = `WAVE ${waveState.wave} CLEAR · SHOP`;
    subtitleEl.textContent = `Bonus +${fmtMoney(waveState.lastBonus)} · Next wave in ${secs}s`;
    moneyEl.textContent = fmtMoney(economyState.money);

    const loadoutState = loadout.getState();
    const safeTroopState = troopState || { occupied: 0, free: 0, maxSlots: 0, troops: [] };
    const renderKey = [
      activeTab,
      economyState.money,
      Math.ceil(baseState.health),
      baseState.maxHealth,
      loadoutState.equippedWeaponId,
      loadoutState.ownedWeapons.join(','),
      loadoutState.equippedSkinId,
      loadoutState.ownedSkins.join(','),
      JSON.stringify(loadoutState.activeUpgrades),
      safeTroopState.occupied,
      safeTroopState.troops.map((t) => `${t.id}:${t.typeId}`).join(','),
    ].join('|');

    if (renderKey === lastRenderKey) return;
    lastRenderKey = renderKey;

    if (activeTab === 'weapons') {
      renderWeapons(economyState.money, loadoutState);
    } else if (activeTab === 'upgrades') {
      renderUpgrades(economyState.money, loadoutState, loadout);
    } else if (activeTab === 'troops') {
      renderTroops(economyState.money, safeTroopState);
    } else {
      renderBase(economyState.money, baseState);
    }
  }

  function reset() {
    activeTab = 'weapons';
    for (const b of tabBtns) b.classList.toggle('is-active', b.dataset.tab === 'weapons');
    lastRenderKey = '';
    overlay.hidden = true;
  }

  return { update, reset };
}
