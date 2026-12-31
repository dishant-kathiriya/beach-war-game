import assert from 'node:assert/strict';
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
const SKIP_BROWSER = args.has('--skip-browser');
const SKIP_DOCS = args.has('--skip-docs');
const SAVE_SCREENSHOTS = args.has('--screenshots');

const EDGE_CANDIDATES = [
  process.env.SBS_EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function killTree(proc) {
  if (!proc || !proc.pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /PID ${proc.pid} /T /F`, { stdio: 'ignore' });
    } else {
      proc.kill('SIGKILL');
    }
  } catch {
    // Already exited
  }
}

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // Retry
    }
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

/**
 * Lightweight PNG pixel variance check for 8-bit RGB/RGBA non-interlaced PNGs
 * produced by Chromium CDP Page.captureScreenshot.
 */
function inspectPngBuffer(buf) {
  assert.ok(buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'Valid PNG signature');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];

  while (offset + 8 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }

  assert.ok(width > 0 && height > 0, `Non-zero PNG dimensions (${width}x${height})`);
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (bitDepth !== 8 || bpp === 0) {
    return { width, height, byteLength: buf.length, sampled: false };
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = 1 + width * bpp;
  const prevRow = new Uint8Array(width * bpp);
  const currRow = new Uint8Array(width * bpp);

  let sampleCount = 0;
  let nonBlackCount = 0;
  let minLum = 255;
  let maxLum = 0;

  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    const filter = raw[rowStart];
    for (let x = 0; x < width * bpp; x++) {
      const val = raw[rowStart + 1 + x];
      const a = x >= bpp ? currRow[x - bpp] : 0;
      const b = prevRow[x];
      const c = x >= bpp ? prevRow[x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        recon = (val + pr) & 0xff;
      }
      currRow[x] = recon;
    }

    if (y % 8 === 0) {
      for (let px = 0; px < width; px += 8) {
        const idx = px * bpp;
        const r = currRow[idx];
        const g = currRow[idx + 1];
        const b = currRow[idx + 2];
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        sampleCount += 1;
        if (lum > 8) nonBlackCount += 1;
        if (lum < minLum) minLum = lum;
        if (lum > maxLum) maxLum = lum;
      }
    }
    prevRow.set(currRow);
  }

  return {
    width,
    height,
    byteLength: buf.length,
    sampled: true,
    sampleCount,
    nonBlackRatio: sampleCount > 0 ? nonBlackCount / sampleCount : 0,
    lumaSpread: maxLum - minLum,
  };
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }

  async connect() {
    await this.ready;
  }

  clearEvents() {
    this.events.length = 0;
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Browser eval exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }

  async capturePng(outPath = null) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const buf = Buffer.from(data, 'base64');
    if (outPath) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, buf);
    }
    return { buf, metrics: inspectPngBuffer(buf) };
  }

  collectIssues() {
    const consoleErrors = [];
    const exceptions = [];
    const failedResponses = [];
    const loadingFailures = [];

    for (const evt of this.events) {
      if (evt.method === 'Runtime.consoleAPICalled') {
        if (evt.params?.type === 'error') {
          const text = (evt.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
          consoleErrors.push(text);
        }
      } else if (evt.method === 'Runtime.exceptionThrown') {
        exceptions.push(evt.params?.exceptionDetails);
      } else if (evt.method === 'Network.responseReceived') {
        if (evt.params?.response?.status >= 400) {
          failedResponses.push({
            url: evt.params.response.url,
            status: evt.params.response.status,
          });
        }
      } else if (evt.method === 'Network.loadingFailed') {
        loadingFailures.push(evt.params);
      }
    }

    return { consoleErrors, exceptions, failedResponses, loadingFailures };
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // Ignore
    }
  }
}

async function runStaticAndModuleContracts() {
  console.log('\n[1/2] Running static & module contract checks...');

  // 1a. Extension media build checks
  const mediaDir = path.join(ROOT_DIR, 'vscode-extension', 'media');
  assert.ok(fs.existsSync(path.join(mediaDir, 'index.html')), 'vscode-extension/media/index.html must exist (run build:extension)');

  const mediaFiles = [];
  function walkMedia(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkMedia(full);
      else if (/\.(html|js|css)$/.test(entry.name)) mediaFiles.push(full);
    }
  }
  walkMedia(mediaDir);

  const indexHtml = fs.readFileSync(path.join(mediaDir, 'index.html'), 'utf8');
  assert.ok(!/(?:src|href)=["']https?:\/\//i.test(indexHtml), 'Zero external CDN URLs in media/index.html');

  for (const file of mediaFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (file.endsWith('.css')) {
      assert.ok(!/url\(\s*["']?https?:\/\//i.test(content), `Zero external CDN URLs in ${path.relative(ROOT_DIR, file)}`);
    }
    assert.ok(!/["'`]\/assets\//.test(content), `Zero unrewritten leading-slash /assets/ in ${path.relative(ROOT_DIR, file)}`);
  }
  console.log('  PASS: Extension media bundle has zero external CDN URLs & zero /assets/ leaks.');

  // 1b. Preservation checks in src/main.js, src/world/sky.js, src/render/models.js
  const mainJs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'main.js'), 'utf8');
  assert.ok(mainJs.includes('THREE.PCFShadowMap'), 'src/main.js preserves THREE.PCFShadowMap');
  assert.ok(!mainJs.includes('PCFSoftShadowMap'), 'src/main.js must not use deprecated PCFSoftShadowMap');
  assert.ok(mainJs.includes('THREE.Timer') || mainJs.includes('Timer'), 'src/main.js preserves THREE.Timer');
  assert.ok(!mainJs.includes('THREE.Clock'), 'src/main.js must not use deprecated THREE.Clock');

  const skyJs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'world', 'sky.js'), 'utf8');
  assert.match(skyJs, /for\s*\(\s*int\s+i\s*=\s*0\s*;\s*i\s*<\s*24\s*;/, 'sky.js ray-march loop supports 24 cloud steps for Ultra');

  const modelsJs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'render', 'models.js'), 'utf8');
  assert.ok(
    /activeQualityId\s*===\s*['"]high['"][\s\S]{0,80}activeQualityId\s*===\s*['"]ultra['"]|['"]ultra['"][\s\S]{0,40}['"]high['"]/.test(modelsJs),
    'models.js treats ultra with high+ quality fidelity',
  );
  console.log('  PASS: Three.js API preservation, 24-step clouds, and Ultra model quality checks.');

  // 1c. Quality defaults (Webview vs Browser)
  const qualityMod = await import(pathToFileURL(path.join(ROOT_DIR, 'src', 'data', 'quality.js')).href);
  const prevWin = globalThis.window;
  try {
    globalThis.window = { __SBS_WEBVIEW__: true };
    assert.equal(qualityMod.getDefaultQuality(), 'low', 'Webview default quality must be low');
    globalThis.window = {};
    assert.notEqual(qualityMod.getDefaultQuality(), 'ultra', 'Default quality must never be forced to ultra');
    assert.equal(qualityMod.getDefaultQuality(), 'medium', 'Browser default quality must be medium');
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
  console.log('  PASS: Quality defaults verified (Webview -> low, Browser -> medium).');

  // 1d. Campaign slice unlock (25 x 11)
  const campaignsMod = await import(pathToFileURL(path.join(ROOT_DIR, 'src', 'data', 'campaigns.js')).href);
  assert.equal(campaignsMod.CAMPAIGN_CONFIG.playableSlice.maxCampaign, 25, 'playableSlice.maxCampaign must be 25');
  assert.equal(campaignsMod.CAMPAIGN_CONFIG.playableSlice.maxLevel, 11, 'playableSlice.maxLevel must be 11');
  const allCampaigns = campaignsMod.generateAllCampaigns();
  assert.equal(allCampaigns.length, 25, 'Must generate 25 campaigns');
  for (const c of allCampaigns) {
    assert.equal(c.playable, true, `Campaign ${c.number} must be playable`);
    assert.equal(c.levels.length, 11, `Campaign ${c.number} must have 11 levels`);
    for (const lvl of c.levels) {
      assert.equal(lvl.playable, true, `C${c.number} L${lvl.levelNumber} must be playable`);
    }
  }
  assert.equal(campaignsMod.isPlayableSlice(1, 4), true, 'C1 L4 must be in playable slice');
  assert.equal(campaignsMod.isPlayableSlice(25, 11), true, 'C25 L11 must be in playable slice');
  console.log('  PASS: All 25 campaigns x 11 levels unlocked in playableSlice.');

  // 1e. Save progression unit contract
  const saveMod = await import(pathToFileURL(path.join(ROOT_DIR, 'src', 'systems', 'save.js')).href);
  const memMap = new Map();
  const mockStorage = {
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, String(v)),
    removeItem: (k) => memMap.delete(k),
  };
  const save = saveMod.createSaveSystem({ storage: mockStorage, debounceMs: 0 });
  assert.equal(save.isLevelUnlocked(1, 1), true);
  assert.equal(save.isLevelUnlocked(1, 4), false);
  save.markLevelCleared(1, 1);
  save.markLevelCleared(1, 2);
  save.markLevelCleared(1, 3);
  assert.equal(save.isLevelUnlocked(1, 4), true, 'Clearing C1 L3 must unlock C1 L4');
  for (let l = 4; l <= 10; l++) save.markLevelCleared(1, l);
  assert.equal(save.isLevelUnlocked(1, 11), true, 'Clearing C1 L10 must unlock C1 L11');
  assert.equal(save.isLevelUnlocked(2, 1), true, 'Clearing C1 L10 must unlock C2 L1');

  const reloaded = saveMod.createSaveSystem({ storage: mockStorage, debounceMs: 0 });
  assert.equal(reloaded.isLevelUnlocked(1, 4), true, 'Unlocked C1 L4 persists across reload');
  assert.equal(reloaded.isLevelUnlocked(2, 1), true, 'Unlocked C2 L1 persists across reload');
  console.log('  PASS: Save progression & persistence unit contract.');

  // 1f. Documentation check (optional via --skip-docs)
  if (!SKIP_DOCS) {
    const docPath = path.join(ROOT_DIR, 'docs', 'BEACH_DEFENSE_VISUAL_REBUILD.md');
    assert.ok(fs.existsSync(docPath), 'docs/BEACH_DEFENSE_VISUAL_REBUILD.md must exist');
    const docText = fs.readFileSync(docPath, 'utf8');
    assert.ok(docText.length > 500, 'docs/BEACH_DEFENSE_VISUAL_REBUILD.md must contain detailed rebuild documentation');
    assert.ok(/before/i.test(docText) && /after/i.test(docText), 'Rebuild doc must reference before/after screenshots');
    console.log('  PASS: docs/BEACH_DEFENSE_VISUAL_REBUILD.md verified.');
  } else {
    console.log('  SKIP: docs/BEACH_DEFENSE_VISUAL_REBUILD.md (--skip-docs).');
  }
}

async function runBrowserChecks() {
  console.log('\n[2/2] Running live headless Edge WebGL acceptance checks...');

  const edgePath = EDGE_CANDIDATES.find((p) => fs.existsSync(p));
  assert.ok(edgePath, `Microsoft Edge executable not found in: ${EDGE_CANDIDATES.join(', ')}`);

  const previewPort = await findFreePort();
  const cdpPort = await findFreePort();
  const baseUrl = `http://127.0.0.1:${previewPort}`;
  const edgeProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-verify-edge-'));

  const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  const previewProc = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', String(previewPort), '--strictPort', '--host', '127.0.0.1'],
    { cwd: ROOT_DIR, stdio: ['ignore', 'pipe', 'pipe'] },
  );

  let edgeProc = null;
  let cdp = null;

  try {
    await waitForHttp(baseUrl, 15000);

    edgeProc = spawn(
      edgePath,
      [
        '--headless=new',
        '--disable-gpu-sandbox',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--window-size=1280,720',
        `--remote-debugging-port=${cdpPort}`,
        `--user-data-dir=${edgeProfileDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        'about:blank',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );

    await waitForHttp(`http://127.0.0.1:${cdpPort}/json/list`, 15000);
    const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    assert.ok(pageTarget?.webSocketDebuggerUrl, 'CDP page target must exist');

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 720,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const afterDir = path.join(ROOT_DIR, 'docs', 'screenshots', 'after');

    // Wait helper for SwiftShader software WebGL frame pacing (dt capped at 0.05s/frame)
    async function pollUntil(fn, timeoutMs = 15000, intervalMs = 300) {
      const start = Date.now();
      let lastVal;
      while (Date.now() - start < timeoutMs) {
        lastVal = await fn();
        if (lastVal) return lastVal;
        await sleep(intervalMs);
      }
      return lastVal;
    }

    async function waitForSpawnedCombat(timeoutMs = 25000) {
      return pollUntil(async () => {
        const res = await cdp.eval(`(() => {
          const st = window.__SBS_DEBUG__?.getState?.();
          if (!st) return null;
          const alive = st.enemies?.aliveCount ?? st.waveState?.aliveCount ?? st.activeCount ?? 0;
          const menuHidden = Boolean(document.querySelector('#menu-overlay')?.hidden);
          return { st, alive, menuHidden };
        })()`);
        if (res && res.menuHidden && !res.st.inMenu && res.st.enemiesRemaining > 0 && res.alive >= 1) {
          return res.st;
        }
        return null;
      }, timeoutMs, 400);
    }

    // -----------------------------------------------------------------
    // Scenario 1: Webview Simulation -> Defaults to LOW quality
    // -----------------------------------------------------------------
    const webviewScript = await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: 'window.__SBS_WEBVIEW__ = true;',
    });
    await cdp.send('Page.navigate', { url: `${baseUrl}/?fps=1` });
    await pollUntil(() => cdp.eval(`Boolean(window.__SBS_DEBUG__)`), 20000);
    await cdp.eval(`localStorage.clear()`);
    await cdp.send('Page.reload', { ignoreCache: true });
    await pollUntil(() => cdp.eval(`Boolean(window.__SBS_DEBUG__)`), 20000);

    await pollUntil(
      () => cdp.eval(`Boolean(document.querySelector('#menu-play-btn') && !document.querySelector('#menu-main')?.hidden)`),
      10000,
    );
    await cdp.eval(`document.querySelector('#menu-play-btn')?.click()`);
    await pollUntil(
      () => cdp.eval(`Boolean(document.querySelector('.level-card[data-level="1"]') && !document.querySelector('#menu-levels')?.hidden)`),
      5000,
    );
    await cdp.eval(`document.querySelector('.level-card[data-level="1"]')?.click()`);
    const lowSpawnState = (await waitForSpawnedCombat(25000)) || (await cdp.eval(`window.__SBS_DEBUG__?.getState?.()`));
    assert.ok(lowSpawnState && !lowSpawnState.inMenu, `Webview Level 1 must enter active gameplay, got ${JSON.stringify(lowSpawnState)}`);
    assert.ok(lowSpawnState.enemiesRemaining > 0, `Webview Level 1 must have enemiesRemaining > 0, got ${lowSpawnState.enemiesRemaining}`);
    const lowAlive = lowSpawnState.enemies?.aliveCount ?? lowSpawnState.waveState?.aliveCount ?? lowSpawnState.activeCount ?? 0;
    assert.ok(lowAlive >= 1, `Webview Level 1 must have at least 1 spawned enemy before capture, got ${lowAlive}`);
    await sleep(300);

    const webviewQuality = await cdp.eval(`document.querySelector('.quality-btn.is-active')?.dataset?.quality`);
    assert.equal(webviewQuality, 'low', 'Webview mode must default to LOW quality');
    if (SAVE_SCREENSHOTS) {
      await cdp.capturePng(path.join(afterDir, 'after_quality_low.png'));
    }
    await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: webviewScript.identifier });
    const webviewIssues = cdp.collectIssues();
    assert.equal(webviewIssues.consoleErrors.length, 0, `Webview console errors: ${JSON.stringify(webviewIssues.consoleErrors)}`);
    assert.equal(webviewIssues.exceptions.length, 0, `Webview exceptions: ${JSON.stringify(webviewIssues.exceptions)}`);
    assert.equal(webviewIssues.failedResponses.length, 0, `Webview HTTP failures: ${JSON.stringify(webviewIssues.failedResponses)}`);
    console.log('  PASS: Scenario 1 (Webview __SBS_WEBVIEW__ defaults to LOW, zero errors).');

    // -----------------------------------------------------------------
    // Scenario 2: Deterministic ?testWave=1&fps=1 + Save Isolation + Combat + Quality Switching
    // -----------------------------------------------------------------
    cdp.clearEvents();
    const seededSave = {
      version: 1,
      money: 5000,
      unlocked: { maxCampaign: 1, levelsByCampaign: { 1: 3 } },
      cleared: { 1: [1, 2] },
      loadout: {
        ownedWeapons: ['light_mg', 'heavy_mg', 'minigun', 'twin_mg', 'autocannon'],
        equippedWeaponId: 'light_mg',
        ownedSkins: ['standard'],
        equippedSkinId: 'standard',
        upgradesByWeapon: {},
      },
      qualityId: 'medium',
      muted: false,
    };
    await cdp.eval(`localStorage.setItem('sea_beach_security_save_v1', ${JSON.stringify(JSON.stringify(seededSave))})`);
    await cdp.send('Page.navigate', { url: `${baseUrl}/?testWave=1&fps=1` });
    await pollUntil(() => cdp.eval(`Boolean(window.__SBS_DEBUG__ && !window.__SBS_DEBUG__.getState().inMenu)`), 25000);
    // Allow at least 2 animation frames so enableGuardTimer clears and HUD updates
    await sleep(1200);

    const inCombat = await cdp.eval(`Boolean(document.querySelector('#menu-overlay')?.hidden)`);
    assert.equal(inCombat, true, '?testWave=1 must enter active showcase combat directly');

    const testWaveHud = await cdp.eval(`(() => ({
      waveTitle: document.querySelector('#hud-wave-title')?.textContent,
      waveSub: document.querySelector('#hud-wave-sub')?.textContent,
      perfText: document.querySelector('#hud-perf-overlay')?.textContent,
      ammoText: document.querySelector('#hud-ammo-value')?.textContent,
      weaponName: document.querySelector('#hud-weapon-name')?.textContent,
      activeQuality: document.querySelector('.quality-btn.is-active')?.dataset?.quality,
    }))()`);
    assert.ok(testWaveHud.waveSub && !testWaveHud.waveSub.startsWith('0 '), `testWave must have active enemies (${testWaveHud.waveSub})`);

    const testWaveDebug = await cdp.eval(`(() => {
      const dbg = window.__SBS_DEBUG__ || window.__SBS_TEST_STATE__;
      if (!dbg) return null;
      return typeof dbg.getState === 'function' ? dbg.getState() : dbg;
    })()`);
    if (testWaveDebug && Array.isArray(testWaveDebug.activeEnemyTypes)) {
      const types = new Set(testWaveDebug.activeEnemyTypes);
      assert.ok(
        types.has('rifle_soldier') || types.has('heavy_gunner'),
        `testWave debug must include infantry, got ${[...types].join(',')}`,
      );
      assert.ok(
        types.has('tank') || types.has('siege_tank'),
        `testWave debug must include tank, got ${[...types].join(',')}`,
      );
      assert.ok(
        types.has('fighter_jet') || types.has('dogfighter') || types.has('helicopter') || types.has('gunship'),
        `testWave debug must include aircraft, got ${[...types].join(',')}`,
      );
      if (typeof testWaveDebug.enemiesRemaining === 'number' && typeof testWaveDebug.activeCount === 'number') {
        assert.ok(
          testWaveDebug.enemiesRemaining >= testWaveDebug.activeCount,
          `enemiesRemaining (${testWaveDebug.enemiesRemaining}) must match active/queued units (${testWaveDebug.activeCount})`,
        );
      }
    }

    const testWaveShot = await cdp.capturePng(SAVE_SCREENSHOTS ? path.join(afterDir, 'after_gameplay_testwave.png') : null);
    assert.ok(testWaveShot.metrics.nonBlackRatio > 0.7, `testWave frame must be non-blank (ratio=${testWaveShot.metrics.nonBlackRatio.toFixed(2)})`);
    assert.ok(testWaveShot.metrics.lumaSpread > 40, `testWave frame must have rich contrast (spread=${testWaveShot.metrics.lumaSpread.toFixed(1)})`);

    // Exercise LMB firing (hold until at least 1 render frame consumes ammo)
    const ammoBefore = await cdp.eval(`document.querySelector('#hud-ammo-value')?.textContent`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640, y: 360 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', clickCount: 1, pointerType: 'mouse' });
    const ammoAfterFire = await pollUntil(async () => {
      const val = await cdp.eval(`document.querySelector('#hud-ammo-value')?.textContent`);
      return val && val !== ammoBefore ? val : null;
    }, 8000, 250) || await cdp.eval(`document.querySelector('#hud-ammo-value')?.textContent`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 360, button: 'left', clickCount: 1, pointerType: 'mouse' });
    assert.notEqual(ammoAfterFire, ammoBefore, `Firing LMB must consume ammo (before=${ammoBefore}, after=${ammoAfterFire})`);

    // Exercise Reload (R) — wait until reload completes (1.8s game-time under SwiftShader frame cap)
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'r', code: 'KeyR', windowsVirtualKeyCode: 82 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'r', code: 'KeyR', windowsVirtualKeyCode: 82 });
    const ammoAfterReload = await pollUntil(async () => {
      const val = await cdp.eval(`document.querySelector('#hud-ammo-value')?.textContent`);
      return val === ammoBefore ? val : null;
    }, 25000, 400) || await cdp.eval(`document.querySelector('#hud-ammo-value')?.textContent`);
    assert.equal(ammoAfterReload, ammoBefore, `Reload (R) must restore full ammo (${ammoBefore}), got ${ammoAfterReload}`);

    // Exercise Weapon Switching (1-5)
    const expectedWeapons = [
      ['1', 49, 'LIGHT MG'],
      ['2', 50, 'HEAVY MG'],
      ['3', 51, 'MINIGUN'],
      ['4', 52, 'TWIN MG'],
      ['5', 53, 'AUTOCANNON'],
    ];
    for (const [key, vk, expectedName] of expectedWeapons) {
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: `Digit${key}`, windowsVirtualKeyCode: vk });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: `Digit${key}`, windowsVirtualKeyCode: vk });
      const actualName = await pollUntil(async () => {
        const txt = (await cdp.eval(`document.querySelector('#hud-weapon-name')?.textContent`) || '').trim().toUpperCase();
        return txt === expectedName ? txt : null;
      }, 4000, 200) || (await cdp.eval(`document.querySelector('#hud-weapon-name')?.textContent`) || '').trim().toUpperCase();
      assert.equal(actualName, expectedName, `Key ${key} must switch to ${expectedName}, got ${actualName}`);
    }

    // Exercise all 4 quality profiles in active gameplay and verify FPS / CALLS / TRIS bounds
    const qualityBudgets = {
      low: 500,
      medium: 1200,
      high: 1200,
      ultra: 1200,
    };
    const qualityPerf = {};
    for (const qId of ['low', 'medium', 'high', 'ultra']) {
      await cdp.eval(`document.querySelector('.quality-btn[data-quality="${qId}"]')?.click()`);
      await sleep(2200);
      const activeQ = await cdp.eval(`document.querySelector('.quality-btn.is-active')?.dataset?.quality`);
      assert.equal(activeQ, qId, `Quality switch to ${qId} failed`);
      const perfText = await pollUntil(async () => {
        const txt = await cdp.eval(`document.querySelector('#hud-perf-overlay')?.textContent`);
        return /FPS\s+\d+\s*·\s*CALLS\s+\d+\s*·\s*TRIS\s+\d+/.test(txt || '') ? txt : null;
      }, 8000, 300) || await cdp.eval(`document.querySelector('#hud-perf-overlay')?.textContent`);
      qualityPerf[qId] = perfText;

      const perfMatch = /FPS\s+(\d+)\s*·\s*CALLS\s+(\d+)\s*·\s*TRIS\s+(\d+)/.exec(perfText || '');
      assert.ok(perfMatch, `Expected numeric FPS/CALLS/TRIS for ${qId}, got "${perfText}"`);
      const fps = Number(perfMatch[1]);
      const calls = Number(perfMatch[2]);
      const tris = Number(perfMatch[3]);
      assert.ok(Number.isFinite(fps) && fps >= 0, `${qId.toUpperCase()} FPS must be >= 0, got ${fps}`);
      assert.ok(
        Number.isFinite(calls) && calls > 0 && calls <= qualityBudgets[qId],
        `${qId.toUpperCase()} CALLS (${calls}) exceeded budget (${qualityBudgets[qId]})`,
      );
      assert.ok(Number.isFinite(tris) && tris > 0, `${qId.toUpperCase()} TRIS must be > 0, got ${tris}`);

      if (SAVE_SCREENSHOTS && qId === 'ultra') {
        await cdp.capturePng(path.join(afterDir, 'after_quality_ultra.png'));
      }
    }
    console.log('  INFO: Test-wave quality metrics:', JSON.stringify(qualityPerf));

    // Verify ?testWave=1 did NOT overwrite real user save progress
    const savedAfterTestWave = await cdp.eval(`JSON.parse(localStorage.getItem('sea_beach_security_save_v1') || '{}')`);
    assert.deepEqual(savedAfterTestWave.cleared, { 1: [1, 2] }, '?testWave=1 must NOT overwrite user cleared levels in localStorage');
    assert.equal(savedAfterTestWave.unlocked?.levelsByCampaign?.['1'], 3, '?testWave=1 must NOT overwrite user unlock progress');

    const testWaveIssues = cdp.collectIssues();
    assert.equal(testWaveIssues.consoleErrors.length, 0, `testWave console errors: ${JSON.stringify(testWaveIssues.consoleErrors)}`);
    assert.equal(testWaveIssues.exceptions.length, 0, `testWave exceptions: ${JSON.stringify(testWaveIssues.exceptions)}`);
    assert.equal(testWaveIssues.failedResponses.length, 0, `testWave HTTP failures: ${JSON.stringify(testWaveIssues.failedResponses)}`);
    console.log('  PASS: Scenario 2 (?testWave=1, LMB fire, R reload, keys 1-5, LOW/MED/HIGH/ULTRA switch, save isolation).');

    // -----------------------------------------------------------------
    // Scenario 3: Campaign 1 Post-Level-3 Unlock + Normal C1L1 Pacing & Enemy Spawn + C2 Desert Theme
    // -----------------------------------------------------------------
    cdp.clearEvents();
    const postL3Save = {
      version: 1,
      money: 1200,
      unlocked: { maxCampaign: 1, levelsByCampaign: { 1: 4 } },
      cleared: { 1: [1, 2, 3] },
      loadout: {
        ownedWeapons: ['light_mg'],
        equippedWeaponId: 'light_mg',
        ownedSkins: ['standard'],
        equippedSkinId: 'standard',
        upgradesByWeapon: {},
      },
      qualityId: 'medium',
      muted: false,
    };
    await cdp.eval(`localStorage.setItem('sea_beach_security_save_v1', ${JSON.stringify(JSON.stringify(postL3Save))})`);
    await cdp.send('Page.navigate', { url: `${baseUrl}/?fps=1` });
    await pollUntil(() => cdp.eval(`Boolean(window.__SBS_DEBUG__)`), 20000);

    await pollUntil(
      () => cdp.eval(`Boolean(document.querySelector('#menu-play-btn') && !document.querySelector('#menu-main')?.hidden)`),
      10000,
    );
    await cdp.eval(`document.querySelector('#menu-play-btn')?.click()`);
    await pollUntil(() => cdp.eval(`Boolean(document.querySelector('#level-grid .level-card[data-level="4"]'))`), 5000);
    const levelCards = await cdp.eval(`Array.from(document.querySelectorAll('#level-grid .level-card')).map((c) => ({
      level: c.dataset.level,
      disabled: c.disabled,
      status: c.querySelector('.level-card-status')?.textContent,
    }))`);
    const lvl4 = levelCards.find((c) => c.level === '4');
    const lvl11 = levelCards.find((c) => c.level === '11');
    assert.ok(lvl4 && !lvl4.disabled && lvl4.status === 'PLAY', `C1 L4 must be unlocked & PLAY, got ${JSON.stringify(lvl4)}`);
    assert.ok(lvl11 && lvl11.status !== 'NEXT SLICE', `C1 L11 must not say NEXT SLICE, got ${JSON.stringify(lvl11)}`);

    if (SAVE_SCREENSHOTS) {
      await cdp.capturePng(path.join(afterDir, 'after_campaign_unlocked.png'));
    }

    // Launch C1 L1 and wait for at least 1 enemy to spawn (0.55s game-time) & verify it is visible in-bounds
    await cdp.eval(`document.querySelector('.level-card[data-level="1"]')?.click()`);
    const c1l1SpawnState = (await waitForSpawnedCombat(25000)) || (await cdp.eval(`window.__SBS_DEBUG__?.getState?.()`));
    const c1l1Alive = c1l1SpawnState?.enemies?.aliveCount ?? c1l1SpawnState?.waveState?.aliveCount ?? c1l1SpawnState?.activeCount ?? 0;
    assert.ok(
      c1l1SpawnState && !c1l1SpawnState.inMenu && c1l1Alive >= 1 && c1l1SpawnState.activeCount >= 1,
      `C1 L1 must spawn visible enemies promptly, got ${JSON.stringify(c1l1SpawnState)}`,
    );
    const firstEnemy = c1l1SpawnState.activeEnemies[0];
    assert.ok(
      Math.abs(firstEnemy.position.x) <= 22 && firstEnemy.position.z >= -35 && firstEnemy.position.z <= 0,
      `C1 L1 spawned enemy must be within visible beach/surf bounds, got ${JSON.stringify(firstEnemy.position)}`,
    );

    await sleep(300);
    const c1l1Hud = await cdp.eval(`(() => ({
      waveTitle: document.querySelector('#hud-wave-title')?.textContent,
      waveSub: document.querySelector('#hud-wave-sub')?.textContent,
    }))()`);
    assert.ok(c1l1Hud.waveTitle?.includes('C1') && c1l1Hud.waveTitle?.includes('L1'), `Expected C1 L1 HUD, got ${c1l1Hud.waveTitle}`);
    const c1l1Shot = await cdp.capturePng(SAVE_SCREENSHOTS ? path.join(afterDir, 'after_gameplay_c1l1.png') : null);
    assert.ok(c1l1Shot.metrics.nonBlackRatio > 0.7, 'C1 L1 frame must be non-blank');

    // Verify C1 L10 cleared unlocks C2 L1 & test Desert theme load
    const postL10Save = {
      ...postL3Save,
      unlocked: { maxCampaign: 2, levelsByCampaign: { 1: 11, 2: 1 } },
      cleared: { 1: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    };
    await cdp.eval(`localStorage.setItem('sea_beach_security_save_v1', ${JSON.stringify(JSON.stringify(postL10Save))})`);
    await cdp.send('Page.navigate', { url: `${baseUrl}/?fps=1` });
    await pollUntil(() => cdp.eval(`Boolean(window.__SBS_DEBUG__)`), 20000);
    await pollUntil(
      () => cdp.eval(`Boolean(document.querySelector('#menu-campaigns-btn') && !document.querySelector('#menu-main')?.hidden)`),
      10000,
    );
    await cdp.eval(`document.querySelector('#menu-campaigns-btn')?.click()`);
    await pollUntil(() => cdp.eval(`Boolean(document.querySelector('.campaign-card[data-campaign="2"]'))`), 5000);
    await cdp.eval(`document.querySelector('.campaign-card[data-campaign="2"]')?.click()`);
    await pollUntil(() => cdp.eval(`Boolean(document.querySelector('#level-grid .level-card[data-level="1"]'))`), 5000);
    const c2Lvl1 = await cdp.eval(`(() => {
      const card = document.querySelector('#level-grid .level-card[data-level="1"]');
      return card ? { disabled: card.disabled, status: card.querySelector('.level-card-status')?.textContent } : null;
    })()`);
    assert.ok(c2Lvl1 && !c2Lvl1.disabled && c2Lvl1.status === 'PLAY', `C2 L1 must be playable, got ${JSON.stringify(c2Lvl1)}`);
    await cdp.eval(`document.querySelector('#level-grid .level-card[data-level="1"]')?.click()`);
    const c2SpawnState = (await waitForSpawnedCombat(25000)) || (await cdp.eval(`window.__SBS_DEBUG__?.getState?.()`));
    assert.ok(c2SpawnState && !c2SpawnState.inMenu, `C2 L1 Desert must enter active gameplay, got ${JSON.stringify(c2SpawnState)}`);
    await sleep(300);
    if (SAVE_SCREENSHOTS) {
      await cdp.capturePng(path.join(afterDir, 'after_theme_desert.png'));
    }

    const c2Issues = cdp.collectIssues();
    assert.equal(c2Issues.consoleErrors.length, 0, `Progression/C2 console errors: ${JSON.stringify(c2Issues.consoleErrors)}`);
    assert.equal(c2Issues.exceptions.length, 0, `Progression/C2 exceptions: ${JSON.stringify(c2Issues.exceptions)}`);
    assert.equal(c2Issues.failedResponses.length, 0, `Progression/C2 HTTP failures: ${JSON.stringify(c2Issues.failedResponses)}`);
    console.log('  PASS: Scenario 3 (Post-Level-3 unlock, C1 L1 enemy spawn & gameplay, C2 L1 Desert theme, zero errors).');
  } finally {
    if (cdp) cdp.close();
    killTree(edgeProc);
    killTree(previewProc);
    try {
      fs.rmSync(edgeProfileDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }
}

async function main() {
  console.log('=== Sea Beach Security Overhaul Verification ===');
  await runStaticAndModuleContracts();
  if (!SKIP_BROWSER) {
    await runBrowserChecks();
  } else {
    console.log('\n[2/2] Browser checks skipped (--skip-browser).');
  }
  console.log('\nALL REQUESTED VERIFICATION CHECKS PASSED.');
}

main().catch((err) => {
  console.error('\nVERIFICATION FAILED:', err);
  process.exit(1);
});
