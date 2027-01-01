// Copies the Glowmeadow web game into www/ for the Android app and bundles
// the Google Fonts locally so the app works fully offline.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, '..', 'glowmeadow');
const www = join(root, 'www');
const fontsDir = join(root, 'fonts-cache');

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
for (const f of ['index.html', 'engine.js', 'i18n.js', 'game.js']) cpSync(join(src, f), join(www, f));
cpSync(join(src, 'assets'), join(www, 'assets'), { recursive: true });

// fonts: download once into fonts-cache/, reuse after that
const FAMILY = 'https://fonts.googleapis.com/css2?family=Quicksand:wght@600;700&family=Nunito:wght@400;600;700;800&display=swap';
if (!existsSync(join(fontsDir, 'fonts.css'))) {
  mkdirSync(fontsDir, { recursive: true });
  const css = await (await fetch(FAMILY, { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36' } })).text();
  let n = 0, out = css;
  for (const url of new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)]+/g) || [])) {
    const name = 'f' + (n++) + '.woff2';
    writeFileSync(join(fontsDir, name), Buffer.from(await (await fetch(url)).arrayBuffer()));
    out = out.split(url).join(name);
  }
  writeFileSync(join(fontsDir, 'fonts.css'), out);
}
cpSync(fontsDir, join(www, 'fonts'), { recursive: true });

let html = readFileSync(join(www, 'index.html'), 'utf8');
html = html.replace(/<link rel="preconnect"[^>]*>\n?/g, '')
  .replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link href="fonts/fonts.css" rel="stylesheet">')
  .replace('<meta name="viewport" content="width=device-width, initial-scale=1">', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">');
if (html.includes('fonts.googleapis.com')) throw new Error('font link not replaced');
writeFileSync(join(www, 'index.html'), html);
console.log('www ready:', www);
