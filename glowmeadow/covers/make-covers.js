// Makes the store covers (square, portrait, landscape) for Glowmeadow.
// Usage: node make-covers.js   (needs Playwright; writes cover-*.png next to this file)
// Night photos: Recraft (night-wide.jpg here, ../assets/night-cover.jpg). The board is a real solved
// level drawn by the game engine, with the game's own firefly, jar and logo lettering.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const here = __dirname, up = path.join(here, '..');
const url = f => 'file://' + path.join(up, f);

const FORMATS = {
  landscape: { w: 1920, h: 1080, bg: url('covers/night-wide.jpg'), bgPos: 'center 60%' },
  portrait: { w: 1080, h: 1920, bg: url('assets/night-cover.jpg'), bgPos: 'center' },
  square: { w: 1080, h: 1080, bg: url('covers/night-wide.jpg'), bgPos: '78% 60%' }
};

const page = (f, name) => `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${url('covers/fonts.css')}">
<style>
*{box-sizing:border-box}html,body{margin:0;width:${f.w}px;height:${f.h}px;overflow:hidden;background:#0b1430}
.bg{position:absolute;inset:0;background:url('${f.bg}') ${f.bgPos}/cover no-repeat}
.shade{position:absolute;inset:0}
.logo{position:absolute;margin:0;font:700 var(--fs)/1 Quicksand,sans-serif;letter-spacing:2px;white-space:nowrap}
.logo span{display:inline-block;color:#ffe9a8;text-shadow:0 0 .2em rgba(255,200,80,.9),0 0 .5em rgba(255,170,60,.55),0 .05em 0 #b9741c,0 .09em .15em rgba(0,0,0,.6)}
.logo span:nth-child(n+5){color:#d4f9b8;text-shadow:0 0 .2em rgba(150,240,120,.85),0 0 .5em rgba(120,220,100,.5),0 .05em 0 #3f7a2a,0 .09em .15em rgba(0,0,0,.6)}
.logo span:nth-child(odd){rotate:-5deg}.logo span:nth-child(even){rotate:4deg;translate:0 .04em}
.tag{position:absolute;margin:0;font:800 var(--ts)/1.1 Nunito,sans-serif;color:#fff;letter-spacing:.18em;text-transform:uppercase;text-shadow:0 2px 10px rgba(0,0,0,.8)}
.board{position:absolute;display:grid;padding:var(--pad);border-radius:calc(var(--pad) * 1.6);background:#141c3a;
  box-shadow:0 0 0 3px rgba(255,220,140,.55),0 0 60px rgba(255,200,90,.35),0 30px 60px rgba(0,0,0,.6);gap:0}
.cell{position:relative;border:1px solid rgba(0,0,0,.18)}
.cell img{position:absolute;inset:6%;width:88%;height:88%;object-fit:contain;filter:drop-shadow(0 0 14px rgba(255,220,100,.95))}
.cell.fly::before{content:'';position:absolute;inset:-30%;background:radial-gradient(circle,rgba(255,236,150,.75),rgba(255,200,80,.25) 45%,transparent 70%);z-index:1}
.cell.fly img{z-index:2}
.cell .grass{inset:18%;width:64%;height:64%;filter:none;opacity:.95}
.jar{position:absolute}
.jar img{position:absolute;left:0;width:100%}
.jar .fly{width:44%;left:28%;top:34%;filter:drop-shadow(0 0 22px rgba(255,220,90,1))}
.jar .glow{position:absolute;left:5%;top:25%;width:90%;height:75%;border-radius:50%;background:radial-gradient(circle,rgba(255,230,140,.85),rgba(255,200,80,.3) 45%,transparent 70%)}
</style></head><body class="${name}">
<div class="bg"></div><div class="shade" id="shade"></div>
<h1 class="logo" id="logo">${[...'Glowmeadow'].map(c => '<span>' + c + '</span>').join('')}</h1>
<p class="tag" id="tag">A firefly puzzle</p>
<div class="board" id="board"></div>
<div class="jar" id="jar"><span class="glow"></span><img src="${url('assets/jar.png')}" style="top:0"><img class="fly" src="${url('assets/firefly-cream.png')}"></div>
<script src="${url('engine.js')}"></script>
<script>
const COLORS = ['#8f7fd0', '#5fa86f', '#e0b85c', '#5b8fd6', '#d97a9a', '#4fb3aa'];
function board(n, size) {
  let L = 1, p; for (L = 1; L < 60; L++) { p = GM.level(L); if (p.n === n) break; }
  const b = document.getElementById('board'), cs = size / n;
  b.style.gridTemplateColumns = 'repeat(' + n + ',' + cs + 'px)'; b.style.gridAutoRows = cs + 'px';
  const fl = new Set(); for (let y = 0; y < n; y++) fl.add(y * n + p.sol[y]);
  // a puzzle in progress, just about solved: every firefly lit, grass on a few spots
  const order = []; for (const r of p.reg) if (!order.includes(r)) order.push(r);
  const grassAt = new Set([1, 7, n * 2 + 3, n * 3 + 1, n * n - 2]);
  for (let i = 0; i < n * n; i++) {
    const c = document.createElement('div'); c.className = 'cell'; c.style.background = COLORS[order.indexOf(p.reg[i]) % COLORS.length];
    const x = i % n, y = (i / n) | 0;
    if (x + 1 < n && p.reg[i + 1] !== p.reg[i]) c.style.borderRight = '4px solid #141c3a';
    if (y + 1 < n && p.reg[i + n] !== p.reg[i]) c.style.borderBottom = '4px solid #141c3a';
    if (fl.has(i)) { c.classList.add('fly'); c.innerHTML = '<img src="${url('assets/firefly-cream.png')}">'; }
    else if (grassAt.has(i)) c.innerHTML = '<img class="grass" src="${url('assets/grass.png')}">';
    b.appendChild(c);
  }
}
function place(id, css) { Object.assign(document.getElementById(id).style, css); }
</script></body></html>`;

const LAYOUT = {
  landscape: `
    place('shade', { background: 'linear-gradient(90deg, rgba(6,10,30,.72) 0%, rgba(6,10,30,.35) 45%, transparent 70%)' });
    document.documentElement.style.setProperty('--fs', '170px'); document.documentElement.style.setProperty('--ts', '40px');
    place('logo', { left: '90px', top: '90px' }); place('tag', { left: '100px', top: '300px' });
    document.documentElement.style.setProperty('--pad', '14px'); board(5, 520);
    place('board', { left: '120px', top: '420px', transform: 'rotate(-5deg)' });
    place('jar', { left: '760px', top: '560px', width: '300px', height: '380px', transform: 'rotate(6deg)' });`,
  portrait: `
    place('shade', { background: 'linear-gradient(180deg, rgba(6,10,30,.7) 0%, rgba(6,10,30,.2) 25%, transparent 40%, transparent 58%, rgba(6,10,30,.75) 100%)' });
    document.documentElement.style.setProperty('--fs', '148px'); document.documentElement.style.setProperty('--ts', '46px');
    place('logo', { left: '50%', top: '150px', transform: 'translateX(-50%)' }); place('tag', { left: '0', right: '0', textAlign: 'center', top: '360px' });
    document.documentElement.style.setProperty('--pad', '14px'); board(5, 560);
    place('board', { left: '90px', top: '1200px', transform: 'rotate(-4deg)' });
    place('jar', { left: '700px', top: '1420px', width: '290px', height: '370px', transform: 'rotate(8deg)' });`,
  square: `
    place('shade', { background: 'linear-gradient(180deg, rgba(6,10,30,.7) 0%, rgba(6,10,30,.15) 35%, transparent 55%, rgba(6,10,30,.55) 100%)' });
    document.documentElement.style.setProperty('--fs', '150px'); document.documentElement.style.setProperty('--ts', '36px');
    place('logo', { left: '50%', top: '70px', transform: 'translateX(-50%)' }); place('tag', { left: '0', right: '0', textAlign: 'center', top: '255px' });
    document.documentElement.style.setProperty('--pad', '12px'); board(5, 470);
    place('board', { left: '80px', top: '470px', transform: 'rotate(-5deg)' });
    place('jar', { left: '680px', top: '620px', width: '250px', height: '320px', transform: 'rotate(7deg)' });`
};

(async () => {
  const b = await chromium.launch();
  for (const [name, f] of Object.entries(FORMATS)) {
    const p = await b.newPage({ viewport: { width: f.w, height: f.h } });
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('requestfailed', r => errs.push('failed ' + r.url()));
    const tmp = path.join(here, '.cover-tmp.html'); fs.writeFileSync(tmp, page(f, name));
    await p.goto('file://' + tmp, { waitUntil: 'load' }); fs.unlinkSync(tmp);
    await p.evaluate(LAYOUT[name]); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(here, 'cover-' + name + '.png') });
    console.log(name, f.w + 'x' + f.h, errs.length ? errs : 'ok');
  }
  await b.close();
})();
