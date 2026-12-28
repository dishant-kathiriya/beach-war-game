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

console.log('Extension media bundle ready at vscode-extension/media/');
