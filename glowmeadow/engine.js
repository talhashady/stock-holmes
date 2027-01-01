// Glowmeadow puzzle engine: generator, solution counter, logic solver and hints.
// Works in the browser (window.GM) and in Node (module.exports).
(function (root) {
  'use strict';

  // ---------- random ----------
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function shuffle(a, r) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  const range = n => Array.from({ length: n }, (_, i) => i);

  // ---------- geometry ----------
  const nbCache = {};
  function nb8(n) {
    if (nbCache[n]) return nbCache[n];
    const out = [];
    for (let i = 0; i < n * n; i++) {
      const y = (i / n) | 0, x = i % n, l = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dy && !dx) continue;
        const yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < n && xx >= 0 && xx < n) l.push(yy * n + xx);
      }
      out.push(l);
    }
    return (nbCache[n] = out);
  }
  function nb4(n, i) {
    const y = (i / n) | 0, x = i % n, o = [];
    if (y > 0) o.push(i - n);
    if (y < n - 1) o.push(i + n);
    if (x > 0) o.push(i - 1);
    if (x < n - 1) o.push(i + 1);
    return o;
  }

  // ---------- generation pieces ----------
  function placeFireflies(n, r) {
    const cols = new Array(n), used = new Array(n).fill(false);
    function go(row) {
      if (row === n) return true;
      for (const c of shuffle(range(n), r)) {
        if (used[c] || (row > 0 && Math.abs(cols[row - 1] - c) < 2)) continue;
        used[c] = true; cols[row] = c;
        if (go(row + 1)) return true;
        used[c] = false;
      }
      return false;
    }
    return go(0) ? cols : null;
  }

  function growPatches(n, cols, r) {
    const reg = new Array(n * n).fill(-1), frontier = [];
    for (let row = 0; row < n; row++) {
      const i = row * n + cols[row];
      reg[i] = row;
      for (const j of nb4(n, i)) frontier.push([j, row]);
    }
    let left = n * n - n;
    while (left > 0) {
      const k = Math.floor(r() * frontier.length);
      const pick = frontier[k];
      frontier[k] = frontier[frontier.length - 1];
      frontier.pop();
      const j = pick[0], g = pick[1];
      if (reg[j] !== -1) continue;
      reg[j] = g; left--;
      for (const m of nb4(n, j)) if (reg[m] === -1) frontier.push([m, g]);
    }
    return reg;
  }

  // Count solutions (stops at limit). A solution is one column per row.
  function countSolutions(p, limit) {
    const n = p.n, reg = p.reg, flower = p.flower;
    const cols = new Array(n), usedC = new Array(n).fill(false), usedR = new Array(n).fill(false);
    const fRows = range(n).map(() => []);
    for (let i = 0; i < n * n; i++) if (flower[i]) fRows[(i / n) | 0].push(i % n);
    let count = 0;
    function flowersOk(fr) {
      for (const fc of fRows[fr]) {
        let ok = false;
        for (let y = fr - 1; y <= fr + 1; y++) {
          if (y < 0 || y >= n) continue;
          if (Math.abs(cols[y] - fc) <= 1) { ok = true; break; }
        }
        if (!ok) return false;
      }
      return true;
    }
    function go(row) {
      if (row === n) { if (flowersOk(n - 1)) count++; return; }
      for (let c = 0; c < n; c++) {
        if (usedC[c] || (row > 0 && Math.abs(cols[row - 1] - c) < 2)) continue;
        const i = row * n + c;
        if (flower[i]) continue;
        const g = reg[i];
        if (usedR[g]) continue;
        cols[row] = c;
        if (row >= 1 && !flowersOk(row - 1)) continue;
        usedC[c] = usedR[g] = true;
        go(row + 1);
        usedC[c] = usedR[g] = false;
        if (count >= limit) return;
      }
    }
    go(0);
    return count;
  }

  // ---------- logic solver ----------
  // Cell state: 0 unknown, 1 empty (grass or flower), 2 firefly.
  function makeCtx(p, names) {
    const n = p.n, N = n * n;
    const rows = range(n).map(() => []), cols = range(n).map(() => []), regs = range(n).map(() => []);
    for (let i = 0; i < N; i++) { rows[(i / n) | 0].push(i); cols[i % n].push(i); regs[p.reg[i]].push(i); }
    const units = [];
    rows.forEach((c, k) => units.push({ kind: 'row', k, cells: c }));
    cols.forEach((c, k) => units.push({ kind: 'col', k, cells: c }));
    regs.forEach((c, k) => units.push({ kind: 'reg', k, cells: c }));
    const flowers = [];
    for (let i = 0; i < N; i++) if (p.flower[i]) flowers.push(i);
    return { n, N, reg: p.reg, rows, cols, regs, units, nb: nb8(n), flowers, names: names || range(n).map(k => 'patch ' + (k + 1)) };
  }
  // Hint sentences are whole templates so they can be translated; the game may install a translator.
  let TR = null;
  const tr = (s, v) => TR ? TR(s, v) : s.replace(/\{(\w+)\}/g, (m, k) => v && k in v ? v[k] : m);
  function setTranslator(f) { TR = f; }
  function unitName(ctx, u) {
    if (u.kind === 'row') return tr('row {n}', { n: u.k + 1 });
    if (u.kind === 'col') return tr('column {n}', { n: u.k + 1 });
    return tr('the {name} patch', { name: ctx.names[u.k] });
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  function clearAround(ctx, s, i, out) {
    const n = ctx.n, y = (i / n) | 0, x = i % n;
    const peers = ctx.rows[y].concat(ctx.cols[x], ctx.regs[ctx.reg[i]], ctx.nb[i]);
    for (const j of peers) if (j !== i && s[j] === 0) { s[j] = 1; if (out) out.push(j); }
  }
  function initState(ctx, player) {
    const s = new Int8Array(ctx.N);
    for (const f of ctx.flowers) s[f] = 1;
    if (player) {
      for (let i = 0; i < ctx.N; i++) if (s[i] === 0 && player[i]) s[i] = player[i];
      for (let i = 0; i < ctx.N; i++) if (s[i] === 2) clearAround(ctx, s, i);
    }
    return s;
  }
  const hasStar = (s, cells) => cells.some(i => s[i] === 2);
  const unk = (s, cells) => cells.filter(i => s[i] === 0);
  const lit = (ctx, s, f) => ctx.nb[f].some(j => s[j] === 2);

  function deadPart(ctx, s) {
    for (const u of ctx.units) if (!hasStar(s, u.cells) && !unk(s, u.cells).length) return unitName(ctx, u);
    for (const f of ctx.flowers) if (!lit(ctx, s, f) && !unk(s, ctx.nb[f]).length) return tr('a moonflower');
    return null;
  }
  function combos(arr, k) {
    const out = [];
    (function go(start, acc) {
      if (acc.length === k) { out.push(acc.slice()); return; }
      for (let i = start; i < arr.length; i++) { acc.push(arr[i]); go(i + 1, acc); acc.pop(); }
    })(0, []);
    return out;
  }
  const listNums = a => tr('{a} and {b}', { a: a.slice(0, -1).join(', '), b: a[a.length - 1] });

  // Find the easiest next deduction. Returns {level, star:[], empty:[], focus:[], text} or null.
  function findStep(ctx, s) {
    const n = ctx.n, rowOf = i => (i / n) | 0, colOf = i => i % n;
    // Level 1: a unit with one spot left
    for (const u of ctx.units) {
      if (hasStar(s, u.cells)) continue;
      const un = unk(s, u.cells);
      if (un.length === 1) return { level: 1, star: un, empty: [], focus: u.cells, text: tr('{Unit} has only one spot left, so its firefly goes there.', { Unit: cap(unitName(ctx, u)) }) };
    }
    // Level 2: moonflower with one free neighbor
    for (const f of ctx.flowers) {
      if (lit(ctx, s, f)) continue;
      const fr = unk(s, ctx.nb[f]);
      if (fr.length === 1) return { level: 2, star: fr, empty: [], focus: [f], text: tr('This moonflower has only one free neighbor left, so a firefly must go there.') };
    }
    // Level 2: a patch confined to one row/column, or a row/column confined to one patch
    for (let g = 0; g < n; g++) {
      if (hasStar(s, ctx.regs[g])) continue;
      const un = unk(s, ctx.regs[g]);
      if (!un.length) continue;
      const rs = new Set(un.map(rowOf)), cs = new Set(un.map(colOf));
      if (rs.size === 1) {
        const r = un[0] / n | 0, other = ctx.rows[r].filter(i => s[i] === 0 && ctx.reg[i] !== g);
        if (other.length) return { level: 2, star: [], empty: other, focus: un, text: tr('The {name} patch can only use row {r}, so nothing else in row {r} can hold a firefly.', { name: ctx.names[g], r: r + 1 }) };
      }
      if (cs.size === 1) {
        const c = un[0] % n, other = ctx.cols[c].filter(i => s[i] === 0 && ctx.reg[i] !== g);
        if (other.length) return { level: 2, star: [], empty: other, focus: un, text: tr('The {name} patch can only use column {c}, so nothing else in column {c} can hold a firefly.', { name: ctx.names[g], c: c + 1 }) };
      }
    }
    for (const [lines, word, at] of [[ctx.rows, 'row', rowOf], [ctx.cols, 'col', colOf]]) {
      for (let k = 0; k < n; k++) {
        if (hasStar(s, lines[k])) continue;
        const un = unk(s, lines[k]);
        if (!un.length) continue;
        const gs = new Set(un.map(i => ctx.reg[i]));
        if (gs.size === 1) {
          const g = ctx.reg[un[0]], other = ctx.regs[g].filter(i => s[i] === 0 && at(i) !== k);
          if (other.length) return { level: 2, star: [], empty: other, focus: un, text: tr(word === 'row' ? 'Row {k} can only use the {name} patch, so the rest of that patch is grass.' : 'Column {k} can only use the {name} patch, so the rest of that patch is grass.', { k: k + 1, name: ctx.names[g] }) };
        }
      }
    }
    // Level 3: k patches squeezed into k rows/columns (and the reverse)
    const openRegs = range(n).filter(g => !hasStar(s, ctx.regs[g]) && unk(s, ctx.regs[g]).length);
    for (const k of [2, 3]) {
      for (const group of combos(openRegs, k)) {
        const cells = [].concat(...group.map(g => unk(s, ctx.regs[g])));
        for (const [lines, word, at] of [[ctx.rows, 'rows', rowOf], [ctx.cols, 'columns', colOf]]) {
          const ls = [...new Set(cells.map(at))];
          if (ls.length !== k) continue;
          const other = [].concat(...ls.map(l => lines[l])).filter(i => s[i] === 0 && !group.includes(ctx.reg[i]));
          if (other.length) return { level: 3, star: [], empty: other, focus: cells, text: tr(word === 'rows' ? 'These {k} patches fit only in rows {list}, so every other cell in those rows is grass.' : 'These {k} patches fit only in columns {list}, so every other cell in those columns is grass.', { k, list: listNums(ls.sort((a, b) => a - b).map(x => x + 1)) }) };
        }
      }
      for (const [lines, word, at] of [[ctx.rows, 'rows', rowOf], [ctx.cols, 'columns', colOf]]) {
        const open = range(n).filter(l => !hasStar(s, lines[l]) && unk(s, lines[l]).length);
        for (const group of combos(open, k)) {
          const cells = [].concat(...group.map(l => unk(s, lines[l])));
          const gs = [...new Set(cells.map(i => ctx.reg[i]))];
          if (gs.length !== k) continue;
          const other = [].concat(...gs.map(g => ctx.regs[g])).filter(i => s[i] === 0 && !group.includes(at(i)));
          if (other.length) return { level: 3, star: [], empty: other, focus: cells, text: tr(word === 'rows' ? 'Rows {list} can only use {k} patches, so the rest of those patches is grass.' : 'Columns {list} can only use {k} patches, so the rest of those patches is grass.', { k, list: listNums(group.map(x => x + 1)) }) };
        }
      }
    }
    // Level 3: a firefly here would starve something
    for (let i = 0; i < ctx.N; i++) {
      if (s[i] !== 0) continue;
      const t = s.slice();
      t[i] = 2; clearAround(ctx, t, i);
      const d = deadPart(ctx, t);
      if (d) return { level: 3, star: [], empty: [i], focus: [i], text: tr('A firefly here would leave {unit} with no room, so this cell is grass.', { unit: d }) };
    }
    return null;
  }
  function applyStep(ctx, s, step) {
    for (const i of step.star) { s[i] = 2; clearAround(ctx, s, i); }
    for (const i of step.empty) if (s[i] === 0) s[i] = 1;
  }
  function logicSolve(p) {
    const ctx = makeCtx(p), s = initState(ctx);
    let level = 0, steps = 0;
    while (steps < 1000) {
      if (ctx.rows.every(r => hasStar(s, r))) break;
      const st = findStep(ctx, s);
      if (!st) break;
      applyStep(ctx, s, st);
      level = Math.max(level, st.level); steps++;
    }
    let solved = true;
    for (let y = 0; y < p.n; y++) for (let x = 0; x < p.n; x++) {
      if ((s[y * p.n + x] === 2) !== (p.sol[y] === x)) solved = false;
    }
    return { solved, level, steps };
  }

  // Hint for the player's current board (player: 0 empty, 1 grass, 2 firefly).
  function hint(p, player, names) {
    const n = p.n, ctx = makeCtx(p, names);
    for (let i = 0; i < ctx.N; i++) if (player[i] === 2 && p.sol[(i / n) | 0] !== i % n)
      return { kind: 'wrong', cells: [i], focus: [i], text: tr('This firefly is in the wrong spot. Tap it to clear it.') };
    for (let i = 0; i < ctx.N; i++) if (player[i] === 1 && p.sol[(i / n) | 0] === i % n)
      return { kind: 'wrong', cells: [i], focus: [i], text: tr('A firefly belongs here, but it is marked as grass.') };
    const s = initState(ctx, player), cleared = [];
    for (let i = 0; i < ctx.N; i++) if (player[i] === 0 && s[i] === 1 && !p.flower[i]) cleared.push(i);
    if (cleared.length) return { kind: 'step', level: 1, star: [], empty: cleared, focus: cleared, text: tr('No other firefly fits in the same row, column or patch as a firefly, or right next to one. Mark these cells as grass.') };
    const st = findStep(ctx, s);
    if (st) return Object.assign({ kind: 'step' }, st);
    for (let y = 0; y < n; y++) {
      const i = y * n + p.sol[y];
      if (player[i] !== 2) return { kind: 'step', level: 3, star: [i], empty: [], focus: [i], text: tr('Try a firefly here.') };
    }
    return null;
  }

  // ---------- full generator ----------
  function generate(seed, n, opt) {
    const o = Object.assign({ minFlowers: 0, maxFlowers: 6, minLevel: 1, maxLevel: 3, tries: 300 }, opt);
    const r = rng(seed), nb = nb8(n);
    for (let t = 0; t < o.tries; t++) {
      const sol = placeFireflies(n, r);
      const reg = growPatches(n, sol, r);
      if (n >= 6) {
        const sizes = new Array(n).fill(0);
        reg.forEach(g => sizes[g]++);
        if (sizes.some(z => z < 2)) continue;
      }
      const flower = new Array(n * n).fill(0), p = { n, reg, flower, sol };
      const star = new Set(sol.map((c, y) => y * n + c));
      if (o.maxFlowers === 0) {
        if (countSolutions(p, 2) !== 1) continue;
      } else {
        const cand = shuffle(range(n * n).filter(i => !star.has(i) && nb[i].some(j => star.has(j))), r);
        let nf = 0;
        while (nf < o.minFlowers && cand.length) { flower[cand.pop()] = 1; nf++; }
        let cnt = countSolutions(p, 200);
        while (cnt > 1 && nf < o.maxFlowers && cand.length) {
          let best = -1, bestC = Infinity;
          const sample = cand.slice(-14);
          for (const i of sample) {
            flower[i] = 1;
            const c = countSolutions(p, 200);
            flower[i] = 0;
            if (c < bestC) { bestC = c; best = i; }
          }
          flower[best] = 1; nf++;
          cand.splice(cand.indexOf(best), 1);
          cnt = bestC;
        }
        if (cnt !== 1) continue;
        for (const i of shuffle(range(n * n).filter(i => flower[i]), r)) {
          if (nf <= o.minFlowers) break;
          flower[i] = 0;
          if (countSolutions(p, 2) === 1) nf--; else flower[i] = 1;
        }
      }
      const g = logicSolve(p);
      if (!g.solved || g.level < o.minLevel || g.level > o.maxLevel) continue;
      return { n, reg, flower, sol, level: g.level, steps: g.steps };
    }
    if (o.minLevel > 1 || o.maxLevel < 3) return generate(seed + 1, n, Object.assign({}, o, { minLevel: 1, maxLevel: 3 }));
    return generate(seed + 7, n, o);
  }

  // ---------- level and daily plans ----------
  const CHAPTERS = [
    { name: 'First Light', from: 1, to: 20 },
    { name: 'Moonrise', from: 21, to: 50 },
    { name: 'Warm Night', from: 51, to: 90 },
    { name: 'Deep Meadow', from: 91, to: 140 },
    { name: 'Midsummer', from: 141, to: 200 }
  ];
  function levelPlan(L) {
    if (L <= 2) return { n: 4, minFlowers: 0, maxFlowers: 0, maxLevel: 1 };
    if (L <= 20) return { n: 5, minFlowers: 0, maxFlowers: 0, maxLevel: L < 10 ? 1 : 2 };
    if (L <= 35) return { n: 5, minFlowers: 1, maxFlowers: 2, maxLevel: 2 };
    if (L <= 50) return { n: 6, minFlowers: 1, maxFlowers: 3, maxLevel: 2 };
    if (L <= 70) return { n: 6, minFlowers: 1, maxFlowers: 4, minLevel: 2, maxLevel: 3 };
    if (L <= 90) return { n: 7, minFlowers: 1, maxFlowers: 4, minLevel: 2, maxLevel: 3 };
    if (L <= 115) return { n: 7, minFlowers: 3, maxFlowers: 5, minLevel: 2, maxLevel: 3 };
    if (L <= 140) return { n: 8, minFlowers: 3, maxFlowers: 5, minLevel: 2, maxLevel: 3 };
    if (L <= 170) return { n: 8, minFlowers: 3, maxFlowers: 6, minLevel: 3, maxLevel: 3 };
    return { n: 9, minFlowers: 3, maxFlowers: 6, minLevel: 3, maxLevel: 3 };
  }
  function level(L) {
    const pl = levelPlan(L);
    return Object.assign(generate(hashStr('glowmeadow-level-' + L), pl.n, pl), { id: 'L' + L });
  }
  // weekday 0 = Sunday
  const DAILY = [
    { n: 9, minFlowers: 3, maxFlowers: 6, minLevel: 3, maxLevel: 3 },
    { n: 6, minFlowers: 3, maxFlowers: 5, maxLevel: 2 },
    { n: 6, minFlowers: 3, maxFlowers: 5, maxLevel: 2 },
    { n: 7, minFlowers: 3, maxFlowers: 5, maxLevel: 3 },
    { n: 7, minFlowers: 3, maxFlowers: 5, minLevel: 2, maxLevel: 3 },
    { n: 8, minFlowers: 3, maxFlowers: 6, minLevel: 2, maxLevel: 3 },
    { n: 8, minFlowers: 3, maxFlowers: 6, minLevel: 3, maxLevel: 3 }
  ];
  function daily(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const pl = DAILY[wd];
    return Object.assign(generate(hashStr('glowmeadow-daily-' + dateStr), pl.n, pl), { id: 'D' + dateStr });
  }

  const api = { rng, hashStr, generate, countSolutions, logicSolve, hint, level, daily, levelPlan, CHAPTERS, nb8, setTranslator };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GM = api;
})(typeof window !== 'undefined' ? window : globalThis);
