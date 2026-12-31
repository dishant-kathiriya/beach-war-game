import assert from 'node:assert/strict';
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
const SKIP_BROWSER = args.has('--skip-browser');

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
    // Ignore already exited
  }
}

async function waitForHttp(url, timeoutMs = 20000) {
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

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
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
      }
    });
  }
  async connect() {
    await this.ready;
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
  close() {
    try {
      this.ws.close();
    } catch {
      // Ignore
    }
  }
}

function makeMemStorage(initial = {}) {
  const map = new Map(
    Object.entries(initial).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]),
  );
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

async function runSaveAndProgressionProbes() {
  console.log('\n[1/3] Running progression & legacy save migration probes...');
  const { createSaveSystem, SAVE_KEYS } = await import(
    pathToFileURL(path.join(ROOT_DIR, 'src', 'systems', 'save.js')).href
  );

  // Legacy v1/v2 save with C1 L1-3 cleared and stale levelsByCampaign: { 1: 3 }
  for (const version of [1, 2]) {
    const store = makeMemStorage({
      [SAVE_KEYS.real]: {
        version,
        money: 450,
        unlocked: { maxCampaign: 1, levelsByCampaign: { 1: 3 } },
        cleared: { 1: [1, 2, 3] },
        loadout: { ownedWeapons: ['light_mg'], equippedWeaponId: 'light_mg' },
        qualityId: 'low',
        muted: false,
      },
    });
    const save = createSaveSystem({ storage: store, debounceMs: 0 });
    assert.equal(save.isLevelUnlocked(1, 4), true, `Legacy v${version} save must auto-unlock C1 L4`);
    assert.equal(save.isLevelUnlocked(1, 5), false, `Legacy v${version} save must keep C1 L5 locked`);
  }

  // Clearing C1 L10 unlocks C1 L11 AND C2 L1
  {
    const store = makeMemStorage();
    const save = createSaveSystem({ storage: store, debounceMs: 0 });
    for (let l = 1; l <= 10; l++) save.markLevelCleared(1, l);
    assert.equal(save.isLevelUnlocked(1, 11), true, 'Clearing C1 L10 must unlock C1 L11');
    assert.equal(save.isLevelUnlocked(2, 1), true, 'Clearing C1 L10 must unlock C2 L1');
    assert.equal(save.isLevelUnlocked(2, 2), false, 'C2 L2 must remain locked');
  }

  // Clearing C25 L11 stays bounded
  {
    const store = makeMemStorage({
      [SAVE_KEYS.real]: {
        version: 1,
        unlocked: { maxCampaign: 25, levelsByCampaign: { 25: 11 } },
        cleared: { 25: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
      },
    });
    const save = createSaveSystem({ storage: store, debounceMs: 0 });
    save.markLevelCleared(25, 11);
    const data = save.getData();
    assert.equal(data.unlocked.maxCampaign, 25, 'maxCampaign must stay bounded at 25');
    assert.equal(data.unlocked.levelsByCampaign[25], 11, 'C25 level unlock must stay bounded at 11');
    assert.equal(data.unlocked.levelsByCampaign[26], undefined, 'Campaign 26 must never be unlocked');
    assert.equal(save.isLevelUnlocked(26, 1), false);
    assert.equal(save.isLevelUnlocked(25, 12), false);
  }

  console.log('  PASS: Progression & legacy save migration probes passed.');
}

async function runEnemyAndWaveProbes() {
  console.log('\n[2/3] Running enemy visibility, domain bounds & wave completion probes...');
  const { createBeach } = await import(
    pathToFileURL(path.join(ROOT_DIR, 'src', 'world', 'beach.js')).href
  );
  const { createEnemyManager } = await import(
    pathToFileURL(path.join(ROOT_DIR, 'src', 'entities', 'enemy.js')).href
  );
  const { createWaveSystem } = await import(
    pathToFileURL(path.join(ROOT_DIR, 'src', 'systems', 'waves.js')).href
  );
  const { SCENE_CONFIG } = await import(
    pathToFileURL(path.join(ROOT_DIR, 'src', 'data', 'scene.js')).href
  );

  const scene = new THREE.Scene();
  const beach = createBeach();
  const ocean = {
    getWaterHeight: (_x, z, t) => Math.sin(t * 1.5 + z * 0.1) * 0.15,
  };
  const projectiles = { spawnSplash() {}, spawnWake() {}, spawnEnemyTracer() {} };
  const particles = {
    emitBigExplosion() {},
    emitSmokePuff() {},
    emitDamageSmoke() {},
    emitContrail() {},
    emitGroundDecal() {},
  };
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 900);
  camera.position.set(...SCENE_CONFIG.camera.position);
  camera.lookAt(...SCENE_CONFIG.camera.lookAt);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const enemies = createEnemyManager({
    scene,
    beach,
    ocean,
    projectiles,
    particles,
    onBaseDamage() {},
    onAircraftWarning() {},
    onTroopShot() {
      return null;
    },
    onEnemyKilled() {},
  });
  const waves = createWaveSystem({ enemies, economy: { awardBonus() {} } });

  // Boundary check across key ground, naval, and air units
  for (const typeId of ['fighter_jet', 'paratrooper', 'tank', 'speedboat', 'landing_craft']) {
    enemies.reset();
    const spawned = enemies.spawnEnemy(typeId, { laneX: typeId === 'tank' ? 17.5 : 0 });
    assert.ok(spawned, `Must spawn ${typeId}`);

    for (let i = 0; i < 400; i++) {
      const t = i * 0.05;
      enemies.update(0.05, t, { spawningEnabled: false, camera });
      const active = enemies.getActiveEnemies();
      if (active.length === 0) break;
      const main = active.find((e) => e.id === spawned.id);
      if (!main) continue;
      const p = main.position;

      if (typeId === 'tank') {
        const gy = beach.getGroundHeight(p.x, p.z);
        assert.ok(p.y >= gy - 0.15, `tank clipped below terrain (${p.y.toFixed(2)} < ${gy.toFixed(2)})`);
      } else if (typeId === 'speedboat' || typeId === 'landing_craft') {
        const wy = ocean.getWaterHeight(p.x, p.z, t);
        assert.ok(Math.abs(p.y - wy) <= 1.6, `${typeId} drifted from water height`);
      }

      if (p.z > -65) {
        const ndc = new THREE.Vector3(p.x, p.y + 0.8, p.z).project(camera);
        assert.ok(
          Math.abs(ndc.x) <= 1.05 && Math.abs(ndc.y) <= 1.05 && ndc.z <= 1,
          `${typeId} escaped 16:9 camera frustum at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`,
        );
      }
    }

    for (const e of enemies.getActiveEnemies()) {
      enemies.damageEnemy(e.id, 999999, new THREE.Vector3(e.position.x, e.position.y + 1, e.position.z), {
        damageType: 'rocket',
      });
    }
    assert.equal(enemies.getAliveCount(), 0, `${typeId}: getAliveCount() must be 0 after lethal damage`);
    for (let i = 0; i < 100; i++) {
      enemies.update(0.05, 20 + i * 0.05, { spawningEnabled: false, camera });
    }
    assert.equal(enemies.getAliveCount(), 0, `${typeId}: getAliveCount() must stay 0 after death animation`);
  }

  // Wave completion & initial-spawn visibility check on C1 L1
  enemies.reset();
  waves.startLevel({ campaign: 1, level: 1 });
  // Advance 5 frames at clamped dt=0.05 (0.25s game time, matching low-FPS software WebGL startup):
  for (let i = 0; i < 5; i++) {
    waves.update(0.05);
    enemies.update(0.05, i * 0.05, { spawningEnabled: false, camera });
  }
  const earlyState = waves.getState();
  assert.ok(
    !(earlyState.enemiesRemaining > 0 && earlyState.aliveCount === 0),
    `REGRESSION: C1 L1 reports ${earlyState.enemiesRemaining} enemiesRemaining with ${earlyState.aliveCount} alive at 0.25s (HUD "4 left" with 0 visible enemies)`,
  );

  for (let i = 0; i < 600; i++) {
    waves.update(0.05);
    enemies.update(0.05, i * 0.05, { spawningEnabled: false, camera });
    for (const e of enemies.getActiveEnemies()) {
      enemies.damageEnemy(e.id, 999999, new THREE.Vector3(e.position.x, e.position.y + 1, e.position.z));
    }
    if (waves.getState().phase === 'break') break;
  }
  const doneState = waves.getState();
  assert.equal(doneState.phase, 'break');
  assert.equal(doneState.enemiesRemaining, 0);
  console.log('  PASS: Enemy bounds & wave completion probes passed.');
}

async function runBrowserBudgetProbes() {
  console.log('\n[3/3] Running live headless Edge WebGL quality-tier & draw-call budget probes...');
  const edgePath = EDGE_CANDIDATES.find((p) => fs.existsSync(p));
  assert.ok(edgePath, 'Microsoft Edge executable not found');

  const previewPort = await findFreePort();
  const cdpPort = await findFreePort();
  const baseUrl = `http://127.0.0.1:${previewPort}`;
  const edgeProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbs-reg-edge-'));

  const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  const previewProc = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', String(previewPort), '--strictPort', '--host', '127.0.0.1'],
    { cwd: ROOT_DIR, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let previewLogs = '';
  previewProc.stdout.on('data', (d) => { previewLogs += String(d); });
  previewProc.stderr.on('data', (d) => { previewLogs += String(d); });

  let edgeProc = null;
  let cdp = null;

  try {
    try {
      await waitForHttp(baseUrl, 15000);
    } catch (err) {
      throw new Error(`${err.message}\npreviewLogs:\n${previewLogs}`);
    }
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

    await waitForHttp(`http://127.0.0.1:${cdpPort}/json/list`, 25000);
    const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 720,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const tierBudgets = [
      ['low', 500],
      ['medium', 1200],
      ['high', 1200],
      ['ultra', 1200],
    ];
    const budgetFailures = [];

    for (const [qId, maxCalls] of tierBudgets) {
      await cdp.send('Page.navigate', { url: `${baseUrl}/?testWave=1&fps=1&quality=${qId}` });
      for (let i = 0; i < 60; i++) {
        const ready = await cdp.eval(
          `Boolean(window.__SBS_DEBUG__ && document.querySelector('#hud-perf-overlay')?.textContent?.includes('CALLS') && !document.querySelector('#hud-perf-overlay')?.textContent?.includes('CALLS --'))`,
        );
        if (ready) break;
        await sleep(300);
      }
      await sleep(1000);
      const perfText = await cdp.eval(`document.querySelector('#hud-perf-overlay')?.textContent`);
      const match = /CALLS\s+(\d+)/.exec(perfText || '');
      const calls = match ? Number(match[1]) : NaN;
      console.log(`  ${qId.toUpperCase()}: ${perfText}`);
      if (!Number.isFinite(calls)) {
        budgetFailures.push(`Expected numeric CALLS for ${qId}, got "${perfText}"`);
      } else if (calls > maxCalls) {
        budgetFailures.push(`${qId.toUpperCase()} ?testWave=1 draw calls (${calls}) exceeded budget (${maxCalls})`);
      }
    }
    assert.equal(budgetFailures.length, 0, `REGRESSION: ${budgetFailures.join('; ')}`);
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
  console.log('=== Sea Beach Security Gate 2 Regression Probes ===');
  const failures = [];

  for (const [name, fn] of [
    ['Save & Progression', runSaveAndProgressionProbes],
    ['Enemy & Wave Visibility', runEnemyAndWaveProbes],
    ...(SKIP_BROWSER ? [] : [['Browser Draw-Call Budget', runBrowserBudgetProbes]]),
  ]) {
    try {
      await fn();
    } catch (err) {
      console.error(`  FAIL (${name}):`, err.message || err);
      failures.push({ name, error: err.message || String(err) });
    }
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} regression probe suite(s) detected reproducible issues.`);
    process.exit(1);
  }
  console.log('\nALL REGRESSION PROBES PASSED.');
}

main();
