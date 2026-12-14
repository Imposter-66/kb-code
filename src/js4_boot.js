/* ===================== commands ===================== */
const cmds = [], CMD = {};
const def = (id, label, run, key, extra = {}) => { const c = { id, label, run, key, ...extra }; cmds.push(c); CMD[id] = c; };
const doEditor = id => { if (editor) { editor.focus(); editor.trigger('cp', id, null); } };
async function saveAndRun() {
  if (editor && editor.getModel() && S.settings.formatOnSave) { try { await editor.getAction('editor.action.formatDocument').run(); } catch { /* フォーマッタが無い言語 */ } }
  persist.flush(); runProject(true); requestSave();
}
def('cp.run', '実行: プレビューを実行', () => runProject(true), MOD + 'Enter');
def('cp.reload', '実行: プレビューを再読み込み', () => runProject(true));
def('cp.auto', '実行: 自動実行を切り替え', () => setSetting('autoRun', !S.settings.autoRun), null, { checked: () => S.settings.autoRun });
def('cp.clear', 'コンソール: クリア', () => clearConsole());
def('cp.save', 'ファイル: 保存…（実行も更新）', saveAndRun, MOD + 'S');
def('cp.savelocal', 'ファイル: ブラウザに保存（ローカルストレージ）', () => saveLocal());
def('cp.savezip', 'ファイル: ZIPで書き出す', () => exportZip());
def('cp.renameproject', 'プロジェクト: 名前を変更', () => startRenameProject());
def('cp.savefile', 'ファイル: .hcjp ファイルに書き出す', () => exportFile());
def('cp.newproject', 'プロジェクト: 新しいプロジェクト', () => openNewProject());
def('cp.opensaved', 'プロジェクト: 保存したプロジェクトを開く…', () => openSavedList());
def('cp.openhcjp', 'プロジェクト: ファイル（.hcjp / .zip）から開く…', () => $('#file-in').click());
def('cp.newfile', 'ファイル: 新しいファイル', () => startCreate('file'), MOD + 'N');
def('cp.newdir', 'ファイル: 新しいフォルダ', () => startCreate('folder'));
def('cp.quickopen', 'ファイル: ファイルを開く…', () => openPalette('files'), MOD + 'P');
def('cp.close', 'ファイル: エディターを閉じる', () => S.active && closeFile(S.active), MOD + 'W');
def('cp.closeall', 'ファイル: すべてのエディターを閉じる', () => { S.open = []; setActive(null, false); });
def('cp.import', 'ファイル: 画像・ファイルを取り込む…', () => $('#file-in').click());
def('cp.copyfile', 'ファイル: 内容をクリップボードにコピー', () => editor && editor.getModel() && copyText(editor.getModel().getValue()));
def('cp.rename', 'ファイル: 名前を変更', () => startRename(), 'F2');
def('cp.palette', '表示: コマンドパレット', () => openPalette('cmds'), MOD + SHIFT + 'P', { hidden: true });
def('cp.format', 'エディター: ドキュメントをフォーマット', () => doEditor('editor.action.formatDocument'), SHIFT + 'Alt+F');
def('ed.undo', '編集: 元に戻す', () => doEditor('undo'), MOD + 'Z');
def('ed.redo', '編集: やり直し', () => doEditor('redo'), MOD + 'Y');
def('ed.find', '編集: 検索', () => doEditor('actions.find'), MOD + 'F');
def('ed.replace', '編集: 置換', () => doEditor('editor.action.startFindReplace'), MOD + 'H');
def('ed.wrap', 'エディター: 折り返しを切り替え', () => setSetting('wordWrap', !S.settings.wordWrap), null, { checked: () => S.settings.wordWrap });
def('ed.minimap', 'エディター: ミニマップを切り替え', () => setSetting('minimap', !S.settings.minimap), null, { checked: () => S.settings.minimap });
def('ed.zoomin', 'エディター: 文字を大きく', () => setSetting('fontSize', clamp(S.settings.fontSize + 1, 10, 30)));
def('ed.zoomout', 'エディター: 文字を小さく', () => setSetting('fontSize', clamp(S.settings.fontSize - 1, 10, 30)));
def('view.explorer', '表示: エクスプローラー', () => showPanel('explorer'), MOD + SHIFT + 'E');
def('view.search', '表示: 全体を検索', () => showPanel('search'), MOD + SHIFT + 'F');
def('view.templates', '表示: テンプレート', () => showPanel('templates'));
def('view.settings', '表示: 設定', () => showPanel('settings'), MOD + ',');
def('view.side', '表示: サイドバーの表示切り替え', toggleSide, MOD + 'B', { checked: () => S.ui.side });
def('view.console', '表示: コンソールの表示切り替え', () => { if (S.ui.console && S.ui.pt === 'console') togglePanel(); else showPanelTab('console'); }, MOD + 'J', { checked: () => S.ui.console });
def('view.problems', '表示: 問題パネル', () => showPanelTab('problems'), MOD + SHIFT + 'M');
def('view.pvmax', '表示: プレビューを最大化/元に戻す', togglePvMax, null, { checked: () => S.ui.pvMax });
def('cp.welcome', 'ヘルプ: ウェルカム画面', () => setActive(null, false));
for (const [k, t] of Object.entries({ auto: { label: 'システムに合わせる' }, dark: { label: 'ダーク' }, light: { label: 'ライト' } })) def('theme.' + k, 'テーマ: ' + t.label, () => setSetting('theme', k), null, { checked: () => S.settings.theme === k });
for (const [v, l] of [['1440', 'PC (1440px)'], ['fit', 'フィット'], ['390', 'スマホ (390px)'], ['768', 'タブレット (768px)'], ['1280', 'PC (1280px)']]) def('pv.dev.' + v, 'プレビュー: 表示サイズ ' + l, () => { S.settings.device = v; $('#pv-dev').value = v; store.set('settings', S.settings); fitStage(); });
TEMPLATE_LIST.forEach(t => def('tpl.' + t.id, 'テンプレート: ' + t.name, () => loadTemplate(t)));

const MENUS = [
  ['ファイル', ['cp.newproject', 'cp.renameproject', 'cp.opensaved', 'cp.openhcjp', '-', 'cp.newfile', 'cp.newdir', '-', 'cp.import', 'cp.quickopen', 'cp.save', 'cp.savelocal', 'cp.savezip', 'cp.savefile', 'cp.rename', '-', 'cp.close', 'cp.closeall', '-', 'cp.copyfile']],
  ['編集', ['ed.undo', 'ed.redo', '-', 'ed.find', 'ed.replace', 'view.search', '-', 'cp.format']],
  ['表示', ['cp.palette', '-', 'view.explorer', 'view.search', 'view.templates', 'view.settings', '-', 'view.side', 'view.console', 'view.problems', 'view.pvmax', '-', 'ed.wrap', 'ed.minimap', 'ed.zoomin', 'ed.zoomout', '-', 'theme.auto', 'theme.dark', 'theme.light']],
  ['実行', ['cp.run', 'cp.auto', 'cp.clear']],
  ['ヘルプ', ['cp.welcome', 'cp.palette']],
];
function menuItems(ids) {
  return ids.map(id => id === '-' ? '-' : { label: CMD[id].label.replace(/^[^:]+: /, ''), key: CMD[id].key, checked: CMD[id].checked && CMD[id].checked(), run: CMD[id].run });
}
function buildMenubar() {
  const bar = $('#menubar'); bar.replaceChildren();
  MENUS.forEach(([name, ids]) => {
    const b = h('button', { class: 'mbtn', type: 'button' }, name);
    const open = () => { const r = b.getBoundingClientRect(); showMenu(menuItems(ids), r.left, r.bottom + 2); b.classList.add('on'); };
    b.onclick = () => b.classList.contains('on') ? closeMenus() : open();
    b.onmouseenter = () => { if ($('.mbtn.on')) open(); };
    bar.append(b);
  });
}
$('#cmdcenter').onclick = () => openPalette('files');

/* ===================== command palette ===================== */
const pal = { items: [], idx: 0 };
const fuzzy = (qs, s) => { qs = qs.toLowerCase(); s = s.toLowerCase(); let i = 0, score = 0, last = -2; for (const ch of qs) { const j = s.indexOf(ch, i); if (j < 0) return -1; score += (j === last + 1 ? 4 : 1) - j * 0.02; last = j; i = j + 1; } return score; };
function openPalette(mode) {
  closeMenus();
  const inp = $('#pal-in');
  $('#pal-wrap').classList.add('on');
  inp.value = mode === 'cmds' ? '>' : '';
  refreshPalette(); inp.focus();
}
function closePalette() { $('#pal-wrap').classList.remove('on'); if (editor && S.active && !isMobile()) editor.focus(); }
function refreshPalette() {
  const inp = $('#pal-in'), raw = inp.value, isCmd = raw.startsWith('>'), qs = (isCmd ? raw.slice(1) : raw).trim();
  inp.placeholder = isCmd ? 'コマンドを入力' : 'ファイル名で検索（> でコマンド）';
  let items;
  if (isCmd) items = cmds.filter(c => !c.hidden || true).map(c => ({ label: c.label, key: c.key, run: c.run }));
  else {
    const order = p => { const i = S.open.indexOf(p); return i < 0 ? 999 : i; };
    items = listFiles().sort((a, b) => order(a) - order(b)).map(p => ({ label: base(p), desc: dirOf(p), icon: fileIcon(p), run: () => openFile(p) }));
  }
  if (qs) items = items.map(it => ({ it, s: fuzzy(qs, it.label + ' ' + (it.desc || '')) })).filter(x => x.s >= 0).sort((a, b) => b.s - a.s).map(x => x.it);
  pal.items = items.slice(0, 80); pal.idx = 0; renderPalette();
}
function renderPalette() {
  const list = $('#pal-list'); list.replaceChildren();
  if (!pal.items.length) { list.append(h('div', { class: 'pal-empty' }, '一致する項目がありません')); return; }
  pal.items.forEach((it, i) => list.append(h('div', { class: 'pi' + (i === pal.idx ? ' on' : ''), role: 'option', onmousemove: () => { if (pal.idx !== i) { pal.idx = i; $$('.pi', list).forEach((e, j) => e.classList.toggle('on', j === i)); } }, onclick: () => runPal(i) },
    it.icon || null, h('span', { class: 't' }, it.label), it.desc ? h('span', { class: 'd' }, it.desc) : null, it.key ? h('span', { class: 'kbd' }, it.key) : null)));
  const on = $('.pi.on', list); if (on) { if (on.offsetTop < list.scrollTop) list.scrollTop = on.offsetTop; else if (on.offsetTop + on.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = on.offsetTop + on.offsetHeight - list.clientHeight; }
}
function runPal(i) { const it = pal.items[i]; closePalette(); if (it) setTimeout(it.run, 0); }
$('#pal-in').addEventListener('input', refreshPalette);
$('#pal-in').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { e.preventDefault(); pal.idx = Math.min(pal.items.length - 1, pal.idx + 1); renderPalette(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); pal.idx = Math.max(0, pal.idx - 1); renderPalette(); }
  else if (e.key === 'Enter') { e.preventDefault(); runPal(pal.idx); }
  else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
});
$('#pal-wrap').addEventListener('pointerdown', e => { if (e.target.id === 'pal-wrap') closePalette(); });

/* ===================== keyboard ===================== */
addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeMenus(); if ($('#mdl-wrap')) closeModal(); if ($('#pal-wrap').classList.contains('on')) closePalette(); return; }
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  let run = null;
  if (e.key === 'F1') run = () => openPalette('cmds');
  else if (mod && !e.altKey) {
    if (k === 's' && !e.shiftKey) run = saveAndRun;
    else if (e.key === 'Enter') run = () => runProject(true);
    else if (k === 'p') run = () => openPalette(e.shiftKey ? 'cmds' : 'files');
    else if (k === 'b' && !e.shiftKey) run = toggleSide;
    else if (k === 'j') run = CMD['view.console'].run;
    else if (k === 'e' && e.shiftKey) run = () => showPanel('explorer');
    else if (k === 'f' && e.shiftKey) run = () => showPanel('search');
    else if (k === 'm' && e.shiftKey) run = () => showPanelTab('problems');
    else if (k === ',') run = () => showPanel('settings');
    else if (k === 'w' && !e.shiftKey) run = () => S.active && closeFile(S.active);
    else if (k === 'n' && !e.shiftKey) run = () => startCreate('file');
  } else if (e.key === 'F2' && !e.target.closest('input,textarea') && !(editor && editor.hasTextFocus())) run = () => startRename();
  if (run) { e.preventDefault(); e.stopPropagation(); run(); }
}, true);

/* ===================== editor init ===================== */
const MON = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min';
const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(src + ' を読み込めませんでした')); document.head.append(s); });
async function loadMonaco() {
  await loadScript(MON + '/vs/loader.js');
  const proxy = URL.createObjectURL(new Blob([`self.MonacoEnvironment={baseUrl:'${MON}/'};importScripts('${MON}/vs/base/worker/workerMain.js');`], { type: 'text/javascript' }));
  self.MonacoEnvironment = { getWorkerUrl: () => proxy };
  window.require.config({ paths: { vs: MON + '/vs' }, 'vs/nls': { availableLanguages: { '*': 'ja' } }, 'vs/css': { disabled: true } });
  await new Promise((res, rej) => window.require(['vs/editor/editor.main'], res, rej));
  monaco = window.monaco;
}
function configureTS() {
  const ts = monaco.languages.typescript;
  const o = { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.NodeJs, allowNonTsExtensions: true, allowJs: true, checkJs: false, lib: ['es2020', 'dom', 'dom.iterable'], esModuleInterop: true, skipLibCheck: true, noEmit: false };
  ts.typescriptDefaults.setCompilerOptions({ ...o, strict: true });
  ts.javascriptDefaults.setCompilerOptions(o);
  ts.typescriptDefaults.setEagerModelSync(true); ts.javascriptDefaults.setEagerModelSync(true);
}
function configureJSON() {
  const str = { type: 'string' }, bool = { type: 'boolean' };
  const strMap = { type: 'object', additionalProperties: str };
  const rule = (extra) => ({ type: 'object', properties: { source: str, destination: str, ...extra }, required: ['source', 'destination'] });
  const schemas = [
    { uri: 'kbcode://schema/package.json', fileMatch: ['package.json', '**/package.json'], schema: { type: 'object', properties: {
      name: { type: 'string', description: 'パッケージ名（小文字・ハイフン）' }, version: { type: 'string', description: 'バージョン（例: 1.0.0）' }, description: str, private: bool,
      main: str, type: { enum: ['module', 'commonjs'], description: '"module" で import / export が使えます' }, scripts: { type: 'object', description: 'npm run で動かすコマンド', additionalProperties: str },
      dependencies: strMap, devDependencies: strMap, keywords: { type: 'array', items: str }, license: str, author: { type: ['string', 'object'] }, homepage: str,
      repository: { type: ['string', 'object'] }, engines: strMap, '$schema': str } } },
    { uri: 'kbcode://schema/vercel.json', fileMatch: ['vercel.json', '**/vercel.json'], schema: { type: 'object', properties: {
      '$schema': str, cleanUrls: { type: 'boolean', description: '.html を付けないURLにする' }, trailingSlash: bool, framework: { type: ['string', 'null'] },
      buildCommand: { type: ['string', 'null'] }, installCommand: { type: ['string', 'null'] }, devCommand: { type: ['string', 'null'] }, outputDirectory: { type: ['string', 'null'], description: '公開するフォルダ（例: dist）' },
      rewrites: { type: 'array', items: rule({}) }, redirects: { type: 'array', items: rule({ permanent: bool, statusCode: { type: 'integer' } }) },
      headers: { type: 'array', items: { type: 'object', properties: { source: str, headers: { type: 'array', items: { type: 'object', properties: { key: str, value: str }, required: ['key', 'value'] } } }, required: ['source', 'headers'] } },
      regions: { type: 'array', items: str }, functions: { type: 'object' }, public: bool, github: { type: 'object' }, ignoreCommand: str } } },
    { uri: 'kbcode://schema/tsconfig.json', fileMatch: ['tsconfig.json', '**/tsconfig.json', 'jsconfig.json', '**/jsconfig.json'], schema: { type: 'object', properties: {
      extends: str, include: { type: 'array', items: str }, exclude: { type: 'array', items: str }, files: { type: 'array', items: str },
      compilerOptions: { type: 'object', properties: { target: str, module: str, moduleResolution: str, lib: { type: 'array', items: str }, strict: bool, jsx: str, outDir: str, rootDir: str, baseUrl: str, esModuleInterop: bool, skipLibCheck: bool, allowJs: bool, checkJs: bool, noEmit: bool, sourceMap: bool, declaration: bool, resolveJsonModule: bool } } } } },
  ];
  monaco.languages.json.jsonDefaults.setDiagnosticsOptions({ validate: true, allowComments: false, comments: 'warning', trailingCommas: 'warning', schemaValidation: 'warning', enableSchemaRequest: false, schemas });
}
function initEditor() {
  langByExt = {};
  for (const l of monaco.languages.getLanguages()) for (const x of l.extensions || []) langByExt[x.slice(1).toLowerCase()] ||= l.id;
  configureTS(); configureJSON(); defineThemes();
  const s = S.settings;
  editor = monaco.editor.create($('#monaco'), {
    model: null, theme: 'cp-' + resolveTheme(), automaticLayout: true, fontSize: s.fontSize, fontFamily: fontStack(), fontLigatures: s.ligatures,
    tabSize: s.tabSize, insertSpaces: true, wordWrap: s.wordWrap ? 'on' : 'off', minimap: { enabled: s.minimap }, lineNumbers: s.lineNumbers ? 'on' : 'off',
    scrollBeyondLastLine: false, smoothScrolling: true, cursorBlinking: 'smooth', cursorSmoothCaretAnimation: 'on', bracketPairColorization: { enabled: true },
    guides: { bracketPairs: true, indentation: true }, renderWhitespace: 'selection', padding: { top: 8 }, formatOnPaste: true, stickyScroll: { enabled: s.sticky },
    mouseWheelZoom: true, fixedOverflowWidgets: true, renderLineHighlight: 'all', roundedSelection: false, quickSuggestions: { other: true, comments: false, strings: true }, linkedEditing: true,
  });
  editor.onDidChangeCursorPosition(updateStatus); editor.onDidChangeCursorSelection(updateStatus);
  monaco.editor.onDidChangeMarkers(() => updateProblems());
  editor.addAction({ id: 'cp.run', label: '実行: プレビューを実行', run: () => runProject(true) });
  editor.addAction({ id: 'cp.save', label: 'ファイル: 保存…', run: saveAndRun });
}

/* ===================== boot ===================== */
async function gcBins() {
  try {
    const keys = await idb.keys(); if (!keys.length) return;
    const proj = store.get('project', null), pj = store.get('projects', {});
    const live = new Set(((proj && proj.bins) || []).map(p => 'w:' + p));
    for (const [id, p] of Object.entries(pj)) ((p.data && p.data.bins) || []).forEach(x => live.add('s:' + id + ':' + x));
    const dead = keys.filter(k => !live.has(k));
    if (dead.length) await idb.del(dead);
  } catch {}
}
async function boot() {
  hydrateIcons();
  buildMenubar(); buildStatusbar(); renderSettings(); renderTemplates();
  $('#pv-dev').value = S.settings.device;
  let saved = store.get('project', null);
  if (saved && saved.bins && saved.bins.length) { saved = await withBins(saved, 'w:'); Object.keys(saved.files).forEach(p => { if (isBin(p)) binSaved.set(p, saved.files[p]); }); }
  const proj = saved && saved.files && Object.keys(saved.files).length ? saved : T.starter;
  applyTheme(); applyLayout(); showPanel(S.ui.panel || 'explorer'); showPanelTab(S.ui.pt || 'console');
  loadProject(proj);
  fitStage(); updateAutoBtn(); updateStatus(); updateCC();
  const msg = $('#load-msg'); const slow = setTimeout(() => { msg.textContent = 'エディタを読み込み中…（初回は数秒かかります）'; }, 4000);
  try { await Promise.race([loadMonaco(), new Promise((_, rej) => setTimeout(() => rej(new Error('読み込みがタイムアウトしました')), 45000))]); }
  catch (e) {
    clearTimeout(slow);
    $('#loading').innerHTML = ''; $('#loading').append(h('div', { class: 'box' }, h('div', { class: 'err' }, 'エディタを読み込めませんでした。'), h('div', { style: { color: 'var(--dim)', margin: '6px 0 14px' } }, String(e.message || e)), h('button', { class: 'btn', onclick: () => location.reload() }, '再読み込み')));
    return;
  }
  clearTimeout(slow);
  initEditor();
  applyTheme(); applySettings();
  Object.keys(S.files).forEach(ensureModel);
  setTimeout(gcBins, 5000);
  $('#loading').hidden = true;
  const act = S.active; S.active = null; setActive(act, false);
  updateProblems(); updateStatus();
  runProject(false);
  if (isMobile()) setMobile('editor');
}
boot();
