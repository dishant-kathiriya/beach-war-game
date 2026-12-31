import * as THREE from 'three';
import { ECONOMY_CONFIG } from '../data/economy.js';

import { QUALITY_ORDER, QUALITY_PRESETS } from '../data/quality.js';

export function createHud({
  onRestart,
  onNextLevel,
  onReturnToLevels,
  onReturnToMainMenu,
  onOpenUpgrades,
  onTogglePause,
  onToggleMute,
  onStartEarly,
  onRocketClick,
  onAirStrikeClick,
  onQualityChange,
  onToggleAutoFire,
  initialQuality = 'medium',
  initialMuted = false,
  initialAutoFire = true,
} = {}) {
  const root = document.createElement('div');
  root.className = 'hud-overlay';

  root.innerHTML = `
    <div class="hud-top-bar" id="hud-top-bar">
      <div class="hud-top-left">
        <div class="money-panel" id="hud-money-panel">
          <img src="/assets/icons/money.svg" alt="" class="hud-icon" />
          <span class="money-value" id="hud-money-value">$0</span>
        </div>
        <div class="quality-panel" id="hud-quality-panel">
          ${QUALITY_ORDER.map((id) => {
            const p = QUALITY_PRESETS[id];
            return `<button type="button" class="quality-btn${id === initialQuality ? ' is-active' : ''}" data-quality="${id}">${p.shortLabel}</button>`;
          }).join('')}
        </div>
        <div class="quality-panel" id="hud-autofire-panel">
          <button type="button" class="quality-btn${initialAutoFire ? ' is-active' : ''}" id="hud-autofire-btn" title="Auto-fire when crosshair is on an enemy">${initialAutoFire ? 'AUTO ON' : 'AUTO OFF'}</button>
        </div>
      </div>

      <div class="base-health-panel" id="hud-base-panel">
        <img src="/assets/icons/health.svg" alt="" class="hud-icon" />
        <span class="base-health-label">BASE</span>
        <div class="base-health-track">
          <div class="base-health-fill" id="hud-base-fill"></div>
        </div>
        <span class="base-health-value" id="hud-base-value">100/100</span>
      </div>

      <div class="wave-panel-group">
        <div class="wave-panel" id="hud-wave-panel">
          <img src="/assets/icons/wave.svg" alt="" class="hud-icon" />
          <div class="wave-meta">
            <span class="wave-title" id="hud-wave-title">WAVE 1/20</span>
            <span class="wave-sub" id="hud-wave-sub">0 left</span>
          </div>
        </div>
        <button type="button" class="pause-icon-btn" id="hud-mute-btn" title="Mute / Unmute">${initialMuted ? '🔇' : '🔊'}</button>
        <button type="button" class="pause-icon-btn" id="hud-pause-btn" title="Pause (P)">
          <img src="/assets/icons/pause.svg" alt="Pause" class="hud-icon" />
        </button>
      </div>
    </div>

    <div class="boss-health-panel" id="hud-boss-panel" hidden>
      <div class="boss-health-top">
        <span class="boss-name" id="hud-boss-name">BOSS</span>
        <span class="boss-turrets" id="hud-boss-turrets"></span>
        <span class="boss-hp-value" id="hud-boss-hp">1500/1500</span>
      </div>
      <div class="boss-health-track">
        <div class="boss-health-fill" id="hud-boss-fill"></div>
      </div>
    </div>

    <div class="wave-banner" id="hud-wave-banner" hidden></div>
    <div class="warning-banner" id="hud-warning-banner" hidden></div>

    <div class="break-card" id="hud-break-card" hidden>
      <div class="break-title" id="hud-break-title">WAVE 1 CLEAR</div>
      <div class="break-bonus" id="hud-break-bonus">Bonus +$125</div>
      <div class="break-timer" id="hud-break-timer">Next wave in 30s</div>
      <button type="button" class="start-early-btn" id="hud-start-early-btn">Start Early</button>
    </div>

    <div class="popup-layer" id="hud-popup-layer"></div>

    <div class="crosshair" id="hud-crosshair">
      <span class="ch-tick ch-top"></span>
      <span class="ch-tick ch-right"></span>
      <span class="ch-tick ch-bottom"></span>
      <span class="ch-tick ch-left"></span>
      <span class="ch-dot"></span>
      <div class="ch-hitmarker" id="hud-hitmarker" aria-hidden="true">
        <span class="hm-tick hm-tl"></span>
        <span class="hm-tick hm-tr"></span>
        <span class="hm-tick hm-bl"></span>
        <span class="hm-tick hm-br"></span>
      </div>
      <div class="ch-status" id="hud-ch-status"></div>
    </div>

    <div class="bottom-left-actions">
      <button type="button" class="airstrike-btn rocket-btn" id="hud-rocket-btn">
        <div class="airstrike-progress rocket-progress" id="hud-rocket-progress"></div>
        <img src="/assets/icons/rocket.svg" alt="" class="airstrike-icon" />
        <div class="airstrike-meta">
          <span class="airstrike-title">ROCKETS <span class="airstrike-key">E</span></span>
          <span class="airstrike-sub" id="hud-rocket-sub">Ready</span>
        </div>
      </button>

      <button type="button" class="airstrike-btn" id="hud-airstrike-btn">
        <div class="airstrike-progress" id="hud-airstrike-progress"></div>
        <img src="/assets/icons/airstrike.svg" alt="" class="airstrike-icon" />
        <div class="airstrike-meta">
          <span class="airstrike-title">AIR STRIKE <span class="airstrike-key">Q</span></span>
          <span class="airstrike-sub" id="hud-airstrike-sub">$900</span>
        </div>
      </button>
    </div>

    <div class="weapon-panel" id="hud-weapon-panel">
      <div class="weapon-header">
        <span class="weapon-name" id="hud-weapon-name">LIGHT MG</span>
        <span class="weapon-badge" id="hud-weapon-badge"></span>
      </div>

      <div class="meter-row">
        <span class="meter-label-group">
          <img src="/assets/icons/ammo.svg" alt="" class="meter-icon" />
          <span class="meter-label">AMMO</span>
        </span>
        <div class="meter-track">
          <div class="meter-fill ammo-fill" id="hud-ammo-fill"></div>
        </div>
        <span class="meter-value" id="hud-ammo-value">50/50</span>
      </div>

      <div class="weapon-hint" id="hud-weapon-hint">
        <img src="/assets/icons/reload.svg" alt="" class="hint-icon" id="hud-reload-icon" />
        <span id="hud-weapon-hint-text">Aim enemy · R reload</span>
      </div>
    </div>

    <div class="gameover-overlay" id="hud-pause" hidden>
      <div class="gameover-card pause-card">
        <img src="/assets/icons/pause.svg" alt="" class="gameover-icon" />
        <h1 class="pause-title">PAUSED</h1>
        <p class="gameover-subtitle">Take a breather — your defence line is holding.</p>
        <div class="pause-actions">
          <button type="button" class="restart-btn" id="hud-resume-btn">Resume</button>
          <button type="button" class="menu-secondary-btn" id="hud-pause-mute-btn">${initialMuted ? 'Sound: OFF' : 'Sound: ON'}</button>
          <button type="button" class="menu-secondary-btn" id="hud-pause-retry-btn">Retry Level</button>
          <button type="button" class="menu-secondary-btn" id="hud-pause-map-btn">Level Map</button>
          <button type="button" class="menu-secondary-btn" id="hud-pause-menu-btn">Main Menu</button>
        </div>
      </div>
    </div>

    <div class="gameover-overlay" id="hud-gameover" hidden>
      <div class="gameover-card">
        <img src="/assets/icons/health.svg" alt="" class="gameover-icon" />
        <h1 class="gameover-title">LEVEL FAILED</h1>
        <p class="gameover-subtitle" id="hud-gameover-subtitle">The beach bunker has fallen.</p>
        <div class="overlay-btn-row">
          <button type="button" class="restart-btn" id="hud-restart-btn">Retry Level</button>
          <button type="button" class="menu-secondary-btn" id="hud-gameover-upg-btn">Upgrades</button>
          <button type="button" class="menu-secondary-btn" id="hud-gameover-map-btn">Level Map</button>
        </div>
      </div>
    </div>

    <div class="gameover-overlay" id="hud-victory" hidden>
      <div class="gameover-card victory-card">
        <img src="/assets/icons/wave.svg" alt="" class="gameover-icon" />
        <h1 class="victory-title" id="hud-victory-title">LEVEL CLEAR</h1>
        <p class="gameover-subtitle" id="hud-victory-subtitle">Next level unlocked!</p>
        <div class="overlay-btn-row">
          <button type="button" class="restart-btn" id="hud-next-level-btn">Next Level</button>
          <button type="button" class="menu-secondary-btn" id="hud-victory-upg-btn">Upgrades</button>
          <button type="button" class="menu-secondary-btn" id="hud-victory-restart-btn">Replay</button>
          <button type="button" class="menu-secondary-btn" id="hud-victory-map-btn">Level Map</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(root);

  const perfOverlayEl = document.createElement('div');
  perfOverlayEl.className = 'perf-overlay';
  perfOverlayEl.id = 'hud-perf-overlay';
  const searchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  let perfVisible = Boolean(
    searchParams && searchParams.has('fps') && searchParams.get('fps') !== '0',
  );
  perfOverlayEl.hidden = !perfVisible;
  perfOverlayEl.textContent = 'FPS -- · CALLS -- · TRIS --';
  document.body.appendChild(perfOverlayEl);

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (event) => {
      if ((event.code === 'F3' || event.key === 'F3') && !event.repeat) {
        event.preventDefault();
        perfVisible = !perfVisible;
        perfOverlayEl.hidden = !perfVisible;
      }
    });
  }

  const moneyPanel = root.querySelector('#hud-money-panel');
  const moneyValue = root.querySelector('#hud-money-value');
  const qualityPanel = root.querySelector('#hud-quality-panel');
  const qualityBtns = Array.from(qualityPanel.querySelectorAll('.quality-btn'));

  for (const evt of ['pointerdown', 'pointerup', 'click']) {
    qualityPanel.addEventListener(evt, (event) => {
      event.stopPropagation();
    });
  }
  for (const btn of qualityBtns) {
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      const id = btn.dataset.quality;
      for (const b of qualityBtns) b.classList.toggle('is-active', b === btn);
      if (onQualityChange) onQualityChange(id);
    });
  }
  const autoFirePanel = root.querySelector('#hud-autofire-panel');
  const autoFireBtn = root.querySelector('#hud-autofire-btn');
  for (const evt of ['pointerdown', 'pointerup', 'click']) {
    autoFirePanel.addEventListener(evt, (event) => {
      event.stopPropagation();
    });
  }
  autoFireBtn.addEventListener('click', (event) => {
    event.preventDefault();
    if (onToggleAutoFire) onToggleAutoFire();
  });

  function setAutoFireState(enabled) {
    const on = Boolean(enabled);
    autoFireBtn.classList.toggle('is-active', on);
    autoFireBtn.textContent = on ? 'AUTO ON' : 'AUTO OFF';
  }
  const basePanel = root.querySelector('#hud-base-panel');
  const baseFill = root.querySelector('#hud-base-fill');
  const baseValue = root.querySelector('#hud-base-value');
  const bossPanel = root.querySelector('#hud-boss-panel');
  const bossName = root.querySelector('#hud-boss-name');
  const bossTurrets = root.querySelector('#hud-boss-turrets');
  const bossHp = root.querySelector('#hud-boss-hp');
  const bossFill = root.querySelector('#hud-boss-fill');
  const waveTitle = root.querySelector('#hud-wave-title');
  const waveSub = root.querySelector('#hud-wave-sub');
  const waveBanner = root.querySelector('#hud-wave-banner');
  const warningBanner = root.querySelector('#hud-warning-banner');
  const breakCard = root.querySelector('#hud-break-card');
  const breakTitle = root.querySelector('#hud-break-title');
  const breakBonus = root.querySelector('#hud-break-bonus');
  const breakTimer = root.querySelector('#hud-break-timer');
  const startEarlyBtn = root.querySelector('#hud-start-early-btn');
  const popupLayer = root.querySelector('#hud-popup-layer');
  const crosshair = root.querySelector('#hud-crosshair');
  const hitmarkerEl = root.querySelector('#hud-hitmarker');
  const chStatus = root.querySelector('#hud-ch-status');
  let hitmarkerTimer = 0;
  let hitmarkerResetId = null;

  function triggerHitMarker(kind = 'hit') {
    if (!hitmarkerEl) return;
    if (hitmarkerResetId !== null) {
      window.clearTimeout(hitmarkerResetId);
      hitmarkerResetId = null;
    }
    hitmarkerEl.classList.remove('is-hit', 'is-armor', 'is-kill');
    // Force clean CSS animation restart without allocating nodes
    void hitmarkerEl.offsetWidth;
    const cls = kind === 'kill' ? 'is-kill' : (kind === 'armor' ? 'is-armor' : 'is-hit');
    hitmarkerEl.classList.add(cls);
    const dur = kind === 'kill' ? 210 : 120;
    hitmarkerTimer = dur;
    hitmarkerResetId = window.setTimeout(() => {
      hitmarkerEl.classList.remove('is-hit', 'is-armor', 'is-kill');
      hitmarkerResetId = null;
      hitmarkerTimer = 0;
    }, dur);
  }
  const weaponName = root.querySelector('#hud-weapon-name');
  const weaponBadge = root.querySelector('#hud-weapon-badge');
  const ammoFill = root.querySelector('#hud-ammo-fill');
  const ammoValue = root.querySelector('#hud-ammo-value');
  const weaponHintText = root.querySelector('#hud-weapon-hint-text');
  const reloadIcon = root.querySelector('#hud-reload-icon');
  const pauseOverlayEl = root.querySelector('#hud-pause');
  const pauseBtn = root.querySelector('#hud-pause-btn');
  const muteBtn = root.querySelector('#hud-mute-btn');
  const resumeBtn = root.querySelector('#hud-resume-btn');
  const pauseMuteBtn = root.querySelector('#hud-pause-mute-btn');
  const pauseRetryBtn = root.querySelector('#hud-pause-retry-btn');
  const pauseMapBtn = root.querySelector('#hud-pause-map-btn');
  const pauseMenuBtn = root.querySelector('#hud-pause-menu-btn');

  for (const el of [pauseBtn, muteBtn, pauseOverlayEl]) {
    if (!el) continue;
    for (const evt of ['pointerdown', 'pointerup', 'click', 'contextmenu']) {
      el.addEventListener(evt, (event) => {
        event.stopPropagation();
        if (evt === 'contextmenu') event.preventDefault();
      });
    }
  }

  function setMutedState(isMuted) {
    muteBtn.textContent = isMuted ? '🔇' : '🔊';
    pauseMuteBtn.textContent = isMuted ? 'Sound: OFF' : 'Sound: ON';
  }

  if (onTogglePause) {
    pauseBtn.addEventListener('click', onTogglePause);
    resumeBtn.addEventListener('click', onTogglePause);
  }
  if (onToggleMute) {
    muteBtn.addEventListener('click', onToggleMute);
    pauseMuteBtn.addEventListener('click', onToggleMute);
  }
  if (onRestart) {
    pauseRetryBtn.addEventListener('click', onRestart);
  }
  if (onReturnToLevels) {
    pauseMapBtn.addEventListener('click', onReturnToLevels);
  }
  if (onReturnToMainMenu) {
    pauseMenuBtn.addEventListener('click', onReturnToMainMenu);
  }

  const gameOverEl = root.querySelector('#hud-gameover');
  const gameOverSubtitle = root.querySelector('#hud-gameover-subtitle');
  const victoryEl = root.querySelector('#hud-victory');
  const victoryTitle = root.querySelector('#hud-victory-title');
  const victorySubtitle = root.querySelector('#hud-victory-subtitle');
  const restartBtn = root.querySelector('#hud-restart-btn');
  const gameOverUpgBtn = root.querySelector('#hud-gameover-upg-btn');
  const gameOverMapBtn = root.querySelector('#hud-gameover-map-btn');
  const nextLevelBtn = root.querySelector('#hud-next-level-btn');
  const victoryUpgBtn = root.querySelector('#hud-victory-upg-btn');
  const victoryRestartBtn = root.querySelector('#hud-victory-restart-btn');
  const victoryMapBtn = root.querySelector('#hud-victory-map-btn');
  const rocketBtn = root.querySelector('#hud-rocket-btn');
  const rocketSub = root.querySelector('#hud-rocket-sub');
  const rocketProgress = root.querySelector('#hud-rocket-progress');
  const airStrikeBtn = root.querySelector('#hud-airstrike-btn');
  const airStrikeSub = root.querySelector('#hud-airstrike-sub');
  const airStrikeProgress = root.querySelector('#hud-airstrike-progress');

  if (onRocketClick) {
    rocketBtn.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    rocketBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      event.preventDefault();
      onRocketClick();
    });
  }

  if (onAirStrikeClick) {
    airStrikeBtn.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    airStrikeBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      event.preventDefault();
      onAirStrikeClick();
    });
  }

  if (onRestart) {
    restartBtn.addEventListener('click', onRestart);
    victoryRestartBtn.addEventListener('click', onRestart);
  }
  if (onNextLevel) {
    nextLevelBtn.addEventListener('click', onNextLevel);
  }
  if (onOpenUpgrades) {
    gameOverUpgBtn.addEventListener('click', onOpenUpgrades);
    victoryUpgBtn.addEventListener('click', onOpenUpgrades);
  }
  if (onReturnToLevels) {
    gameOverMapBtn.addEventListener('click', onReturnToLevels);
    victoryMapBtn.addEventListener('click', onReturnToLevels);
  }

  if (onStartEarly) {
    startEarlyBtn.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    startEarlyBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      event.preventDefault();
      onStartEarly();
    });
  }

  const MAX_POPUPS = 24;
  const popupPool = [];
  for (let i = 0; i < MAX_POPUPS; i++) {
    const el = document.createElement('div');
    el.className = 'money-popup';
    el.style.opacity = '0';
    el.hidden = true;
    popupLayer.appendChild(el);
    popupPool.push({
      el,
      active: false,
      worldPos: new THREE.Vector3(),
      age: 0,
      duration: 1,
      riseDistance: 1,
    });
  }
  let popupCursor = 0;
  const tempWorld = new THREE.Vector3();

  const LARGE_POPUP_KINDS = new Set([
    'boat',
    'landing_craft',
    'jeep',
    'tank',
    'helicopter',
    'patrol_warship',
    'dogfighter',
    'fighter_jet',
    'armed_warship',
    'siege_tank',
    'gunship',
    'battleship',
  ]);

  function claimPopupSlot() {
    for (let i = 0; i < MAX_POPUPS; i++) {
      const idx = (popupCursor + i) % MAX_POPUPS;
      if (!popupPool[idx].active) {
        popupCursor = (idx + 1) % MAX_POPUPS;
        return popupPool[idx];
      }
    }
    const slot = popupPool[popupCursor];
    popupCursor = (popupCursor + 1) % MAX_POPUPS;
    return slot;
  }

  function spawnMoneyPopup(worldPosition, amount, kind = 'soldier') {
    const pCfg = ECONOMY_CONFIG.popup;
    const isLarge = LARGE_POPUP_KINDS.has(kind);
    const slot = claimPopupSlot();
    slot.active = true;
    slot.age = 0;
    slot.duration = pCfg.duration;
    slot.riseDistance = pCfg.riseDistance;
    slot.worldPos.copy(worldPosition);
    slot.worldPos.y += isLarge ? pCfg.boatOffsetY : pCfg.soldierOffsetY;
    slot.el.className = isLarge ? 'money-popup is-boat' : 'money-popup';
    slot.el.textContent = `+${ECONOMY_CONFIG.currencySymbol}${amount}`;
    slot.el.style.opacity = '1';
    slot.el.hidden = false;
  }

  function updatePopups(dt, camera) {
    const width = window.innerWidth;
    const height = window.innerHeight;

    for (let i = 0; i < MAX_POPUPS; i++) {
      const popup = popupPool[i];
      if (!popup.active) continue;
      popup.age += dt;
      if (popup.age >= popup.duration) {
        popup.active = false;
        popup.el.hidden = true;
        popup.el.style.opacity = '0';
        continue;
      }

      const t = popup.age / popup.duration;
      const easeOut = 1 - (1 - t) * (1 - t);
      tempWorld.copy(popup.worldPos);
      tempWorld.y += easeOut * popup.riseDistance;
      tempWorld.project(camera);

      if (tempWorld.z > 1) {
        popup.el.style.opacity = '0';
        continue;
      }

      const x = (tempWorld.x * 0.5 + 0.5) * width;
      const y = (-tempWorld.y * 0.5 + 0.5) * height;
      const opacity = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      const scale = t < 0.16 ? 0.78 + (t / 0.16) * 0.34 : 1.12 - t * 0.16;

      popup.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
      popup.el.style.opacity = opacity.toFixed(2);
    }
  }

  function clearPopups() {
    for (let i = 0; i < MAX_POPUPS; i++) {
      popupPool[i].active = false;
      popupPool[i].el.hidden = true;
      popupPool[i].el.style.opacity = '0';
    }
  }

  function setQualitySelection(id) {
    for (const b of qualityBtns) {
      b.classList.toggle('is-active', b.dataset.quality === id);
    }
  }

  function update(state, baseState, economyState, waveState, warningState, bossState, airStrikeState, levelMeta, rocketState) {
    const isGameOver = Boolean(baseState && baseState.gameOver);
    const isVictory = Boolean(waveState && waveState.victory);
    const isBreak = Boolean(waveState && waveState.phase === 'break' && !isGameOver && !isVictory);

    gameOverEl.hidden = !isGameOver;
    victoryEl.hidden = !isVictory;
    // Shop overlay handles the wave break UI
    breakCard.hidden = true;
    crosshair.style.display = isGameOver || isVictory || isBreak ? 'none' : 'block';

    if (isGameOver && waveState && waveState.campaign) {
      gameOverSubtitle.textContent = `Campaign ${waveState.campaign} · Level ${waveState.level} — retry keeps your saved gear.`;
    }
    if (isVictory && waveState) {
      if (waveState.campaign) {
        victoryTitle.textContent = `LEVEL ${waveState.level} CLEAR`;
        const hasNext = Boolean(levelMeta && levelMeta.hasNextPlayable);
        nextLevelBtn.hidden = !hasNext;
        nextLevelBtn.textContent = (levelMeta && levelMeta.nextLabel) || 'Next Level';
        if (waveState.level === 10 && hasNext) {
          const nextCampNote = waveState.campaign < 25 ? ` & Campaign ${waveState.campaign + 1}` : '';
          victorySubtitle.textContent =
            `Level 11 (Special Boss)${nextCampNote} unlocked! Bonus +${ECONOMY_CONFIG.currencySymbol}${waveState.lastBonus}.`;
        } else if (waveState.level === 11 && hasNext) {
          victorySubtitle.textContent =
            `Campaign ${waveState.campaign + 1} · Level 1 is ready! Bonus +${ECONOMY_CONFIG.currencySymbol}${waveState.lastBonus}.`;
        } else if (hasNext) {
          victorySubtitle.textContent =
            `Level ${waveState.level + 1} is now unlocked! Bonus +${ECONOMY_CONFIG.currencySymbol}${waveState.lastBonus}.`;
        } else {
          victorySubtitle.textContent =
            `All 25 campaigns conquered! Final Victory Bonus +${ECONOMY_CONFIG.currencySymbol}${waveState.lastBonus}.`;
        }
      } else {
        victoryTitle.textContent = 'TEST WAVE CLEAR';
        nextLevelBtn.hidden = true;
        victorySubtitle.textContent = 'Showcase wave cleared! Real campaign save was not modified.';
      }
    }

    if (economyState) {
      moneyValue.textContent = `${ECONOMY_CONFIG.currencySymbol}${economyState.money}`;
      moneyPanel.classList.toggle('is-pulsing', economyState.pulsing);
    }

    if (waveState) {
      waveTitle.textContent = waveState.campaign
        ? `C${waveState.campaign} · L${waveState.level} · W${waveState.wave}/${waveState.maxWave}`
        : `WAVE ${waveState.wave}/${waveState.maxWave}`;
      if (waveState.phase === 'break') {
        const secs = Math.ceil(waveState.breakTimeLeft);
        waveSub.textContent = `Break ${secs}s`;
        breakTitle.textContent = `WAVE ${waveState.wave} CLEAR`;
        breakBonus.textContent = `Bonus +${ECONOMY_CONFIG.currencySymbol}${waveState.lastBonus}`;
        breakTimer.textContent = `Next wave in ${secs}s`;
      } else if (waveState.phase === 'victory') {
        waveSub.textContent = 'Cleared!';
      } else {
        waveSub.textContent = `${waveState.enemiesRemaining} left`;
      }

      const bossActive = Boolean(bossState && bossState.active);
      if (waveState.bannerActive && !isGameOver && !isVictory && !bossActive) {
        waveBanner.hidden = false;
        waveBanner.textContent = waveState.bannerText;
      } else {
        waveBanner.hidden = true;
      }
    }

    if (warningState && warningState.timer > 0 && !isGameOver && !isVictory) {
      warningBanner.hidden = false;
      warningBanner.textContent = warningState.text;
    } else {
      warningBanner.hidden = true;
    }

    if (bossState && bossState.active && !isGameOver && !isVictory && !isBreak) {
      bossPanel.hidden = false;
      const hp = Math.max(0, Math.ceil(bossState.hp));
      const maxHp = Math.max(1, bossState.maxHp);
      const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
      bossName.textContent = bossState.name.toUpperCase();
      bossHp.textContent = `${hp}/${maxHp}`;
      bossFill.style.width = `${pct}%`;

      if (bossState.turretsTotal > 0) {
        const pips = Array.from({ length: bossState.turretsTotal }, (_, i) =>
          `<span class="boss-turret-pip${i < bossState.turretsAlive ? ' is-alive' : ''}"></span>`,
        ).join('');
        bossTurrets.innerHTML = `TURRETS ${pips}`;
      } else {
        bossTurrets.textContent = '';
      }
    } else {
      bossPanel.hidden = true;
    }

    if (baseState) {
      const hp = Math.max(0, Math.ceil(baseState.health));
      const maxHp = Math.max(1, baseState.maxHealth);
      const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
      baseFill.style.width = `${pct}%`;
      baseFill.classList.toggle('is-warn', pct > 25 && pct <= 55);
      baseFill.classList.toggle('is-crit', pct <= 25);
      baseValue.textContent = `${hp}/${maxHp}`;
      basePanel.classList.toggle('is-damaged', baseState.damageFlash > 0);
    }

    crosshair.style.transform = `translate3d(${state.crosshairX}px, ${state.crosshairY}px, 0)`;
    crosshair.style.setProperty('--gap', `${state.spreadPx.toFixed(1)}px`);
    crosshair.classList.toggle('is-clamped', state.clamped);
    crosshair.classList.toggle('is-on-target', state.targetOnEnemy);
    crosshair.classList.remove('is-overheated');
    crosshair.classList.toggle('is-reloading', state.reloading);

    if (state.reloading) {
      chStatus.textContent = `RELOAD ${Math.round(state.reloadProgress * 100)}%`;
    } else {
      chStatus.textContent = '';
    }

    weaponName.textContent = state.weaponName.toUpperCase();

    const ammoPct = state.reloading
      ? Math.round(state.reloadProgress * 100)
      : Math.round((state.ammo / state.maxAmmo) * 100);
    ammoFill.style.width = `${ammoPct}%`;
    ammoFill.classList.toggle('is-reloading', state.reloading);
    ammoFill.classList.toggle(
      'is-low',
      !state.reloading && state.ammo <= Math.ceil(state.maxAmmo * 0.25),
    );
    ammoValue.textContent = state.reloading ? 'RLD' : `${state.ammo}/${state.maxAmmo}`;

    reloadIcon.classList.toggle('is-spinning', state.reloading);

    if (rocketState) {
      const showBtn = !isGameOver && !isVictory && !isBreak;
      rocketBtn.hidden = !showBtn;
      if (showBtn) {
        const onCd = rocketState.cooldownTimer > 0;
        rocketBtn.classList.toggle('is-cooldown', onCd);
        rocketBtn.disabled = onCd;
        if (onCd) {
          const secs = Math.ceil(rocketState.cooldownTimer);
          const pct = Math.min(100, (rocketState.cooldownTimer / rocketState.cooldownDuration) * 100);
          rocketSub.textContent = `Cooldown ${secs}s`;
          rocketProgress.style.width = `${pct.toFixed(1)}%`;
        } else {
          rocketSub.textContent = `Ready · ×${rocketState.salvoCount}`;
          rocketProgress.style.width = '0%';
        }
      }
    }

    if (airStrikeState) {
      const showBtn = !isGameOver && !isVictory && !isBreak;
      airStrikeBtn.hidden = !showBtn;
      if (showBtn) {
        const onCd = airStrikeState.cooldownTimer > 0;
        airStrikeBtn.classList.toggle('is-targeting', airStrikeState.targeting);
        airStrikeBtn.classList.toggle('is-cooldown', onCd);
        airStrikeBtn.disabled = onCd || (!airStrikeState.targeting && !airStrikeState.canAfford);

        if (airStrikeState.targeting) {
          airStrikeSub.textContent = 'LMB call · RMB cancel';
          airStrikeProgress.style.width = '100%';
        } else if (onCd) {
          const secs = Math.ceil(airStrikeState.cooldownTimer);
          const pct = Math.min(100, (airStrikeState.cooldownTimer / airStrikeState.cooldownDuration) * 100);
          airStrikeSub.textContent = `Cooldown ${secs}s`;
          airStrikeProgress.style.width = `${pct.toFixed(1)}%`;
        } else {
          airStrikeSub.textContent = `${ECONOMY_CONFIG.currencySymbol}${airStrikeState.price}`;
          airStrikeProgress.style.width = '0%';
        }
      }
    }

    if (isBreak) {
      weaponBadge.textContent = 'BREAK';
      weaponBadge.className = 'weapon-badge is-reload';
      weaponHintText.textContent = 'Firing paused';
    } else if (state.reloading) {
      weaponBadge.textContent = 'RELOADING';
      weaponBadge.className = 'weapon-badge is-reload';
      weaponHintText.textContent = `${Math.round(state.reloadProgress * 100)}%`;
    } else {
      weaponBadge.textContent = state.autoFire ? 'AUTO' : '';
      weaponBadge.className = 'weapon-badge';
      weaponHintText.textContent = state.autoFire
        ? 'Aim enemy · R reload'
        : 'LMB fire · R reload';
    }
  }

  function setPausedVisible(paused) {
    pauseOverlayEl.hidden = !paused;
  }

  function isPerfVisible() {
    return perfVisible;
  }

  function updatePerf({ fps, calls, triangles }) {
    if (!perfVisible) return;
    perfOverlayEl.textContent = `FPS ${fps} · CALLS ${calls} · TRIS ${triangles}`;
  }

  return {
    update,
    setQualitySelection,
    setAutoFireState,
    setMutedState,
    setPausedVisible,
    spawnMoneyPopup,
    updatePopups,
    clearPopups,
    triggerHitMarker,
    isPerfVisible,
    updatePerf,
  };
}
