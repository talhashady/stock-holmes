// Glowmeadow game: screens, board drawing, input, saving, daily and share.
{
  const $ = id => document.getElementById(id);
  const LAUNCH = '2026-12-15'; // Meadow #1. Change on real launch day.
  const KEY = 'glowmeadow.v1';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- skins ----------
  const SKINS = [
    { name: 'Summer night', at: 0, grass: '#bfe3a0',
      colors: ['#5f8a6c', '#7d72a6', '#4f6f9c', '#a69467', '#6d8546', '#a06a7c', '#3f8580', '#6a7488', '#ad7c4b'],
      names: ['sage', 'lavender', 'dusk blue', 'wheat', 'moss', 'rose', 'teal', 'slate', 'amber'],
      kid: ['green', 'purple', 'blue', 'yellow', 'leafy', 'pink', 'teal', 'grey', 'orange'] },
    { name: 'Autumn leaves', at: 100, grass: '#f2d59b',
      colors: ['#a8573a', '#c08a3e', '#7a5a3a', '#8c7a3a', '#9b4a4a', '#6e6a3a', '#b4703a', '#5f5a4a', '#8a4a6a'],
      names: ['rust', 'gold', 'bark', 'olive', 'berry', 'moss', 'pumpkin', 'stone', 'plum'],
      kid: ['red', 'gold', 'brown', 'olive', 'berry', 'mossy', 'orange', 'stone', 'plum'] },
    { name: 'Snow field', at: 200, grass: '#ffffff',
      colors: ['#8aa6c4', '#a7b8d4', '#6f8fb2', '#b3c2cf', '#7d97a8', '#9aa3c8', '#6e9aa6', '#8890a8', '#a0b0b8'],
      names: ['ice', 'frost', 'glacier', 'mist', 'pine shadow', 'twilight', 'lake', 'slate', 'cloud'],
      kid: ['icy', 'frosty', 'blue', 'misty', 'pine', 'violet', 'lake', 'grey', 'cloud'] },
    { name: 'Desert night', at: 300, grass: '#ffe0a8',
      colors: ['#b0774e', '#c49a62', '#8e5c4a', '#a88a5e', '#7e6a52', '#b86a52', '#9c7c5a', '#6e5a4e', '#c08458'],
      names: ['clay', 'sand', 'canyon', 'dune', 'sage brush', 'terracotta', 'ochre', 'basalt', 'copper'],
      kid: ['clay', 'sandy', 'canyon', 'dune', 'sage', 'red', 'ochre', 'dark', 'copper'] }
  ];

  // ---------- optional art ----------
  // Put image files in assets/ with these names, then list their keys in ART_ON.
  // Anything not listed keeps the drawing made in code, so a missing file never breaks the game.
  const ART_FILES = {
    bud: 'assets/moonflower-bud.png',     // square, transparent, closed bud with stem
    bloom: 'assets/moonflower-open.png',  // square, transparent, open flower, same stem
    grass: 'assets/grass.png',            // square, transparent, small tuft of grass
    background: 'assets/night-cover.jpg'  // home and game background: a real night meadow
  };
  const ART_ON = ['bud', 'bloom', 'grass', 'background']; // art made with Recraft
  const ART = {};
  for (const k of ART_ON) {
    const im = new Image();
    im.onload = () => {
      ART[k] = im;
      if (k === 'background') { $('bgart').style.backgroundImage = 'url(' + ART_FILES[k] + ')'; $('bgart').classList.add('on'); }
      else { draw(); if (screen === 'home') renderHome(); }
    };
    im.src = ART_FILES[k];
  }
  // ---------- firefly collection ----------
  // Each style unlocks when the jar holds enough fireflies. 'classic' is drawn in code.
  const FLIES = [
    { id: 'cream', name: 'Honey', at: 0, file: 'assets/firefly-cream.png', size: 0.84 },
    { id: 'classic', name: 'Lantern', at: 0, file: null, size: 1 },
    { id: 'face', name: 'Sunny', at: 30, file: 'assets/firefly-face.png', size: 0.8 },
    { id: 'fuzzy', name: 'Fluff', at: 80, file: 'assets/firefly-fuzzy.png', size: 0.64 },
    { id: 'navy', name: 'Midnight', at: 150, file: 'assets/firefly-navy.png', size: 0.66 }
  ];
  for (const f of FLIES) if (f.file) {
    const im = new Image();
    im.onload = () => { ART['fly_' + f.id] = im; if (typeof draw === 'function') { draw(); if (screen === 'home') renderHome(); } };
    im.src = f.file;
  }
  // The jar is a wallet: fireflies freed go in, and new firefly friends cost fireflies (f.at).
  const owns = f => f.at === 0 || (S.owned || []).includes(f.id);
  const curFly = () => FLIES.find(f => f.id === S.settings.fly && owns(f)) || FLIES[0];
  const flyImg = () => ART['fly_' + curFly().id] || null;
  function sprite(c, im, x, y, w) {
    const h = w * im.naturalHeight / im.naturalWidth;
    c.drawImage(im, x - w / 2, y - h / 2, w, h);
  }

  // ---------- Playgama Bridge ----------
  // Only the Playgama build loads the Bridge (see glowmeadow-playgama/). It initializes the SDK,
  // reads the save through bridge.storage and sets window.__pgReady before this script runs.
  // Everywhere else (web page, Android app) PG is null and the game uses localStorage.
  const PG = window.__pgReady && window.bridge ? window.bridge : null;
  let pgMuted = false, pgPaused = false;           // platform audio off / platform paused (tab hidden, ad open)
  // ---------- language ----------
  // The platform's language on Playgama, the browser's elsewhere. Strings are English templates;
  // i18n.js holds the other languages (missing lines fall back to English).
  const LANG = (() => {
    let l = '';
    try { l = PG ? PG.platform.language : (navigator.languages && navigator.languages[0]) || navigator.language; } catch (e) { /* ignore */ }
    l = String(l || 'en').toLowerCase().slice(0, 2);
    return window.GM_I18N && window.GM_I18N[l] ? l : 'en';
  })();
  const DICT = LANG === 'en' ? null : window.GM_I18N[LANG];
  function T(s, v) {
    let r = (DICT && DICT[s]) || s;
    if (v) r = r.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
    return r;
  }
  const Tc = w => (DICT && DICT['c:' + w]) || w; // a garden's color word
  if (DICT && GM.setTranslator) GM.setTranslator(T);
  document.documentElement.lang = LANG;
  function pgMsg(m, data) { if (PG) try { PG.platform.sendMessage(m, data); } catch (e) { /* ignore */ } }
  // Product events for Playgama analytics: where players stop, use hints, watch ads.
  // level_started / level_completed are platform messages, which Bridge already records.
  function pgEvent(name, data) { if (PG && PG.analytics) try { PG.analytics.send(name, data || {}); } catch (e) { /* ignore */ } }
  // Rewarded ad for an extra hint. The reward is given only after the state reaches 'rewarded'.
  const canReward = () => { try { return !!(PG && PG.advertisement.isRewardedSupported); } catch (e) { return false; } };
  let rewardCb = null, rewardEarned = false;
  if (PG) try {
    PG.advertisement.on(PG.EVENT_NAME.REWARDED_STATE_CHANGED, st => {
      if (st === 'rewarded') rewardEarned = true;
      if (st === 'closed' || st === 'failed') {
        const cb = rewardCb; rewardCb = null;
        if (cb) cb(rewardEarned, st);
        rewardEarned = false;
      }
    });
  } catch (e) { /* ignore */ }
  function showRewarded(placement, cb) {
    rewardCb = cb; rewardEarned = false;
    try { PG.advertisement.showRewarded(placement); } catch (e) { rewardCb = null; cb(false, 'failed'); }
  }
  function adBreak() { if (PG) try { if (PG.advertisement.isInterstitialSupported) PG.advertisement.showInterstitial('level_completed'); } catch (e) { /* ignore */ } }

  // ---------- storage ----------
  const blank = () => ({ v: 1, levels: {}, daily: { solved: {}, streak: 0, last: null, freeze: null }, jar: 0, hintsDay: {}, settings: { sound: true, glow: true, skin: 0, fly: 'cream', sfxV: 1 }, cur: {}, events: [], tutDone: false });
  let S = blank();
  function load() {
    let raw = null;
    if (PG) raw = window.__pgSave == null ? null : window.__pgSave;
    else try { raw = localStorage.getItem(KEY); } catch (e) { /* storage unavailable */ }
    try { if (raw) S = Object.assign(blank(), typeof raw === 'string' ? JSON.parse(raw) : raw); } catch (e) { /* bad save */ }
    // Sound used to be off by default. Turn it on once for saves that never chose it.
    if (S.settings.sfxV !== 1) { S.settings.sound = true; S.settings.sfxV = 1; }
    if (S.tutDone === undefined) S.tutDone = Object.keys(S.levels).length > 0 || Object.keys(S.daily.solved).length > 0;
    // Fireflies used to unlock at a total; now they are bought. Old saves keep the firefly they were
    // using and pay for it once; the lifetime total keeps the meadow skins they had.
    if (!Array.isArray(S.owned)) {
      S.total = S.jar; S.owned = [];
      const cur = FLIES.find(f => f.id === S.settings.fly);
      if (cur && cur.at > 0 && S.jar >= cur.at) { S.owned.push(cur.id); S.jar -= cur.at; }
    }
    if (typeof S.total !== 'number') S.total = S.jar;
    // The guided tutorial with Sunny is new: show it once to everyone, old saves included.
    if (S.tutV !== 2) { S.tutV = 2; S.tutDone = false; delete S.cur.L1; }
  }
  let saveT = 0;
  function writeSave() {
    saveT = 0;
    if (PG) { PG.storage.set([KEY], [JSON.stringify(S)]).catch(() => {}); return; }
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
  }
  // Saves are batched: on Playgama a burst of moves becomes one storage write.
  function save() { clearTimeout(saveT); saveT = setTimeout(writeSave, PG ? 1500 : 150); }
  function flushSave() { if (saveT) { clearTimeout(saveT); writeSave(); } }
  function track(name, props) {
    S.events.push(Object.assign({ e: name, t: Date.now() }, props || {}));
    const cap = PG ? 100 : 500;
    if (S.events.length > cap) S.events.splice(0, S.events.length - cap);
    save();
  }

  // ---------- dates ----------
  const pad = x => String(x).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const dayNum = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const fromNum = k => { const d = new Date(k * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
  const today = () => ymd(new Date());
  const meadowNo = s => dayNum(s) - dayNum(LAUNCH) + 1;
  const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const weekday = s => WEEK[new Date(dayNum(s) * 864e5).getUTCDay()];
  const fmt = ms => { const t = Math.floor(ms / 1000); return Math.floor(t / 60) + ':' + pad(t % 60); };

  function currentStreak() {
    const d = S.daily, t = dayNum(today());
    if (!d.last) return 0;
    const gap = t - dayNum(d.last);
    if (gap <= 1) return d.streak;
    if (gap === 2 && (!d.freeze || t - dayNum(d.freeze) >= 7)) return d.streak;
    return 0;
  }

  // ---------- puzzles ----------
  const cache = {};
  function puzzle(id) {
    if (!cache[id]) cache[id] = id[0] === 'D' ? GM.daily(id.slice(1)) : GM.level(+id.slice(1));
    return cache[id];
  }
  const skin = () => SKINS[S.settings.skin] || SKINS[0];
  const nextLevel = () => { for (let L = 1; L <= 200; L++) if (!S.levels[L]) return L; return 200; };
  const chapterOf = L => GM.CHAPTERS.findIndex(c => L >= c.from && L <= c.to);

  // ---------- sound ----------
  let ac = null, amb = null;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    if (ac && !ac.onstatechange) ac.onstatechange = () => bgm();
    if (ac && ac.state === 'suspended' && !pgMuted && !pgPaused) ac.resume().catch(() => {});
    return ac;
  }
  function tone(freq, when, dur, vol, type) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, a.currentTime + when);
    g.gain.linearRampToValueAtTime(vol, a.currentTime + when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + when + dur);
    o.connect(g).connect(a.destination);
    o.start(a.currentTime + when); o.stop(a.currentTime + when + dur + 0.05);
  }
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  // ---------- sound effects ----------
  // The game plays recorded sounds and music (see "recorded sounds and music" below). The effects
  // synthesized here are only a backup, for when the files can't load (a page opened from disk).
  // A soft echo bus gives the "open meadow at night" feel.
  const sfx = { bus: null, echo: null, noise: null };
  function sfxOut() {
    const a = audio(); if (!a) return null;
    if (!sfx.bus) {
      sfx.bus = a.createGain(); sfx.bus.gain.value = 0.9; sfx.bus.connect(a.destination);
      const d = a.createDelay(1), fb = a.createGain(), lp = a.createBiquadFilter(), wet = a.createGain();
      d.delayTime.value = 0.23; fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 2600; wet.gain.value = 0.3;
      d.connect(lp).connect(fb).connect(d); lp.connect(wet).connect(sfx.bus);
      sfx.echo = a.createGain(); sfx.echo.connect(d);
      const buf = a.createBuffer(1, a.sampleRate, a.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      sfx.noise = buf;
    }
    return a;
  }
  // one note: frequency (or [from, to] glide), start offset, length, volume, wave, echo amount
  function note(f, when, dur, vol, type, echo) {
    const a = sfxOut(); if (!a) return;
    const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    if (Array.isArray(f)) { o.frequency.setValueAtTime(f[0], t); o.frequency.exponentialRampToValueAtTime(f[1], t + dur * 0.9); } else o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.015, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(sfx.bus); if (echo) { const e = a.createGain(); e.gain.value = echo; g.connect(e).connect(sfx.echo); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  // filtered noise: rustles, pops and whooshes
  function hiss(when, dur, vol, filt, f0, f1, q) {
    const a = sfxOut(); if (!a) return;
    const t = a.currentTime + when, src = a.createBufferSource(), bp = a.createBiquadFilter(), g = a.createGain();
    src.buffer = sfx.noise; bp.type = filt || 'bandpass'; bp.Q.value = q || 1.2;
    bp.frequency.setValueAtTime(f0, t); if (f1) bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(sfx.bus); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }
  function bell(f, when, vol, echo) { // sine with a glassy overtone
    note(f, when, 1.1, vol, 'sine', echo); note(f * 2.76, when, 0.35, vol * 0.35, 'sine', echo); note(f * 5.4, when, 0.12, vol * 0.12, 'sine');
  }
  // ---------- recorded sounds and music ----------
  // Effects: CC0 recordings by Kenney, OpenGameArt and Freesound authors. Music: original pieces
  // played on recorded orchestra instruments (VSCO-2, CC0). audio-src/render.py makes the files.
  const REC = { buf: {}, started: false, bgm: null, amb: null, intro: null };
  const REC_FILES = ['music-intro', 'music-play', 'night-crickets', 'sfx-win', 'sfx-release', 'sfx-place', 'sfx-tink-1', 'sfx-tink-2', 'sfx-tink-3', 'sfx-tink-4',
    'sfx-wiggle', 'sfx-grass', 'sfx-clear', 'sfx-clash', 'sfx-bloom', 'sfx-undo', 'sfx-reset', 'sfx-hint', 'sfx-pick', 'sfx-locked', 'sfx-tap', 'sfx-open'];
  function loadRecordings() {
    if (REC.started || !window.fetch || location.protocol === 'file:') return; // from disk, browsers refuse to load files: keep the backup
    const a = audio(); if (!a) return;
    REC.started = true;
    for (const n of REC_FILES) {
      fetch('assets/audio/' + n + '.mp3')
        .then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
        .then(b => new Promise((ok, no) => a.decodeAudioData(b, ok, no)))
        .then(buf => { REC.buf[n] = buf; if (n === 'music-play' || n === 'night-crickets') bgm(); })
        .catch(() => { /* keep the synthesized backup for this one */ });
    }
  }
  // play a recording; returns null when it isn't loaded, so the caller can fall back
  function rec(name, o) {
    const b = REC.buf[name]; if (!b) return null;
    const a = sfxOut(); if (!a) return null;
    o = o || {};
    const src = a.createBufferSource(), g = a.createGain(), t = a.currentTime + (o.when || 0);
    src.buffer = b; src.playbackRate.value = o.rate || 1;
    g.gain.setValueAtTime(o.vol == null ? 1 : o.vol, a.currentTime);
    src.connect(g).connect(sfx.bus);
    if (o.echo) { const e = a.createGain(); e.gain.value = o.echo; g.connect(e).connect(sfx.echo); }
    if (o.loop) { src.loop = true; src.start(t); } else src.start(t, o.offset || 0, o.dur);
    return { src, g };
  }
  function fadeTo(r, vol, secs) { const t = ac.currentTime; r.g.gain.cancelScheduledValues(t); r.g.gain.setValueAtTime(r.g.gain.value, t); r.g.gain.linearRampToValueAtTime(vol, t + secs); }
  function fadeStop(r, secs) { fadeTo(r, 0, secs); try { r.src.stop(ac.currentTime + secs + 0.05); } catch (e) { /* already stopped */ } }
  const MUSIC_VOL = 0.3;
  // background music and crickets: on whenever sound is on and the game is in view (not during the intro)
  function bgm() {
    const on = !!(S.settings.sound && !pgMuted && !pgPaused && !document.hidden && ac && ac.state === 'running');
    const music = on && S.settings.music !== false && !intro.on;
    if (REC.bgm && !music) { fadeStop(REC.bgm, 0.8); REC.bgm = null; }
    if (music && !REC.bgm) { const r = rec('music-play', { loop: true, vol: 0 }); if (r) { fadeTo(r, MUSIC_VOL, 2.5); REC.bgm = r; } }
    if (REC.amb && !on) { fadeStop(REC.amb, 0.5); REC.amb = null; }
    if (on && !REC.amb) { const r = rec('night-crickets', { loop: true, vol: 0 }); if (r) { fadeTo(r, 0.16, 2); REC.amb = r; } }
  }
  function duck(secs) { // music steps aside for the win tune
    if (!REC.bgm) return;
    const g = REC.bgm.g.gain, t = ac.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.06, t + 0.2);
    g.setValueAtTime(0.06, t + secs); g.linearRampToValueAtTime(MUSIC_VOL, t + secs + 2);
  }
  const RECPLAY = {
    grass: () => rec('sfx-grass', { vol: 0.45, rate: 0.92 + Math.random() * 0.16 }),
    clear: () => rec('sfx-clear', { vol: 0.5 }),
    place: k => rec('sfx-place', { offset: Math.min(k, 9) * 1.5, dur: 1.45, vol: 0.8 }),
    clash: () => rec('sfx-clash', { vol: 0.4 }),
    bloom: () => rec('sfx-bloom', { vol: 0.5, echo: 0.3 }),
    undo: () => rec('sfx-undo', { vol: 0.6 }),
    reset: () => rec('sfx-reset', { vol: 0.4 }),
    hint: () => rec('sfx-hint', { vol: 0.5, echo: 0.3 }),
    win: () => { const r = rec('sfx-win', { vol: 0.85 }); if (r) duck(3); return r; },
    knock: () => [0.2, 0.46, 0.73].map((w, i) => rec('sfx-tink-' + (i + 1), { when: w, vol: 0.5, echo: 0.3 }))[0],
    open: () => { const r = rec('sfx-open', { vol: 0.7 }); if (r) rec('sfx-bloom', { when: 0.08, vol: 0.3 }); return r; },
    pick: () => rec('sfx-pick', { vol: 0.6 }),
    locked: () => rec('sfx-locked', { vol: 0.5 }),
    tink: () => rec('sfx-tink-' + (1 + (Math.random() * 4 | 0)), { vol: 0.55, rate: 0.9 + Math.random() * 0.25, echo: 0.25 }),
    wiggle: k => rec('sfx-wiggle', { vol: 0.7, rate: 1 + k * 0.12 }),
    release: () => rec('sfx-release', { vol: 0.85 }),
    tap: () => rec('sfx-tap', { vol: 0.4 })
  };
  const SFX = {
    grass() { hiss(0, 0.09, 0.07, 'bandpass', 3200, 1800, 0.8); hiss(0.03, 0.07, 0.04, 'bandpass', 5200, 3000, 1.5); },
    clear() { note([700, 420], 0, 0.09, 0.05, 'triangle'); },
    place(k) { const f = 523.25 * Math.pow(2, PENTA[Math.min(k, 9)] / 12); bell(f, 0, 0.11, 0.5); note(f * 2, 0.06, 0.25, 0.025, 'sine', 0.6); },
    clash() { note([330, 247], 0, 0.16, 0.07, 'triangle'); note([262, 196], 0.13, 0.22, 0.06, 'triangle'); },
    bloom() { [0, 4, 7].forEach((st, i) => bell(1046.5 * Math.pow(2, st / 12), 0.12 + i * 0.07, 0.05, 0.7)); hiss(0.1, 0.35, 0.025, 'highpass', 7000); },
    undo() { note([520, 360], 0, 0.14, 0.06, 'sine', 0.2); hiss(0, 0.12, 0.03, 'bandpass', 1400, 700); },
    reset() { hiss(0, 0.45, 0.06, 'bandpass', 900, 3500, 0.9); note([660, 330], 0.05, 0.35, 0.05, 'sine', 0.3); },
    hint() { [0, 7, 12, 16, 19].forEach((st, i) => note(1174.7 * Math.pow(2, st / 12), i * 0.06, 0.5, 0.035, 'sine', 0.8)); hiss(0, 0.5, 0.02, 'highpass', 6000); },
    win() {
      [0, 4, 7, 12, 16].forEach((st, i) => bell(392 * Math.pow(2, st / 12), i * 0.11, 0.08, 0.6));
      [24, 28, 31, 36, 31, 36].forEach((st, i) => note(392 * Math.pow(2, st / 12), 0.65 + i * 0.09, 0.4, 0.025, 'sine', 0.9));
      hiss(0.6, 1.2, 0.025, 'highpass', 8000);
    },
    knock() { [0.2, 0.46, 0.73].forEach((t, i) => { const f = 2093 + i * 90; note(f, t, 0.18, 0.05, 'sine', 0.3); note(f * 2.41, t, 0.07, 0.02, 'sine'); }); },
    open() {
      note([620, 190], 0, 0.09, 0.12, 'sine'); hiss(0, 0.05, 0.12, 'highpass', 2500);
      hiss(0.06, 0.4, 0.06, 'bandpass', 500, 4000, 1.5);
      [12, 16, 19, 24].forEach((st, i) => note(880 * Math.pow(2, st / 12), 0.15 + i * 0.05, 0.35, 0.03, 'sine', 0.8));
    },
    pick() { note([520, 1040], 0, 0.12, 0.07, 'sine', 0.3); note(1560, 0.08, 0.2, 0.025, 'sine', 0.5); },
    locked() { note([180, 120], 0, 0.15, 0.09, 'sine'); hiss(0, 0.06, 0.04, 'lowpass', 400); },
    tink() { const f = 2300 + Math.random() * 500; note(f, 0, 0.16, 0.05, 'sine', 0.35); note(f * 2.6, 0, 0.06, 0.018, 'sine'); hiss(0, 0.03, 0.03, 'highpass', 5000); },
    wiggle(k) { hiss(0, 0.18, 0.07, 'bandpass', 700, 300, 2); note([260 + k * 90, 200 + k * 90], 0.02, 0.2, 0.06, 'triangle', 0.2); note(1800 + k * 300, 0.05, 0.12, 0.03, 'sine', 0.3); },
    release() {
      note([700, 180], 0, 0.1, 0.14, 'sine'); hiss(0, 0.06, 0.14, 'highpass', 2500); hiss(0.08, 0.6, 0.06, 'bandpass', 400, 5000, 1.2);
      [0, 4, 7, 12, 16, 19, 24].forEach((st, i) => bell(440 * Math.pow(2, st / 12), 0.2 + i * 0.07, 0.07, 0.7));
      [12, 16, 19].forEach(st => note(220 * Math.pow(2, st / 12), 0.2, 1.6, 0.03, 'triangle', 0.5));
      hiss(0.4, 1.4, 0.03, 'highpass', 8000);
    },
    tap() { note([1500, 1100], 0, 0.035, 0.03, 'triangle'); }
  };
  // Phones only allow sound after a touch: wake the audio on the first one.
  // iPhones also mute web audio with the silent switch unless the page asks for playback.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not supported */ }
  function unlockAudio() {
    if (!S.settings.sound || pgMuted || pgPaused) return;
    const a = audio(); if (!a) return;
    const b = a.createBuffer(1, 1, 22050), src = a.createBufferSource(); src.buffer = b; src.connect(a.destination); src.start(0);
  }
  addEventListener('pointerdown', unlockAudio, { passive: true });
  addEventListener('keydown', unlockAudio);
  function syncSnd() {
    const on = !!S.settings.sound;
    for (const b of document.querySelectorAll('.sndbtn')) { b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? T('Sound on. Tap to mute') : T('Sound off. Tap to turn on')); b.classList.toggle('off', !on); }
  }
  function setSound(on) {
    S.settings.sound = on; save(); ambient(on); syncSnd(); if (!on) suspenseStop(0.2); bgm();
    if (on) { unlockAudio(); play('pick'); }
  }
  // ---------- opening music: a low drone, a heartbeat and a music box that speed up with each tap ----------
  const music = { nodes: null, timer: 0, step: 0, level: 0 };
  const DRONE = [55, 55.35, 82.41];
  function suspenseStart() {
    if (music.nodes || REC.intro || !S.settings.sound || pgMuted || pgPaused) return;
    const r = rec('music-intro', { loop: true, vol: 0 });
    if (r) { fadeTo(r, 0.6, 0.8); REC.intro = r; return; }
    const a = sfxOut(); if (!a) return;
    const g = a.createGain(), lp = a.createBiquadFilter(), t = a.currentTime;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.085, t + 1.2); g.connect(sfx.bus);
    lp.type = 'lowpass'; lp.frequency.value = 380; lp.connect(g);
    const oscs = DRONE.map(f => { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t); return o; });
    music.nodes = { g, lp, oscs }; music.step = 0;
    const SEQ = [69, 72, 76, 72, 71, 74, 77, 74]; // A minor music box
    const tick = () => {
      if (!music.nodes) return;
      const m = SEQ[music.step % SEQ.length] + music.level * 2;
      bell(440 * Math.pow(2, (m - 69) / 12), 0, 0.035, 0.6);
      if (music.step % 4 === 0) { note([95, 42], 0, 0.2, 0.14, 'sine'); note([85, 38], 0.24, 0.18, 0.09, 'sine'); } // heartbeat
      music.step++;
      music.timer = setTimeout(tick, Math.max(150, 360 - music.level * 80));
    };
    tick();
  }
  function suspenseLevel(k) {
    music.level = k;
    if (REC.intro) { REC.intro.src.playbackRate.linearRampToValueAtTime(Math.pow(2, k * 2 / 12), ac.currentTime + 0.4); return; } // faster and higher
    if (!music.nodes || !ac) return;
    const t = ac.currentTime;
    music.nodes.lp.frequency.linearRampToValueAtTime(380 + k * 520, t + 0.4);
    music.nodes.oscs.forEach((o, i) => o.frequency.linearRampToValueAtTime(DRONE[i] * Math.pow(2, k * 2 / 12), t + 0.4));
  }
  function suspenseStop(fade) {
    if (REC.intro) { fadeStop(REC.intro, fade || 0.5); REC.intro = null; }
    clearTimeout(music.timer);
    if (!music.nodes || !ac) { music.nodes = null; return; }
    const { g, oscs } = music.nodes, t = ac.currentTime, f = fade || 0.5;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + f);
    oscs.forEach(o => o.stop(t + f + 0.05));
    music.nodes = null; music.level = 0;
  }
  function play(name, arg) { if (S.settings.sound && !pgMuted && !pgPaused) try { if (!(RECPLAY[name] && RECPLAY[name](arg))) SFX[name](arg); } catch (e) { /* audio unavailable */ } }
  function chime(k) { play('place', k); }
  function bloomChord() { play('win'); }
  function ambient(on) {
    if (!on) { if (amb) { clearInterval(amb); amb = null; } return; }
    if (amb) return;
    amb = setInterval(() => {
      if (!ac || ac.state !== 'running') return; // wait for the first tap to start audio
      if (REC.amb || !S.settings.sound || pgMuted || pgPaused || document.hidden || Math.random() < 0.35) return;
      const f = 4200 + Math.random() * 500, n = 2 + (Math.random() * 3 | 0);
      for (let i = 0; i < n; i++) note(f, i * 0.065, 0.045, 0.01, 'triangle', 0.4);
    }, 1500);
  }

  // ---------- background: a living meadow ----------
  // Fireflies wander and blink on a canvas behind the page. burst(x, y) throws sparks for wins.
  const meadow = { cv: $('sky'), flies: [], sparks: [], w: 0, h: 0, dpr: 1, glow: null, raf: 0 };
  {
    const r = GM.rng(7);
    for (let i = 0; i < 26; i++) meadow.flies.push({ x: r(), y: 0.35 + r() * 0.65, a: r() * 6.28, sp: 0.00004 + r() * 0.00006, ph: r() * 6.28, rate: 0.6 + r() * 0.9, s: 0.6 + r() * 0.8 });
    const g = document.createElement('canvas'); g.width = g.height = 64;
    const gc = g.getContext('2d'), rg = gc.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(255,250,210,1)'); rg.addColorStop(0.18, 'rgba(255,224,120,.9)'); rg.addColorStop(0.45, 'rgba(255,200,80,.25)'); rg.addColorStop(1, 'rgba(255,200,80,0)');
    gc.fillStyle = rg; gc.fillRect(0, 0, 64, 64); meadow.glow = g;
  }
  function ambSize() {
    meadow.dpr = Math.min(2, devicePixelRatio || 1); meadow.w = innerWidth; meadow.h = innerHeight;
    meadow.cv.width = meadow.w * meadow.dpr; meadow.cv.height = meadow.h * meadow.dpr;
    if (reduceMotion) ambDraw(performance.now(), 0);
  }
  let ambLast = 0;
  function ambDraw(now, dt) {
    const c = meadow.cv.getContext('2d'), W = meadow.w, H = meadow.h;
    c.setTransform(meadow.dpr, 0, 0, meadow.dpr, 0, 0); c.clearRect(0, 0, W, H);
    c.globalCompositeOperation = 'lighter';
    for (const f of meadow.flies) {
      f.a += (Math.sin(now / 1700 + f.ph * 3) * 0.9) * dt / 1000;
      f.x += Math.cos(f.a) * f.sp * dt; f.y += Math.sin(f.a) * f.sp * dt * 0.7;
      if (f.x < -0.05) f.x = 1.05; if (f.x > 1.05) f.x = -0.05;
      if (f.y < 0.3) f.a = Math.abs(f.a) % 3.14; if (f.y > 1.02) f.a = -Math.abs(f.a) % 3.14;
      const blink = reduceMotion ? 0.7 : Math.pow(0.5 + 0.5 * Math.sin(now / 1000 * f.rate + f.ph), 2.2);
      const R = (10 + 16 * blink) * f.s;
      c.globalAlpha = 0.15 + 0.85 * blink;
      c.drawImage(meadow.glow, f.x * W - R, f.y * H - R, R * 2, R * 2);
    }
    for (let i = meadow.sparks.length - 1; i >= 0; i--) {
      const p = meadow.sparks[i]; p.t += dt;
      if (p.t > p.life) { meadow.sparks.splice(i, 1); continue; }
      p.vy += 0.00025 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = 1 - p.t / p.life, R = p.r * (0.4 + k);
      c.globalAlpha = k; c.drawImage(meadow.glow, p.x - R, p.y - R, R * 2, R * 2);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  function ambLoop(now) {
    const dt = Math.min(50, now - (ambLast || now)); ambLast = now;
    if (!document.hidden && !pgPaused) ambDraw(now, dt);
    meadow.raf = requestAnimationFrame(ambLoop);
  }
  function burst(x, y, n) {
    if (reduceMotion) return;
    const r = Math.random;
    for (let i = 0; i < (n || 46); i++) { const a = r() * 6.28, v = 0.12 + r() * 0.38; meadow.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.25, t: 0, life: 900 + r() * 900, r: 8 + r() * 14 }); }
  }
  addEventListener('resize', ambSize); ambSize();
  if (!reduceMotion) meadow.raf = requestAnimationFrame(ambLoop);

  // ---------- the corner jar ----------
  // A firefly lives in the jar and knocks on the glass now and then (home screen only).
  // Tapping the jar lets it out and opens the firefly picker.
  function flyThumb(f, px) {
    if (f.file) return '<img src="' + f.file + '" alt="" width="' + px + '" height="' + px + '">';
    return '<canvas data-classic width="' + px * 2 + '" height="' + px * 2 + '" style="width:' + px + 'px;height:' + px + 'px"></canvas>';
  }
  function paintClassic(root) {
    for (const cvs of root.querySelectorAll('canvas[data-classic]')) {
      const c = cvs.getContext('2d'), w = cvs.width; c.clearRect(0, 0, w, w);
      drawFirefly(c, w / 2, w / 2, w * 1.5, 0.75, false, 1, true);
    }
  }
  function updateJar() {
    const f = curFly(), j = $('jar');
    j.querySelector('.jfly').innerHTML = flyThumb(f, 30); paintClassic(j);
    j.querySelector('.jcount').textContent = S.jar;
    j.classList.toggle('new', !!S.newFly);
    j.setAttribute('aria-label', T('Firefly jar, {n} fireflies. Change your firefly', { n: S.jar }));
    const m = document.querySelector('.moon');
    if (!m) return;
    if (f.file) { m.classList.add('art'); m.innerHTML = '<img src="' + f.file + '" alt="" style="width:100%;height:100%;object-fit:contain">'; }
    else { m.classList.add('art'); m.innerHTML = flyThumb(f, 64); paintClassic(m); }
  }
  let knockT = 0;
  function knockLater() {
    clearTimeout(knockT);
    knockT = setTimeout(() => {
      const j = $('jar');
      if (screen === 'home' && !intro.on && !document.hidden && !$('dlg').classList.contains('on') && !j.classList.contains('open') && !reduceMotion) {
        j.style.setProperty('--dir', Math.random() < 0.5 ? -1 : 1);
        j.classList.remove('knock'); void j.offsetWidth; j.classList.add('knock');
        play('knock');
        setTimeout(() => j.classList.remove('knock'), 1100);
      }
      knockLater();
    }, 3200 + Math.random() * 3800);
  }
  function flyDialog() {
    const tiles = FLIES.map(f => {
      const have = owns(f), on = f.id === curFly().id, afford = !have && S.jar >= f.at;
      return '<button class="flytile' + (on ? ' on' : '') + (have ? '' : ' locked') + (afford ? ' afford' : '') + '" data-fly="' + f.id + '"' +
        ' aria-label="' + f.name + (have ? (on ? T(', chosen') : T(', yours')) : T(', costs {n} fireflies', { n: f.at })) + '">' +
        '<span class="ft">' + flyThumb(f, 56) + '</span><b>' + f.name + '</b>' +
        '<small>' + (have ? (on ? T('chosen') : T('tap to pick')) : afford ? T('Buy: {n} ✦', { n: f.at }) : f.at + ' ✦') + '</small></button>';
    }).join('');
    const next = FLIES.filter(f => !owns(f)).sort((x, y) => x.at - y.at)[0];
    const spent = FLIES.filter(f => f.at > 0 && owns(f)).reduce((t, f) => t + f.at, 0);
    const line = !next ? T('you have every firefly!') : S.jar >= next.at ? T('you can buy {name}!', { name: next.name }) : T('{n} more to buy {name}', { n: next.at - S.jar, name: next.name });
    dialog('<h2>' + T('Your fireflies') + '</h2><p class="jarline">' + T('<b>{n}</b> ✦ fireflies to spend', { n: S.jar }) + ' · ' + line + '</p>' +
      '<p class="sums">' + T('Freed <b>{a}</b> − spent <b>{b}</b> = <b>{c}</b> left', { a: S.total, b: spent, c: S.jar }) + '</p>' +
      '<div class="flygrid">' + tiles + '</div>' +
      '<p class="note">' + T('Every puzzle you solve adds one firefly for each row. Spend them on new firefly friends.') + '</p><div class="row"><button class="main" id="fDone">' + T('Done') + '</button></div>', p => {
      paintClassic(p);
      p.querySelector('#fDone').onclick = closeDialog;
      for (const b of p.querySelectorAll('.flytile')) b.onclick = () => {
        const f = FLIES.find(x => x.id === b.dataset.fly);
        if (!owns(f)) {
          if (S.jar < f.at) { play('locked'); toast(T('Free {n} more fireflies to buy {name}', { n: f.at - S.jar, name: f.name })); return; }
          if (!b.dataset.sure) { // ask once: tap again to spend
            b.dataset.sure = 1; b.querySelector('small').textContent = T('Tap again to buy'); play('tap');
            setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.querySelector('small').textContent = T('Buy: {n} ✦', { n: f.at }); } }, 3000);
            return;
          }
          S.jar -= f.at; S.owned.push(f.id); S.settings.fly = f.id; S.newFly = null; save(); flushSave(); updateJar(); draw(); // spending is saved at once
          const r = b.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 40); play('bloom');
          toast(T('{name} is yours!', { name: f.name })); track('buy_fly', { fly: f.id, cost: f.at }); pgEvent('item_bought', { item_id: f.id, price: f.at, currency: 'fireflies' });
          flyDialog(); return;
        }
        S.settings.fly = f.id; save(); updateJar(); draw();
        for (const t of p.querySelectorAll('.flytile')) { const sel = t === b; t.classList.toggle('on', sel); const sm = t.querySelector('small'); if (!t.classList.contains('locked')) sm.textContent = sel ? 'chosen' : 'tap to pick'; }
        play('pick');
      };
    });
  }
  $('jar').onclick = () => {
    const j = $('jar');
    if (j.classList.contains('open')) return;
    S.newFly = null; save();
    j.classList.remove('knock'); j.classList.add('open');
    const r = j.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height * 0.3, 26);
    play('open');
    setTimeout(flyDialog, reduceMotion ? 0 : 480);
  };
  new MutationObserver(() => { if (!$('dlg').classList.contains('on')) { $('jar').classList.remove('open'); updateJar(); } }).observe($('dlg'), { attributes: true, attributeFilter: ['class'] });
  knockLater();
  for (const b of document.querySelectorAll('.sndbtn')) b.onclick = () => setSound(!S.settings.sound);
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b && !b.closest('.tools') && !b.matches('#jar,.flytile,.sndbtn')) play('tap');
  });

  // ---------- screens and dialogs ----------
  let screen = 'home';
  function show(name) {
    // leaving level 1 halfway through the tutorial counts as done with it: no more auto-starts
    if (name !== 'game' && G && G.tut) { G.tut = null; S.tutDone = true; save(); }
    screen = name;
    for (const s of ['home', 'game', 'levels']) $(s).classList.toggle('on', s === name);
    document.body.dataset.screen = name;
    if (name !== 'game') $('hand').style.display = 'none';
    if (name === 'home') renderHome();
    if (name === 'levels') renderLevels();
    if (name === 'game') requestAnimationFrame(resize);
    window.scrollTo(0, 0);
  }
  function dialog(html, onOpen) {
    $('panel').innerHTML = html;
    $('dlg').classList.add('on');
    if (onOpen) onOpen($('panel'));
    const f = $('panel').querySelector('button'); if (f) f.focus({ preventScroll: true }); $('panel').scrollTop = 0;
  }
  function closeDialog() { $('dlg').classList.remove('on'); }
  $('dlg').addEventListener('click', e => { if (e.target.id === 'dlg') closeDialog(); });
  addEventListener('contextmenu', e => { if (!e.target.closest('textarea,input')) e.preventDefault(); });
  addEventListener('keydown', e => {
    // Playgama reserves Esc for leaving full screen, so it does nothing there.
    if (e.key === 'Escape' && !PG) { if ($('dlg').classList.contains('on')) closeDialog(); else if (document.body.classList.contains('clip')) setClip(false); }
  });
  let toastT = 0;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(() => { t.style.display = 'none'; }, 2200);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
  }

  function rulesDialog() {
    dialog('<h2>' + T('How to play') + '</h2><p>' + T('Release one firefly into each row, each column and each colored patch of the meadow.') + '</p><ol>' +
      '<li>' + T('One firefly in every row.') + '</li><li>' + T('One firefly in every column.') + '</li><li>' + T('One firefly in every patch.') + '</li>' +
      '<li>' + T('Fireflies are shy: they never touch, not even at the corners.') + '</li>' +
      '<li>' + T('Every moonflower needs a firefly right next to it to bloom. A moonflower cell can never hold a firefly.') + '</li></ol>' +
      '<p>' + T('<b>Controls:</b> tap a spot once for a firefly, twice for grass (a reminder that no firefly goes there), three times to clear. Drag to grow grass on many spots. Keyboard: arrow keys move, space taps.') + '</p>' +
      '<div class="row"><button class="main" id="dOk">' + T('Got it') + '</button><button id="dTut">' + T('Play the tutorial') + '</button></div>', p => {
      p.querySelector('#dOk').onclick = closeDialog;
      p.querySelector('#dTut').onclick = () => { closeDialog(); S.tutDone = false; delete S.cur.L1; save(); openLevel(1); };
    });
  }
  function settingsDialog() {
    const sk = SKINS.map((k, i) => '<option value="' + i + '"' + (S.total < k.at ? ' disabled' : '') + (i === S.settings.skin ? ' selected' : '') + '>' + T(k.name) + (S.total < k.at ? ' ' + T('(after {n} fireflies freed)', { n: k.at }) : '') + '</option>').join('');
    const onOff = v => v ? T('On') : T('Off');
    dialog('<h2>' + T('Settings') + '</h2>' +
      '<div class="setting"><span>' + T('Sound') + '</span><button class="toggle" id="sSound" aria-pressed="' + S.settings.sound + '">' + onOff(S.settings.sound) + '</button></div>' +
      '<div class="setting"><span>' + T('Music') + '</span><button class="toggle" id="sMusic" aria-pressed="' + (S.settings.music !== false) + '">' + onOff(S.settings.music !== false) + '</button></div>' +
      '<div class="setting"><span>' + T('Show broken rules in red') + '</span><button class="toggle" id="sGlow" aria-pressed="' + S.settings.glow + '">' + onOff(S.settings.glow) + '</button></div>' +
      '<div class="setting"><label for="sSkin">' + T('Meadow skin') + '</label><select id="sSkin">' + sk + '</select></div>' +
      '<div class="setting"><span>' + T('Clip mode (hides buttons for screen recording)') + '</span><button class="toggle" id="sClip">' + T('Start') + '</button></div>' +
      '<div class="setting"><span>' + T('Play log (for testing)') + '</span><button class="toggle" id="sLog">' + T('Copy') + '</button></div>' +
      '<div class="setting"><span>' + T('<b>Start over</b> from level 1, with the intro and tutorial (your fireflies and settings stay)') + '</span><button class="toggle" id="sStart">' + T('Start over') + '</button></div>' +
      '<div class="setting"><span>' + T('Reset all progress') + '</span><button class="toggle" id="sReset">' + T('Reset') + '</button></div>' +
      '<div class="row"><button class="main" id="dOk">' + T('Done') + '</button></div>', p => {
      const tg = (id, key) => p.querySelector(id).onclick = e => {
        S.settings[key] = S.settings[key] === false ? true : !S.settings[key]; e.target.setAttribute('aria-pressed', S.settings[key]); e.target.textContent = onOff(S.settings[key]);
        if (key === 'sound') { ambient(S.settings.sound); syncSnd(); if (S.settings.sound) chime(2); else suspenseStop(0.2); }
        bgm();
        save(); draw();
      };
      tg('#sSound', 'sound'); tg('#sMusic', 'music'); tg('#sGlow', 'glow');
      p.querySelector('#sSkin').onchange = e => { S.settings.skin = +e.target.value; save(); draw(); renderHome(); };
      p.querySelector('#sClip').onclick = () => { closeDialog(); setClip(true); };
      p.querySelector('#sLog').onclick = async () => { toast(await copy(JSON.stringify(S.events)) ? T('Play log copied') : T('Copy was blocked')); };
      p.querySelector('#sStart').onclick = e => {
        if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = T('Tap again'); return; }
        // back to level 1: levels and the puzzle in progress are cleared, the jar and settings are kept
        S.levels = {}; S.cur = {}; S.tutDone = false; S.autoL1 = false; save(); closeDialog(); show('home'); showIntro(firstSteps);
      };
      p.querySelector('#sReset').onclick = e => {
        if (e.target.dataset.sure) { const st = S.settings; S = blank(); S.settings = st; save(); closeDialog(); show('home'); showIntro(firstSteps); }
        else { e.target.dataset.sure = 1; e.target.textContent = T('Tap again'); }
      };
      p.querySelector('#dOk').onclick = closeDialog;
    });
  }
  function setClip(on) {
    document.body.classList.toggle('clip', on);
    if (on && screen !== 'game') openDaily(today());
  }
  $('clipexit').onclick = () => setClip(false);

  // ---------- home ----------
  function renderHome() {
    const t = today(), p = puzzle('D' + t), done = S.daily.solved[t];
    $('dTitle').textContent = T('Tonight');
    const st = currentStreak();
    $('dStreak').textContent = done ? T('solved!') : st ? T('{n}-night streak', { n: st }) : T('new puzzle');
    $('dTile').setAttribute('aria-label', T("Tonight's meadow") + (done ? ', ' + T('solved!') : '') + (st ? ', ' + T('{n}-night streak', { n: st }) : ''));
    drawPreview($('dailyPreview'), p, !!done);

    const L = nextLevel(), ci = chapterOf(L), ch = GM.CHAPTERS[ci];
    const solvedIn = Object.keys(S.levels).filter(k => k >= ch.from && k <= ch.to).length;
    $('pNum').textContent = L;
    $('pGo').textContent = Object.keys(S.levels).length ? T('Play') : T('Start');
    $('pPlay').setAttribute('aria-label', T('Play level {n}', { n: L }));
    $('pTitle').textContent = T('Chapter {n}: {name}', { n: ci + 1, name: T(ch.name) });
    $('pSub').textContent = T('{n} of 200', { n: Object.keys(S.levels).length });
    $('pBar').style.width = (solvedIn / (ch.to - ch.from + 1) * 100) + '%';
    // stepping stones: two solved levels behind, the current one, two ahead
    const from = L <= 5 ? 1 : Math.min(L - 2, 196); // early on, level 1 stays in view so it is easy to go back
    let path = '';
    for (let k = from; k < from + 5; k++) {
      if (k > from) path += '<i class="' + (S.levels[k] ? 'done' : '') + '"></i>';
      const open = S.levels[k] || k === L;
      path += '<button class="node' + (S.levels[k] ? ' done' : '') + (k === L ? ' cur' : '') + '"' + (open ? ' data-l="' + k + '" aria-label="' + T('Play level {n}', { n: k }) + '"' : ' disabled aria-label="' + T('Level {n}, locked', { n: k }) + '"') + '>' + k + '</button>';
    }
    $('pPath').innerHTML = path;
    for (const b of $('pPath').querySelectorAll('[data-l]')) b.onclick = () => { play('tap'); openLevel(+b.dataset.l); };
    updateJar();
  }
  $('dTile').onclick = () => {
    const t = today(), done = S.daily.solved[t];
    if (!done) { openDaily(t); return; }
    dialog('<h2>' + T("Tonight's meadow") + '</h2><p>' + T('You solved it in <b>{t}</b>. A new meadow grows every night.', { t: fmt(done.time) }) + '</p><div class="row"><button class="main" id="dShare">' + T('Share result') + '</button><button id="dView">' + T('Look at it') + '</button></div>', pn => {
      pn.querySelector('#dShare').onclick = () => { closeDialog(); share(t); };
      pn.querySelector('#dView').onclick = () => { closeDialog(); openDaily(t); };
    });
  };
  for (const el of document.querySelectorAll('.logo')) el.innerHTML = [...'Glowmeadow'].map((ch, i) => '<span style="--i:' + i + '" aria-hidden="true">' + ch + '</span>').join('');
  function drawPreview(cv, p, solved) {
    const w = cv.clientWidth || 240, dpr = devicePixelRatio || 1;
    cv.width = w * dpr; cv.height = w * dpr;
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = p.n, cs = w / n, k = skin();
    for (let i = 0; i < n * n; i++) {
      c.fillStyle = k.colors[p.reg[i] % 9];
      c.fillRect((i % n) * cs, ((i / n) | 0) * cs, cs + 0.5, cs + 0.5);
    }
    c.fillStyle = 'rgba(8,14,40,.35)'; c.fillRect(0, 0, w, w);
    for (let i = 0; i < n * n; i++) if (p.flower[i]) drawFlower(c, (i % n + 0.5) * cs, (((i / n) | 0) + 0.5) * cs, cs, solved ? 'open' : 'bud');
    if (solved) p.sol.forEach((x, y) => drawFirefly(c, (x + 0.5) * cs, (y + 0.5) * cs, cs, 1, false));
  }
  $('pPlay').onclick = () => openLevel(nextLevel());
  $('pLevels').onclick = () => show('levels');
  $('hRules').onclick = rulesDialog;
  $('hSettings').onclick = settingsDialog;
  $('hArchive').onclick = () => {
    const t = dayNum(today()), first = dayNum(LAUNCH);
    let rows = '';
    for (let k = t - 1; k >= Math.max(first, t - 30); k--) {
      const d = fromNum(k), s = S.daily.solved[d];
      rows += '<button data-d="' + d + '"><span>#' + meadowNo(d) + ' · ' + T(weekday(d)) + '</span><span>' + (s ? T('Solved {t}', { t: fmt(s.time) }) : T('Play')) + '</span></button>';
    }
    dialog('<h2>' + T('Past meadows') + '</h2><div class="arch">' + (rows || '<p>' + T('Past meadows will appear here after the first day.') + '</p>') + '</div><p class="note">' + T("Past meadows don't count toward your streak.") + '</p><div class="row"><button id="dOk">' + T('Close') + '</button></div>', p => {
      p.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { closeDialog(); openDaily(b.dataset.d); });
      p.querySelector('#dOk').onclick = closeDialog;
    });
  };

  // ---------- levels ----------
  function renderLevels() {
    const nx = nextLevel();
    $('chapters').innerHTML = GM.CHAPTERS.map((ch, i) => {
      let b = '';
      for (let L = ch.from; L <= ch.to; L++) {
        const cls = S.levels[L] ? 'done' : L === nx ? 'next' : '';
        b += '<button class="' + cls + '" data-l="' + L + '"' + (L > nx ? ' disabled' : '') + ' aria-label="' + T('Level {n}', { n: L }) + '">' + L + '</button>';
      }
      const pl1 = GM.levelPlan(ch.from).n, pl2 = GM.levelPlan(ch.to).n;
      return '<div class="chapter"><h3>' + T('Chapter {n}: {name}', { n: i + 1, name: T(ch.name) }) + '</h3><p>' + (pl1 === pl2 ? T('{a}×{a} boards', { a: pl1 }) : T('{a}×{a} to {b}×{b} boards', { a: pl1, b: pl2 })) + '</p><div class="grid">' + b + '</div></div>';
    }).join('');
    $('chapters').querySelectorAll('[data-l]').forEach(b => b.onclick = () => openLevel(+b.dataset.l));
  }
  $('lBack').onclick = () => show('home');

  // ---------- game state ----------
  let G = null; // {id, kind, p, cells, undo, hints, elapsed, startAt, done, hint}
  const TIPS = {
    L1: 'Every colored garden needs one firefly. Tap a spot to free a firefly. Tap twice for grass.',
    L21: 'New: moonflowers. Each one needs a firefly right next to it to bloom, and it can\'t hold one itself.'
  };
  const tipFor = id => TIPS[id] ? T(TIPS[id]) : '';
  function openLevel(L) { open('L' + L); }
  function openDaily(d) { open('D' + d); }
  function open(id) {
    const p = puzzle(id), saved = S.cur[id];
    G = { id, kind: id[0], p, cells: saved ? Int8Array.from(saved.cells) : new Int8Array(p.n * p.n), undo: [], hints: saved ? saved.hints : 0, elapsed: saved ? saved.elapsed : 0, startAt: null, done: false, hint: null, win: 0 };
    const isDaily = G.kind === 'D';
    $('gTitle').textContent = isDaily ? T('Meadow #{n}', { n: meadowNo(id.slice(1)) }) : T('Level {n}', { n: id.slice(1) });
    const solved = isDaily ? S.daily.solved[id.slice(1)] : S.levels[id.slice(1)];
    if (solved && !saved) { G.cells = new Int8Array(p.n * p.n); p.sol.forEach((x, y) => { G.cells[y * p.n + x] = 2; }); G.done = true; G.elapsed = solved.time; }
    tip(solved ? T('Already solved in {t}. Tap Restart to play again.', { t: fmt(solved.time) }) : tipFor(id));
    cursor = -1;
    track('level_start', { id });
    pgMsg('level_started', { world: id[0] === 'D' ? 'daily' : 'levels', level: id.slice(1) });
    show('game');
    updateHintLabel();
    if (id === 'L1' && !S.tutDone) { G.done = false; G.elapsed = 0; tutStart(); }
  }

  // ---------- first-time tutorial: the whole of level 1, guided by Sunny ----------
  // Sunny explains the gardens, then points at each firefly spot in turn and says why it is the
  // only spot left. After each firefly, grass grows on the spots it rules out, one by one.
  const kidName = r => Tc((skin().kid || skin().names)[r % 9]);
  function tutPlan(p) {
    const n = p.n, N = n * n, nb = GM.nb8(n), ex = new Set(), placed = new Set(), steps = [];
    const isSol = i => p.sol[(i / n) | 0] === i % n;
    const groups = [];
    for (const r of new Set(p.reg)) groups.push({ kind: 'patch', reg: r, cells: [...Array(N).keys()].filter(i => p.reg[i] === r) });
    for (let k = 0; k < n; k++) {
      groups.push({ kind: 'row', cells: [...Array(n).keys()].map(x => k * n + x) });
      groups.push({ kind: 'column', cells: [...Array(n).keys()].map(r => r * n + k) });
    }
    while (steps.length < n) {
      let st = null;
      for (const g of groups) {
        if (g.cells.some(i => placed.has(i))) continue;
        const left = g.cells.filter(i => !ex.has(i) && !p.flower[i]);
        if (left.length === 1 && isSol(left[0])) { st = { cell: left[0], kind: g.kind, reg: g.reg, group: g.cells, tiny: g.cells.length === 1 }; break; }
      }
      if (!st) { const y = [...Array(n).keys()].find(y => !placed.has(y * n + p.sol[y])), c = y * n + p.sol[y]; st = { cell: c, kind: 'last', group: [c] }; }
      const c = st.cell, cy = (c / n) | 0, cx = c % n, d = i => Math.hypot((i % n) - cx, ((i / n) | 0) - cy);
      st.rule = [];
      for (let i = 0; i < N; i++) if (i !== c && !ex.has(i) && !p.flower[i] && (((i / n) | 0) === cy || i % n === cx || p.reg[i] === p.reg[c] || nb[c].includes(i))) { ex.add(i); st.rule.push(i); }
      st.rule.sort((a, b) => d(a) - d(b));
      placed.add(c); steps.push(st);
    }
    return steps;
  }
  function tutStart() {
    G.cells.fill(0); G.undo = [];
    G.tut = { steps: tutPlan(G.p), k: 0, phase: 'intro', allow: new Set(), hl: [], zone: null, zones: false };
    tutShow();
  }
  function coach(html, btn, cb) {
    const tp = $('tip');
    tp.classList.add('coach');
    tp.innerHTML = '<img class="sunny" src="assets/firefly-face.png" alt="' + T('Sunny the firefly') + '"><span>' + html + '</span><div class="cbtns">' +
      (btn ? '<button class="main" id="tutGo">' + btn + '</button>' : '') + '<button class="ghost" id="tutSkip">' + T('Skip') + '</button></div>';
    $('tutSkip').onclick = tutEnd;
    if (btn) $('tutGo').onclick = cb;
    tp.classList.remove('talk'); void tp.offsetWidth; tp.classList.add('talk');
  }
  function tutShow() {
    const t = G && G.tut;
    if (!t) { tutHand(-1); $('tip').classList.remove('coach'); return; }
    const st = t.steps[t.k];
    if (t.phase === 'intro') {
      t.allow = new Set(); t.hl = []; t.zone = null; t.zones = true;
      coach(T("<b>Hi, I'm Sunny!</b> See the colors? Each <b>color</b> is a firefly <b>garden</b>. Every garden needs <b>just one</b> firefly. Let's free them together!"),
        T("Let's go!"), () => { t.phase = 'tap'; t.zones = false; play('pick'); tutShow(); });
      tutHand(-1); draw(); return;
    }
    if (t.phase === 'tap') {
      t.allow = new Set([st.cell]); t.hl = [st.cell]; t.zone = st.group;
      const garden = st.kind === 'patch' ? T('<b>{color} garden</b>', { color: kidName(st.reg) }) : '';
      const text = st.kind === 'patch'
        ? (st.tiny ? T("Look at the {garden}. It's tiny: it has just <b>one</b> spot! <b>Tap it</b> to free a firefly.", { garden })
                   : T('The {garden} has only <b>one</b> spot left without grass. <b>Tap it</b> to free its firefly!', { garden }))
        : st.kind === 'row' ? T('Look at this <b>line across</b>. Only <b>one</b> spot is left without grass, so the firefly goes there. <b>Tap it!</b>')
        : st.kind === 'column' ? T('Look at this <b>line going down</b>. Only <b>one</b> spot is left without grass. <b>Tap it!</b>')
        : T('Only one spot is left for the last firefly. <b>Tap it!</b>');
      coach('<small>' + T('Firefly {a} of {b}', { a: t.k + 1, b: t.steps.length }) + '</small>' + text);
      tutHand(st.cell); draw();
    }
  }
  function tutCheck() {
    const t = G && G.tut; if (!t || t.phase !== 'tap') return;
    const st = t.steps[t.k];
    if (G.cells[st.cell] !== 2) return;
    t.phase = 'grass'; t.allow = new Set(); t.hl = []; t.zone = null; tutHand(-1);
    if (t.k === t.steps.length - 1) return; // the last firefly: the win takes over
    const first = t.k === 0;
    coach(first ? T('<b>Yay, you freed one!</b> Fireflies are shy. No other firefly can go in its <b>line across</b>, its <b>line going down</b>, its <b>garden</b>, or <b>right next to it</b>. Watch the grass grow there!')
                : T("<b>Great!</b> Grass grows where fireflies can't go now."));
    const todo = st.rule.filter(i => G.cells[i] === 0);
    let q = 0;
    const grow = () => {
      if (!G || G.tut !== t) return;
      if (q < todo.length) { setCells([[todo[q++], 1]]); setTimeout(grow, first ? 170 : 90); return; }
      const next = () => { if (G && G.tut === t) { t.k++; t.phase = 'tap'; play('pick'); pgEvent('tutorial_step', { step: t.k }); tutShow(); } };
      if (first) coach(T('See? Grass means <b>"no firefly here"</b>, so the next spot is easier to find. Later you can grow grass yourself: <b>tap a spot twice</b>.'), T('Next'), next);
      else setTimeout(next, 800);
    };
    setTimeout(grow, first ? 1300 : 500);
  }
  function tutEnd() {
    pgEvent(G && G.tut && G.tut.k >= G.tut.steps.length - 1 ? 'tutorial_completed' : 'tutorial_skipped', { step: G && G.tut ? G.tut.k : 0 });
    S.tutDone = true; save();
    if (G) { G.tut = null; tip(G.done ? '' : tipFor(G.id)); }
    tutShow(); draw();
  }
  function tutHand(i) {
    const h = $('hand');
    if (i < 0 || !G || screen !== 'game') { h.style.display = 'none'; return; }
    const r = cv.getBoundingClientRect(), n = G.p.n, cs = r.width / n;
    h.style.display = 'block';
    h.style.left = (r.left + (i % n + 0.55) * cs + scrollX) + 'px';
    h.style.top = (r.top + (((i / n) | 0) + 0.55) * cs + scrollY) + 'px';
  }
  function tip(t) { $('tip').classList.remove('coach'); $('tip').textContent = t || ''; }
  function persist() {
    if (!G) return;
    if (G.done) delete S.cur[G.id];
    else S.cur[G.id] = { cells: Array.from(G.cells), hints: G.hints, elapsed: elapsed() };
    save();
  }
  const elapsed = () => G ? G.elapsed + (G.startAt ? Date.now() - G.startAt : 0) : 0;
  function startClock() { if (G && !G.startAt && !G.done) G.startAt = Date.now(); }
  function stopClock() { if (G && G.startAt) { G.elapsed += Date.now() - G.startAt; G.startAt = null; } }
  setInterval(() => { if (screen === 'game' && G) $('gTime').textContent = fmt(elapsed()); }, 500);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { stopClock(); persist(); flushSave(); suspenseStop(0.1); } bgm(); });
  if (PG) {
    // The platform mutes or pauses the game for tab switches and ads; it stays silent until released.
    const quiet = () => { if (!ac) return; if (pgMuted || pgPaused) ac.suspend().catch(() => {}); else if (S.settings.sound) ac.resume().catch(() => {}); };
    pgMuted = PG.platform.isAudioEnabled === false;
    PG.platform.on(PG.EVENT_NAME.AUDIO_STATE_CHANGED, on => { pgMuted = !on; if (!on) suspenseStop(0.1); quiet(); bgm(); });
    PG.platform.on(PG.EVENT_NAME.PAUSE_STATE_CHANGED, p => { pgPaused = !!p; document.body.classList.toggle('pgpause', pgPaused); if (p) { stopClock(); persist(); flushSave(); suspenseStop(0.1); } quiet(); bgm(); });
  }

  function setCells(changes) { // changes: [[i, newValue]]
    const openCount = a => Object.values(a.flowers).filter(x => x === 'open').length, openBefore = openCount(analyse());
    const rec = [];
    for (const [i, v] of changes) if (G.cells[i] !== v) { rec.push([i, G.cells[i], v]); G.cells[i] = v; }
    if (!rec.length) return;
    G.undo.push(rec);
    G.hint = null;
    startClock();
    const placed = rec.filter(r => r[2] === 2).length, after = analyse();
    if (placed) {
      if (S.settings.glow && rec.some(r => r[2] === 2 && after.bad.has(r[0]))) play('clash');
      else chime(G.cells.filter(v => v === 2).length - 1);
    } else if (rec.some(r => r[2] === 1)) play('grass');
    else play('clear');
    if (openCount(after) > openBefore && !G.done) play('bloom');
    checkWin();
    persist(); draw();
    tutCheck();
  }
  $('tUndo').onclick = () => {
    if (!G || G.done) return;
    const rec = G.undo.pop(); if (!rec) return;
    for (const [i, old] of rec) G.cells[i] = old;
    play('undo'); G.hint = null; persist(); draw();
  };
  $('tReset').onclick = () => {
    if (!G) return;
    G.cells = new Int8Array(G.p.n * G.p.n); G.undo = []; G.done = false; G.win = 0; G.hint = null; G.elapsed = 0; G.startAt = null; G.hints = 0;
    play('reset'); tip(tipFor(G.id)); persist(); draw();
    if (G.id === 'L1' && !S.tutDone) tutStart();
  };
  const hintsToday = () => { const t = today(); for (const k in S.hintsDay) if (k !== t) delete S.hintsDay[k]; return S.hintsDay[t] || 0; };
  function updateHintLabel() { $('hintLabel').textContent = T('Hint ({n} free)', { n: Math.max(0, 3 - hintsToday()) }); }
  $('tHint').onclick = () => {
    if (!G || G.done) return;
    const used = hintsToday();
    const give = () => {
      const h = GM.hint(G.p, G.cells, DICT ? (skin().kid || skin().names).map(Tc) : skin().names);
      if (!h) return;
      S.hintsDay[today()] = used + 1; G.hints++; G.hint = h; play('hint');
      tip(h.text); track('hint', { id: G.id, kind: h.kind }); updateHintLabel(); persist(); draw();
    };
    if (used < 3) { give(); pgEvent('hint_used', { level: G.id, free: true }); return; }
    if (PG && !canReward()) { toast(T('No more hints today. Come back tomorrow!')); return; }
    const ad = canReward();
    pgEvent('hint_ad_offered', { level: G.id });
    dialog('<h2>' + T('Out of free hints') + '</h2><p>' + T('You get 3 free hints a day. Watch a short ad to get one more hint now.') + '</p>' +
      (ad ? '' : '<p class="note">' + T('Test build: no ads are connected, so the extra hint is free here.') + '</p>') +
      '<div class="row"><button class="main" id="dYes">' + T('Watch ad for a hint') + '</button><button id="dNo">' + T('Not now') + '</button></div>', p => {
      p.querySelector('#dYes').onclick = () => {
        closeDialog();
        if (!ad) { give(); return; }
        const id = G.id;
        pgEvent('hint_ad_started', { level: id });
        showRewarded('hint', (ok, st) => {
          if (ok) { pgEvent('hint_ad_rewarded', { level: id }); if (G && G.id === id && !G.done) give(); }
          else toast(st === 'closed' ? T('Watch the whole ad to get the hint.') : T('No ad right now. Please try again in a moment.'));
        });
      };
      p.querySelector('#dNo').onclick = closeDialog;
    });
  };
  $('tSettings').onclick = settingsDialog;
  $('gRules').onclick = rulesDialog;
  $('gBack').onclick = () => {
    stopClock(); persist();
    if (G && !G.done) pgEvent('level_quit', { world: G.kind === 'D' ? 'daily' : 'levels', level: G.id.slice(1), duration_sec: Math.round(G.elapsed / 1000), fireflies: G.cells.filter(c => c === 2).length, hints: G.hints });
    show('home');
  };

  // ---------- rules check ----------
  function analyse() {
    const p = G.p, n = p.n, c = G.cells, nb = GM.nb8(n), bad = new Set();
    const stars = []; for (let i = 0; i < n * n; i++) if (c[i] === 2) stars.push(i);
    for (let a = 0; a < stars.length; a++) for (let b = a + 1; b < stars.length; b++) {
      const i = stars[a], j = stars[b];
      const same = ((i / n) | 0) === ((j / n) | 0) || i % n === j % n || p.reg[i] === p.reg[j] || nb[i].includes(j);
      if (same) { bad.add(i); bad.add(j); }
    }
    const flowers = {};
    for (let i = 0; i < n * n; i++) if (p.flower[i]) {
      const litUp = nb[i].some(j => c[j] === 2);
      const free = nb[i].some(j => c[j] === 0 && !p.flower[j]);
      flowers[i] = litUp ? 'open' : free ? 'bud' : 'wilt';
    }
    return { stars, bad, flowers };
  }
  function checkWin() {
    const p = G.p;
    const ok = p.sol.every((x, y) => G.cells[y * p.n + x] === 2) && G.cells.filter(v => v === 2).length === p.n;
    if (!ok) return;
    stopClock(); G.done = true; G.win = performance.now();
    if (G.tut) { G.tut = null; S.tutDone = true; tutShow(); }
    { const r = cv.getBoundingClientRect(); setTimeout(() => burst(r.left + r.width / 2, r.top + r.height / 2, 60), 350); }
    const time = G.elapsed, res = { time, hints: G.hints };
    const first = G.kind === 'D' ? !S.daily.solved[G.id.slice(1)] : !S.levels[G.id.slice(1)];
    const added = first ? p.n : 0; // replays don't refill the jar
    S.jar += added; S.total += added;
    const unlocked = added ? SKINS.find(k => k.at > S.total - added && k.at <= S.total) : null;
    const newFly = added ? FLIES.find(f => !owns(f) && f.at > S.jar - added && f.at <= S.jar) : null; // just became affordable
    if (newFly) { S.newFly = newFly.id; res.newFly = newFly.name; }
    updateJar();
    res.added = added;
    if (G.kind === 'D') {
      const d = G.id.slice(1);
      if (first) S.daily.solved[d] = res;
      if (first && d === today()) {
        const t = dayNum(d), last = S.daily.last ? dayNum(S.daily.last) : null;
        if (last === t - 1) S.daily.streak++;
        else if (last === t - 2 && (!S.daily.freeze || t - dayNum(S.daily.freeze) >= 7)) { S.daily.streak++; S.daily.freeze = fromNum(t - 1); }
        else if (last !== t) S.daily.streak = 1;
        S.daily.last = d;
      }
    } else if (!S.levels[G.id.slice(1)]) S.levels[G.id.slice(1)] = res;
    track('solve', { id: G.id, time, hints: G.hints });
    pgEvent('puzzle_solved', { world: G.kind === 'D' ? 'daily' : 'levels', level: G.id.slice(1), duration_sec: Math.round(time / 1000), hints: G.hints });
    pgMsg('level_completed', { world: G.kind === 'D' ? 'daily' : 'levels', level: G.id.slice(1) });
    persist();
    bloomChord();
    tip('');
    setTimeout(() => resultDialog(res, unlocked), reduceMotion ? 200 : 1700);
  }
  const hintsText = k => T(k === 1 ? '{n} hint' : '{n} hints', { n: k });
  function resultDialog(res, unlocked) {
    const isDaily = G.kind === 'D', id = G.id;
    const btns = isDaily
      ? '<button class="main" id="rShare">' + T('Share result') + '</button><button id="rHome">' + T('Home') + '</button>'
      : '<button class="main" id="rNext">' + T('Next level') + '</button><button id="rHome">' + T('Home') + '</button>';
    dialog('<h2>' + (isDaily ? T('The meadow is glowing') : T('Level {n} solved', { n: id.slice(1) })) + '</h2>' +
      '<p class="big">' + fmt(res.time) + '</p><p>' + hintsText(res.hints) + ' · ' + (res.added ? T('{n} fireflies added to your jar', { n: res.added }) : T('replay, jar unchanged')) +
      (isDaily ? ' · ' + T('{n}-day streak', { n: currentStreak() }) : '') + '</p>' +
      (unlocked ? '<p>' + T('<b>New skin unlocked:</b> {name}. Turn it on in Settings.', { name: T(unlocked.name) }) + '</p>' : '') +
      (res.newFly ? '<p>' + T('<b>You have enough fireflies to buy {name}!</b> Tap the jar in the corner.', { name: res.newFly }) + '</p>' : '') +
      '<div class="row">' + btns + '</div>', p => {
      const brk = () => { if (isDaily || +id.slice(1) >= 4) adBreak(); };
      p.querySelector('#rHome').onclick = () => { closeDialog(); show('home'); brk(); };
      if (isDaily) p.querySelector('#rShare').onclick = () => share(id.slice(1));
      else p.querySelector('#rNext').onclick = () => { closeDialog(); openLevel(Math.min(200, +id.slice(1) + 1)); brk(); };
    });
  }
  async function share(d) {
    const s = S.daily.solved[d]; if (!s) return;
    const p = puzzle('D' + d), st = d === today() ? currentStreak() : 0;
    const text = 'Glowmeadow #' + meadowNo(d) + '  ' + p.n + 'x' + p.n + '\n🌙 ' + fmt(s.time) + '  ·  ' + hintsText(s.hints) + (st ? '  ·  🔥 ' + T('{n}-day streak', { n: st }) : '') + '\n' + '🌸'.repeat(p.flower.filter(Boolean).length);
    track('share', { d });
    if (await copy(text)) { toast(T('Result copied. Paste it anywhere.')); return; }
    dialog('<h2>' + T('Share your result') + '</h2><p>' + T('Copy this text:') + '</p><textarea id="shareText" readonly></textarea><div class="row"><button class="main" id="dOk">' + T('Done') + '</button></div>', pn => {
      const ta = pn.querySelector('#shareText'); ta.value = text; ta.select();
      pn.querySelector('#dOk').onclick = closeDialog;
    });
  }

  // ---------- drawing ----------
  const cv = $('board');
  let size = 300, dpr = 1, cursor = -1;
  function resize() {
    if (screen !== 'game') return;
    const w = $('boardwrap');
    const avail = Math.min(w.clientWidth - 18, Math.max(innerHeight < 560 ? 160 : 260, w.clientHeight - 22), 600);
    size = Math.floor(avail); dpr = devicePixelRatio || 1;
    cv.style.width = size + 'px'; cv.style.height = size + 'px';
    cv.width = size * dpr; cv.height = size * dpr;
    draw();
    if (G && G.tut) setTimeout(() => tutHand(G.tut && G.tut.hl.length ? G.tut.hl[0] : -1), 60);
  }
  const roBoard = new ResizeObserver(resize); roBoard.observe($('boardwrap'));

  function pattern(c, k, x, y, cs) {
    c.save(); c.beginPath(); c.rect(x, y, cs, cs); c.clip();
    c.strokeStyle = 'rgba(255,255,255,.10)'; c.fillStyle = 'rgba(255,255,255,.10)'; c.lineWidth = Math.max(1, cs * 0.03);
    const s = cs / 4;
    switch (k % 9) {
      case 1: for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { c.beginPath(); c.arc(x + s * (a + 0.5), y + s * (b + 0.5), cs * 0.025, 0, 7); c.fill(); } break;
      case 2: for (let a = -4; a < 8; a++) { c.beginPath(); c.moveTo(x + a * s, y); c.lineTo(x + a * s + cs, y + cs); c.stroke(); } break;
      case 3: for (let b = 0; b < 4; b++) { c.beginPath(); for (let a = 0; a <= 8; a++) c.lineTo(x + a * cs / 8, y + s * (b + 0.5) + Math.sin(a * 1.6) * cs * 0.03); c.stroke(); } break;
      case 4: for (let a = -4; a < 8; a++) { c.beginPath(); c.moveTo(x + a * s, y + cs); c.lineTo(x + a * s + cs, y); c.stroke(); } break;
      case 5: c.beginPath(); c.arc(x + cs / 2, y + cs / 2, cs * 0.3, 0, 7); c.stroke(); break;
      case 6: for (let a = 1; a < 4; a++) { c.beginPath(); c.moveTo(x + a * s, y); c.lineTo(x + a * s, y + cs); c.stroke(); } break;
      case 7: for (let a = 1; a < 4; a++) { c.beginPath(); c.moveTo(x, y + a * s); c.lineTo(x + cs, y + a * s); c.stroke(); } break;
      case 8: for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const cx = x + cs * (0.25 + a * 0.5), cy = y + cs * (0.25 + b * 0.5), r = cs * 0.06; c.beginPath(); c.moveTo(cx, cy - r); c.lineTo(cx + r, cy); c.lineTo(cx, cy + r); c.lineTo(cx - r, cy); c.fill(); } break;
    }
    c.restore();
  }
  function drawGrass(c, x, y, cs, col, hinted, sway) {
    if (ART.grass && !hinted) {
      c.save(); c.translate(x, y + cs * 0.3); c.rotate(sway || 0);
      sprite(c, ART.grass, 0, -cs * 0.24, cs * 0.56); c.restore(); return;
    }
    c.strokeStyle = col; c.lineWidth = Math.max(1.5, cs * 0.05); c.lineCap = 'round';
    const b = y + cs * 0.64;
    c.beginPath();
    c.moveTo(x - cs * 0.1, b); c.quadraticCurveTo(x - cs * 0.12, b - cs * 0.15, x - cs * 0.17, b - cs * 0.24);
    c.moveTo(x, b); c.quadraticCurveTo(x + cs * 0.01, b - cs * 0.2, x - cs * 0.02, b - cs * 0.32);
    c.moveTo(x + cs * 0.1, b); c.quadraticCurveTo(x + cs * 0.12, b - cs * 0.14, x + cs * 0.18, b - cs * 0.22);
    c.stroke();
  }
  function drawFlower(c, x, y, cs, state, pop) {
    const im = state === 'open' ? ART.bloom : ART.bud;
    if (im) {
      c.save(); c.translate(x, y); if (pop != null && pop !== 1) c.scale(pop, pop);
      if (state === 'open') {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, cs * 0.46);
        g.addColorStop(0, 'rgba(255,240,200,.45)'); g.addColorStop(1, 'rgba(255,240,200,0)');
        c.fillStyle = g; c.beginPath(); c.arc(0, 0, cs * 0.46, 0, 7); c.fill();
      }
      sprite(c, im, 0, 0, state === 'open' ? cs * 0.74 : cs * 0.8);
      if (state === 'wilt') { c.strokeStyle = '#ff7a7a'; c.lineWidth = Math.max(2, cs * 0.05); c.beginPath(); c.arc(0, 0, cs * 0.4, 0, 7); c.stroke(); }
      c.restore(); return;
    }
    c.save(); c.translate(x, y);
    c.strokeStyle = '#7fb36a'; c.lineWidth = Math.max(1.5, cs * 0.04); c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, cs * 0.34); c.quadraticCurveTo(cs * 0.04, cs * 0.15, 0, cs * 0.04); c.stroke();
    c.fillStyle = '#7fb36a'; c.beginPath(); c.ellipse(cs * 0.1, cs * 0.22, cs * 0.08, cs * 0.035, -0.6, 0, 7); c.fill();
    if (state === 'open') {
      const g = c.createRadialGradient(0, -cs * 0.04, 0, 0, -cs * 0.04, cs * 0.42);
      g.addColorStop(0, 'rgba(255,240,200,.45)'); g.addColorStop(1, 'rgba(255,240,200,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, -cs * 0.04, cs * 0.42, 0, 7); c.fill();
      c.fillStyle = '#f6f2ff';
      for (let k = 0; k < 5; k++) { c.save(); c.translate(0, -cs * 0.04); c.rotate(k * Math.PI * 2 / 5); c.beginPath(); c.ellipse(0, -cs * 0.12, cs * 0.075, cs * 0.12, 0, 0, 7); c.fill(); c.restore(); }
      c.fillStyle = '#ffd75e'; c.beginPath(); c.arc(0, -cs * 0.04, cs * 0.055, 0, 7); c.fill();
    } else {
      c.fillStyle = state === 'wilt' ? '#e58a96' : '#d9d3ee';
      c.beginPath(); c.moveTo(0, cs * 0.06);
      c.bezierCurveTo(cs * 0.13, cs * 0.02, cs * 0.1, -cs * 0.16, 0, -cs * 0.24);
      c.bezierCurveTo(-cs * 0.1, -cs * 0.16, -cs * 0.13, cs * 0.02, 0, cs * 0.06); c.fill();
      c.strokeStyle = 'rgba(90,80,130,.35)'; c.lineWidth = Math.max(1, cs * 0.02);
      c.beginPath(); c.moveTo(0, cs * 0.04); c.lineTo(0, -cs * 0.18); c.stroke();
    }
    c.restore();
  }
  function drawFirefly(c, x, y, cs, pulse, bad, alpha, forceClassic) {
    c.save(); c.globalAlpha = alpha == null ? 1 : alpha; c.translate(x, y);
    const R = cs * 0.5 * pulse;
    const g = c.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, bad ? 'rgba(255,60,60,.95)' : 'rgba(255,224,120,.8)');
    g.addColorStop(1, bad ? 'rgba(255,60,60,0)' : 'rgba(255,200,80,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
    const fim = forceClassic ? null : flyImg();
    if (fim) {
      const t = reduceMotion ? 0 : performance.now();
      c.translate(0, Math.sin(t / 520 + x * 0.05) * cs * 0.025);
      c.scale(1 + Math.sin(t / 90 + y) * 0.035, 1);
      sprite(c, fim, 0, 0, cs * curFly().size); c.restore(); return;
    }
    c.fillStyle = 'rgba(220,232,255,.75)';
    c.beginPath(); c.ellipse(-cs * 0.09, -cs * 0.06, cs * 0.09, cs * 0.05, -0.5, 0, 7); c.fill();
    c.beginPath(); c.ellipse(cs * 0.09, -cs * 0.06, cs * 0.09, cs * 0.05, 0.5, 0, 7); c.fill();
    c.fillStyle = bad ? '#ff9a8a' : '#fff1a8';
    c.beginPath(); c.ellipse(0, cs * 0.05, cs * 0.07, cs * 0.1, 0, 0, 7); c.fill();
    c.fillStyle = '#2b2a3a'; c.beginPath(); c.arc(0, -cs * 0.08, cs * 0.05, 0, 7); c.fill();
    c.restore();
  }

  // A firefly that breaks a rule: red cell, pulsing red ring, and a "!" badge (not color alone).
  function drawBadCell(c, x, y, cs, now) {
    const k = reduceMotion ? 1 : 0.75 + 0.25 * Math.sin(now / 160);
    c.save();
    c.fillStyle = 'rgba(255,40,40,' + (0.38 * k).toFixed(3) + ')'; c.fillRect(x * cs + 1, y * cs + 1, cs - 2, cs - 2);
    c.strokeStyle = 'rgba(255,70,70,' + k.toFixed(3) + ')'; c.lineWidth = Math.max(3, cs * 0.07);
    c.shadowColor = '#ff2a2a'; c.shadowBlur = cs * 0.25;
    const m = c.lineWidth / 2 + 2; c.strokeRect(x * cs + m, y * cs + m, cs - 2 * m, cs - 2 * m);
    c.restore();
  }
  function drawBadBadge(c, x, y, cs) {
    const r = Math.max(8, cs * 0.15), bx = (x + 1) * cs - r - 3, by = y * cs + r + 3;
    c.save();
    c.fillStyle = '#e8262a'; c.strokeStyle = '#fff'; c.lineWidth = Math.max(1.5, r * 0.22);
    c.beginPath(); c.arc(bx, by, r, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.font = '900 ' + Math.round(r * 1.5) + 'px Nunito, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('!', bx, by + r * 0.08);
    c.restore();
  }

  let raf = 0;
  function draw() {
    if (pgPaused) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); return; } // frozen while the platform pauses the game
    if (!G || screen !== 'game') return;
    cancelAnimationFrame(raf);
    const c = cv.getContext('2d'), p = G.p, n = p.n, cs = size / n, k = skin(), now = performance.now();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, size, size);
    const a = analyse();
    const winP = G.win ? Math.min(1, (now - G.win) / 1600) : 0;
    for (let i = 0; i < n * n; i++) {
      const x = (i % n) * cs, y = ((i / n) | 0) * cs;
      c.fillStyle = k.colors[p.reg[i] % 9]; c.fillRect(x, y, cs + 0.5, cs + 0.5);
      pattern(c, p.reg[i], x, y, cs);
    }
    // night shade, lifted by the bloom
    c.fillStyle = 'rgba(8,14,40,' + (0.28 - 0.2 * winP).toFixed(3) + ')'; c.fillRect(0, 0, size, size);
    // hint focus
    if (G.hint) {
      c.fillStyle = 'rgba(255,215,94,.16)';
      for (const i of G.hint.focus || []) c.fillRect((i % n) * cs, ((i / n) | 0) * cs, cs, cs);
    }
    // grid
    c.strokeStyle = 'rgba(10,16,40,.35)'; c.lineWidth = 1;
    c.beginPath();
    for (let q = 1; q < n; q++) { c.moveTo(q * cs, 0); c.lineTo(q * cs, size); c.moveTo(0, q * cs); c.lineTo(size, q * cs); }
    c.stroke();
    // patch borders
    c.strokeStyle = '#0b1230'; c.lineWidth = Math.max(2.5, cs * 0.06); c.lineCap = 'round';
    c.beginPath();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (x < n - 1 && p.reg[i] !== p.reg[i + 1]) { c.moveTo((x + 1) * cs, y * cs); c.lineTo((x + 1) * cs, (y + 1) * cs); }
      if (y < n - 1 && p.reg[i] !== p.reg[i + n]) { c.moveTo(x * cs, (y + 1) * cs); c.lineTo((x + 1) * cs, (y + 1) * cs); }
    }
    c.stroke();
    // marks
    const pulse = reduceMotion ? 1 : 1 + 0.06 * Math.sin(now / 420);
    for (let i = 0; i < n * n; i++) {
      const cx = (i % n + 0.5) * cs, cy = (((i / n) | 0) + 0.5) * cs;
      if (p.flower[i]) {
        let st = winP ? 'open' : a.flowers[i];
        if (st === 'wilt' && !S.settings.glow) st = 'bud';
        G.openAt = G.openAt || {};
        if (st === 'open') { if (!G.openAt[i]) G.openAt[i] = now; } else delete G.openAt[i];
        let pop = 1;
        if (st === 'open' && !reduceMotion) { const t = Math.min(1, (now - G.openAt[i]) / 480), b = 2.2; pop = 1 + (b + 1) * Math.pow(t - 1, 3) + b * Math.pow(t - 1, 2); pop = Math.max(0.2, pop); }
        drawFlower(c, cx, cy, cs, st, pop);
      } else if (G.cells[i] === 1) drawGrass(c, cx, cy, cs, k.grass, false, reduceMotion ? 0 : Math.sin(now / 900 + i * 1.7) * 0.09);
    }
    for (const i of a.stars) {
      const cx = (i % n + 0.5) * cs, cy = (((i / n) | 0) + 0.5) * cs;
      if (winP) {
        const burst = 1 + 3 * (1 - Math.pow(1 - winP, 3));
        drawFirefly(c, cx, cy, cs, burst, false, Math.max(0.18, 1 - winP * 0.82));
        const rise = winP > 0.45 ? Math.pow((winP - 0.45) / 0.55, 2) * cs * 1.6 : 0;
        drawFirefly(c, cx, cy - rise, cs, 1, false, 1 - Math.max(0, winP - 0.6) * 1.5);
      } else {
        const bad = S.settings.glow && a.bad.has(i);
        G.badAt = G.badAt || {};
        if (bad) { if (!G.badAt[i]) G.badAt[i] = now; } else delete G.badAt[i];
        if (bad) drawBadCell(c, i % n, (i / n) | 0, cs, now);
        // a wrong firefly shakes for a moment when it lands
        const age = bad ? now - G.badAt[i] : 1e9, shake = !reduceMotion && age < 450 ? Math.sin(age / 28) * cs * 0.07 * (1 - age / 450) : 0;
        drawFirefly(c, cx + shake, cy, cs, pulse, bad);
        if (bad) drawBadBadge(c, i % n, (i / n) | 0, cs);
      }
    }
    // hint targets
    if (G.hint) {
      c.strokeStyle = '#ffd75e'; c.lineWidth = 3; c.setLineDash([6, 4]);
      for (const i of (G.hint.star || []).concat(G.hint.cells || [])) c.strokeRect((i % n) * cs + 3, ((i / n) | 0) * cs + 3, cs - 6, cs - 6);
      c.setLineDash([]);
      for (const i of G.hint.empty || []) drawGrass(c, (i % n + 0.5) * cs, (((i / n) | 0) + 0.5) * cs, cs, 'rgba(255,215,94,.55)', true);
    }
    // tutorial: glowing cells to tap
    if (G.tut && G.tut.zones) {
      for (let i = 0; i < n * n; i++) {
        const a = reduceMotion ? 0.15 : 0.08 + 0.16 * (0.5 + 0.5 * Math.sin(now / 380 - G.p.reg[i] * 1.6));
        c.fillStyle = 'rgba(255,240,190,' + a.toFixed(3) + ')'; c.fillRect((i % n) * cs, ((i / n) | 0) * cs, cs, cs);
      }
    }
    if (G.tut && G.tut.zone) {
      c.fillStyle = 'rgba(255,215,94,.12)'; c.strokeStyle = 'rgba(255,215,94,.55)'; c.lineWidth = 2; c.setLineDash([5, 4]);
      for (const i of G.tut.zone) { const x = (i % n) * cs, y = ((i / n) | 0) * cs; c.fillRect(x, y, cs, cs); c.strokeRect(x + 1, y + 1, cs - 2, cs - 2); }
      c.setLineDash([]);
    }
    if (G.tut && G.tut.hl && G.tut.hl.length) {
      const pz = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(now / 260);
      for (const i of G.tut.hl) {
        const x = (i % n) * cs, y = ((i / n) | 0) * cs;
        c.fillStyle = 'rgba(255,215,94,' + (0.18 + 0.22 * pz).toFixed(3) + ')'; c.fillRect(x + 2, y + 2, cs - 4, cs - 4);
        c.strokeStyle = '#ffd75e'; c.lineWidth = 3 + 2 * pz; c.strokeRect(x + 3, y + 3, cs - 6, cs - 6);
      }
    }
    // keyboard cursor
    if (cursor >= 0 && document.activeElement === cv) {
      c.strokeStyle = '#fff'; c.lineWidth = 2;
      c.strokeRect((cursor % n) * cs + 2, ((cursor / n) | 0) * cs + 2, cs - 4, cs - 4);
    }
    cv.setAttribute('aria-label', T('Board {n} by {n}, {a} of {n} fireflies placed', { n, a: a.stars.length }));
    const animating = (G.win && winP < 1) || !reduceMotion;
    if (animating) raf = requestAnimationFrame(draw);
  }

  // ---------- input ----------
  let drag = null;
  function cellAt(e) {
    const r = cv.getBoundingClientRect(), n = G.p.n;
    const x = Math.floor((e.clientX - r.left) / r.width * n), y = Math.floor((e.clientY - r.top) / r.height * n);
    if (x < 0 || y < 0 || x >= n || y >= n) return -1;
    return y * n + x;
  }
  cv.addEventListener('pointerdown', e => {
    if (!G || G.done) return;
    const i = cellAt(e); if (i < 0 || G.p.flower[i]) return;
    if (G.tut && G.tut.allow && !G.tut.allow.has(i)) { play('locked'); const h = $('hand'); h.classList.remove('nudge'); void h.offsetWidth; h.classList.add('nudge'); return; }
    cv.setPointerCapture(e.pointerId);
    drag = { start: i, last: i, moved: false, paint: G.cells[i] === 0 ? 1 : G.cells[i] === 1 ? 0 : null, changes: [] };
  });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    const i = cellAt(e); if (i < 0 || i === drag.last) return;
    drag.last = i;
    if (drag.paint === null) return;
    if (!drag.moved) { drag.moved = true; drag.changes.push([drag.start, drag.paint]); G.cells[drag.start] = drag.paint; }
    if (!G.p.flower[i] && G.cells[i] === (drag.paint === 1 ? 0 : 1) && !(G.tut && G.tut.allow && !G.tut.allow.has(i))) { drag.changes.push([i, drag.paint]); G.cells[i] = drag.paint; }
    draw();
  });
  function endDrag() {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved) {
      // revert the preview, then apply as one undo step
      for (let q = d.changes.length - 1; q >= 0; q--) G.cells[d.changes[q][0]] = d.paint === 1 ? 0 : 1;
      setCells(d.changes);
    } else cycle(d.start);
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', () => { if (drag && drag.moved) { for (const [i] of drag.changes) G.cells[i] = drag.paint === 1 ? 0 : 1; } drag = null; draw(); });
  function cycle(i) {
    if (!G || G.done || G.p.flower[i]) return;
    setCells([[i, [2, 0, 1][G.cells[i]]]]); // empty -> firefly -> grass -> empty
  }
  cv.addEventListener('keydown', e => {
    if (!G) return;
    const n = G.p.n;
    if (cursor < 0) cursor = 0;
    const y = (cursor / n) | 0, x = cursor % n;
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv) { e.preventDefault(); cursor = Math.min(n - 1, Math.max(0, y + mv[1])) * n + Math.min(n - 1, Math.max(0, x + mv[0])); draw(); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); cycle(cursor); }
    else if (e.key === 'z' || e.key === 'u') $('tUndo').click();
  });
  cv.addEventListener('focus', () => draw());
  cv.addEventListener('blur', () => draw());

  // ---------- Android app (Capacitor) ----------
  // In the app build, the phone's back button closes a window, then returns home, then exits.
  const CapApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (CapApp) {
    document.body.classList.add('native');
    CapApp.addListener('backButton', () => {
      if (intro.on) endIntro(true);
      else if ($('dlg').classList.contains('on')) closeDialog();
      else if (document.body.classList.contains('clip')) setClip(false);
      else if (screen !== 'home') show('home');
      else CapApp.exitApp();
    });
    CapApp.addListener('pause', () => { stopClock(); persist(); ambient(false); suspenseStop(0.1); bgm(); });
    CapApp.addListener('resume', () => { ambient(S.settings.sound); bgm(); });
  }

  // ---------- opening: a firefly knocking inside a jar ----------
  // The firefly darts around the jar and bumps the glass. Three taps: the lid wiggles, wiggles more
  // (the music speeds up), then pops off and the firefly flies free. New players go to the tutorial.
  const intro = { on: false, taps: 0, raf: 0, x: 0, y: 0, tx: 0, ty: 0, wall: 0, wait: 0, last: 0, after: null };
  function introTarget() {
    const r = Math.random();
    intro.wall = r < 0.3 ? -1 : r < 0.6 ? 1 : r < 0.75 ? 2 : 0; // left, right, lid, or hover inside
    intro.tx = intro.wall === -1 ? -1 : intro.wall === 1 ? 1 : (Math.random() * 1.4 - 0.7);
    intro.ty = intro.wall === 2 ? -1 : (Math.random() * 1.4 - 0.5);
  }
  function introLoop(now) {
    if (!intro.on) return;
    if (pgPaused) { intro.last = now; intro.raf = requestAnimationFrame(introLoop); return; }
    const dt = Math.min(40, now - intro.last); intro.last = now;
    const jar = $('ijar'), W = jar.clientWidth, fly = $('ifly');
    if (intro.wait > 0) intro.wait -= dt;
    else {
      const dx = intro.tx - intro.x, dy = intro.ty - intro.y, d = Math.hypot(dx, dy), sp = (intro.wall ? 0.0042 : 0.0018) * dt * (1 + intro.taps * 0.6);
      if (d <= sp) {
        intro.x = intro.tx; intro.y = intro.ty;
        if (intro.wall) { // bump the glass
          jar.style.setProperty('--d', intro.wall === 2 ? (Math.random() < 0.5 ? -1 : 1) : intro.wall);
          jar.classList.remove('hit'); void jar.offsetWidth; jar.classList.add('hit');
          if (ac && ac.state === 'running') play('tink');
          intro.wait = 160;
          intro.tx = intro.x * 0.55; intro.ty = intro.y * 0.55 + 0.1; intro.wall = 0; // bounce back a little
        } else { intro.wait = 250 + Math.random() * 650 / (1 + intro.taps); introTarget(); }
      } else { intro.x += dx / d * sp; intro.y += dy / d * sp; }
    }
    const bob = Math.sin(now / 160) * 0.04;
    fly.style.setProperty('--x', (intro.x * W * 0.2).toFixed(1) + 'px');
    fly.style.setProperty('--y', ((intro.y + bob) * W * 0.17).toFixed(1) + 'px');
    fly.style.setProperty('--r', (intro.tx < intro.x ? -10 : 10) + 'deg');
    intro.raf = requestAnimationFrame(introLoop);
  }
  function showIntro(after) {
    const f = curFly();
    $('iflyimg').src = f.file || 'assets/firefly-cream.png';
    intro.on = true; intro.taps = 0; intro.after = after; intro.x = 0; intro.y = 0.3; intro.wait = 400; intro.last = performance.now();
    introTarget();
    $('ijar').className = ''; $('ifly').classList.remove('escape');
    $('itap').textContent = T('Tap the jar to free the firefly!');
    $('iskip').hidden = !S.tutDone;
    $('intro').classList.remove('out'); $('intro').classList.add('on');
    if (!reduceMotion) intro.raf = requestAnimationFrame(introLoop);
  }
  function endIntro(fast) {
    if (!intro.on) return;
    intro.on = false; cancelAnimationFrame(intro.raf);
    const done = () => { $('intro').classList.remove('on', 'out'); bgm(); const a = intro.after; intro.after = null; if (a) a(); };
    if (!S.introSeen) { S.introSeen = true; save(); }
    pgEvent(fast ? 'intro_skipped' : 'intro_completed', { taps: intro.taps });
    if (fast) { suspenseStop(0.2); done(); return; }
    $('intro').classList.add('out'); setTimeout(done, 600);
  }
  $('ijar').onclick = () => {
    if (!intro.on || $('ijar').classList.contains('open')) return;
    unlockAudio();
    const jar = $('ijar'), r = jar.getBoundingClientRect();
    intro.taps++;
    if (intro.taps === 1) suspenseStart();
    if (intro.taps < 3 && !reduceMotion) {
      suspenseLevel(intro.taps); play('wiggle', intro.taps);
      jar.classList.remove('shake', 't1', 't2'); void jar.offsetWidth; jar.classList.add('shake', 't' + intro.taps);
      burst(r.left + r.width / 2, r.top + r.height * 0.1, 10 + intro.taps * 8);
      $('itap').textContent = intro.taps === 1 ? T('The lid is wiggling! Tap again!') : T('Almost free! One more tap!');
      return;
    }
    // the lid pops and the firefly flies out
    suspenseStop(0.25); play('release');
    jar.classList.remove('shake'); jar.classList.add('open');
    $('ifly').classList.add('escape'); cancelAnimationFrame(intro.raf);
    $('itap').textContent = T('Free!');
    burst(r.left + r.width / 2, r.top + r.height * 0.15, 50);
    setTimeout(() => burst(r.left + r.width * 0.9, r.top - r.height * 0.4, 30), 600);
    setTimeout(() => endIntro(false), 1300);
  };
  $('iskip').onclick = () => endIntro(true);
  // Straight into level 1 only the first time (or after Start over). After that the game opens at home.
  const firstSteps = () => { if (!S.tutDone && !S.autoL1 && !Object.keys(S.levels).length) { S.autoL1 = true; save(); delete S.cur.L1; openLevel(1); } };

  // Static page text (buttons, labels) in the player's language.
  function localizePage() {
    if (!DICT) return;
    const walk = el => {
      for (const n of el.childNodes) {
        if (n.nodeType === 3) { const s = n.nodeValue.trim(); if (s && DICT[s]) n.nodeValue = n.nodeValue.replace(s, DICT[s]); }
        else if (n.nodeType === 1 && !/^(SCRIPT|STYLE|CANVAS|svg)$/i.test(n.nodeName)) walk(n);
      }
      if (el.nodeType === 1) for (const a of ['aria-label', 'alt']) { const v = el.getAttribute(a); if (v && DICT[v]) el.setAttribute(a, DICT[v]); }
    };
    walk(document.body);
    for (const el of document.querySelectorAll('[aria-label]')) { const v = el.getAttribute('aria-label'); if (DICT[v]) el.setAttribute('aria-label', DICT[v]); }
  }

  // ---------- boot ----------
  function snapshot() { return { screen, id: G ? G.id : null }; }
  function start(data) {
    load();
    ambient(S.settings.sound); syncSnd(); loadRecordings();
    track('session_start', { day: today() });
    if (data && data.screen === 'game' && data.id) open(data.id);
    else if (data && data.screen === 'levels') show('levels');
    else {
      show('home');
      // The jar intro plays on a first visit only; returning players go straight to the home screen.
      if (!S.introSeen && !S.tutDone) showIntro(firstSteps); else { bgm(); firstSteps(); }
    }
    localizePage();
    if (PG) { try { PG.setGameLoadingProgress(100); } catch (e) { /* ignore */ } requestAnimationFrame(() => requestAnimationFrame(() => pgMsg('game_ready'))); }
  }
  window.claude?.hot?.snapshot?.(() => { persist(); return snapshot(); });
  if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
}
