/* ===================== workbench state ===================== */
let monaco = null, editor = null;
const models = new Map(), viewStates = new Map();
const expanded = new Set(S.ui.expanded || []);
const isMobile = () => matchMedia('(max-width:820px)').matches;
let quotaWarned = false;
const binSaved = new Map();
const persist = debounce(async () => {
  const names = Object.keys(S.files), bins = names.filter(isBin);
  const text = Object.fromEntries(names.filter(p => !isBin(p)).map(p => [p, S.files[p]]));
  const base = { name: S.name, pid: S.pid, folders: S.folders, open: S.open, active: S.active };
  let ok = true;
  const changed = bins.filter(p => binSaved.get(p) !== S.files[p]);
  if (changed.length) { const r = await idb.put(changed.map(p => ['w:' + p, S.files[p]])); if (r) changed.forEach(p => binSaved.set(p, S.files[p])); else ok = false; }
  const stale = [...binSaved.keys()].filter(p => !(p in S.files) || !isBin(p));
  if (stale.length) { await idb.del(stale.map(p => 'w:' + p)); stale.forEach(p => binSaved.delete(p)); }
  if (ok) store.set('project', { ...base, files: text, bins });
  else {
    const full = { ...base, files: S.files };
    if (!store.set('project', full)) {
      store.set('project', { ...base, files: text });
      if (!quotaWarned) { quotaWarned = true; toast('このブラウザには画像を保存できません。リロードすると画像は消えます。ZIPか.hcjpで書き出してください。', null, 12000); }
    }
  }
  store.set('ui', { ...S.ui, expanded: [...expanded] });
}, 900);
async function withBins(data, prefix) {
  const bins = (data && data.bins) || []; if (!bins.length) return data;
  const got = await idb.get(bins.map(p => prefix + p)); const files = { ...data.files }; let miss = 0;
  bins.forEach(p => { const v = got && got[prefix + p]; if (typeof v === 'string') files[p] = v; else miss++; });
  if (miss) toast(`画像など ${miss} 個のファイルをこのブラウザから読み出せませんでした`, null, 10000);
  return { ...data, files };
}

function toast(msg, action, ms = 6000) {
  const t = h('div', { class: 'toast' }, h('span', {}, msg));
  if (action) t.append(h('button', { onclick: () => { action.run(); t.remove(); } }, action.label));
  $('#toasts').append(t);
  setTimeout(() => t.remove(), ms);
}
function copyText(text) {
  const done = () => toast('コピーしました');
  const fallback = () => {
    const ta = h('textarea', { style: { position: 'fixed', opacity: 0 } }); ta.value = text; document.body.append(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch { toast('コピーできませんでした'); } ta.remove();
  };
  try { navigator.clipboard.writeText(text).then(done, fallback); } catch { fallback(); }
}

/* ---------- context menu ---------- */
function closeMenus() { $('#ctx-root').replaceChildren(); $$('.mbtn.on').forEach(b => b.classList.remove('on')); }
function showMenu(items, x, y) {
  closeMenus();
  const m = h('div', { class: 'menu', role: 'menu' });
  for (const it of items) {
    if (it === '-') { m.append(h('div', { class: 'msep' })); continue; }
    m.append(h('button', { class: 'mi' + (it.checked ? ' chk' : ''), role: 'menuitem', onclick: () => { closeMenus(); setTimeout(() => it.run(), 0); } }, h('span', {}, it.label), it.key ? h('span', { class: 'kbd' }, it.key) : null));
  }
  $('#ctx-root').append(m);
  const r = m.getBoundingClientRect();
  m.style.left = clamp(x, 4, innerWidth - r.width - 4) + 'px';
  m.style.top = clamp(y, 4, innerHeight - r.height - 4) + 'px';
}
addEventListener('pointerdown', e => { if (!e.target.closest('.menu') && !e.target.closest('.mbtn')) closeMenus(); }, true);

/* ===================== themes ===================== */
function resolveTheme() { const k = S.settings.theme; return k === 'auto' ? (hostDark() ? 'dark' : 'light') : k; }
function defineThemes() {
  for (const [k, t] of Object.entries(THEMES)) {
    const colors = { 'editor.background': t.ui.bg, 'editorGutter.background': t.ui.bg, 'minimap.background': t.ui.bg };
    if (t.fg) colors['editor.foreground'] = '#' + t.fg;
    if (t.sel) colors['editor.selectionBackground'] = t.sel;
    if (t.hl) colors['editor.lineHighlightBackground'] = t.hl;
    monaco.editor.defineTheme('cp-' + k, { base: t.base, inherit: true, rules: t.rules, colors });
  }
}
function applyTheme() {
  const root = document.documentElement, k = S.settings.theme, key = resolveTheme(), T = THEMES[key];
  Object.keys(THEMES.dark.ui).forEach(n => root.style.removeProperty('--' + n));
  if (k !== 'auto') {
    for (const [n, v] of Object.entries(T.ui)) root.style.setProperty('--' + n, v);
    root.style.colorScheme = T.base === 'vs-dark' ? 'dark' : 'light';
  } else root.style.colorScheme = '';
  if (monaco) monaco.editor.setTheme('cp-' + key);
  const dark = T.base === 'vs-dark';
  const b = $('#tb-theme'); if (b) { b.innerHTML = ''; b.append(icon(dark ? 'moon' : 'sun', 15)); }
}
new MutationObserver(() => { if (S.settings.theme === 'auto') applyTheme(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (S.settings.theme === 'auto') applyTheme(); });

/* ===================== settings ===================== */
function fontStack() {
  const f = S.settings.fontFamily;
  return (f === 'system' ? '' : `"${f}", `) + 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace';
}
function applySettings() {
  const s = S.settings;
  document.documentElement.style.setProperty('--font-code', fontStack());
  if (editor) {
    editor.updateOptions({
      fontSize: s.fontSize, tabSize: s.tabSize, wordWrap: s.wordWrap ? 'on' : 'off', minimap: { enabled: s.minimap },
      lineNumbers: s.lineNumbers ? 'on' : 'off', fontLigatures: s.ligatures, fontFamily: fontStack(), stickyScroll: { enabled: s.sticky },
    });
    models.forEach(m => m.updateOptions({ tabSize: s.tabSize, insertSpaces: true }));
    setTimeout(() => { try { monaco.editor.remeasureFonts(); } catch { /* noop */ } }, 400);
  }
  store.set('settings', s);
  updateAutoBtn(); updateStatus();
}
function setSetting(k, v) {
  S.settings[k] = v;
  if (k === 'theme') applyTheme();
  applySettings();
  renderSettings();
}
function renderSettings() {
  const s = S.settings, el = $('#set-list'); el.replaceChildren();
  const sw = (k, label) => h('label', { class: 'sw' }, h('span', {}, label), h('input', { type: 'checkbox', ...(s[k] ? { checked: '' } : {}), onchange: e => setSetting(k, e.target.checked) }), h('i'));
  const sel = (k, label, opts) => h('div', { class: 'r' }, h('span', {}, label), h('select', { 'aria-label': label, onchange: e => { const v = e.target.value; setSetting(k, isNaN(+v) || v === '' ? v : +v); } },
    opts.map(([v, l]) => h('option', { value: v, ...(String(s[k]) === String(v) ? { selected: '' } : {}) }, l))));
  const num = (k, label, min, max) => h('div', { class: 'r' }, h('span', {}, label), h('div', { class: 'num' },
    h('button', { 'aria-label': '減らす', onclick: () => setSetting(k, clamp(s[k] - 1, min, max)) }, '−'), h('span', {}, s[k]),
    h('button', { 'aria-label': '増やす', onclick: () => setSetting(k, clamp(s[k] + 1, min, max)) }, '＋')));
  el.append(
    h('h4', {}, '外観'),
    sel('theme', 'テーマ', [['auto', 'システムに合わせる'], ['dark', 'ダーク'], ['light', 'ライト']]),
    h('h4', {}, 'エディター'),
    num('fontSize', 'フォントサイズ', 10, 30),
    sel('fontFamily', 'フォント', [['JetBrains Mono', 'JetBrains Mono'], ['Fira Code', 'Fira Code'], ['Source Code Pro', 'Source Code Pro'], ['system', 'システム等幅']]),
    sel('tabSize', 'タブ幅', [[2, '2'], [4, '4'], [8, '8']]),
    sw('wordWrap', '右端で折り返す'), sw('minimap', 'ミニマップ'), sw('lineNumbers', '行番号'), sw('ligatures', 'フォント合字'), sw('sticky', 'スティッキースクロール'), sw('formatOnSave', '保存時にフォーマット'),
    h('h4', {}, '実行'),
    sw('autoRun', '編集すると自動で実行'), sw('preserveLog', '実行してもコンソールを消さない'),
    h('h4', {}, 'プロジェクト'),
    sw('saveAsk', '保存するとき方法を確認する'),
    h('button', { class: 'btn sec', style: { width: '100%' }, onclick: () => loadTemplate(T.starter) }, 'スターターに戻す'),
  );
}

/* ===================== project / files ===================== */
const cmpPath = (a, b) => a.localeCompare(b, 'ja', { numeric: true });
const listFiles = () => Object.keys(S.files).sort(cmpPath);
function validPath(p) { return !!p && !p.startsWith('/') && !p.endsWith('/') && !/[\\:*?"<>|]/.test(p) && !p.split('/').some(s => !s.trim() || s === '.' || s === '..'); }
const uriOf = p => monaco.Uri.from({ scheme: 'file', path: '/' + p });
const pathOfModel = m => decodeURIComponent(m.uri.path.slice(1));

function ensureModel(p) {
  if (isBin(p)) return null;
  let m = models.get(p);
  if (m) return m;
  const stale = monaco.editor.getModel(uriOf(p)); if (stale) stale.dispose();
  m = monaco.editor.createModel(S.files[p] ?? '', langOf(p), uriOf(p));
  m.updateOptions({ tabSize: S.settings.tabSize, insertSpaces: true });
  m.onDidChangeContent(() => { if (p in S.files) S.files[p] = m.getValue(); persist(); onProjectEdited(); });
  models.set(p, m);
  return m;
}
function disposeModel(p) { const m = models.get(p); if (m) { m.dispose(); models.delete(p); } viewStates.delete(p); }
const snapshotProject = () => ({ pid: S.pid, name: S.name, files: { ...S.files }, folders: [...S.folders], open: [...S.open], active: S.active });

function loadProject(p) {
  [...models.keys()].forEach(disposeModel);
  const act = p.active in p.files ? p.active : (p.open || []).find(x => x in p.files) || Object.keys(p.files)[0] || null;
  S.name = p.name; S.pid = p.pid || null; S.files = { ...p.files }; S.folders = [...(p.folders || [])];
  S.open = (p.open || []).filter(x => x in S.files); if (act && !S.open.includes(act)) S.open.push(act);
  S.active = null;
  expanded.clear();
  for (const f of Object.keys(S.files)) { let d = dirOf(f); while (d) { expanded.add(d); d = dirOf(d); } }
  S.folders.forEach(d => expanded.add(d));
  if (monaco) Object.keys(S.files).forEach(ensureModel);
  renderTree(); setActive(act, false); persist();
}
function loadTemplate(t) {
  const snap = snapshotProject();
  loadProject(t);
  clearConsole(); runProject(true);
  toast(`「${t.name}」を読み込みました`, { label: '元に戻す', run: () => { loadProject(snap); runProject(true); } });
}

function defaultContent(p) {
  if (/\.html?$/i.test(p)) return '<!DOCTYPE html>\n<html lang="ja">\n<head>\n  <meta charset="UTF-8" />\n  <title>New page</title>\n</head>\n<body>\n  \n</body>\n</html>\n';
  const b = base(p); if (b in STARTERS) return STARTERS[b];
  if (/\.json$/i.test(p)) return '{\n  \n}\n';
  return '';
}
function addFile(p, content) {
  S.files[p] = content ?? defaultContent(p);
  let d = dirOf(p); while (d) { expanded.add(d); d = dirOf(d); }
  ensureModel(p); renderTree(); openFile(p); persist(); scheduleRun();
}
function moveFile(a, b) {
  const content = models.get(a) ? models.get(a).getValue() : S.files[a];
  const vs = viewStates.get(a);
  disposeModel(a); delete S.files[a]; S.files[b] = content; ensureModel(b);
  if (vs) viewStates.set(b, vs);
  S.open = S.open.map(x => x === a ? b : x);
  if (S.active === a) { S.active = b; if (editor) editor.setModel(models.get(b)); }
}
function renamePath(oldP, newP) {
  if (oldP === newP) return null;
  if (!validPath(newP)) return '名前に使えない文字が含まれています';
  const isDir = !(oldP in S.files);
  if (!isDir) {
    if (newP in S.files) return 'その名前は既に使われています';
    moveFile(oldP, newP);
  } else {
    if (newP === oldP || newP.startsWith(oldP + '/')) return 'その場所には移動できません';
    const moves = Object.keys(S.files).filter(f => f.startsWith(oldP + '/'));
    if (moves.some(f => (newP + f.slice(oldP.length)) in S.files)) return '同名のファイルが既にあります';
    moves.forEach(f => moveFile(f, newP + f.slice(oldP.length)));
    S.folders = S.folders.map(d => d === oldP || d.startsWith(oldP + '/') ? newP + d.slice(oldP.length) : d);
    if (expanded.delete(oldP)) expanded.add(newP);
  }
  let d = dirOf(newP); while (d) { expanded.add(d); d = dirOf(d); }
  renderTree(); renderTabs(); renderCrumbs(); updateStatus(); persist(); scheduleRun();
  return null;
}
function deletePath(p) {
  const snap = snapshotProject();
  const isDir = !(p in S.files);
  const victims = isDir ? Object.keys(S.files).filter(f => f.startsWith(p + '/')) : [p];
  const wasActive = victims.includes(S.active);
  victims.forEach(f => { disposeModel(f); delete S.files[f]; S.open = S.open.filter(x => x !== f); });
  if (isDir) S.folders = S.folders.filter(d => d !== p && !d.startsWith(p + '/'));
  if (wasActive) { S.active = null; setActive(S.open[S.open.length - 1] || null, false); }
  renderTree(); renderTabs(); persist(); scheduleRun();
  toast(`${base(p)} を削除しました`, { label: '元に戻す', run: () => { loadProject(snap); runProject(true); } });
}
function duplicateFile(p) {
  const m = base(p).match(/^(.*?)(\.[^.]*)?$/); const dir = dirOf(p);
  let n = 1, np; do { np = (dir ? dir + '/' : '') + m[1] + ' copy' + (n > 1 ? ' ' + n : '') + (m[2] || ''); n++; } while (np in S.files);
  addFile(np, models.get(p) ? models.get(p).getValue() : S.files[p]);
}


function renderViewer(p) {
  const v = $('#viewer'); v.replaceChildren();
  const url = S.files[p] || '', bytes = Math.round((url.length - url.indexOf(',') - 1) * 0.75);
  const size = bytes > 1048576 ? (bytes / 1048576).toFixed(2) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
  const info = h('span', {}, size), stage = h('div', { class: 'vw-stage' });
  let media, zoomBtn = null;
  if (/\.(png|jpe?g|gif|webp|avif|bmp|ico)$/i.test(p)) {
    media = h('img', { src: url, alt: base(p) });
    media.onload = () => { info.textContent = `${media.naturalWidth} × ${media.naturalHeight} · ${size}`; if (media.naturalWidth <= 64) media.style.imageRendering = 'pixelated'; };
    media.onerror = () => { info.textContent = '画像を表示できません'; };
    zoomBtn = h('button', { class: 'btn sec', onclick: () => { const on = stage.classList.toggle('actual'); zoomBtn.textContent = on ? 'フィット表示' : '実寸表示'; } }, '実寸表示');
  } else if (/\.(mp3|wav|ogg|m4a)$/i.test(p)) media = h('audio', { src: url, controls: true });
  else if (/\.(mp4|webm)$/i.test(p)) media = h('video', { src: url, controls: true, style: { maxWidth: '100%', maxHeight: '100%' } });
  else media = h('div', { class: 'empty-note' }, 'このファイルはプレビューできません（プレビュー内ではそのまま利用できます）');
  stage.append(media);
  v.append(stage, h('div', { class: 'vw-bar' }, h('span', { class: 'vw-name' }, p), info, h('span', { style: { flex: 1 } }), zoomBtn, h('button', { class: 'btn sec', onclick: () => copyText(p) }, 'パスをコピー')));
}

/* ---------- new file dialog ---------- */
const COMMON_EXT = ['.html', '.css', '.js', '.ts', '.json', '.md', '.txt', '.svg', '.py'];
const COMMON_NAMES = ['package.json', 'vercel.json', 'tsconfig.json', '.gitignore'];
function openNewFileDialog(parent) {
  closeMenus();
  const wrap = $('#dlg-wrap'), inp = $('#dlg-in'), err = $('#dlg-err'), chips = $('#dlg-chips');
  wrap.classList.add('on');
  inp.value = parent ? parent + '/' : ''; err.textContent = '';
  chips.replaceChildren(...COMMON_EXT.map(x => h('button', { type: 'button', class: 'chip', onclick: () => {
    const v = inp.value, i = v.lastIndexOf('/') + 1, name = v.slice(i), dot = name.lastIndexOf('.');
    const stem = (dot > 0 ? name.slice(0, dot) : name) || 'new-file';
    inp.value = v.slice(0, i) + stem + x; inp.focus(); inp.setSelectionRange(i, i + stem.length);
  } }, x)), ...COMMON_NAMES.map(n => h('button', { type: 'button', class: 'chip', title: n + ' を作る', onclick: () => {
    const v = inp.value, i = v.lastIndexOf('/') + 1; inp.value = v.slice(0, i) + n; inp.focus();
  } }, n)));
  setTimeout(() => inp.focus(), 0);
}
function closeNewFileDialog() { $('#dlg-wrap').classList.remove('on'); if (editor && S.active && !isMobile()) editor.focus(); }
function submitNewFile() {
  const path = $('#dlg-in').value.trim().replace(/^\/+/, ''), err = $('#dlg-err');
  if (!path) { err.textContent = 'ファイル名を入力してください'; return; }
  if (!validPath(path)) { err.textContent = '名前に使えない文字が含まれています（ \\ : * ? " < > | ）'; return; }
  if (path in S.files || S.folders.includes(path)) { err.textContent = 'その名前は既に使われています'; return; }
  if (isBin(path)) { err.textContent = '画像・音声などは「ファイルを取り込む」ボタンから追加してください'; return; }
  closeNewFileDialog(); addFile(path);
}
$('#dlg-ok').onclick = submitNewFile; $('#dlg-cancel').onclick = closeNewFileDialog;
$('#dlg-pick').onclick = () => { closeNewFileDialog(); $('#file-in').click(); };
$('#dlg-in').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); submitNewFile(); } else if (e.key === 'Escape') closeNewFileDialog(); });
$('#dlg-in').addEventListener('input', () => { $('#dlg-err').textContent = ''; });
$('#dlg-wrap').addEventListener('pointerdown', e => { if (e.target.id === 'dlg-wrap') closeNewFileDialog(); });

/* ---------- tabs / active file ---------- */
function openFile(p, opts = {}) {
  if (!(p in S.files)) return;
  if (!S.open.includes(p)) S.open.push(p);
  setActive(p, opts.focus !== false);
  if (isMobile()) setMobile('editor');
}
function closeFile(p) {
  const i = S.open.indexOf(p); if (i < 0) return;
  S.open.splice(i, 1);
  if (S.active === p) setActive(S.open[i] || S.open[i - 1] || null, true);
  else { renderTabs(); persist(); }
}
function setActive(p, focus) {
  if (editor) { const cur = editor.getModel(); if (cur) viewStates.set(pathOfModel(cur), editor.saveViewState()); }
  S.active = p;
  const welcome = $('#welcome'), host = $('#monaco'), viewer = $('#viewer');
  if (p && isBin(p)) {
    host.hidden = true; welcome.hidden = true; viewer.hidden = false; renderViewer(p);
    if (editor) editor.setModel(null);
  } else if (!p) {
    viewer.hidden = true;
    if (host) host.hidden = true; welcome.hidden = false; renderWelcome();
    if (editor) editor.setModel(null);
  } else if (editor) {
    viewer.hidden = true; welcome.hidden = true; host.hidden = false;
    editor.setModel(ensureModel(p));
    const vs = viewStates.get(p); if (vs) editor.restoreViewState(vs);
    editor.layout();
    if (focus && !isMobile()) editor.focus();
  }
  renderTabs(); renderTree(); renderCrumbs(); updateStatus(); updateCC(); persist();
}
function renderTabs() {
  const el = $('#tabs'); el.replaceChildren();
  const names = S.open.map(base);
  S.open.forEach(p => {
    const dup = names.filter(n => n === base(p)).length > 1;
    el.append(h('div', {
      class: 'tab' + (p === S.active ? ' on' : ''), role: 'tab', title: p, 'aria-selected': p === S.active,
      onclick: () => openFile(p), onauxclick: e => { if (e.button === 1) { e.preventDefault(); closeFile(p); } },
    }, fileIcon(p), h('span', { class: 'name' }, base(p)), dup ? h('span', { class: 'hint' }, dirOf(p)) : null,
    h('button', { class: 'x', title: '閉じる', 'aria-label': base(p) + ' を閉じる', onclick: e => { e.stopPropagation(); closeFile(p); } }, icon('x', 13))));
  });
  const on = $('.tab.on', el);
  if (on) { if (on.offsetLeft < el.scrollLeft) el.scrollLeft = on.offsetLeft; else if (on.offsetLeft + on.offsetWidth > el.scrollLeft + el.clientWidth) el.scrollLeft = on.offsetLeft + on.offsetWidth - el.clientWidth; }
}
function renderCrumbs() {
  const el = $('#crumbs'); el.replaceChildren();
  if (!S.active) return;
  const parts = S.active.split('/');
  parts.forEach((s, i) => {
    if (i) el.append(h('span', { class: 'sep' }, '›'));
    el.append(i === parts.length - 1 ? h('span', { style: { display: 'flex', alignItems: 'center', gap: '5px' } }, fileIcon(S.active), h('b', {}, s)) : h('span', {}, s));
  });
}
function updateCC() { $('#cc-label').textContent = S.active ? `${S.active} — ${S.name}` : S.name; }

/* ---------- explorer tree ---------- */
const tree = { sel: null, renaming: null, creating: null, error: '' };
function buildTree() {
  const root = { dirs: new Map(), files: [] };
  const ensure = parts => { let n = root; for (const s of parts) { if (!n.dirs.has(s)) n.dirs.set(s, { dirs: new Map(), files: [] }); n = n.dirs.get(s); } return n; };
  for (const p of Object.keys(S.files)) { const parts = p.split('/'); const f = parts.pop(); ensure(parts).files.push({ name: f, path: p }); }
  for (const d of S.folders) ensure(d.split('/'));
  return root;
}
function inlineInput(depth, initial, onCommit, onCancel, placeholder) {
  const inp = h('input', { value: initial, placeholder, spellcheck: 'false', 'aria-label': placeholder || '名前' });
  let done = false;
  const commit = () => { if (done) return; const v = inp.value.trim(); if (!v) { done = true; onCancel(); return; } const err = onCommit(v); if (err) { tree.error = err; row.classList.add('err'); msg.textContent = err; msg.hidden = false; inp.focus(); } else done = true; };
  const msg = h('div', { class: 'tree-msg', hidden: true });
  const row = h('div', { class: 'trow', style: { paddingLeft: (8 + depth * 12 + 19) + 'px' } }, inp);
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') commit(); else if (e.key === 'Escape') { done = true; onCancel(); } });
  inp.addEventListener('blur', () => setTimeout(() => { if (!done) commit(); }, 0));
  inp.addEventListener('input', () => { row.classList.remove('err'); msg.hidden = true; });
  setTimeout(() => { inp.focus(); const dot = initial.lastIndexOf('.'); inp.setSelectionRange(0, dot > 0 ? dot : initial.length); }, 0);
  return [row, msg];
}
function renderTree() {
  const root = $('#tree'); root.replaceChildren();
  root.append(h('div', { class: 'tree-root-title' }, tree.renamingProject ? projectNameInput() : h('button', { class: 'rt-name', title: 'クリックしてプロジェクト名を変更', onclick: startRenameProject }, h('span', {}, S.name), icon('edit', 11)),
    h('button', { class: 'rt-btn', title: '保存 (Ctrl+S)', onclick: () => openSaveDialog() }, icon('save', 12), '保存'),
    h('button', { class: 'rt-btn', title: '新しいプロジェクト', onclick: () => openNewProject() }, icon('plus', 12), '新規')));
  const out = [];
  const creatingHere = (parent, depth) => {
    if (tree.creating && tree.creating.parent === parent) {
      const c = tree.creating;
      out.push(...inlineInput(depth, '', name => {
        const path = (parent ? parent + '/' : '') + name;
        if (!validPath(path)) return '名前に使えない文字が含まれています';
        if (path in S.files || S.folders.includes(path)) return 'その名前は既に使われています';
        tree.creating = null;
        if (c.type === 'folder') { S.folders.push(path); let d = path; while (d) { expanded.add(d); d = dirOf(d); } renderTree(); persist(); }
        else addFile(path);
        return null;
      }, () => { tree.creating = null; renderTree(); }, c.type === 'folder' ? 'フォルダ名' : 'ファイル名（例: app.js）'));
    }
  };
  const renderDir = (node, prefix, depth) => {
    for (const d of [...node.dirs.keys()].sort(cmpPath)) {
      const path = prefix + d, open = expanded.has(path), child = node.dirs.get(d);
      if (tree.renaming === path) out.push(...inlineInput(depth, d, v => { const e = renamePath(path, (dirOf(path) ? dirOf(path) + '/' : '') + v); if (!e) { tree.renaming = null; renderTree(); } return e; }, () => { tree.renaming = null; renderTree(); }));
      else out.push(h('div', {
        class: 'trow' + (tree.sel === path ? ' sel' : ''), style: { paddingLeft: (8 + depth * 12) + 'px' }, 'data-p': path, role: 'treeitem', 'aria-expanded': open,
        onclick: () => { tree.sel = path; open ? expanded.delete(path) : expanded.add(path); renderTree(); persist(); },
        oncontextmenu: e => { e.preventDefault(); tree.sel = path; dirMenu(path, e.clientX, e.clientY); renderTree(); },
      }, h('span', { class: 'chev' + (open ? ' open' : '') }, icon('chev', 14)), icon('folder', 15), h('span', { class: 'name' }, d)));
      if (open) { creatingHere(path, depth + 1); renderDir(child, path + '/', depth + 1); }
    }
    for (const f of node.files.sort((a, b) => cmpPath(a.name, b.name))) {
      if (tree.renaming === f.path) { out.push(...inlineInput(depth, f.name, v => { const e = renamePath(f.path, (dirOf(f.path) ? dirOf(f.path) + '/' : '') + v); if (!e) { tree.renaming = null; renderTree(); } return e; }, () => { tree.renaming = null; renderTree(); })); continue; }
      out.push(h('div', {
        class: 'trow' + (S.active === f.path ? ' active' : '') + (tree.sel === f.path && S.active !== f.path ? ' sel' : ''), style: { paddingLeft: (8 + depth * 12 + 19) + 'px' }, 'data-p': f.path, role: 'treeitem',
        onclick: () => { tree.sel = f.path; openFile(f.path); },
        oncontextmenu: e => { e.preventDefault(); tree.sel = f.path; fileMenu(f.path, e.clientX, e.clientY); renderTree(); },
      }, fileIcon(f.path), h('span', { class: 'name' }, f.name)));
    }
  };
  creatingHere('', 0);
  renderDir(buildTree(), '', 0);
  if (!out.length) out.push(h('div', { class: 'empty-note' }, 'ファイルがありません。右上の「新しいファイル」から作成するか、ファイルをここにドロップしてください。'));
  root.append(...out);
}
function startRenameProject() { showPanel('explorer'); tree.renamingProject = true; renderTree(); }
function projectNameInput() {
  let done = false;
  const inp = h('input', { class: 'rt-in', value: S.name, spellcheck: 'false', 'aria-label': 'プロジェクト名', maxlength: '80' });
  const fin = ok => { if (done) return; done = true; tree.renamingProject = false; if (ok) renameProject(inp.value); else renderTree(); };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') fin(true); else if (e.key === 'Escape') fin(false); });
  inp.addEventListener('blur', () => fin(true));
  setTimeout(() => { inp.focus(); inp.select(); }, 0);
  return inp;
}
function renameProject(v, quiet) {
  v = (v || '').trim().slice(0, 80);
  if (v && v !== S.name) {
    S.name = v;
    if (S.pid) { const all = store.get('projects', {}); if (all[S.pid]) { all[S.pid].name = v; all[S.pid].data.name = v; store.set('projects', all); } }
    updateCC(); renderTemplates(); persist();
    if (!quiet) toast(`プロジェクト名を「${v}」にしました`);
  }
  renderTree();
}
const isFolder = d => !!d && !(d in S.files) && (S.folders.includes(d) || Object.keys(S.files).some(p => p.startsWith(d + '/')));
// アップロード先: フォルダを選んでいるときだけそのフォルダ。ファイルを選んでいるときや未選択のときはいちばん上
const selDir = () => isFolder(tree.sel) ? tree.sel : '';
// 新規作成先: フォルダ選択ならそのフォルダ、ファイル選択ならそのファイルがあるフォルダ
const createDir = () => { const s = tree.sel; if (!s) return ''; const d = s in S.files ? dirOf(s) : s; return d === '' || isFolder(d) ? d : ''; };
function startCreate(type, parent) {
  parent = parent ?? createDir();
  if (type === 'file') { openNewFileDialog(parent); return; }
  showPanel('explorer');
  let d = parent; while (d) { expanded.add(d); d = dirOf(d); }
  tree.creating = { type, parent }; tree.renaming = null; renderTree();
}
function startRename(p) { p = p || tree.sel || S.active; if (!p) return; tree.renaming = p; tree.creating = null; showPanel('explorer'); renderTree(); }
function fileMenu(p, x, y) {
  showMenu([
    { label: '開く', run: () => openFile(p) }, '-',
    { label: '名前を変更', key: 'F2', run: () => startRename(p) }, { label: '複製', run: () => duplicateFile(p) },
    { label: 'パスをコピー', run: () => copyText(p) }, ...(isBin(p) ? [] : [{ label: '内容をコピー', run: () => copyText(models.get(p) ? models.get(p).getValue() : S.files[p]) }]), '-',
    { label: '削除', key: 'Del', run: () => deletePath(p) },
  ], x, y);
}
function dirMenu(p, x, y) {
  showMenu([
    { label: '新しいファイル', run: () => startCreate('file', p) }, { label: '新しいフォルダ', run: () => startCreate('folder', p) }, '-',
    { label: '名前を変更', key: 'F2', run: () => startRename(p) }, { label: '削除', key: 'Del', run: () => deletePath(p) },
  ], x, y);
}
$('#tree').addEventListener('contextmenu', e => { if (e.target.closest('.trow')) return; e.preventDefault(); showMenu([{ label: '新しいファイル', run: () => startCreate('file', '') }, { label: '新しいフォルダ', run: () => startCreate('folder', '') }], e.clientX, e.clientY); });
$('#tree').addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'F2') { e.preventDefault(); startRename(); }
  else if (e.key === 'Delete' && tree.sel) { e.preventDefault(); deletePath(tree.sel); }
});
const readDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
async function importFiles(fileList, parent) {
  fileList = Array.from(fileList);
  if (parent && !isFolder(parent)) parent = '';
  let n = 0, first = null;
  for (const f of fileList) {
    if (/\.zip$/i.test(f.name)) { await openZip(f); return; }
    if (/\.hcjp(\.json)?$/i.test(f.name)) { if (f.size > 25e6) { toast('プロジェクトファイルが大きすぎます (25MBまで)'); continue; } openHcjp(await f.text()); return; }
    const bin = isBin(f.name) || /^(image|audio|video|font)\//.test(f.type) && !/svg|xml/.test(f.type);
    if (f.size > (bin ? 3e6 : 2e6)) { toast(`${f.name} は大きすぎるため取り込めません (${bin ? 3 : 2}MBまで)`); continue; }
    let p = (parent ? parent + '/' : '') + f.name; if (p in S.files) p = (parent ? parent + '/' : '') + 'copy-' + f.name;
    let content;
    if (bin) { if (!isBin(p)) { toast(`${f.name} は未対応の形式です`); continue; } content = await readDataURL(f); }
    else { content = await f.text(); if (/^\s*\{\s*"format"\s*:\s*"hcjp"/.test(content)) { openHcjp(content); return; } if (content.includes('\u0000')) { toast(`${f.name} は未対応の形式です`); continue; } }
    S.files[p] = content; ensureModel(p); n++; first ||= p;
    let d = dirOf(p); while (d) { expanded.add(d); d = dirOf(d); }
  }
  if (n) { renderTree(); openFile(first, { focus: false }); persist(); scheduleRun(); toast(`${n} 個のファイルを取り込みました`); }
}
$('#file-in').addEventListener('change', e => { importFiles(e.target.files, selDir()); e.target.value = ''; });
$('#tree').addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('#tree').classList.add('tree-drop'); } });
$('#tree').addEventListener('dragleave', () => $('#tree').classList.remove('tree-drop'));
$('#tree').addEventListener('drop', e => { e.preventDefault(); $('#tree').classList.remove('tree-drop'); if (e.dataTransfer.files.length) { const row = e.target.closest && e.target.closest('.trow'); const p = row && row.dataset.p; importFiles(e.dataTransfer.files, p && isFolder(p) ? p : selDir()); } });
$('#ex-newfile').onclick = () => startCreate('file');
$('#ex-newdir').onclick = () => startCreate('folder');
$('#ex-upload').onclick = () => $('#file-in').click();
$('#ex-add').onclick = () => startCreate('file');
$('#ex-add-img').onclick = () => $('#file-in').click();
$('#ex-collapse').onclick = () => { expanded.clear(); renderTree(); persist(); };

/* ===================== search ===================== */
const SQ = { case: false, word: false, re: false };
let lastHits = [];
function runSearch() {
  const q = $('#s-q').value, res = $('#s-res'), sum = $('#s-sum');
  res.replaceChildren(); lastHits = [];
  if (!q || !monaco) { sum.textContent = ''; return; }
  let total = 0, files = 0;
  try {
    for (const p of listFiles()) {
      const m = models.get(p); if (!m) continue;
      const ms = m.findMatches(q, true, SQ.re, SQ.case, SQ.word ? '`~!@#$%^&*()-=+[{]}\\|;:\'",.<>/? \t' : null, SQ.re, 1000);
      if (!ms.length) continue;
      files++; total += ms.length; lastHits.push({ p, ms });
      const box = h('div'); let open = true;
      const head = h('div', { class: 's-file', onclick: () => { open = !open; box.hidden = !open; } }, icon('chev', 13), fileIcon(p), h('span', {}, base(p)), h('span', { class: 'cnt' }, ms.length));
      res.append(head, box);
      ms.slice(0, 200).forEach(mm => {
        const line = m.getLineContent(mm.range.startLineNumber), a = mm.range.startColumn - 1, b = mm.range.endLineNumber === mm.range.startLineNumber ? mm.range.endColumn - 1 : line.length;
        const start = Math.max(0, a - 24);
        box.append(h('button', { class: 's-hit', title: `${p}:${mm.range.startLineNumber}`, onclick: () => gotoLocation(p, mm.range.startLineNumber, mm.range.startColumn, mm.range) },
          (start ? '…' : '') + line.slice(start, a).replace(/^\s+/, start ? ' ' : ''), h('mark', {}, line.slice(a, b)), line.slice(b, b + 80)));
      });
    }
    sum.textContent = total ? `${files} 個のファイルに ${total} 件` : '結果がありません';
  } catch (e) { sum.textContent = '検索条件が正しくありません'; }
}
const runSearchSoon = debounce(runSearch, 160);
$('#s-q').addEventListener('input', runSearchSoon);
$('#s-q').addEventListener('keydown', e => { if (e.key === 'Enter') runSearch(); });
for (const [id, k] of [['s-case', 'case'], ['s-word', 'word'], ['s-re', 're']]) $('#' + id).onclick = e => { SQ[k] = !SQ[k]; e.currentTarget.classList.toggle('on', SQ[k]); runSearch(); };
$('#s-do').onclick = () => {
  runSearch();
  const repl = $('#s-r').value; let n = 0;
  for (const { p, ms } of lastHits) {
    const m = models.get(p);
    m.pushEditOperations([], ms.map(mm => ({ range: mm.range, text: SQ.re && mm.matches ? repl.replace(/\$(\d+|&)/g, (_, k) => k === '&' ? mm.matches[0] : (mm.matches[+k] ?? '')) : repl })), () => null);
    n += ms.length;
  }
  runSearch();
  if (n) toast(`${n} 件を置換しました`);
};
function gotoLocation(p, line, col = 1, range = null) {
  if (!(p in S.files)) return;
  openFile(p, { focus: false });
  if (!editor) return;
  if (isMobile()) setMobile('editor');
  const pos = { lineNumber: Math.max(1, line), column: col };
  editor.setPosition(pos); editor.revealLineInCenter(pos.lineNumber);
  if (range) editor.setSelection(range);
  editor.focus();
}

/* ===================== templates panel ===================== */
function renderTemplates() {
  const el = $('#tpl-list'); el.replaceChildren();
  el.append(h('button', { class: 'btn block', onclick: () => openNewProject() }, icon('plus', 14), '新しいプロジェクト'),
    h('button', { class: 'btn sec block', onclick: () => $('#file-in').click() }, icon('upload', 14), 'ファイル・ZIPから開く'));
  const saved = Object.values(store.get('projects', {})).sort((a, b) => b.ts - a.ts);
  el.append(h('h4', { class: 'pj-h' }, '保存済み（このブラウザ）'));
  if (!saved.length) el.append(h('div', { class: 'empty-note', style: { padding: '0 14px 10px' } }, 'まだありません。Ctrl+S で保存すると、ここに並びます。'));
  saved.forEach(p => el.append(h('div', { class: 'pj' + (p.id === S.pid ? ' cur' : '') },
    h('button', { class: 'pj-main', onclick: () => openSaved(p.id) }, h('b', {}, p.name), h('span', {}, new Date(p.ts).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' · ' + savedCount(p) + ' ファイル')),
    h('button', { class: 'small-ic', title: '削除', 'aria-label': p.name + ' を削除', onclick: () => deleteSaved(p.id) }, icon('trash', 14)))));
  el.append(h('h4', { class: 'pj-h' }, 'テンプレート'));
  TEMPLATE_LIST.forEach(t => el.append(h('button', { class: 'tpl', onclick: () => loadTemplate(t) }, h('b', {}, t.name), h('p', {}, t.desc), h('span', { class: 'chips' }, Object.keys(t.files).map(f => h('span', { class: 'chip' }, f))))));
}

/* ===================== welcome ===================== */
function renderWelcome() {
  const el = $('#welcome'); el.replaceChildren();
  const k = (a, b) => h('div', { class: 'kr' }, h('span', {}, a), h('span', { class: 'kbd' }, b));
  el.append(h('div', { class: 'wl' },
    h('div', { class: 'wm' }, h('span', { html: svg('logo', 96) })),
    h('h2', {}, 'KB Code'), h('p', { class: 'sub' }, 'KazutBank Code ― 書いて、右で動かす。'),
    h('div', { class: 'cols' },
      h('div', {}, h('h3', {}, 'スタート'),
        h('button', { class: 'lnk', onclick: () => startCreate('file') }, icon('filePlus', 15), '新しいファイル'),
        h('button', { class: 'lnk', onclick: () => openPalette('files') }, icon('file', 15), 'ファイルを開く…'),
        h('button', { class: 'lnk', onclick: () => showPanel('templates') }, icon('grid', 15), 'テンプレートから始める'),
        h('button', { class: 'lnk', onclick: () => $('#file-in').click() }, icon('upload', 15), '画像・ファイルを取り込む'),
        h('button', { class: 'lnk', onclick: () => runProject(true) }, icon('play', 15), 'プレビューを実行')),
      h('div', {}, h('h3', {}, 'ショートカット'),
        k('ファイルを開く', MOD + 'P'), k('コマンドパレット', MOD + SHIFT + 'P'), k('保存して実行', MOD + 'S'), k('実行', MOD + 'Enter'), k('全体を検索', MOD + SHIFT + 'F'), k('サイドバー', MOD + 'B'), k('コンソール', MOD + 'J')))));
}

/* ===================== status bar ===================== */
const SB = {};
function buildStatusbar() {
  const bar = $('#statusbar'); bar.replaceChildren();
  SB.run = h('span', { class: 'si' }, icon('play', 12), h('span', { id: 'sb-run' }, '準備完了'));
  SB.prob = h('button', { class: 'si', title: '問題を表示 (Ctrl+Shift+M)', onclick: () => showPanelTab('problems') }, icon('err', 13), h('span', { id: 'sb-e' }, '0'), icon('warn', 13), h('span', { id: 'sb-w' }, '0'));
  SB.pos = h('span', { class: 'si', id: 'sb-pos' }); SB.tab = h('button', { class: 'si', id: 'sb-tab', title: 'タブ幅', onclick: () => setSetting('tabSize', S.settings.tabSize === 2 ? 4 : S.settings.tabSize === 4 ? 8 : 2) });
  SB.lang = h('span', { class: 'si', id: 'sb-lang' }); SB.auto = h('button', { class: 'si', id: 'sb-auto', title: '自動実行の切り替え', onclick: () => setSetting('autoRun', !S.settings.autoRun) });
  bar.append(h('div', { class: 'sg' }, SB.run, SB.prob), h('div', { class: 'sg' }, SB.pos, SB.tab, h('span', { class: 'si' }, 'UTF-8'), h('span', { class: 'si' }, 'LF'), SB.lang, SB.auto));
}
function updateStatus() {
  if (!SB.pos) return;
  const p = editor && editor.getPosition(), sel = editor && editor.getSelection(), m = editor && editor.getModel();
  if (m && p) {
    let t = `行 ${p.lineNumber}、列 ${p.column}`;
    if (sel && !sel.isEmpty()) t += `（${m.getValueInRange(sel).length} 文字選択）`;
    SB.pos.textContent = t; SB.lang.textContent = (m.getLanguageId() || '').replace(/^./, c => c.toUpperCase());
  } else { SB.pos.textContent = ''; SB.lang.textContent = ''; }
  SB.tab.textContent = `スペース: ${S.settings.tabSize}`;
  SB.auto.textContent = S.settings.autoRun ? '自動実行: オン' : '自動実行: オフ';
}
function setRunStatus(text, state) {
  const e = $('#sb-run'); if (e) e.textContent = text;
  const d = $('#pv-dot'); if (d) d.className = 'dot ' + (state || '');
  const st = $('#pv-st'); if (st) st.textContent = text;
}
function updateAutoBtn() {
  const b = $('#pv-auto'); if (!b) return;
  b.style.color = S.settings.autoRun ? 'var(--ok)' : 'var(--dim)';
  b.title = S.settings.autoRun ? '自動実行: オン（クリックでオフ）' : '自動実行: オフ（クリックでオン）';
  b.setAttribute('aria-pressed', S.settings.autoRun);
}
$('#pv-auto').onclick = () => setSetting('autoRun', !S.settings.autoRun);

/* ===================== problems ===================== */
function updateProblems() {
  if (!monaco) return;
  const sev = monaco.MarkerSeverity;
  const ms = monaco.editor.getModelMarkers({}).filter(m => m.resource.scheme === 'file' && m.severity >= sev.Info)
    .sort((a, b) => b.severity - a.severity || a.resource.path.localeCompare(b.resource.path) || a.startLineNumber - b.startLineNumber);
  const e = ms.filter(m => m.severity === sev.Error).length, w = ms.filter(m => m.severity === sev.Warning).length;
  $('#sb-e').textContent = e; $('#sb-w').textContent = w;
  const b = $('#b-prob'); b.hidden = !ms.length; b.textContent = ms.length; b.className = 'cnt-b' + (e ? ' e' : w ? ' w' : '');
  const list = $('#prob-list'); list.replaceChildren();
  if (!ms.length) list.append(h('div', { class: 'empty-note' }, 'ワークスペースに問題は見つかりませんでした。'));
  ms.slice(0, 300).forEach(m => {
    const p = decodeURIComponent(m.resource.path.slice(1));
    list.append(h('button', { class: 'pr-row ' + (m.severity === sev.Error ? 'e' : m.severity === sev.Warning ? 'w' : 'i'), onclick: () => gotoLocation(p, m.startLineNumber, m.startColumn) },
      icon(m.severity === sev.Error ? 'err' : m.severity === sev.Warning ? 'warn' : 'info', 14), h('span', { class: 'm' }, m.message), h('span', { class: 'loc' }, `${p} [${m.startLineNumber}, ${m.startColumn}]`)));
  });
}

/* ===================== layout / panels ===================== */
function applyLayout() {
  const app = $('#app');
  app.classList.toggle('no-side', !S.ui.side); app.classList.toggle('no-panel', !S.ui.console); app.classList.toggle('pv-max', !!S.ui.pvMax);
  app.style.setProperty('--side-w', S.ui.sideW + 'px');
  app.style.setProperty('--right-w', S.ui.rightW ? S.ui.rightW + 'px' : '46%');
  app.style.setProperty('--panel-h', S.ui.panelH + 'px');
  const mx = $('#tb-pv'); mx.innerHTML = ''; mx.append(icon(S.ui.pvMax ? 'shrink' : 'expand', 15)); mx.title = S.ui.pvMax ? 'プレビューを元に戻す' : 'プレビューを最大化';
  $('#tb-side').classList.toggle('off', !S.ui.side); $('#tb-panel').classList.toggle('off', !S.ui.console);
  if (editor) editor.layout();
}
function showPanel(name) {
  S.ui.panel = name; if (!isMobile()) S.ui.side = true;
  $$('.act[data-panel]').forEach(b => b.classList.toggle('on', b.dataset.panel === name));
  $$('.sb-panel').forEach(p => p.classList.toggle('on', p.id === 'pn-' + name));
  if (name === 'search') { setTimeout(() => $('#s-q').focus(), 0); const sel = editor && editor.getSelection(); if (sel && !sel.isEmpty() && editor.getModel()) { const t = editor.getModel().getValueInRange(sel); if (t && !t.includes('\n')) { $('#s-q').value = t; runSearch(); } } }
  applyLayout(); persist();
}
function showPanelTab(t) {
  S.ui.pt = t; if (!S.ui.console) S.ui.console = true;
  $$('.pn-tab').forEach(b => b.classList.toggle('on', b.dataset.pt === t));
  $('#pb-console').classList.toggle('on', t === 'console'); $('#pb-problems').classList.toggle('on', t === 'problems');
  $('#con-tools').style.visibility = t === 'console' ? '' : 'hidden';
  if (isMobile()) setMobile('console');
  applyLayout(); persist();
}
$$('.pn-tab').forEach(b => b.onclick = () => showPanelTab(b.dataset.pt));
$$('.act[data-panel]').forEach(b => b.onclick = () => {
  const n = b.dataset.panel;
  if (!isMobile() && S.ui.panel === n && S.ui.side) { S.ui.side = false; applyLayout(); persist(); } else showPanel(n);
});
function setMobile(m) { $('#app').dataset.m = m; $$('#mnav button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); if (editor) setTimeout(() => editor.layout(), 0); }
$$('#mnav button').forEach(b => b.onclick = () => { const m = b.dataset.m; if (m === 'console') { S.ui.console = true; showPanelTab(S.ui.pt); } setMobile(m); if (m === 'preview') { if (!current) runProject(true); } });
const toggleSide = () => { S.ui.side = !S.ui.side; applyLayout(); persist(); };
const togglePanel = () => { S.ui.console = !S.ui.console; applyLayout(); persist(); };
const togglePvMax = () => { S.ui.pvMax = !S.ui.pvMax; applyLayout(); persist(); };
$('#tb-side').onclick = toggleSide; $('#tb-panel').onclick = togglePanel; $('#tb-pv').onclick = togglePvMax;
$('#tb-theme').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); themeMenu(r.right - 180, r.bottom + 4); };
function themeMenu(x, y) {
  showMenu([['auto', 'システムに合わせる'], ['dark', 'ダーク'], ['light', 'ライト']].map(([k, l]) => ({ label: l, checked: S.settings.theme === k, run: () => setSetting('theme', k) })), x, y);
}
function splitter(el, axis, get, set, min, max, invert) {
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    const start = axis === 'x' ? e.clientX : e.clientY, b0 = get();
    document.body.classList.add('dragging', axis === 'x' ? 'dx' : 'dy'); el.classList.add('on');
    const mv = ev => { const d = (axis === 'x' ? ev.clientX : ev.clientY) - start; set(clamp(b0 + (invert ? -d : d), min(), Math.max(min(), max()))); if (editor) editor.layout(); };
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); document.body.classList.remove('dragging', 'dx', 'dy'); el.classList.remove('on'); persist(); fitStage(); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
}
splitter($('#sp-side'), 'x', () => S.ui.sideW, v => { S.ui.sideW = v; applyLayout(); }, () => 170, () => 520, false);
splitter($('#sp-right'), 'x', () => $('#rightpane').getBoundingClientRect().width, v => { S.ui.rightW = v; applyLayout(); }, () => 300, () => innerWidth - (S.ui.side ? S.ui.sideW + 48 : 0) - 280, true);
splitter($('#sp-panel'), 'y', () => S.ui.panelH, v => { S.ui.panelH = v; applyLayout(); }, () => 70, () => $('#rightpane').getBoundingClientRect().height - 130, true);
$('#sp-side').addEventListener('dblclick', () => { S.ui.sideW = 250; applyLayout(); persist(); });
$('#sp-right').addEventListener('dblclick', () => { S.ui.rightW = 0; applyLayout(); persist(); fitStage(); });

/* ===================== modal / save / projects ===================== */
function closeModal() { const m = $('#mdl-wrap'); if (m) m.remove(); if (editor && S.active && !isMobile()) editor.focus(); }
function openModal(title, body, actions) {
  closeModal(); closeMenus();
  const wrap = h('div', { id: 'mdl-wrap', class: 'dlg-wrap', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'dlg' }, h('h3', {}, title), body, h('div', { class: 'dlg-act' }, actions)));
  wrap.addEventListener('pointerdown', e => { if (e.target === wrap) closeModal(); });
  wrap.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeModal(); });
  document.body.append(wrap);
  return wrap;
}
function projectData() {
  const files = { ...S.files };
  models.forEach((m, p) => { files[p] = m.getValue(); });
  return { format: 'hcjp', version: 1, name: S.name, savedAt: new Date().toISOString(), files, folders: S.folders, open: S.open, active: S.active };
}
async function saveLocal() {
  const d = projectData();
  if (!S.pid) S.pid = 'p' + Date.now().toString(36);
  const all = store.get('projects', {});
  const names = Object.keys(d.files), bins = names.filter(isBin);
  const text = Object.fromEntries(names.filter(p => !isBin(p)).map(p => [p, d.files[p]]));
  let data = { ...d, files: text, bins };
  if (bins.length) {
    const r = await idb.put(bins.map(p => ['s:' + S.pid + ':' + p, d.files[p]]));
    if (!r) data = d;
  }
  all[S.pid] = { id: S.pid, name: S.name, ts: Date.now(), data };
  await persist.flush();
  if (!store.set('projects', all)) { toast('保存容量が足りませんでした。ファイルに書き出してください。', { label: '書き出す', run: exportFile }); return false; }
  renderTemplates(); toast(`「${S.name}」をブラウザに保存しました`); return true;
}
async function exportFile() {
  const text = JSON.stringify(projectData()), stem = S.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'project';
  const dl = await getDownloads();
  let useAnchor = !dl;
  if (dl) {
    const attempt = ext => dl.save({ filename: stem + ext, data: text });
    try {
      try { await attempt('.hcjp'); }
      catch (e) { if (e && e.code === 'rejected_extension') await attempt('.hcjp.json'); else throw e; }
      toast('プロジェクトファイルを保存しました'); return;
    } catch (e) {
      const c = e && e.code;
      if (c === 'declined') { toast('保存をキャンセルしました'); return; }
      if (c === 'rate_limited') { toast('保存の確認が開いています。少し待ってからもう一度お試しください'); return; }
      useAnchor = true;
    }
  }
  if (useAnchor) {
    try {
      const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' })), download: stem + '.hcjp', style: { display: 'none' } });
      document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 8000);
      toast(`${stem}.hcjp のダウンロードを開始しました。ブラウザの保存先を確認してください`); return;
    } catch {}
  }
  copyText(text); toast('ファイル保存に失敗したため、内容（JSON）をコピーしました');
}
function doSave(mode) { return mode === 'zip' ? exportZip() : mode === 'file' ? exportFile() : saveLocal(); }
function requestSave() { if (S.settings.saveAsk === false) doSave(S.settings.saveMode); else openSaveDialog(); }
function openSaveDialog() {
  let mode = ['file', 'zip'].includes(S.settings.saveMode) ? S.settings.saveMode : 'local';
  const name = h('input', { class: 'dlg-in', value: S.name, spellcheck: 'false', 'aria-label': 'プロジェクト名' });
  const remember = h('input', { type: 'checkbox', id: 'sv-rem' });
  const extras = h('input', { type: 'checkbox', ...(S.settings.zipExtras ? { checked: '' } : {}) });
  const extrasRow = h('label', { class: 'dlg-rem', style: { marginLeft: '28px' } }, extras, 'パソコンで動かす補助も追加する（README・起動スクリプト・TypeScriptの変換済みJS）');
  const opts = [['local', 'ブラウザに保存', 'ローカルストレージに保存します。左の「プロジェクト」から、いつでも開き直せます。'], ['zip', 'ZIPで書き出す', 'エディタ内のファイルを、画像なども含めてすべてそのままZIPにまとめます。展開して index.html を開くと、パソコンで動かせます。'], ['file', 'ファイルに書き出す（.hcjp）', 'このエディタ用のプロジェクトファイルです。保存して、後でここで開き直す用途に向きます。']];
  const rows = opts.map(([v, t, d]) => { const r = h('input', { type: 'radio', name: 'sv-mode', value: v, ...(v === mode ? { checked: '' } : {}), onchange: () => { mode = v; extrasRow.hidden = mode !== 'zip'; } }); return h('label', { class: 'opt' }, r, h('span', {}, h('b', {}, t), h('em', {}, d))); });
  const go = () => { renameProject(name.value, true); S.settings.saveMode = mode; S.settings.zipExtras = extras.checked; if (remember.checked) S.settings.saveAsk = false; store.set('settings', S.settings); closeModal(); renderTree(); updateCC(); renderSettings(); doSave(mode); };
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  const wrap = openModal('プロジェクトを保存', h('div', {}, h('label', { class: 'dlg-lab' }, 'プロジェクト名'), name, h('div', { class: 'opts' }, rows), extrasRow, h('label', { class: 'dlg-rem' }, remember, '次回から確認せず、この方法で保存する（設定で戻せます）')),
    [h('span', { style: { flex: 1 } }), h('button', { class: 'btn sec', onclick: closeModal }, 'キャンセル'), h('button', { class: 'btn', onclick: go }, '保存')]);
  extrasRow.hidden = mode !== 'zip';
  setTimeout(() => { name.focus(); name.select(); }, 0);
  return wrap;
}
function openNewProject() {
  const name = h('input', { class: 'dlg-in', value: '無題のプロジェクト', spellcheck: 'false', 'aria-label': 'プロジェクト名' });
  const sel = h('select', { class: 'dlg-sel', 'aria-label': '開始内容' }, h('option', { value: 'blank' }, '空のプロジェクト'), TEMPLATE_LIST.map(t => h('option', { value: t.id }, 'テンプレート: ' + t.name)));
  const go = () => {
    const base = sel.value === 'blank' ? T.blank : T[sel.value], nm = name.value.trim() || '無題のプロジェクト', snap = snapshotProject();
    closeModal(); loadProject({ ...base, name: nm, pid: null }); clearConsole(); runProject(true); renderTemplates();
    toast(`「${nm}」を作成しました`, { label: '元に戻す', run: () => { loadProject(snap); runProject(true); renderTemplates(); } });
  };
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  openModal('新しいプロジェクト', h('div', {}, h('label', { class: 'dlg-lab' }, 'プロジェクト名'), name, h('label', { class: 'dlg-lab' }, '開始内容'), sel, h('p', { class: 'dlg-note', style: { marginTop: '10px' } }, '現在のプロジェクトは置き換わります。保存していない内容は、作成直後なら「元に戻す」で復元できます。')),
    [h('span', { style: { flex: 1 } }), h('button', { class: 'btn sec', onclick: closeModal }, 'キャンセル'), h('button', { class: 'btn', onclick: go }, '作成')]);
  setTimeout(() => { name.focus(); name.select(); }, 0);
}
async function openSaved(id) {
  const p = store.get('projects', {})[id]; if (!p) return;
  const snap = snapshotProject();
  const data = await withBins(p.data, 's:' + id + ':');
  loadProject({ ...data, name: p.name, pid: id }); clearConsole(); runProject(true); renderTemplates();
  toast(`「${p.name}」を開きました`, { label: '元に戻す', run: () => { loadProject(snap); runProject(true); renderTemplates(); } });
}
const savedCount = p => Object.keys((p.data && p.data.files) || {}).length + ((p.data && p.data.bins) || []).length;
function openSavedList() {
  const body = h('div', { class: 'pj-list', style: { maxHeight: '55vh', overflow: 'auto' } });
  const draw = () => {
    body.replaceChildren();
    const saved = Object.entries(store.get('projects', {})).map(([id, p]) => ({ id, ...p })).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    if (!saved.length) { body.append(h('p', { class: 'dlg-note' }, 'このブラウザに保存したプロジェクトはまだありません。Ctrl+S で「このブラウザに保存」を選ぶと、ここに並びます。')); return; }
    saved.forEach(p => body.append(h('div', { class: 'pj' + (p.id === S.pid ? ' cur' : '') },
      h('button', { class: 'pj-main', onclick: () => { closeModal(); openSaved(p.id); } }, h('b', {}, p.name), h('span', {}, new Date(p.ts).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' · ' + savedCount(p) + ' ファイル')),
      h('button', { class: 'small-ic', title: '削除', onclick: () => { deleteSaved(p.id); draw(); } }, icon('trash', 14)))));
  };
  draw();
  openModal('保存したプロジェクトを開く', body, [h('span', { style: { flex: 1 } }), h('button', { class: 'btn sec', onclick: closeModal }, '閉じる')]);
}
function deleteSaved(id) {
  const all = store.get('projects', {}), p = all[id]; if (!p) return;
  delete all[id]; store.set('projects', all); renderTemplates();
  toast(`「${p.name}」を削除しました`, { label: '元に戻す', run: () => { const a = store.get('projects', {}); a[id] = p; store.set('projects', a); renderTemplates(); } });
}
function parseHcjp(text) {
  let d; try { d = JSON.parse(text); } catch { return null; }
  if (!d || d.format !== 'hcjp' || !d.files || typeof d.files !== 'object') return null;
  const files = {}; for (const [p, c] of Object.entries(d.files)) if (validPath(p) && typeof c === 'string') files[p] = c;
  if (!Object.keys(files).length) return null;
  return { name: String(d.name || '読み込んだプロジェクト').slice(0, 80), files, folders: (Array.isArray(d.folders) ? d.folders : []).filter(x => typeof x === 'string' && validPath(x)), open: Array.isArray(d.open) ? d.open : [], active: d.active };
}
function openHcjp(text) {
  const p = parseHcjp(text);
  if (!p) { toast('プロジェクトファイルとして読み込めませんでした'); return; }
  const snap = snapshotProject();
  loadProject({ ...p, pid: null }); clearConsole(); runProject(true); renderTemplates();
  toast(`「${p.name}」を開きました`, { label: '元に戻す', run: () => { loadProject(snap); runProject(true); renderTemplates(); } });
}
