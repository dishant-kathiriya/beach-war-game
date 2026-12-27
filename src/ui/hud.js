export function createHud({ onRestart } = {}) {
  const root = document.createElement('div');
  root.className = 'hud-overlay';

  root.innerHTML = `
    <div class="base-health-panel" id="hud-base-panel">
      <img src="/assets/icons/health.svg" alt="" class="hud-icon" />
      <span class="base-health-label">BASE</span>
      <div class="base-health-track">
        <div class="base-health-fill" id="hud-base-fill"></div>
      </div>
      <span class="base-health-value" id="hud-base-value">100/100</span>
    </div>

    <div class="crosshair" id="hud-crosshair">
      <span class="ch-tick ch-top"></span>
      <span class="ch-tick ch-right"></span>
      <span class="ch-tick ch-bottom"></span>
      <span class="ch-tick ch-left"></span>
      <span class="ch-dot"></span>
      <div class="ch-status" id="hud-ch-status"></div>
    </div>

    <div class="weapon-panel" id="hud-weapon-panel">
      <div class="weapon-header">
        <span class="weapon-name" id="hud-weapon-name">LIGHT MG</span>
        <span class="weapon-badge" id="hud-weapon-badge"></span>
      </div>

      <div class="meter-row">
        <span class="meter-label">HEAT</span>
        <div class="meter-track">
          <div class="meter-fill heat-fill" id="hud-heat-fill"></div>
        </div>
        <span class="meter-value" id="hud-heat-value">0%</span>
      </div>

      <div class="meter-row">
        <span class="meter-label">AMMO</span>
        <div class="meter-track">
          <div class="meter-fill ammo-fill" id="hud-ammo-fill"></div>
        </div>
        <span class="meter-value" id="hud-ammo-value">50/50</span>
      </div>

      <div class="weapon-hint" id="hud-weapon-hint">LMB fire · R reload</div>
    </div>

    <div class="gameover-overlay" id="hud-gameover" hidden>
      <div class="gameover-card">
        <img src="/assets/icons/health.svg" alt="" class="gameover-icon" />
        <h1 class="gameover-title">GAME OVER</h1>
        <p class="gameover-subtitle">The beach bunker has fallen.</p>
        <button type="button" class="restart-btn" id="hud-restart-btn">Restart</button>
      </div>
    </div>
  `;

  document.body.appendChild(root);

  const basePanel = root.querySelector('#hud-base-panel');
  const baseFill = root.querySelector('#hud-base-fill');
  const baseValue = root.querySelector('#hud-base-value');
  const crosshair = root.querySelector('#hud-crosshair');
  const chStatus = root.querySelector('#hud-ch-status');
  const weaponName = root.querySelector('#hud-weapon-name');
  const weaponBadge = root.querySelector('#hud-weapon-badge');
  const heatFill = root.querySelector('#hud-heat-fill');
  const heatValue = root.querySelector('#hud-heat-value');
  const ammoFill = root.querySelector('#hud-ammo-fill');
  const ammoValue = root.querySelector('#hud-ammo-value');
  const weaponHint = root.querySelector('#hud-weapon-hint');
  const gameOverEl = root.querySelector('#hud-gameover');
  const restartBtn = root.querySelector('#hud-restart-btn');

  if (onRestart) {
    restartBtn.addEventListener('click', onRestart);
  }

  function update(state, baseState) {
    const isGameOver = Boolean(baseState && baseState.gameOver);
    gameOverEl.hidden = !isGameOver;
    crosshair.style.display = isGameOver ? 'none' : 'block';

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
    crosshair.classList.toggle('is-on-target', state.targetOnEnemy && !state.overheated);
    crosshair.classList.toggle('is-overheated', state.overheated);
    crosshair.classList.toggle('is-reloading', state.reloading);

    if (state.overheated) {
      chStatus.textContent = 'OVERHEAT';
    } else if (state.reloading) {
      chStatus.textContent = `RELOAD ${Math.round(state.reloadProgress * 100)}%`;
    } else {
      chStatus.textContent = '';
    }

    weaponName.textContent = state.weaponName.toUpperCase();

    const heatPct = Math.round((state.heat / state.maxHeat) * 100);
    heatFill.style.width = `${heatPct}%`;
    heatValue.textContent = `${heatPct}%`;

    const heatRatio = state.heat / state.maxHeat;
    heatFill.classList.toggle('is-warm', heatRatio >= 0.5 && heatRatio < 0.8);
    heatFill.classList.toggle('is-hot', heatRatio >= 0.8 || state.overheated);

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

    if (state.overheated) {
      weaponBadge.textContent = 'OVERHEAT';
      weaponBadge.className = 'weapon-badge is-overheat';
      weaponHint.textContent = 'Cooling down...';
    } else if (state.reloading) {
      weaponBadge.textContent = 'RELOADING';
      weaponBadge.className = 'weapon-badge is-reload';
      weaponHint.textContent = `${Math.round(state.reloadProgress * 100)}%`;
    } else {
      weaponBadge.textContent = '';
      weaponBadge.className = 'weapon-badge';
      weaponHint.textContent = 'LMB fire · R reload';
    }
  }

  return { update };
}
