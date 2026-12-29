import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');
const extDir = path.join(rootDir, 'vscode-extension');
const mediaDir = path.join(extDir, 'media');

console.log('1) Building Vite app with relative base (./)...');
execSync('npx vite build --base=./', { cwd: rootDir, stdio: 'inherit' });

console.log('2) Copying dist/ -> vscode-extension/media/...');
fs.rmSync(mediaDir, { recursive: true, force: true });
fs.cpSync(distDir, mediaDir, { recursive: true });

console.log('3) Rewriting leading-slash /assets/ paths to relative assets/ for Webview <base>...');
function walkAndRewrite(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      count += walkAndRewrite(full);
    } else if (/\.(html|js|css)$/.test(entry.name)) {
      const before = fs.readFileSync(full, 'utf8');
      const after = before
        .replace(/(["'`(\s])\/assets\//g, '$1assets/')
        .replace(/^\/assets\//gm, 'assets/');
      if (after !== before) {
        fs.writeFileSync(full, after, 'utf8');
        count += 1;
      }
    }
  }
  return count;
}
const rewritten = walkAndRewrite(mediaDir);
console.log(`   Rewrote asset URLs in ${rewritten} file(s).`);

// Also sanity check that no leftover "/assets/ remains
let leftovers = 0;
function checkLeftovers(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) checkLeftovers(full);
    else if (/\.(html|js|css)$/.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      const matches = text.match(/["'`]\/assets\//g);
      if (matches) {
        console.warn(`   WARNING: ${matches.length} leading-slash ref(s) left in ${path.relative(rootDir, full)}`);
        leftovers += matches.length;
      }
    }
  }
}
checkLeftovers(mediaDir);
if (leftovers > 0) {
  throw new Error(`Found ${leftovers} unrewritten /assets/ references.`);
}

console.log('4) Optimizing packaged images in vscode-extension/media/assets/images/ (originals untouched)...');
const mediaImgDir = path.join(mediaDir, 'assets', 'images');
if (process.platform === 'win32' && fs.existsSync(mediaImgDir)) {
  const psScript = [
    'Add-Type -AssemblyName System.Drawing;',
    '$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" };',
    '$ep = New-Object System.Drawing.Imaging.EncoderParameters(1);',
    '$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, 76L);',
    `Get-ChildItem -LiteralPath "${mediaImgDir.replace(/\\/g, '\\\\')}" -Filter "*.jpg" | ForEach-Object {`,
    '  $src = [System.Drawing.Image]::FromFile($_.FullName);',
    '  $maxW = 960;',
    '  if ($src.Width -gt $maxW) { $nw = $maxW; $nh = [int]($src.Height * ($maxW / $src.Width)); } else { $nw = $src.Width; $nh = $src.Height; }',
    '  $bmp = New-Object System.Drawing.Bitmap($nw, $nh);',
    '  $g = [System.Drawing.Graphics]::FromImage($bmp);',
    '  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic;',
    '  $g.DrawImage($src, 0, 0, $nw, $nh);',
    '  $src.Dispose(); $g.Dispose();',
    '  $bmp.Save($_.FullName, $codec, $ep);',
    '  $bmp.Dispose();',
    '};',
  ].join(' ');
  execSync(`powershell -NoProfile -Command "${psScript.replace(/"/g, '\\"')}"`, { stdio: 'inherit' });
}

console.log('5) Pruning unused/duplicate models from vscode-extension/media/assets/models/...');
const modelsDataPath = path.join(rootDir, 'src', 'data', 'models.js');
const modelsDataSrc = fs.readFileSync(modelsDataPath, 'utf8');
const keptModels = new Set();
for (const m of modelsDataSrc.matchAll(/\/assets\/models\/([^'"\s`]+)/g)) {
  keptModels.add(m[1].replace(/\\/g, '/'));
}
const mediaModelsDir = path.join(mediaDir, 'assets', 'models');
let prunedCount = 0;
let prunedBytes = 0;
function pruneModels(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      pruneModels(full);
      if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
    } else {
      const rel = path.relative(mediaModelsDir, full).replace(/\\/g, '/');
      if (!keptModels.has(rel)) {
        prunedBytes += fs.statSync(full).size;
        fs.rmSync(full, { force: true });
        prunedCount += 1;
      }
    }
  }
}
if (fs.existsSync(mediaModelsDir)) {
  pruneModels(mediaModelsDir);
}
console.log(`   Kept ${keptModels.size} referenced model(s), pruned ${prunedCount} unused/duplicate file(s) (${(prunedBytes / 1024).toFixed(1)} KB).`);

console.log('6) Checking for external CDN references in media/index.html & CSS...');
const htmlContent = fs.readFileSync(path.join(mediaDir, 'index.html'), 'utf8');
const cdnHits = [];
if (/(?:src|href)=["']https?:\/\//i.test(htmlContent)) cdnHits.push('media/index.html');
const mediaAssetsDir = path.join(mediaDir, 'assets');
for (const f of fs.readdirSync(mediaAssetsDir)) {
  if (!f.endsWith('.css')) continue;
  const css = fs.readFileSync(path.join(mediaAssetsDir, f), 'utf8');
  if (/url\(\s*["']?https?:\/\//i.test(css)) cdnHits.push(`media/assets/${f}`);
}
if (cdnHits.length > 0) {
  throw new Error(`Found external CDN URL(s) in: ${cdnHits.join(', ')}`);
}
console.log('   OK: zero external CDN asset URLs.');

console.log('Extension media bundle ready at vscode-extension/media/');
