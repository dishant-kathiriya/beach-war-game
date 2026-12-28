import { ECONOMY_CONFIG } from '../data/economy.js';
import { WEAPONS, WEAPON_ORDER } from '../data/weapons.js';

export function createWeaponPanel({ onSelectWeapon } = {}) {
  const panel = document.createElement('div');
  panel.className = 'weapon-select-panel';
  panel.id = 'hud-weapon-select';

  panel.innerHTML = `<div class="ws-title">WEAPONS · 1–5</div><div class="ws-list" id="ws-list"></div>`;
  document.body.appendChild(panel);

  for (const evt of ['pointerdown', 'pointerup', 'click', 'contextmenu']) {
    panel.addEventListener(evt, (event) => {
      event.stopPropagation();
      if (evt === 'contextmenu') event.preventDefault();
    });
  }

  const listEl = panel.querySelector('#ws-list');
  const cards = new Map();

  for (let i = 0; i < WEAPON_ORDER.length; i++) {
    const id = WEAPON_ORDER[i];
    const w = WEAPONS[id];
    const hotkey = w.hotkey || String(i + 1);
    const label = w.shortLabel || w.name;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ws-card';
    btn.dataset.weaponId = id;
    btn.innerHTML = `
      <span class="ws-key">${hotkey}</span>
      ${w.image ? `<img src="${w.image}" alt="" class="ws-thumb" />` : ''}
      <span class="ws-meta">
        <span class="ws-name">${label}</span>
        <span class="ws-status" data-role="status"></span>
      </span>
    `;

    btn.addEventListener('click', (event) => {
      event.preventDefault();
      if (onSelectWeapon) onSelectWeapon(id);
    });

    listEl.appendChild(btn);
    cards.set(id, { btn, statusEl: btn.querySelector('[data-role="status"]') });
  }

  let lastKey = '';

  function update({ loadoutState, visible }) {
    panel.hidden = !visible;
    if (!visible || !loadoutState) return;

    const key = `${loadoutState.equippedWeaponId}|${loadoutState.ownedWeapons.join(',')}`;
    if (key === lastKey) return;
    lastKey = key;

    for (const id of WEAPON_ORDER) {
      const entry = cards.get(id);
      if (!entry) continue;
      const w = WEAPONS[id];
      const owned = loadoutState.ownedWeapons.includes(id);
      const active = loadoutState.equippedWeaponId === id;

      entry.btn.classList.toggle('is-active', active);
      entry.btn.classList.toggle('is-locked', !owned);
      entry.btn.disabled = !owned;

      if (active) {
        entry.statusEl.textContent = 'ACTIVE';
      } else if (owned) {
        entry.statusEl.textContent = 'READY';
      } else {
        entry.statusEl.textContent = `${ECONOMY_CONFIG.currencySymbol}${w.price}`;
      }
    }
  }

  function reset() {
    lastKey = '';
  }

  return { update, reset };
}
