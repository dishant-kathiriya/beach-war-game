const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

const STORAGE_KEY = 'seaBeachSecurity.webviewStorage.v1';

/** @type {vscode.WebviewPanel | null} */
let activePanel = null;

function escapeAttr(value) {
  return String(value).replace(/"/g, '&quot;');
}

function getGameHtml(webview, context) {
  const mediaRoot = vscode.Uri.joinPath(context.extensionUri, 'media');
  const indexPath = path.join(mediaRoot.fsPath, 'index.html');
  if (!fs.existsSync(indexPath)) {
    return `<!DOCTYPE html>
      <html>
        <body style="font-family:system-ui;background:#10141c;color:#f7f1e3;padding:24px;">
          <h2>Sea Beach Security build missing</h2>
          <p>Run <code>npm run build:extension</code> in the project root to generate <code>vscode-extension/media</code>.</p>
        </body>
      </html>`;
  }

  const baseUri = webview.asWebviewUri(mediaRoot).toString().replace(/\/+$/, '');
  const cspSource = webview.cspSource;
  const savedMap = context.globalState.get(STORAGE_KEY, {});
  const safeJson = JSON.stringify(savedMap).replace(/</g, '\\u003c');

  const csp = [
    `default-src 'none'`,
    `img-src ${cspSource} data: blob:`,
    `style-src ${cspSource} 'unsafe-inline'`,
    `script-src ${cspSource} 'unsafe-inline' 'unsafe-eval'`,
    `connect-src ${cspSource} data: blob:`,
    `font-src ${cspSource} data:`,
    `media-src ${cspSource} data: blob:`,
  ].join('; ');

  const headInject = `
    <meta http-equiv="Content-Security-Policy" content="${escapeAttr(csp)}" />
    <base href="${escapeAttr(baseUri)}/" />
    <style>
      html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #0e131b; }
    </style>
    <script>
      (function () {
        window.__SBS_WEBVIEW__ = true;
        var vscodeApi = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;
        var seed = ${safeJson};
        var mem = Object.assign({}, seed);
        function makeStorage() {
          return {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
            setItem: function (k, v) {
              var val = String(v);
              mem[k] = val;
              if (vscodeApi) vscodeApi.postMessage({ type: 'sbs:setItem', key: String(k), value: val });
            },
            removeItem: function (k) {
              delete mem[k];
              if (vscodeApi) vscodeApi.postMessage({ type: 'sbs:removeItem', key: String(k) });
            },
            clear: function () {
              mem = {};
              if (vscodeApi) vscodeApi.postMessage({ type: 'sbs:clear' });
            },
            key: function (i) { return Object.keys(mem)[i] || null; },
            get length() { return Object.keys(mem).length; }
          };
        }
        try {
          Object.defineProperty(window, 'localStorage', { value: makeStorage(), configurable: true });
        } catch (err) {
          // Ignore if Webview environment disallows redefining localStorage
        }
      })();
    </script>
  `;

  let html = fs.readFileSync(indexPath, 'utf8');
  html = html.replace(/\s+crossorigin(=("[^"]*"|'[^']*'|[^\s>]*))?/gi, '');
  html = html.replace('<head>', `<head>${headInject}`);
  return html;
}

function openGamePanel(context) {
  if (activePanel) {
    activePanel.reveal(vscode.ViewColumn.One);
    return;
  }

  const mediaRoot = vscode.Uri.joinPath(context.extensionUri, 'media');
  const panel = vscode.window.createWebviewPanel(
    'seaBeachSecurity.game',
    'Sea Beach Security',
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [mediaRoot],
    },
  );

  panel.iconPath = vscode.Uri.joinPath(context.extensionUri, 'assets', 'icon.png');
  panel.webview.html = getGameHtml(panel.webview, context);

  let storageState = { ...(context.globalState.get(STORAGE_KEY, {}) || {}) };
  let storageDirty = false;
  let flushTimer = null;

  function flushStorage() {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (!storageDirty) return;
    storageDirty = false;
    return context.globalState.update(STORAGE_KEY, { ...storageState });
  }

  function scheduleFlush() {
    storageDirty = true;
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
    }
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flushStorage();
    }, 300);
  }

  panel.webview.onDidReceiveMessage((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'sbs:setItem' && typeof msg.key === 'string') {
      storageState[msg.key] = String(msg.value);
      scheduleFlush();
    } else if (msg.type === 'sbs:removeItem' && typeof msg.key === 'string') {
      delete storageState[msg.key];
      scheduleFlush();
    } else if (msg.type === 'sbs:clear') {
      storageState = {};
      scheduleFlush();
    }
  });

  panel.onDidChangeViewState((e) => {
    const visible = Boolean(e.webviewPanel.visible);
    panel.webview.postMessage({ type: 'sbs:visibility', visible });
    if (!visible) {
      flushStorage();
    }
  });

  panel.onDidDispose(() => {
    flushStorage();
    if (activePanel === panel) activePanel = null;
  });

  activePanel = panel;
}

class LauncherViewProvider {
  constructor(context) {
    this.context = context;
  }

  resolveWebviewView(webviewView) {
    const mediaRoot = vscode.Uri.joinPath(this.context.extensionUri, 'media');
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [mediaRoot],
    };
    const heroUri = webviewView.webview.asWebviewUri(
      vscode.Uri.joinPath(mediaRoot, 'assets', 'images', 'hero-beach.jpg'),
    );
    const cspSource = webviewView.webview.cspSource;

    webviewView.webview.html = `<!DOCTYPE html>
      <html>
        <head>
          <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${cspSource} data:; style-src 'unsafe-inline'; script-src 'unsafe-inline';" />
          <style>
            body {
              margin: 0; padding: 14px;
              font-family: var(--vscode-font-family, system-ui);
              color: var(--vscode-foreground, #f7f1e3);
            }
            .card {
              border-radius: 10px;
              overflow: hidden;
              border: 1px solid rgba(255, 210, 122, 0.35);
              background: rgba(16, 20, 28, 0.85);
            }
            .hero {
              width: 100%;
              height: 112px;
              object-fit: cover;
              display: block;
            }
            .body { padding: 12px; }
            h3 { margin: 0 0 4px; font-size: 14px; color: #ffe299; letter-spacing: 0.04em; }
            p { margin: 0 0 12px; font-size: 12px; opacity: 0.8; line-height: 1.4; }
            button {
              width: 100%;
              padding: 9px 12px;
              border: 0;
              border-radius: 7px;
              background: linear-gradient(135deg, #f2b44b, #d8832c);
              color: #16181e;
              font-weight: 800;
              font-size: 13px;
              cursor: pointer;
            }
            button:hover { filter: brightness(1.06); }
            .hint { margin-top: 10px; font-size: 11px; opacity: 0.65; }
          </style>
        </head>
        <body>
          <div class="card">
            <img class="hero" src="${heroUri}" alt="Sea Beach Security" />
            <div class="body">
              <h3>Sea Beach Security</h3>
              <p>Defend the bunker across 3D golden-hour coastal waves with articulated armor, ships, and aircraft.</p>
              <button id="play-btn">Play Game</button>
              <div class="hint">Shortcut: <b>Ctrl+Alt+B</b> (Cmd+Alt+B on Mac) · Mouse aim · LMB fire · R reload · 1–5 guns · E rockets · Q air strike · P pause</div>
            </div>
          </div>
          <script>
            const vscode = acquireVsCodeApi();
            document.getElementById('play-btn').addEventListener('click', () => {
              vscode.postMessage({ type: 'launch' });
            });
          </script>
        </body>
      </html>`;

    webviewView.webview.onDidReceiveMessage((msg) => {
      if (msg && msg.type === 'launch') openGamePanel(this.context);
    });
  }
}

function activate(context) {
  // Register native command + sidebar welcome launcher (mirrors Typing Aim)
  context.subscriptions.push(
    vscode.commands.registerCommand('seaBeachSecurity.play', () => openGamePanel(context)),
  );

  // One-click status bar launcher shortcut
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 50);
  statusBarItem.text = '$(play) Beach Security';
  statusBarItem.tooltip = 'Open Sea Beach Security (Ctrl+Alt+B / Cmd+Alt+B)';
  statusBarItem.command = 'seaBeachSecurity.play';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);
}

function deactivate() {
  if (activePanel) {
    activePanel.dispose();
    activePanel = null;
  }
}

module.exports = { activate, deactivate };
