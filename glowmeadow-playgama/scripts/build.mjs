// Builds the Playgama version of Glowmeadow into dist/ and zips it.
// Order Playgama requires: the Bridge script is the first script in <head>, the SDK initializes
// and the save is read through bridge.storage BEFORE the game's own scripts load.
// Everything ships inside the zip (fonts and SDK included): qualification blocks external requests.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, '..', 'glowmeadow');
const out = join(root, 'dist', 'game');

rmSync(join(root, 'dist'), { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of ['engine.js', 'i18n.js', 'game.js']) cpSync(join(src, f), join(out, f));
cpSync(join(src, 'assets'), join(out, 'assets'), { recursive: true });
cpSync(join(root, 'fonts-cache'), join(out, 'fonts'), { recursive: true });
cpSync(join(root, 'node_modules', '@playgama', 'bridge', 'dist', 'playgama-bridge.js'), join(out, 'playgama-bridge.js'));
const cfg = readFileSync(join(root, 'playgama-bridge-config.json'), 'utf8');
JSON.parse(cfg); // must be valid, or the build check fails
writeFileSync(join(out, 'playgama-bridge-config.json'), cfg);

const SAVE_KEY = 'glowmeadow.v1';
const loader = `<script>
(function () {
  // 1. Bridge first. 2. Read the save. 3. Load the game, reporting progress. game.js sends game_ready.
  function progress(p) { try { bridge.setGameLoadingProgress(p); } catch (e) {} }
  function add(src) { return new Promise(function (ok, fail) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.body.appendChild(s); }); }
  bridge.initialize()
    .then(function () { progress(20); return bridge.storage.get(['${SAVE_KEY}']).catch(function () { return [null]; }); })
    .then(function (data) { window.__pgSave = data && data[0]; window.__pgReady = true; progress(40); return add('engine.js'); })
    .then(function () { progress(60); return add('i18n.js'); })
    .then(function () { progress(70); return add('game.js'); })
    .catch(function (e) { console.error('Glowmeadow failed to start', e); });
})();
</script>`;

let html = readFileSync(join(src, 'index.html'), 'utf8');
html = html
  .replace(/<link rel="preconnect"[^>]*>\n?/g, '')
  .replace(/<meta name="claude:[^>]*>\n?/g, '')
  .replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link href="fonts/fonts.css" rel="stylesheet">')
  .replace('<head>', '<head>\n<script src="playgama-bridge.js"></script>')
  .replace('<script src="engine.js"></script>\n<script src="i18n.js"></script>\n<script src="game.js"></script>', loader);
for (const bad of ['fonts.googleapis.com', 'src="game.js"']) if (html.includes(bad)) throw new Error('index.html not rewritten: ' + bad);
if (/https?:\/\//.test(html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, ''))) console.warn('warning: index.html still mentions an external URL');
writeFileSync(join(out, 'index.html'), html);

// zip with index.html at the root of the archive
const zip = join(root, 'dist', 'glowmeadow-playgama.zip');
execFileSync('zip', ['-qr9', zip, '.'], { cwd: out });
console.log('built', zip);
