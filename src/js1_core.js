/* ===================== helpers ===================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(String(c))); }
  return e;
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const debounce = (fn, ms) => { let t; const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; f.flush = () => { clearTimeout(t); return fn(); }; return f; };
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = isMac ? '⌘' : 'Ctrl+';
const SHIFT = isMac ? '⇧' : 'Shift+';
const store = {
  get(k, d) { try { const v = localStorage.getItem('cp:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cp:' + k, JSON.stringify(v)); return true; } catch { return false; } },
};
/* 画像などの大きなデータは IndexedDB に置く（localStorage は約5MBで一杯になるため） */
const idb = {
  open() {
    return this._p || (this._p = new Promise(res => {
      try { const r = indexedDB.open('kbcode', 1); r.onupgradeneeded = () => r.result.createObjectStore('bin'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); }
      catch { res(null); }
    }));
  },
  async run(mode, fn) {
    const db = await this.open(); if (!db) return null;
    return new Promise(res => {
      try { const t = db.transaction('bin', mode); const out = {}; fn(t.objectStore('bin'), out); t.oncomplete = () => res(out); t.onerror = t.onabort = () => res(null); }
      catch { res(null); }
    });
  },
  put(entries) { return this.run('readwrite', st => entries.forEach(([k, v]) => st.put(v, k))); },
  del(keys) { return this.run('readwrite', st => keys.forEach(k => st.delete(k))); },
  async get(keys) {
    return this.run('readonly', (st, out) => keys.forEach(k => { const r = st.get(k); r.onsuccess = () => { out[k] = r.result; }; }));
  },
  async keys() { const db = await this.open(); if (!db) return []; return new Promise(res => { try { const r = db.transaction('bin').objectStore('bin').getAllKeys(); r.onsuccess = () => res(r.result); r.onerror = () => res([]); } catch { res([]); } }); },
};
const pad = n => String(n).padStart(2, '0');
const hhmmss = d => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

/* ===================== icons ===================== */
const ICONS = {
  logo: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  files: '<path d="M9 3h7l4 4v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M16 3v4h4"/><path d="M5 8v11a2 2 0 0 0 2 2h8"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
  grid: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="5" rx="1"/><rect x="13" y="10" width="8" height="11" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  chevUp: '<path d="M7 11l5-5 5 5M7 18l5-5 5 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  filePlus: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 11v6M9 14h6"/>',
  folderPlus: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10v6M9 13h6"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 10l3 2-3 2M12 15h5"/>',
  sidebarL: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  panelB: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  err: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  ext: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  save: '<path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
};
const svg = (n, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const icon = (n, s = 16) => { const e = document.createElement('span'); e.className = 'ic'; e.innerHTML = svg(n, s); return e; };
const hydrateIcons = (root = document) => $$('[data-ic]', root).forEach(e => { e.className = 'ic'; e.innerHTML = svg(e.dataset.ic, +e.dataset.s || 16); e.removeAttribute('data-ic'); });

const EXT = {
  js: ['JS', '#cbcb41', 'javascript'], mjs: ['JS', '#cbcb41', 'javascript'], ts: ['TS', '#3b8eea', 'typescript'],
  html: ['<>', '#e5603c', 'html'], htm: ['<>', '#e5603c', 'html'], css: ['#', '#4aa3df', 'css'], scss: ['#', '#e0679b', 'scss'],
  json: ['{}', '#cbcb41', 'json'], md: ['M', '#519aba', 'markdown'], svg: ['◇', '#ffb13b', 'xml'], txt: ['≡', '#8a8a8a', 'plaintext'], xml: ['<>', '#ffb13b', 'xml'], yaml: ['Y', '#c586c0', 'yaml'], yml: ['Y', '#c586c0', 'yaml'],
};
const BIN_RE = /\.(png|jpe?g|gif|webp|avif|bmp|ico|woff2?|ttf|otf|mp3|wav|ogg|m4a|mp4|webm)$/i;
const isBin = p => BIN_RE.test(p);
for (const e of ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico']) EXT[e] = ['IMG', '#3fb68b'];
for (const e of ['mp3', 'wav', 'ogg', 'm4a']) EXT[e] = ['♪', '#c586c0'];
for (const e of ['mp4', 'webm']) EXT[e] = ['▶', '#c586c0'];
for (const e of ['woff', 'woff2', 'ttf', 'otf']) EXT[e] = ['Aa', '#8a8a8a'];
let langByExt = null;
const extOf = p => (p.match(/\.([^./]+)$/) || [, ''])[1].toLowerCase();
const langOf = p => { const e = extOf(p); return (EXT[e] || [])[2] || (langByExt && langByExt[e]) || 'plaintext'; };
const fileIcon = p => { const [t, c] = EXT[extOf(p)] || [(extOf(p) || '•').slice(0, 2).toUpperCase(), '#8a8a8a']; return h('span', { class: 'fi', style: { '--c': c } }, t); };
const base = p => p.split('/').pop();
const dirOf = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';

/* ===================== themes ===================== */
const THEMES = {
  dark: {
    label: 'Dark+', base: 'vs-dark', rules: [],
    ui: { bg: '#1e1e1e', side: '#252526', act: '#333333', 'act-fg': '#858585', 'act-on': '#ffffff', title: '#3c3c3c', 'title-fg': '#cccccc', tab: '#2d2d2d', 'tab-on': '#1e1e1e', 'tab-fg': '#969696', 'tab-fg-on': '#ffffff', line: '#2b2b2b', fg: '#cccccc', dim: '#858585', accent: '#007acc', status: '#007acc', 'status-fg': '#ffffff', input: '#3c3c3c', 'input-line': '#3c3c3c', hover: '#2a2d2e', sel: '#37373d', badge: '#4d4d4d', err: '#f48771', warn: '#cca700', info: '#75beff', ok: '#89d185', menu: '#252526', shadow: 'rgba(0,0,0,.5)' },
  },
  light: {
    label: 'Light+', base: 'vs', rules: [],
    ui: { bg: '#ffffff', side: '#f3f3f3', act: '#2c2c2c', 'act-fg': '#c5c5c5', 'act-on': '#ffffff', title: '#dddddd', 'title-fg': '#333333', tab: '#ececec', 'tab-on': '#ffffff', 'tab-fg': '#6e6e6e', 'tab-fg-on': '#333333', line: '#e5e5e5', fg: '#3b3b3b', dim: '#717171', accent: '#007acc', status: '#007acc', 'status-fg': '#ffffff', input: '#ffffff', 'input-line': '#cecece', hover: '#e8e8e8', sel: '#e4e6f1', badge: '#c4c4c4', err: '#e51400', warn: '#bf8803', info: '#1a85ff', ok: '#388a34', menu: '#ffffff', shadow: 'rgba(0,0,0,.18)' },
  },
};
const hostDark = () => { const t = document.documentElement.getAttribute('data-theme'); return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };

/* ===================== state ===================== */
const DEFAULTS = { fontSize: 14, tabSize: 2, wordWrap: false, minimap: true, lineNumbers: true, ligatures: true, fontFamily: 'JetBrains Mono', formatOnSave: true, autoRun: true, preserveLog: false, theme: 'auto', device: '1440', sticky: true, saveAsk: true, saveMode: 'local', zipExtras: false, trustEmbeds: false };
const S = {
  settings: { ...DEFAULTS, ...store.get('settings', {}) },
  name: 'Web スターター',
  files: {}, folders: [], open: [], active: null,
  ui: { panel: 'explorer', side: true, console: true, pt: 'console', pvMax: false, sideW: 250, rightW: 0, panelH: 240, expanded: [], ...store.get('ui', {}) },
};
S.ui.side = S.ui.side !== false;
if (!['auto', 'dark', 'light'].includes(S.settings.theme)) S.settings.theme = 'auto';

/* ===================== templates ===================== */
const T = {};
T.starter = {
  id: 'starter', name: 'Web スターター', desc: 'HTML・CSS・JavaScript の基本セット。カウンターと時計、コンソール出力つき。',
  files: {
    'index.html': `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>試運転</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="card">
    <p class="eyebrow">LIVE PREVIEW</p>
    <h1>こんにちは、世界</h1>
    <p id="clock" class="clock">--:--:--</p>
    <div class="row">
      <button id="minus" class="ghost" aria-label="減らす">−1</button>
      <output id="count">0</output>
      <button id="plus" aria-label="増やす">＋1</button>
    </div>
    <p class="hint">コードを書き換えると、右の画面が自動で更新されます。コンソールの出力も見てみてください。</p>
  </main>
  <script src="script.js"><\/script>
</body>
</html>
`,
    'style.css': `:root {
  --ink: #1b2430;
  --paper: #f4f6fb;
  --brand: #3b6cf6;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 20% 10%, #e5ecff, var(--paper) 55%);
  font-family: system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif;
  color: var(--ink);
}

.card {
  width: min(360px, 92vw);
  padding: 28px;
  border-radius: 20px;
  background: #fff;
  box-shadow: 0 18px 50px rgba(30, 50, 110, .16);
  text-align: center;
}

.eyebrow { margin: 0; font-size: 11px; letter-spacing: .18em; color: var(--brand); font-weight: 700; }
h1 { margin: 6px 0 2px; font-size: 26px; }
.clock { margin: 0 0 20px; font-variant-numeric: tabular-nums; color: #6b7686; }

.row { display: flex; align-items: center; justify-content: center; gap: 18px; }
output { min-width: 64px; font-size: 44px; font-weight: 700; font-variant-numeric: tabular-nums; }

button {
  width: 52px; height: 52px; border: 0; border-radius: 50%;
  background: var(--brand); color: #fff; font-size: 17px; cursor: pointer;
  transition: transform .12s, box-shadow .12s;
}
button:hover { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(59, 108, 246, .4); }
button:active { transform: scale(.94); }
button.ghost { background: #e8edf8; color: var(--ink); }

.hint { margin: 22px 0 0; font-size: 12px; line-height: 1.7; color: #6b7686; }
`,
    'script.js': `// 右下のコンソールに出力されます
const countEl = document.getElementById('count');
const clockEl = document.getElementById('clock');
let count = 0;

console.log('起動しました 🚀', { version: 1, tags: ['demo', 'preview'] });
console.table([
  { name: 'りんご', price: 120 },
  { name: 'みかん', price: 80 },
]);

function render() {
  countEl.textContent = count;
  if (count === 5) console.warn('5 に到達しました');
  if (count === 10) console.error(new Error('10 まで来ました（これはテスト用のエラーです）'));
}

document.getElementById('plus').addEventListener('click', () => { count++; render(); });
document.getElementById('minus').addEventListener('click', () => { count--; render(); });

setInterval(() => {
  clockEl.textContent = new Date().toLocaleTimeString('ja-JP');
}, 1000);
clockEl.textContent = new Date().toLocaleTimeString('ja-JP');
`,
  },
  open: ['index.html', 'script.js'], active: 'index.html',
};

T.canvas = {
  id: 'canvas', name: 'Canvas アニメーション', desc: 'マウスに反応するパーティクル。requestAnimationFrame の実験用。',
  files: {
    'index.html': `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Particles</title>
  <style>
    html, body { margin: 0; height: 100%; background: #0b1020; overflow: hidden; }
    canvas { display: block; width: 100%; height: 100%; }
    p { position: fixed; left: 14px; bottom: 10px; margin: 0; color: #8fa0c8; font: 12px system-ui; }
  </style>
</head>
<body>
  <canvas id="c"></canvas>
  <p>マウス（タップ）で粒を引き寄せます</p>
  <script src="main.js"><\/script>
</body>
</html>
`,
    'main.js': `const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const pointer = { x: -999, y: -999 };
const COUNT = 140;
let w = 0, h = 0, dpr = 1;
let particles = [];

function resize() {
  dpr = window.devicePixelRatio || 1;
  w = canvas.clientWidth; h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function spawn() {
  particles = Array.from({ length: COUNT }, () => ({
    x: Math.random() * w, y: Math.random() * h,
    vx: (Math.random() - .5) * .6, vy: (Math.random() - .5) * .6,
    r: 1 + Math.random() * 2,
  }));
}

function tick() {
  ctx.fillStyle = 'rgba(11, 16, 32, .28)';
  ctx.fillRect(0, 0, w, h);
  for (const p of particles) {
    const dx = pointer.x - p.x, dy = pointer.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 160) { p.vx += dx / d * .05; p.vy += dy / d * .05; }
    p.vx *= .985; p.vy *= .985;
    p.x = (p.x + p.vx + w) % w; p.y = (p.y + p.vy + h) % h;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = \`hsl(\${200 + d % 80}, 90%, 70%)\`;
    ctx.fill();
  }
  requestAnimationFrame(tick);
}

addEventListener('pointermove', e => { pointer.x = e.clientX; pointer.y = e.clientY; });
addEventListener('pointerleave', () => { pointer.x = pointer.y = -999; });
addEventListener('resize', () => { resize(); spawn(); });

resize(); spawn(); tick();
console.info(\`パーティクル \${COUNT} 個で開始 (\${w}×\${h}, dpr=\${dpr})\`);
`,
  },
  open: ['main.js', 'index.html'], active: 'main.js',
};

T.todo = {
  id: 'todo', name: 'ToDo アプリ', desc: 'DOM操作とイベント処理の練習。追加・完了・削除ができます。',
  files: {
    'index.html': `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ToDo</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main>
    <h1>今日やること</h1>
    <form id="form">
      <input id="input" placeholder="やることを入力" autocomplete="off" />
      <button>追加</button>
    </form>
    <ul id="list"></ul>
    <p id="status"></p>
  </main>
  <script src="app.js"><\/script>
</body>
</html>
`,
    'style.css': `body { margin: 0; padding: 28px 16px; background: #fbf7f0; color: #2d2a26; font-family: system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif; }
main { max-width: 420px; margin: 0 auto; }
h1 { font-size: 22px; margin: 0 0 16px; }
form { display: flex; gap: 8px; }
input { flex: 1; padding: 10px 12px; border: 1px solid #d9d2c5; border-radius: 8px; font: inherit; background: #fff; }
input:focus { outline: 2px solid #e0702b; outline-offset: -1px; }
button { padding: 0 16px; border: 0; border-radius: 8px; background: #e0702b; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
ul { list-style: none; padding: 0; margin: 16px 0 0; display: grid; gap: 6px; }
li { display: flex; align-items: center; gap: 10px; padding: 10px 12px; background: #fff; border-radius: 8px; border: 1px solid #eee6d8; }
li.done span { text-decoration: line-through; color: #a39b8d; }
li span { flex: 1; }
li button { background: none; color: #b5503a; padding: 0 4px; font-size: 18px; }
#status { color: #7a7266; font-size: 13px; }
`,
    'app.js': `// 状態 → 描画 の一方向データフロー
let todos = [
  { id: 1, text: 'コンソールを開く', done: true },
  { id: 2, text: 'コードを書き換えてみる', done: false },
];
let nextId = 3;

const $list = document.getElementById('list');
const $status = document.getElementById('status');

function render() {
  $list.innerHTML = '';
  for (const t of todos) {
    const li = document.createElement('li');
    li.className = t.done ? 'done' : '';
    li.innerHTML = '<input type="checkbox" ' + (t.done ? 'checked' : '') + '><span></span><button title="削除">×</button>';
    li.querySelector('span').textContent = t.text;
    li.querySelector('input').onchange = () => { t.done = !t.done; render(); };
    li.querySelector('button').onclick = () => { todos = todos.filter(x => x !== t); render(); };
    $list.append(li);
  }
  const left = todos.filter(t => !t.done).length;
  $status.textContent = \`残り \${left} 件 / 全 \${todos.length} 件\`;
  console.log('render', todos);
}

document.getElementById('form').addEventListener('submit', e => {
  e.preventDefault();
  const input = document.getElementById('input');
  const text = input.value.trim();
  if (!text) return console.warn('空のタスクは追加できません');
  todos.push({ id: nextId++, text, done: false });
  input.value = '';
  render();
});

render();
`,
  },
  open: ['app.js', 'index.html'], active: 'app.js',
};

T.ts = {
  id: 'ts', name: 'TypeScript 実験場', desc: '.ts ファイルを自動でコンパイルして実行。型エラーは「問題」に表示されます。',
  files: {
    'index.html': `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <title>TypeScript</title>
  <style>
    body { font: 15px/1.7 system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif; padding: 24px; color: #1f2933; }
    h1 { font-size: 20px; margin: 0 0 12px; }
    li { padding: 2px 0; }
    .low { color: #c0392b; font-weight: 600; }
  </style>
</head>
<body>
  <h1>在庫リスト</h1>
  <ul id="out"></ul>
  <script src="main.ts"><\/script>
</body>
</html>
`,
    'main.ts': `interface Item {
  name: string;
  stock: number;
  price: number;
}

class Inventory<T extends Item> {
  private items: T[] = [];

  add(item: T): this {
    this.items.push(item);
    return this;
  }

  lowStock(threshold = 3): T[] {
    return this.items.filter(i => i.stock <= threshold);
  }

  total(): number {
    return this.items.reduce((sum, i) => sum + i.stock * i.price, 0);
  }

  all(): readonly T[] {
    return this.items;
  }
}

const inv = new Inventory<Item>()
  .add({ name: '鉛筆', stock: 24, price: 60 })
  .add({ name: '消しゴム', stock: 2, price: 90 })
  .add({ name: 'ノート', stock: 9, price: 180 });

const out = document.getElementById('out')!;
for (const item of inv.all()) {
  const li = document.createElement('li');
  const low = inv.lowStock().includes(item);
  li.innerHTML = \`\${item.name}: \${item.stock} 個 \${low ? '<span class="low">残りわずか</span>' : ''}\`;
  out.append(li);
}

console.log('在庫評価額', inv.total().toLocaleString('ja-JP') + ' 円');
console.log('残りわずか', inv.lowStock());

// 試しに下の行のコメントを外すと、型エラーが「問題」パネルに出ます
// inv.add({ name: 'ペン', stock: '多い', price: 100 });
`,
  },
  open: ['main.ts', 'index.html'], active: 'main.ts',
};

T.console = {
  id: 'console', name: 'コンソール専用 JS', desc: 'HTML なしで JavaScript だけを実行。アルゴリズムや非同期処理の確認に。',
  files: {
    'main.js': `// HTMLファイルが無いときは main.js が単体で実行されます。
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 1. 素数
const primes = n => Array.from({ length: n }, (_, i) => i + 2)
  .filter(x => Array.from({ length: Math.floor(Math.sqrt(x)) - 1 }, (_, k) => k + 2).every(d => x % d));
console.log('素数', primes(50));

// 2. 組み込み型の表示
console.log(new Map([['a', 1], ['b', { deep: [1, 2, { x: 3 }] }]]), new Set([1, 2, 3]));
console.log({ date: new Date(0), re: /ab+c/gi, fn() {}, sym: Symbol('s'), big: 10n ** 20n, nan: NaN });

// 3. グループとテーブル
console.group('ユーザー');
console.table([{ id: 1, name: 'Aki', admin: true }, { id: 2, name: 'Ren', admin: false }]);
console.groupEnd();

// 4. 書式指定
console.log('%s は %d 歳です', '太郎', 28);

// 5. 非同期と時間計測
async function main() {
  console.time('wait');
  await sleep(300);
  console.timeEnd('wait');
  const results = await Promise.all([1, 2, 3].map(async n => { await sleep(100 * n); return n * n; }));
  console.log('Promise.all', results);
  console.assert(results.length === 4, '長さが 4 ではありません');
  console.count('done'); console.count('done');
  null.boom; // 未捕捉エラー → 赤く表示され、クリックで該当行へ
}
main();
`,
  },
  open: ['main.js'], active: 'main.js',
};

T.modules = {
  id: 'modules', name: 'ES Modules', desc: 'フォルダ分割と import / export。ファイル間の依存を自動でまとめて実行。',
  files: {
    'index.html': `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <title>Modules</title>
  <style>body{font:15px/1.7 system-ui,"Hiragino Sans","Noto Sans JP",sans-serif;padding:24px} code{background:#eef1f6;padding:2px 6px;border-radius:4px}</style>
</head>
<body>
  <h1>ES Modules</h1>
  <p id="out">…</p>
  <script type="module" src="main.js"><\/script>
</body>
</html>
`,
    'main.js': `import { add, mean } from './lib/math.js';
import fmt, { yen } from './lib/format.js';

const prices = [1280, 980, 2450, 330];
const total = prices.reduce(add, 0);

document.getElementById('out').innerHTML =
  \`合計 <code>\${yen(total)}</code> / 平均 <code>\${yen(mean(prices))}</code>\`;

console.log(fmt('合計'), total);
console.log('平均', mean(prices));
`,
    'lib/math.js': `export const add = (a, b) => a + b;

export function mean(list) {
  return list.reduce(add, 0) / list.length;
}
`,
    'lib/format.js': `const nf = new Intl.NumberFormat('ja-JP');

export const yen = n => '¥' + nf.format(Math.round(n));

export default function format(label) {
  return \`[\${label}]\`;
}
`,
  },
  open: ['main.js', 'lib/math.js', 'index.html'], active: 'main.js',
};
T.blank = {
  id: 'blank', name: '空のプロジェクト', desc: '最小限の HTML・CSS・JavaScript だけのまっさらな状態。',
  files: {
    'index.html': `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>新しいページ</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <h1>Hello</h1>
  <script src="script.js"><\/script>
</body>
</html>
`,
    'style.css': `body {
  font-family: system-ui, sans-serif;
  padding: 24px;
}
`,
    'script.js': `console.log('Hello');
`,
  },
  open: ['index.html', 'script.js', 'style.css'], active: 'index.html',
};
const SAMPLE_PNG = 'data:image/png;base64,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';
T.images = {
  id: 'images', name: '画像を使う', desc: '画像ファイルを <img>・CSS の背景・JavaScript から読み込む例。自分の画像もドロップで追加できます。',
  files: {
    'index.html': `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>画像</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <h1>画像を使う</h1>
  <img class="hero" src="assets/sample.png" alt="サンプル画像" width="192" />
  <div class="tile">CSS の background-image</div>
  <canvas id="c" width="192" height="96"></canvas>
  <p>エクスプローラーに画像をドロップすると、自分の画像を追加できます。ファイル名を書き換えて試してみてください。</p>
  <script src="app.js"><\/script>
</body>
</html>
`,
    'style.css': `body { margin: 0; padding: 24px; display: grid; gap: 16px; justify-items: start; font: 15px/1.7 system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif; color: #1f2933; }
h1 { margin: 0; font-size: 20px; }
.hero { border-radius: 16px; box-shadow: 0 8px 24px rgba(40, 60, 120, .25); }
.tile { padding: 28px 16px; width: 192px; border-radius: 12px; color: #fff; font-weight: 700; text-shadow: 0 1px 4px rgba(0, 0, 0, .5); background: url(assets/sample.png) center / cover; }
canvas { border-radius: 8px; background: #eef1f6; }
p { margin: 0; max-width: 360px; color: #5b6573; font-size: 13px; }
`,
    'app.js': `const ctx = document.getElementById('c').getContext('2d');
const img = new Image();
img.onload = () => {
  ctx.drawImage(img, 0, 0, 192, 96);
  console.log('画像を読み込みました', img.naturalWidth + ' x ' + img.naturalHeight);
};
img.src = 'assets/sample.png';
`,
    'assets/sample.png': SAMPLE_PNG,
  },
  open: ['index.html', 'assets/sample.png'], active: 'index.html',
};
const STARTERS = {
  'package.json': '{\n  "name": "my-site",\n  "version": "1.0.0",\n  "private": true,\n  "description": "",\n  "scripts": {\n    "start": "npx serve ."\n  }\n}\n',
  'vercel.json': '{\n  "$schema": "https://openapi.vercel.sh/vercel.json",\n  "cleanUrls": true\n}\n',
  'tsconfig.json': '{\n  "compilerOptions": {\n    "target": "ES2020",\n    "module": "ESNext",\n    "strict": true\n  },\n  "include": ["**/*.ts"]\n}\n',
  '.gitignore': 'node_modules/\n.vercel/\n.env\n.DS_Store\n',
};
T.vercel = {
  id: 'vercel', name: 'Vercelで公開するサイト', desc: 'index.html に package.json と vercel.json を添えた、静的サイトの土台。ZIPやGitHub経由で Vercel に載せられます。',
  files: {
    'index.html': `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>わたしのサイト</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <h1>わたしのサイト</h1>
  <p id="msg">ここから作り始めよう。</p>
  <script src="script.js"><\/script>
</body>
</html>
`,
    'style.css': `body { margin: 0; padding: 32px; font-family: system-ui, "Noto Sans JP", sans-serif; line-height: 1.7; }
h1 { margin: 0 0 8px; }
`,
    'script.js': `document.getElementById('msg').textContent = 'JavaScript も動いています ✨';\nconsole.log('ready');\n`,
    'package.json': '{\\n  "name": "my-site",\\n  "version": "1.0.0",\\n  "private": true,\\n  "scripts": {\\n    "start": "npx serve ."\\n  }\\n}\\n',
    'vercel.json': '{\\n  "$schema": "https://openapi.vercel.sh/vercel.json",\\n  "cleanUrls": true\\n}\\n',
    '.gitignore': 'node_modules/\n.vercel/\n.env\n.DS_Store\n',
  },
  open: ['index.html', 'package.json', 'vercel.json'], active: 'index.html',
};
const TEMPLATE_LIST = [T.starter, T.vercel, T.images, T.canvas, T.todo, T.ts, T.console, T.modules];
