import { CAMPAIGN_CONFIG, generateAllCampaigns } from '../data/campaigns.js';
import { ECONOMY_CONFIG } from '../data/economy.js';
import { ENEMIES } from '../data/enemies.js';

export function createMenusUI({
  save,
  onPlayLevel,
  onOpenUpgrades,
  onResetProgress,
} = {}) {
  const allCampaigns = generateAllCampaigns();

  const overlay = document.createElement('div');
  overlay.className = 'menu-overlay';
  overlay.id = 'menu-overlay';

  overlay.innerHTML = `
    <div class="menu-shell" id="menu-main" hidden>
      <div class="menu-hero-card">
        <div class="menu-hero-banner" style="background-image:url('/assets/images/hero-beach.jpg')">
          <div class="menu-hero-banner-fade"></div>
          <img src="/assets/icons/game-icon.svg" alt="" class="menu-logo-icon" />
        </div>
        <div class="menu-hero-body">
          <div class="menu-kicker">COASTAL DEFENCE CAMPAIGN</div>
          <h1 class="menu-title">SEA BEACH SECURITY</h1>
          <p class="menu-subtitle">Hold the bunker line across 25 coastal campaigns.</p>

          <div class="menu-stats-row">
            <div class="menu-stat-pill">
              <img src="/assets/icons/money.svg" alt="" class="hud-icon" />
              <span id="menu-stat-money">$0</span>
            </div>
            <div class="menu-stat-pill">
              <img src="/assets/icons/wave.svg" alt="" class="hud-icon" />
              <span id="menu-stat-cleared">0 Levels Cleared</span>
            </div>
          </div>

          <div class="menu-actions">
            <button type="button" class="menu-primary-btn" id="menu-play-btn">Play Campaign</button>
            <button type="button" class="menu-secondary-btn" id="menu-upgrades-btn">Gun Upgrades</button>
            <button type="button" class="menu-secondary-btn" id="menu-campaigns-btn">Campaign List</button>
            <button type="button" class="menu-danger-btn" id="menu-reset-btn">Reset Progress</button>
          </div>

          <div class="menu-slice-note">Playable now: Campaign 1 · Levels 1–3 · Save stored in browser</div>
        </div>
      </div>
    </div>

    <div class="menu-panel-card" id="menu-campaigns" hidden>
      <div class="menu-panel-header">
        <div>
          <h2 class="menu-panel-title">CAMPAIGNS (25)</h2>
          <div class="menu-panel-sub">Themes cycle Beach · Desert · Snow · Harbor · Difficulty +15% / campaign</div>
        </div>
        <button type="button" class="menu-back-btn" id="campaigns-back-btn">Back</button>
      </div>
      <div class="campaign-grid" id="campaign-grid"></div>
    </div>

    <div class="menu-panel-card" id="menu-levels" hidden>
      <div class="menu-panel-header">
        <div>
          <div class="level-map-title-row">
            <h2 class="menu-panel-title" id="levels-title">CAMPAIGN 1</h2>
            <span class="theme-badge" id="levels-theme-badge">Beach</span>
          </div>
          <div class="menu-panel-sub" id="levels-sub">5 waves per level · Bosses on Levels 3, 6, 10 &amp; Special 11</div>
        </div>
        <div class="level-map-header-actions">
          <button type="button" class="menu-secondary-btn" id="levels-upgrades-btn">Upgrades</button>
          <button type="button" class="menu-back-btn" id="levels-back-btn">Campaigns</button>
        </div>
      </div>
      <div class="level-grid" id="level-grid"></div>
    </div>

    <div class="confirm-modal" id="menu-reset-confirm" hidden>
      <div class="confirm-card">
        <h3 class="confirm-title">Reset Progress?</h3>
        <p class="confirm-text" id="confirm-reset-text">
          This clears your saved money, guns, upgrades, and unlocked levels in the active save slot.
        </p>
        <div class="confirm-actions">
          <button type="button" class="menu-secondary-btn" id="confirm-reset-cancel">Cancel</button>
          <button type="button" class="menu-danger-btn is-solid" id="confirm-reset-yes">Confirm Reset</button>
        </div>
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

  const mainEl = overlay.querySelector('#menu-main');
  const campaignsEl = overlay.querySelector('#menu-campaigns');
  const levelsEl = overlay.querySelector('#menu-levels');
  const confirmEl = overlay.querySelector('#menu-reset-confirm');
  const confirmTextEl = overlay.querySelector('#confirm-reset-text');
  const statMoneyEl = overlay.querySelector('#menu-stat-money');
  const statClearedEl = overlay.querySelector('#menu-stat-cleared');
  const campaignGridEl = overlay.querySelector('#campaign-grid');
  const levelsTitleEl = overlay.querySelector('#levels-title');
  const levelsThemeBadgeEl = overlay.querySelector('#levels-theme-badge');
  const levelsSubEl = overlay.querySelector('#levels-sub');
  const levelGridEl = overlay.querySelector('#level-grid');

  let screen = 'main_menu'; // 'main_menu' | 'campaigns' | 'levels' | 'playing'
  let selectedCampaign = 1;

  function fmtMoney(amount) {
    return `${ECONOMY_CONFIG.currencySymbol}${amount}`;
  }

  function renderMainMenu() {
    const data = save.getData();
    const clearedCount = save.getTotalCleared();
    statMoneyEl.textContent = fmtMoney(data.money);
    statClearedEl.textContent = `${clearedCount} ${clearedCount === 1 ? 'Level' : 'Levels'} Cleared`;
  }

  function renderCampaigns() {
    const data = save.getData();
    const frag = document.createDocumentFragment();

    for (const c of allCampaigns) {
      const unlocked = c.number <= data.unlocked.maxCampaign;
      const canOpen = c.playable || unlocked;
      const clearedInC = Array.isArray(data.cleared[c.number]) ? data.cleared[c.number].length : 0;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `campaign-card${c.playable ? ' is-playable' : ''}${!canOpen ? ' is-locked' : ''}`;
      card.dataset.campaign = String(c.number);

      card.innerHTML = `
        <div class="campaign-thumb" style="background-image:url('${c.theme.image || ''}')">
          <div class="campaign-card-top">
            <span class="campaign-num">C${c.number}</span>
            <span class="theme-badge" style="color:${c.theme.badgeColor};background:${c.theme.accentBg}">${c.theme.label}</span>
          </div>
        </div>
        <div class="campaign-card-body">
          <div class="campaign-name">${c.name}</div>
          <div class="campaign-meta">HP/DMG ${c.difficultyMult.toFixed(2)}× · Reward ${c.rewardMult.toFixed(2)}×</div>
          <div class="campaign-footer">
            <span>${clearedInC}/${CAMPAIGN_CONFIG.standardLevels + 1} cleared</span>
            <span class="campaign-status">${c.playable ? 'PLAYABLE' : 'PREVIEW'}</span>
          </div>
        </div>
      `;

      card.addEventListener('click', () => {
        selectedCampaign = c.number;
        setScreen('levels');
      });

      frag.appendChild(card);
    }

    campaignGridEl.replaceChildren(frag);
  }

  function renderLevels() {
    const campaign = allCampaigns[selectedCampaign - 1] || allCampaigns[0];
    levelsTitleEl.textContent = `CAMPAIGN ${campaign.number} · ${campaign.name.toUpperCase()}`;
    levelsThemeBadgeEl.textContent = campaign.theme.label;
    levelsThemeBadgeEl.style.color = campaign.theme.badgeColor;
    levelsThemeBadgeEl.style.background = campaign.theme.accentBg;
    levelsSubEl.textContent =
      `Difficulty ${campaign.difficultyMult.toFixed(2)}× · Rewards ${campaign.rewardMult.toFixed(2)}× · 5 waves per level`;

    const frag = document.createDocumentFragment();

    for (const lvl of campaign.levels) {
      const unlocked = save.isLevelUnlocked(campaign.number, lvl.levelNumber);
      const cleared = save.isLevelCleared(campaign.number, lvl.levelNumber);
      const bossName = lvl.bossId && ENEMIES[lvl.bossId] ? ENEMIES[lvl.bossId].name : null;
      const canLaunch = lvl.playable && unlocked;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = [
        'level-card',
        lvl.isSpecialBoss ? 'is-special-boss' : '',
        lvl.bossId ? 'has-boss' : '',
        cleared ? 'is-cleared' : '',
        canLaunch ? 'is-playable' : 'is-locked',
      ].filter(Boolean).join(' ');
      card.disabled = !canLaunch;
      card.dataset.level = String(lvl.levelNumber);

      let statusLabel = 'LOCKED';
      if (cleared) statusLabel = 'CLEARED';
      else if (canLaunch) statusLabel = 'PLAY';
      else if (!lvl.playable) statusLabel = 'NEXT SLICE';

      card.innerHTML = `
        <div class="level-card-top">
          <span class="level-num">${lvl.isSpecialBoss ? 'LVL 11 ★' : `LVL ${lvl.levelNumber}`}</span>
          ${bossName ? `<span class="boss-tag">BOSS</span>` : ''}
        </div>
        <div class="level-card-title">${lvl.isSpecialBoss ? 'Special Boss' : (bossName ? bossName : `${lvl.waveCount} Waves`)}</div>
        <div class="level-card-meta">
          ${lvl.waveCount} waves · ${lvl.enemyStatMult.toFixed(2)}× HP/DMG
        </div>
        <div class="level-card-meta">
          Clear +${fmtMoney(lvl.levelClearBonus)}
        </div>
        <div class="level-card-status">${statusLabel}</div>
      `;

      if (canLaunch) {
        card.addEventListener('click', () => {
          if (onPlayLevel) onPlayLevel(campaign.number, lvl.levelNumber);
        });
      }

      frag.appendChild(card);
    }

    levelGridEl.replaceChildren(frag);
  }

  function setScreen(nextScreen) {
    screen = nextScreen;
    confirmEl.hidden = true;

    const isMenu = screen !== 'playing';
    overlay.hidden = !isMenu;
    mainEl.hidden = screen !== 'main_menu';
    campaignsEl.hidden = screen !== 'campaigns';
    levelsEl.hidden = screen !== 'levels';

    document.body.classList.toggle('is-menu', isMenu);

    if (screen === 'main_menu') renderMainMenu();
    else if (screen === 'campaigns') renderCampaigns();
    else if (screen === 'levels') renderLevels();
  }

  function openLevelMap(campaignNumber = selectedCampaign) {
    selectedCampaign = campaignNumber;
    setScreen('levels');
  }

  function refresh() {
    if (screen === 'main_menu') renderMainMenu();
    else if (screen === 'campaigns') renderCampaigns();
    else if (screen === 'levels') renderLevels();
  }

  overlay.querySelector('#menu-play-btn').addEventListener('click', () => {
    selectedCampaign = 1;
    setScreen('levels');
  });

  overlay.querySelector('#menu-upgrades-btn').addEventListener('click', () => {
    if (onOpenUpgrades) onOpenUpgrades('main_menu');
  });

  overlay.querySelector('#levels-upgrades-btn').addEventListener('click', () => {
    if (onOpenUpgrades) onOpenUpgrades('levels');
  });

  overlay.querySelector('#menu-campaigns-btn').addEventListener('click', () => {
    setScreen('campaigns');
  });

  overlay.querySelector('#campaigns-back-btn').addEventListener('click', () => {
    setScreen('main_menu');
  });

  overlay.querySelector('#levels-back-btn').addEventListener('click', () => {
    setScreen('campaigns');
  });

  overlay.querySelector('#menu-reset-btn').addEventListener('click', () => {
    const slotLabel = save.getActiveSlot() === 'test' ? 'TEST save' : 'real save';
    confirmTextEl.textContent =
      `This clears your saved money, guns, upgrades, and unlocked levels in the ${slotLabel}.`;
    confirmEl.hidden = false;
  });

  overlay.querySelector('#confirm-reset-cancel').addEventListener('click', () => {
    confirmEl.hidden = true;
  });

  overlay.querySelector('#confirm-reset-yes').addEventListener('click', () => {
    confirmEl.hidden = true;
    if (onResetProgress) onResetProgress();
    renderMainMenu();
  });

  setScreen('main_menu');

  return {
    setScreen,
    openLevelMap,
    refresh,
    getScreen: () => screen,
  };
}
