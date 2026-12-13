/* ===================== preview runtime (runs inside the iframe) ===================== */
function previewRuntime(RUN, ASSETS, TEXTS) {
  var P = parent;
  function send(m) { try { m.__ce = 1; m.run = RUN; P.postMessage(m, '*'); } catch (e) { /* noop */ } }
  function cname(o) { try { var c = o.constructor; return (c && c.name) || ''; } catch (e) { return ''; } }
  function nodeDesc(n) {
    try {
      if (n.nodeType === 1) {
        var s = '<' + n.tagName.toLowerCase();
        if (n.id) s += ' id="' + n.id + '"';
        if (n.className && typeof n.className === 'string') s += ' class="' + n.className + '"';
        return s + '>';
      }
      if (n.nodeType === 3) return '#text "' + String(n.nodeValue).slice(0, 60) + '"';
      if (n.nodeType === 9) return '#document';
      return n.nodeName;
    } catch (e) { return '[Node]'; }
  }
  function ser(v, d, stack) {
    try {
      var t = typeof v, i;
      if (v === null) return { t: 'null' };
      if (t === 'undefined') return { t: 'undef' };
      if (t === 'string') return { t: 'str', v: v.length > 20000 ? v.slice(0, 20000) + '…' : v };
      if (t === 'number') return { t: 'num', v: Object.is(v, -0) ? '-0' : String(v) };
      if (t === 'boolean') return { t: 'bool', v: v };
      if (t === 'bigint') return { t: 'big', v: v + 'n' };
      if (t === 'symbol') return { t: 'sym', v: String(v) };
      if (t === 'function') { var s = ''; try { s = Function.prototype.toString.call(v); } catch (e) { /* noop */ } return { t: 'fn', name: v.name || '', src: s.slice(0, 800), cls: /^class[\s{]/.test(s) }; }
      if (stack.indexOf(v) >= 0) return { t: 'circ' };
      if (d >= 6) return { t: 'deep', cls: cname(v) || 'Object', arr: Array.isArray(v) };
      stack = stack.concat([v]); d = d + 1;
      if (v instanceof Error) return { t: 'error', name: v.name || 'Error', msg: String(v.message), stack: String(v.stack || '') };
      if (Array.isArray(v)) { var items = []; for (i = 0; i < Math.min(v.length, 100); i++) items.push(ser(v[i], d, stack)); return { t: 'arr', len: v.length, items: items, more: Math.max(0, v.length - 100) }; }
      if (v instanceof Map) { var es = [], n = 0; v.forEach(function (val, k) { if (n++ < 100) es.push([ser(k, d, stack), ser(val, d, stack)]); }); return { t: 'map', size: v.size, entries: es }; }
      if (v instanceof Set) { var its = [], m = 0; v.forEach(function (x) { if (m++ < 100) its.push(ser(x, d, stack)); }); return { t: 'set', size: v.size, items: its }; }
      if (v instanceof Date) return { t: 'date', v: isNaN(v) ? 'Invalid Date' : v.toISOString() };
      if (v instanceof RegExp) return { t: 're', v: String(v) };
      if (typeof Promise !== 'undefined' && v instanceof Promise) return { t: 'promise' };
      if (typeof Node !== 'undefined' && v instanceof Node) return { t: 'node', v: nodeDesc(v) };
      if (ArrayBuffer.isView(v) && !(v instanceof DataView)) { var ti = []; for (i = 0; i < Math.min(v.length, 100); i++) ti.push(ser(v[i], d, stack)); return { t: 'arr', cls: cname(v), len: v.length, items: ti, more: Math.max(0, v.length - 100) }; }
      if ((typeof WeakMap !== 'undefined' && v instanceof WeakMap) || (typeof WeakSet !== 'undefined' && v instanceof WeakSet)) return { t: 'obj', cls: cname(v), props: [] };
      var keys = Object.keys(v), props = [];
      for (i = 0; i < Math.min(keys.length, 100); i++) {
        var k = keys[i], ds = Object.getOwnPropertyDescriptor(v, k);
        props.push([k, ds && ('get' in ds || 'set' in ds) ? { t: 'acc' } : ser(v[k], d, stack)]);
      }
      return { t: 'obj', cls: cname(v), props: props, more: Math.max(0, keys.length - 100) };
    } catch (e) { return { t: 'obj', cls: '[表示できません]', props: [] }; }
  }
  function stackStr() { try { throw new Error(); } catch (e) { return String(e.stack || ''); } }
  var orig = {}, counts = {}, timers = {};
  function emit(level, args, extra) {
    var m = { type: 'console', level: level, args: [], stack: stackStr() };
    for (var i = 0; i < args.length; i++) m.args.push(ser(args[i], 0, []));
    if (extra) for (var k in extra) m[k] = extra[k];
    send(m);
  }
  ['log', 'info', 'warn', 'error', 'debug'].forEach(function (l) {
    orig[l] = console[l];
    console[l] = function () { emit(l, arguments); try { orig[l].apply(console, arguments); } catch (e) { /* noop */ } };
  });
  console.dir = console.dirxml = function (o) { emit('log', [o]); };
  console.trace = function () { var a = Array.prototype.slice.call(arguments); a.unshift('Trace:'); emit('log', a); };
  console.clear = function () { send({ type: 'clear' }); };
  console.assert = function (c) { if (!c) { var a = Array.prototype.slice.call(arguments, 1); a.unshift('Assertion failed:'); emit('error', a); } };
  console.count = function (l) { l = l === undefined ? 'default' : String(l); counts[l] = (counts[l] || 0) + 1; emit('log', [l + ': ' + counts[l]]); };
  console.countReset = function (l) { counts[l === undefined ? 'default' : String(l)] = 0; };
  console.time = function (l) { timers[l === undefined ? 'default' : String(l)] = performance.now(); };
  console.timeLog = console.timeEnd = function (l) { l = l === undefined ? 'default' : String(l); if (timers[l] == null) { emit('warn', ['Timer "' + l + '" does not exist']); return; } emit('log', [l + ': ' + (performance.now() - timers[l]).toFixed(2) + ' ms']); };
  console.group = console.groupCollapsed = function () { if (arguments.length) emit('log', arguments, { kind: 'grp' }); send({ type: 'group', d: 1 }); };
  console.groupEnd = function () { send({ type: 'group', d: -1 }); };
  console.table = function (data, cols) {
    try {
      if (data === null || typeof data !== 'object') { emit('log', [data]); return; }
      var entries, keys = [], rows = [], hasVal = false;
      if (Array.isArray(data)) entries = data.map(function (v, i) { return [String(i), v]; });
      else if (data instanceof Map) { entries = []; var ix = 0; data.forEach(function (v, k) { entries.push([String(ix++), v]); }); }
      else if (data instanceof Set) { entries = []; var iy = 0; data.forEach(function (v) { entries.push([String(iy++), v]); }); }
      else entries = Object.keys(data).map(function (k) { return [k, data[k]]; });
      entries.slice(0, 200).forEach(function (e) {
        var v = e[1], row = { idx: e[0], cells: {}, val: null };
        if (v !== null && typeof v === 'object' && !(v instanceof Date)) Object.keys(v).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); row.cells[k] = ser(v[k], 4, []); });
        else { row.val = ser(v, 0, []); hasVal = true; }
        rows.push(row);
      });
      var use = Array.isArray(cols) ? cols.map(String) : keys;
      send({ type: 'table', cols: use, hasVal: hasVal, stack: stackStr(), rows: rows.map(function (r) { return { idx: r.idx, val: r.val, cells: use.map(function (k) { return r.cells[k] || null; }) }; }) });
    } catch (e) { emit('log', [data]); }
  };
  window.addEventListener('error', function (e) {
    if (e.target && e.target !== window && e.target.tagName) { send({ type: 'console', level: 'error', args: [{ t: 'str', v: 'リソースを読み込めませんでした: ' + (e.target.src || e.target.href || e.target.tagName) }], stack: '' }); return; }
    send({ type: 'error', message: e.message, line: e.lineno, col: e.colno, name: e.error && e.error.name, stack: e.error && e.error.stack ? String(e.error.stack) : '' });
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    send({ type: 'error', message: 'Uncaught (in promise) ' + (r && r.message ? (r.name || 'Error') + ': ' + r.message : String(r)), stack: r && r.stack ? String(r.stack) : '' });
  });
  document.addEventListener('securitypolicyviolation', function (e) {
    send({ type: 'console', level: 'warn', args: [{ t: 'str', v: 'ブロックされました (' + e.violatedDirective + '): ' + (e.blockedURI || 'inline') }], stack: '' });
  });
  window.alert = function (m) { emit('warn', ['alert(): ' + m]); };
  window.confirm = function (m) { emit('warn', ['confirm(): ' + m + ' → false']); return false; };
  window.prompt = function (m) { emit('warn', ['prompt(): ' + m + ' → null']); return null; };
  ['localStorage', 'sessionStorage'].forEach(function (n) {
    try { void window[n].length; } catch (e) {
      var mem = {};
      var st = { getItem: function (k) { return k in mem ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; }, clear: function () { mem = {}; }, key: function (i) { return Object.keys(mem)[i] || null; } };
      Object.defineProperty(st, 'length', { get: function () { return Object.keys(mem).length; } });
      try { Object.defineProperty(window, n, { value: st, configurable: true }); } catch (e2) { /* noop */ }
    }
  });
  window.addEventListener('message', function (e) {
    var d = e.data; if (!d || d.__ce !== 1 || d.type !== 'eval') return;
    function done(ok, val, a) { send({ type: 'eval-result', id: d.id, ok: ok, value: ser(val, 0, []), async: !!a }); }
    var r, code = d.code;
    try {
      try { r = (0, eval)(/^\s*\{[\s\S]*\}\s*$/.test(code) ? '(' + code + ')' : code); }
      catch (err) {
        if (/^\s*\{/.test(code) && err instanceof SyntaxError) r = (0, eval)(code);
        else throw err;
      }
    } catch (err) {
      if (err instanceof SyntaxError && /await/.test(code)) {
        try { r = (0, eval)('(async()=>{return (' + code + ')})()'); } catch (e2) { try { r = (0, eval)('(async()=>{' + code + '})()'); } catch (e3) { done(false, err); return; } }
      } else { done(false, err); return; }
    }
    if (r && typeof r.then === 'function') r.then(function (v) { done(true, v, true); }, function (x) { done(false, x, true); });
    else done(true, r);
  });
  function akey(u) { if (typeof u !== 'string' || /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u)) return null; var k = u.split(/[?#]/)[0].replace(/^(\.\/|\/)+/, '').replace(/\/\.\//g, '/'); return (k in ASSETS || k in TEXTS) ? k : null; }
  function fixU(u) { var k = akey(u); return k !== null && ASSETS[k] ? ASSETS[k] : u; }
  try {
    [[HTMLImageElement, 'src'], [HTMLMediaElement, 'src'], [HTMLSourceElement, 'src'], [HTMLVideoElement, 'poster'], [HTMLInputElement, 'src']].forEach(function (x) {
      var d = Object.getOwnPropertyDescriptor(x[0].prototype, x[1]);
      if (d && d.set) Object.defineProperty(x[0].prototype, x[1], { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { d.set.call(this, fixU(v)); } });
    });
    var sa = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (n, v) { if (typeof n === 'string' && /^(src|poster)$/i.test(n)) v = fixU(v); return sa.call(this, n, v); };
  } catch (e) { /* noop */ }
  var MIME = { json: 'application/json', txt: 'text/plain', csv: 'text/csv', md: 'text/markdown', svg: 'image/svg+xml', xml: 'application/xml' };
  var origFetch = window.fetch;
  window.fetch = function (input) {
    try {
      var u = typeof input === 'string' ? input : input instanceof URL ? input.href : input && input.url, k = akey(u);
      if (k !== null) {
        if (k in TEXTS) return Promise.resolve(new Response(TEXTS[k], { status: 200, headers: { 'content-type': MIME[k.split('.').pop().toLowerCase()] || 'text/plain' } }));
        var m = /^data:([^;,]*)(;[^,]*)?,([\s\S]*)$/.exec(ASSETS[k]);
        if (m) {
          var body;
          if (m[2] && m[2].indexOf('base64') >= 0) { var bin = atob(m[3]); body = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) body[i] = bin.charCodeAt(i); } else body = decodeURIComponent(m[3]);
          return Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': m[1] } }));
        }
      }
    } catch (e) { /* noop */ }
    return origFetch.apply(this, arguments);
  };
  window.addEventListener('load', function () { send({ type: 'load' }); });
  send({ type: 'boot' });
}

/* ===================== building the preview document ===================== */
const MARKER_RE = /\/\*@@SRC:([^|@]*)(?:\|(-?\d+))?@@\*\//;
const joinPath = (dir, rel) => { const out = dir ? dir.split('/') : []; for (const s of rel.split('/')) { if (s === '.' || s === '') continue; if (s === '..') out.pop(); else out.push(s); } return out.join('/'); };
const isExternalRef = r => /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(r);
const safeScript = code => code.replace(/<\/script/gi, '<\\/script');
const isTS = p => /\.ts$/i.test(p);

async function transpileTS(p) {
  const m = models.get(p);
  const getW = await monaco.languages.typescript.getTypeScriptWorker();
  const w = await getW(m.uri);
  const out = await w.getEmitOutput(m.uri.toString());
  const f = out.outputFiles.find(o => /\.js$/.test(o.name));
  if (!f) throw new Error(p + ' をコンパイルできませんでした');
  return f.text.replace(/\/\/# sourceMappingURL=.*$/m, '');
}

async function buildDoc() {
  const files = {};
  for (const p of Object.keys(S.files)) files[p] = models.get(p) ? models.get(p).getValue() : S.files[p];
  const jsCache = {};
  const jsOf = async p => { if (!isTS(p)) return files[p]; return jsCache[p] ??= await transpileTS(p); };
  const resolveLocal = (from, ref) => { ref = ref.split(/[?#]/)[0]; if (!ref || isExternalRef(ref)) return null; const p = ref.startsWith('/') ? joinPath('', ref) : joinPath(dirOf(from), ref); return p in files ? p : null; };
  const resolveSpec = (from, spec) => {
    if (!/^\.{0,2}\//.test(spec)) return null;
    const b = spec.startsWith('/') ? joinPath('', spec) : joinPath(dirOf(from), spec);
    for (const c of [b, b + '.js', b + '.ts', b + '.mjs', b.replace(/\.m?js$/, '.ts'), b + '/index.js', b + '/index.ts']) if (c in files) return c;
    return null;
  };
  const dataSvg = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
  const assetOf = (from, ref) => { const p = resolveLocal(from, ref); if (!p) return null; if (isBin(p)) return files[p]; if (/\.svg$/i.test(p)) return dataSvg(files[p]); return null; };
  const cssUrls = (css, from) => css.replace(/url\(\s*(['"]?)([^'")]+?)\1\s*\)/g, (m, qt, u) => { const a = assetOf(from, u.trim()); return a ? `url("${a}")` : m; });
  const ASSETS = {}, TEXTS = {};
  for (const p of Object.keys(files)) { if (isBin(p)) ASSETS[p] = files[p]; else if (/\.svg$/i.test(p)) { ASSETS[p] = dataSvg(files[p]); TEXTS[p] = files[p]; } else if (!/\.(html?|m?js|ts|css)$/i.test(p) && files[p].length < 300000) TEXTS[p] = files[p]; }
  const nl = s => '\n'.repeat((s.match(/\n/g) || []).length);

  /* ESM → 非同期レジストリ形式への簡易変換 (外部CSPに依存しない) */
  function transformESM(src, from) {
    const deps = [], exps = []; let n = 0;
    const req = s => { const r = resolveSpec(from, s); if (r) { deps.push(r); return `await __m(${JSON.stringify(r)}, __chain)`; } return `await import(${JSON.stringify(s)})`; };
    const named = str => str.split(',').map(x => x.trim()).filter(Boolean).map(x => { const m = x.match(/^([\w$]+)\s+as\s+([\w$]+)$/); return m ? `${m[1]}: ${m[2]}` : x; }).join(', ');
    src = src.replace(/\bimport\.meta\b/g, "({url:'about:srcdoc'})");
    src = src.replace(/^[ \t]*import\s+([\s\S]*?)\s+from\s+(['"])([^'"\n]+)\2[ \t]*;?/gm, (m, clause, q, s) => {
      const id = '__i' + (n++); let out = `const ${id} = ${req(s)};`;
      const mm = clause.trim().match(/^(?:([\w$]+)\s*,?\s*)?(?:\*\s+as\s+([\w$]+)|\{([\s\S]*)\})?$/);
      if (!mm) return m;
      if (mm[1]) out += ` const ${mm[1]} = ${id}.default;`;
      if (mm[2]) out += ` const ${mm[2]} = ${id};`;
      if (mm[3] != null) out += ` const { ${named(mm[3])} } = ${id};`;
      return out + nl(m);
    });
    src = src.replace(/^[ \t]*import\s+(['"])([^'"\n]+)\1[ \t]*;?/gm, (m, q, s) => `${req(s)};` + nl(m));
    src = src.replace(/^[ \t]*export\s+\*\s+from\s+(['"])([^'"\n]+)\1[ \t]*;?/gm, (m, q, s) => `{ const __r = ${req(s)}; for (const k in __r) if (k !== 'default') Object.defineProperty(__e, k, { get: () => __r[k], enumerable: true }); }` + nl(m));
    src = src.replace(/^[ \t]*export\s+\{([\s\S]*?)\}\s*from\s+(['"])([^'"\n]+)\2[ \t]*;?/gm, (m, list, q, s) => {
      let out = `{ const __r = ${req(s)};`;
      list.split(',').map(x => x.trim()).filter(Boolean).forEach(x => { const mm = x.match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/); if (mm) out += ` Object.defineProperty(__e, ${JSON.stringify(mm[2] || mm[1])}, { get: () => __r.${mm[1]}, enumerable: true });`; });
      return out + ' }' + nl(m);
    });
    src = src.replace(/^[ \t]*export\s+\{([\s\S]*?)\}[ \t]*;?/gm, (m, list) => {
      list.split(',').map(x => x.trim()).filter(Boolean).forEach(x => { const mm = x.match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/); if (mm) exps.push([mm[2] || mm[1], mm[1]]); });
      return nl(m);
    });
    src = src.replace(/^([ \t]*)export\s+default\s+(?:(async\s+function|function|class)\s*\*?\s*([\w$]*))?/gm, (m, ind, kw, name) => {
      if (!kw) return `${ind}__e.default = `;
      if (name) { exps.push(['default', name]); return `${ind}${kw === 'class' ? 'class' : kw} ${name}`.replace(/^(\s*)(async function|function)\s+/, (x, a, b) => `${a}${b} `); }
      return `${ind}__e.default = ${kw === 'class' ? 'class' : kw} `;
    });
    src = src.replace(/^([ \t]*)export\s+(async\s+function\s*\*?|function\s*\*?|class|const|let|var)\s+([\w$]+)/gm, (m, ind, kw, name) => { exps.push([name, name]); return `${ind}${kw} ${name}`; });
    src = src.replace(/\bimport\(\s*(['"])([^'"\n]+)\1\s*\)/g, (m, q, s) => { const r = resolveSpec(from, s); if (r) { deps.push(r); return `__m(${JSON.stringify(r)}, __chain)`; } return m; });
    const getters = exps.map(([ex, loc]) => `Object.defineProperty(__e, ${JSON.stringify(ex)}, { get: () => ${loc}, enumerable: true });`).join(' ');
    return { code: src, deps, getters };
  }
  async function bundle(entryId, entryCode, entryFrom, entryMark) {
    const defs = []; const seen = new Set([entryId]); const queue = [];
    const add = (id, code, from, mark) => { const t = transformESM(code, from); defs.push(`__defs[${JSON.stringify(id)}] = async function(__e, __m, __chain) {/*@@SRC:${mark}@@*/"use strict"; ${t.getters}\n${t.code}\n};`); t.deps.forEach(d => { if (!seen.has(d)) { seen.add(d); queue.push(d); } }); };
    add(entryId, entryCode, entryFrom, entryMark);
    while (queue.length) { const d = queue.shift(); add(d, await jsOf(d), d, d); }
    return `(function(){ const __defs = Object.create(null), __cache = Object.create(null);
function __m(id, chain) { chain = chain || []; if (__cache[id]) return chain.indexOf(id) >= 0 ? Promise.resolve(__cache[id].e) : __cache[id].p;
  const e = Object.create(null); Object.defineProperty(e, Symbol.toStringTag, { value: 'Module' }); const c = __cache[id] = { e };
  c.p = (async () => { if (!__defs[id]) throw new Error('モジュールが見つかりません: ' + id); await __defs[id].call(undefined, e, __m, chain.concat(id)); return e; })(); return c.p; }
${defs.join('\n')}
__m(${JSON.stringify(entryId)}, []).catch(function (e) { setTimeout(function () { throw e; }); });
})();`;
  }
  const looksESM = c => /^[ \t]*(import\s+[\s\S]*?\s+from\s+['"]|import\s+['"]|export\s+)/m.test(c);

  const htmlPath = 'index.html' in files ? 'index.html' : Object.keys(files).sort(cmpPath).find(p => /\.html?$/i.test(p));
  let doc, entryLabel; const notes = [];
  if (htmlPath) {
    entryLabel = htmlPath;
    const html = files[htmlPath];
    doc = new DOMParser().parseFromString(html, 'text/html');
    for (const l of $$('link[rel~="stylesheet"][href]', doc)) { const p = resolveLocal(htmlPath, l.getAttribute('href')); if (p) { const st = doc.createElement('style'); st.setAttribute('data-src', p); st.textContent = cssUrls(files[p], p); l.replaceWith(st); } }
    for (const l of $$('link[rel~="stylesheet"][href^="http"]', doc)) {
      const u = l.href || l.getAttribute('href');
      if (/^https?:\/\/fonts\.googleapis\.com\//i.test(u)) continue;
      try {
        const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 4000);
        const r = await fetch(u, { signal: ctl.signal }); clearTimeout(tm);
        if (!r.ok) throw new Error(r.status);
        let css = await r.text();
        css = css.replace(/url\(\s*(['"]?)(?!data:|https?:|\/\/|#)([^'")]+)\1\s*\)/g, (m0, q, p) => { try { return 'url("' + new URL(p, u).href + '")'; } catch { return m0; } });
        const st = doc.createElement('style'); st.setAttribute('data-src', u); st.textContent = css; l.replaceWith(st);
      } catch { notes.push('外部CSSを読み込めませんでした（このページの制限で取得できない可能性があります）: ' + u + ' ／ 実際の表示と見た目が違う原因になります。「別のタブで開く」で確認してください'); }
    }
    if (!S.settings.trustEmbeds) for (const f of $$('iframe[src^="http"]', doc)) notes.push('外部ページの埋め込み（iframe）は、このプレビューでは表示されない場合があります: ' + f.getAttribute('src').slice(0, 80) + ' ／ プレビュー上部の地球儀ボタンで許可するか、「別のタブで開く」で確認できます');
    for (const st of $$('style:not([data-src])', doc)) st.textContent = cssUrls(st.textContent, htmlPath);
    for (const el of $$('[style]', doc)) el.setAttribute('style', cssUrls(el.getAttribute('style'), htmlPath));
    for (const el of $$('img[src],source[src],audio[src],video[src],video[poster],input[type="image"][src],link[rel~="icon"][href]', doc)) for (const a of ['src', 'poster', el.tagName === 'LINK' ? 'href' : '']) { if (!a || !el.hasAttribute(a)) continue; const u = assetOf(htmlPath, el.getAttribute(a)); if (u) el.setAttribute(a, u); }
    const deferred = [];
    for (const s of $$('script', doc)) {
      const src = s.getAttribute('src'), type = (s.getAttribute('type') || '').toLowerCase();
      if (type && !['module', 'text/javascript', 'application/javascript'].includes(type)) continue;
      let code, from, off = 0, id;
      if (src) { const p = resolveLocal(htmlPath, src); if (!p) continue; code = await jsOf(p); from = p; id = p; }
      else { code = s.textContent; from = htmlPath; const at = html.indexOf(code); off = at >= 0 ? html.slice(0, at).split('\n').length - 1 : 0; id = htmlPath + '#inline' + (off + 1); if (isTS(htmlPath)) continue; }
      const isMod = type === 'module';
      const ns = doc.createElement('script');
      if (isMod) ns.textContent = '\n' + safeScript(await bundle(id, code, from, src ? from : `${htmlPath}|${off}`));
      else ns.textContent = `\n/*@@SRC:${src ? from : `${htmlPath}|${off}`}@@*/\n` + safeScript(code);
      if (isMod || s.hasAttribute('defer')) { s.remove(); deferred.push(ns); } else s.replaceWith(ns);
    }
    doc.body.append(...deferred);
  } else {
    const names = ['main.js', 'index.js', 'main.ts', 'index.ts'];
    let entry = names.find(n => n in files) || (S.active && /\.(js|mjs|ts)$/i.test(S.active) ? S.active : Object.keys(files).sort(cmpPath).find(p => /\.(js|mjs|ts)$/i.test(p)));
    doc = new DOMParser().parseFromString('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body></body></html>', 'text/html');
    if (!entry) {
      doc.body.innerHTML = '<p style="font:14px/1.8 system-ui;color:#666;padding:24px">実行できるファイルがありません。<br>index.html または main.js を作成してください。</p>';
      entryLabel = '(なし)';
    } else {
      entryLabel = entry + '（コンソールのみ）';
      doc.body.innerHTML = '<p style="font:13px/1.8 system-ui,sans-serif;color:#7a7a7a;padding:24px;margin:0">HTMLファイルがないため、<b>' + esc(entry) + '</b> だけを実行しています。<br>結果は下のコンソールに表示されます。</p>';
      const code = await jsOf(entry);
      const ns = doc.createElement('script');
      ns.textContent = looksESM(code) ? '\n' + safeScript(await bundle(entry, code, entry, entry)) : `\n/*@@SRC:${entry}@@*/\n` + safeScript(code);
      doc.body.append(ns);
    }
  }
  const rt = doc.createElement('script');
  const RUN = ++runSeq;
  rt.textContent = `\n/*@@SRC:@runtime@@*/\n${safeScript(`(${previewRuntime.toString()})(${RUN}, ${JSON.stringify(ASSETS)}, ${JSON.stringify(TEXTS)});`)}`;
  doc.head.prepend(rt);
  const text = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
  const markers = []; text.split('\n').forEach((ln, i) => { const m = ln.match(MARKER_RE); if (m) markers.push({ line: i + 1, p: m[1], off: +(m[2] || 0) }); });
  return { doc: text, markers, entry: entryLabel, id: RUN, notes };
}

/* ===================== run control ===================== */
let runSeq = 0, current = null, runTimer = null, watchdog = null, building = false;
function onProjectEdited() { scheduleRun(); }
function scheduleRun() {
  const b = $('#btn-run');
  if (!S.settings.autoRun) { b.classList.add('stale'); return; }
  let big = 0; for (const p in S.files) if (isBin(p)) big += S.files[p].length;
  clearTimeout(runTimer); runTimer = setTimeout(() => runProject(false), Math.min(3000, 650 + big / 3000));
}
async function runProject(manual) {
  if (!monaco) return;
  clearTimeout(runTimer);
  $('#btn-run').classList.remove('stale');
  setRunStatus('実行中…', 'run');
  const t0 = performance.now();
  let built;
  try { built = await buildDoc(); }
  catch (e) {
    setRunStatus('ビルドエラー', 'bad');
    conRow('error', h('span', {}, 'ビルドに失敗しました: ' + (e && e.message || e)), { text: String(e) });
    return;
  }
  if (!S.settings.preserveLog) clearConsole(true);
  (built.notes || []).forEach(n => conRow('warn', h('span', {}, n), { text: n }));
  current = { id: built.id, doc: built.doc, markers: built.markers, entry: built.entry, t0, booted: false, errors: 0 };
  $('#pv-url').textContent = built.entry;
  con.depth = 0;
  mountFrame(built.doc);
  clearTimeout(watchdog);
  watchdog = setTimeout(() => {
    if (current && current.id === built.id && !current.booted) { setRunStatus('実行できませんでした', 'bad'); conRow('warn', h('span', {}, 'プレビュー内のスクリプトが起動しませんでした。ブラウザの制限（CSP）でブロックされている可能性があります。'), { text: 'blocked' }); }
  }, 3500);
  if (manual && isMobile()) setMobile('preview');
}
function mountFrame(doc) {
  const old = $('#frame');
  const f = h('iframe', { id: 'frame', title: 'プレビュー', sandbox: 'allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-pointer-lock allow-downloads' + (S.settings.trustEmbeds ? ' allow-same-origin' : '') });
  f.srcdoc = doc;
  old.replaceWith(f);
  $('#pv-hint').hidden = true;
}
function mapLine(L) {
  if (!current) return null;
  let best = null; for (const x of current.markers) { if (x.line < L) best = x; else break; }
  if (!best || !(best.p in S.files)) return best && best.p === '@runtime' ? { p: '@runtime', line: 0 } : null;
  return { p: best.p, line: Math.max(1, best.off + (L - best.line)) };
}
function locFromStack(stack, fallbackLine) {
  if (!current) return null;
  const re = /about:srcdoc:(\d+):(\d+)/g; let m;
  while ((m = re.exec(stack || ''))) { const loc = mapLine(+m[1]); if (loc && loc.p !== '@runtime') return { ...loc, col: +m[2] }; }
  if (fallbackLine) { const loc = mapLine(fallbackLine); if (loc && loc.p !== '@runtime') return loc; }
  return null;
}
function prettyStack(stack) {
  return String(stack || '').split('\n').map(l => l.replace(/\(?about:srcdoc:(\d+):(\d+)\)?/g, (m0, a, b) => { const loc = mapLine(+a); return loc && loc.p !== '@runtime' ? `(${loc.p}:${loc.line}:${b})` : m0; }))
    .filter(l => !/@runtime|previewRuntime|at (emit|console\.|ser) |eval \(|<anonymous>:\d+:\d+\)?$/.test(l) || /\.(js|ts|html)/.test(l)).join('\n');
}

addEventListener('message', e => {
  const d = e.data; if (!d || d.__ce !== 1) return;
  const f = $('#frame'); if (!f || e.source !== f.contentWindow || !current || d.run !== current.id) return;
  switch (d.type) {
    case 'boot': current.booted = true; clearTimeout(watchdog); setRunStatus('実行中…', 'run'); break;
    case 'load': { const ms = Math.round(performance.now() - current.t0); setRunStatus(current.errors ? `エラーあり ${current.errors} 件` : `実行済み ${hhmmss(new Date())} · ${ms}ms`, current.errors ? 'bad' : 'ok'); break; }
    case 'console': {
      const loc = locFromStack(d.stack);
      const parts = formatArgs(d.args);
      conRow(d.level, partsBody(parts), { loc, kind: d.kind === 'grp' ? 'grp' : null, text: parts.map(p => plain(p.n)).join(' '), key: d.level + '|' + JSON.stringify(d.args) });
      if (d.level === 'error') current.errors++;
      break;
    }
    case 'clear': clearConsole(true); conRow('log', h('span', {}, 'コンソールがクリアされました'), { kind: 'sys', text: '' }); break;
    case 'group': con.depth = Math.max(0, con.depth + d.d); break;
    case 'table': conTable(d); break;
    case 'error': {
      current.errors++;
      const loc = locFromStack(d.stack, d.line);
      const body = h('span', {}, 'Uncaught ' + (d.message.startsWith('Uncaught') ? d.message.slice(9).trim() : (d.name && !d.message.startsWith(d.name) ? d.message : d.message)));
      const st = prettyStack(d.stack).split('\n').slice(1, 6).join('\n').trim();
      if (st) body.append(h('span', { class: 'stack' }, st));
      conRow('error', body, { loc, text: d.message });
      setRunStatus(`エラーあり ${current.errors} 件`, 'bad');
      break;
    }
    case 'eval-result': {
      const v = d.value;
      conRow(d.ok ? 'log' : 'error', h('span', {}, d.async && d.ok ? h('span', { class: 'v-nul' }, '(Promise) ') : '', d.ok ? renderNode(v, false) : errorBody(v)), { kind: 'result', text: plain(v) });
      break;
    }
  }
});

/* ===================== console ===================== */
const con = { depth: 0, last: null, errs: 0, warns: 0, hist: [], hi: -1, evalId: 0 };
function plain(n) {
  if (!n) return '';
  switch (n.t) {
    case 'str': case 'raw': case 'num': case 'bool': case 'big': case 'sym': case 'date': case 're': case 'node': return String(n.v);
    case 'undef': return 'undefined'; case 'null': return 'null';
    case 'fn': return n.name || 'function';
    case 'error': return n.name + ': ' + n.msg;
    case 'arr': return '[' + n.items.map(plain).join(', ') + ']';
    case 'obj': return '{' + n.props.map(([k, v]) => k + ': ' + plain(v)).join(', ') + '}';
    case 'map': return 'Map{' + n.entries.map(([k, v]) => plain(k) + '=>' + plain(v)).join(', ') + '}';
    case 'set': return 'Set{' + n.items.map(plain).join(', ') + '}';
    default: return '';
  }
}
function formatArgs(nodes) {
  const first = nodes[0];
  if (first && first.t === 'str' && /%[sdifoOjc%]/.test(first.v) && nodes.length > 1) {
    const rest = nodes.slice(1); let ai = 0, last = 0, m; const out = []; const re = /%([sdifoOjc%])/g; const s = first.v;
    const raw = v => out.push({ n: { t: 'raw', v }, inline: true });
    while ((m = re.exec(s))) {
      raw(s.slice(last, m.index)); last = re.lastIndex; const c = m[1];
      if (c === '%') { raw('%'); continue; }
      if (ai >= rest.length) { raw(m[0]); continue; }
      const a = rest[ai++];
      if (c === 'c') continue;
      if (c === 's') raw(a.t === 'str' ? a.v : plain(a));
      else if (c === 'd' || c === 'i') raw(a.t === 'num' ? String(c === 'i' ? parseInt(a.v) : Number(a.v)) : 'NaN');
      else if (c === 'f') raw(a.t === 'num' ? String(parseFloat(a.v)) : 'NaN');
      else out.push({ n: a, inline: true });
    }
    raw(s.slice(last));
    return out.concat(rest.slice(ai).map(n => ({ n, inline: false })));
  }
  return nodes.map(n => ({ n, inline: false }));
}
function partsBody(parts) {
  const w = h('span');
  parts.forEach((p, i) => { if (i && !p.inline) w.append(' '); w.append(renderNode(p.n, true)); });
  return w;
}
const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";
function errorBody(n) {
  if (n.t !== 'error') return renderNode(n, true);
  const head = n.name + ': ' + n.msg;
  let st = prettyStack(n.stack); if (st.startsWith(head)) st = st.slice(head.length); else if (/^\w*Error/.test(st.split('\n')[0])) st = st.split('\n').slice(1).join('\n');
  const w = h('span', {}, head); st = st.trim(); if (st) w.append(h('span', { class: 'stack' }, st)); return w;
}
function labelOf(n) { return n.t === 'arr' ? (n.cls || 'Array') + '(' + n.len + ')' : n.t === 'map' ? 'Map(' + n.size + ')' : n.t === 'set' ? 'Set(' + n.size + ')' : n.t === 'obj' && n.cls && n.cls !== 'Object' ? n.cls : ''; }
function mini(n) {
  switch (n.t) {
    case 'arr': return h('span', {}, labelOf(n) === 'Array(' + n.len + ')' ? `Array(${n.len})` : labelOf(n));
    case 'obj': return h('span', {}, (labelOf(n) ? labelOf(n) + ' ' : '') + '{…}');
    case 'map': case 'set': return h('span', {}, labelOf(n));
    case 'error': return h('span', {}, `[${n.name}: ${n.msg}]`);
    default: return renderNode(n, false);
  }
}
function preview(n) {
  const s = h('span'), lab = labelOf(n);
  if (n.t === 'arr') { s.append(lab + ' ['); n.items.slice(0, 6).forEach((it, i) => { if (i) s.append(', '); s.append(mini(it)); }); if (n.len > 6) s.append(', …'); s.append(']'); }
  else if (n.t === 'obj') { s.append((lab ? lab + ' ' : '') + '{'); n.props.slice(0, 5).forEach(([k, v], i) => { if (i) s.append(', '); s.append(h('span', { class: 'v-key' }, k), ': ', mini(v)); }); if (n.props.length > 5 || n.more) s.append(', …'); s.append('}'); }
  else if (n.t === 'map') { s.append(lab + ' {'); n.entries.slice(0, 3).forEach(([k, v], i) => { if (i) s.append(', '); s.append(mini(k), ' => ', mini(v)); }); if (n.size > 3) s.append(', …'); s.append('}'); }
  else if (n.t === 'set') { s.append(lab + ' {'); n.items.slice(0, 5).forEach((it, i) => { if (i) s.append(', '); s.append(mini(it)); }); if (n.size > 5) s.append(', …'); s.append('}'); }
  return s;
}
function buildBody(n) {
  const b = h('span', { class: 'tb' });
  const row = (k, v, cls) => b.append(h('span', { class: 'kv' }, h('span', { class: cls || 'v-key' }, k), ': ', renderNode(v, false)));
  if (n.t === 'arr') { n.items.forEach((it, i) => row(String(i), it, 'v-nul')); if (n.more) b.append(h('span', { class: 'kv more' }, `… 他 ${n.more} 件`)); row('length', { t: 'num', v: String(n.len) }, 'v-nul'); }
  else if (n.t === 'obj') { n.props.forEach(([k, v]) => row(k, v)); if (n.more) b.append(h('span', { class: 'kv more' }, `… 他 ${n.more} 件`)); }
  else if (n.t === 'map') n.entries.forEach(([k, v]) => b.append(h('span', { class: 'kv' }, renderNode(k, false), ' => ', renderNode(v, false))));
  else if (n.t === 'set') n.items.forEach((it, i) => row(String(i), it, 'v-nul'));
  return b;
}
function treeNode(n) {
  const wrap = h('span', { class: 'tr' }), head = h('span', { class: 'th' }, h('span', { class: 'ar', html: svg('chev', 11) }), preview(n));
  let body = null;
  head.addEventListener('click', e => { e.stopPropagation(); if (!body) { body = buildBody(n); wrap.append(body); } wrap.classList.toggle('open'); });
  wrap.append(head);
  return wrap;
}
function renderNode(n, top) {
  switch (n.t) {
    case 'str': return top ? h('span', {}, n.v) : h('span', { class: 'v-str' }, q(n.v));
    case 'raw': return document.createTextNode(n.v);
    case 'num': return h('span', { class: 'v-num' }, n.v);
    case 'big': return h('span', { class: 'v-num' }, n.v);
    case 'bool': return h('span', { class: 'v-bool' }, String(n.v));
    case 'undef': return h('span', { class: 'v-nul' }, 'undefined');
    case 'null': return h('span', { class: 'v-nul' }, 'null');
    case 'sym': return h('span', { class: 'v-sym' }, n.v);
    case 'circ': return h('span', { class: 'v-nul' }, '[Circular]');
    case 'deep': return h('span', { class: 'v-nul' }, n.arr ? '[…]' : (n.cls || 'Object') + ' {…}');
    case 'date': return h('span', { class: 'v-date' }, n.v);
    case 're': return h('span', { class: 'v-str' }, n.v);
    case 'fn': return h('span', { class: 'v-fn', title: n.src }, (n.cls ? 'class ' : 'ƒ ') + (n.name || '(anonymous)') + (n.cls ? '' : '()'));
    case 'node': return h('span', { class: 'v-node' }, n.v);
    case 'promise': return h('span', { class: 'v-nul' }, 'Promise {<…>}');
    case 'acc': return h('span', { class: 'v-nul' }, '(…)');
    case 'error': return top ? errorBody(n) : h('span', {}, `[${n.name}: ${n.msg}]`);
    case 'arr': case 'obj': case 'map': case 'set': return treeNode(n);
    default: return h('span', {}, '');
  }
}
function conRow(level, body, o = {}) {
  const list = $('#con-list');
  if (o.key && con.last && con.last.key === o.key && con.last.depth === con.depth && con.last.row.isConnected) {
    con.last.count++;
    let b = $('.rep', con.last.row); if (!b) { b = h('span', { class: 'rep' }); con.last.row.insertBefore(b, $('.g', con.last.row)); }
    b.textContent = con.last.count; countBadge(level); return;
  }
  const stick = list.scrollHeight - list.scrollTop - list.clientHeight < 50;
  const g = level === 'error' ? icon('err', 13) : level === 'warn' ? icon('warn', 13) : level === 'info' ? icon('info', 13) : o.kind === 'input' ? h('span', {}, '›') : o.kind === 'result' ? h('span', {}, '‹') : null;
  const row = h('div', { class: 'ce lv-' + level + (o.kind ? ' k-' + o.kind : ''), 'data-lv': o.kind ? 'log' : level, 'data-t': String(o.text || '').toLowerCase().slice(0, 3000), style: { paddingLeft: (10 + con.depth * 14) + 'px' } },
    h('span', { class: 'g' }, g), h('div', { class: 'body' }, body),
    o.loc ? h('span', { class: 'loc', title: `${o.loc.p}:${o.loc.line}`, onclick: () => gotoLocation(o.loc.p, o.loc.line, o.loc.col || 1) }, `${base(o.loc.p)}:${o.loc.line}`) : null);
  applyFilterTo(row);
  list.append(row);
  while (list.childElementCount > 1500) list.firstElementChild.remove();
  if (stick) list.scrollTop = list.scrollHeight;
  con.last = { key: o.key, row, count: 1, depth: con.depth };
  countBadge(level);
}
function countBadge(level) {
  if (level === 'error') con.errs++; else if (level === 'warn') con.warns++;
  const b = $('#b-con'); b.hidden = !(con.errs || con.warns);
  b.textContent = con.errs || con.warns; b.className = 'cnt-b ' + (con.errs ? 'e' : 'w');
}
function conTable(d) {
  const cols = d.cols, t = h('table', { class: 'ct' });
  t.append(h('thead', {}, h('tr', {}, h('th', {}, '(index)'), cols.map(c => h('th', {}, c)), d.hasVal ? h('th', {}, 'Value') : null)));
  t.append(h('tbody', {}, d.rows.map(r => h('tr', {}, h('td', {}, r.idx), r.cells.map(c => h('td', {}, c ? renderNode(c, false) : '')), d.hasVal ? h('td', {}, r.val ? renderNode(r.val, false) : '') : null))));
  conRow('log', t, { loc: locFromStack(d.stack), text: d.rows.map(r => r.cells.map(plain).join(' ')).join(' ') });
}
function clearConsole(silent) {
  $('#con-list').replaceChildren(); con.last = null; con.errs = con.warns = 0; con.depth = 0;
  const b = $('#b-con'); b.hidden = true;
}
function applyFilterTo(row) {
  const lv = $('#con-level').value, txt = $('#con-filter').value.trim().toLowerCase();
  row.hidden = (lv !== 'all' && row.dataset.lv !== lv) || (!!txt && !row.dataset.t.includes(txt));
}
const refilter = () => $$('#con-list .ce').forEach(applyFilterTo);
$('#con-level').onchange = refilter; $('#con-filter').addEventListener('input', refilter);
$('#con-clear').onclick = () => clearConsole();

const repl = $('#repl');
function replGrow() { repl.style.height = '21px'; repl.style.height = Math.min(120, repl.scrollHeight) + 'px'; }
repl.addEventListener('input', replGrow);
repl.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    const code = repl.value.trim(); if (!code) return;
    con.hist.push(code); con.hi = con.hist.length; repl.value = ''; replGrow();
    const f = $('#frame');
    conRow('log', h('span', {}, code), { kind: 'input', text: code });
    if (!current || !current.booted || !f.contentWindow) { conRow('warn', h('span', {}, 'プレビューが実行されていません。先に「実行」してください。'), { text: '' }); return; }
    f.contentWindow.postMessage({ __ce: 1, type: 'eval', id: ++con.evalId, code }, '*');
  } else if (e.key === 'ArrowUp' && repl.selectionStart === 0 && con.hi > 0) { e.preventDefault(); repl.value = con.hist[--con.hi]; replGrow(); }
  else if (e.key === 'ArrowDown' && con.hi < con.hist.length) { e.preventDefault(); repl.value = con.hist[++con.hi] || ''; replGrow(); }
  else if (e.key === 'l' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); clearConsole(); }
});

/* ---------- device size ---------- */
function fitStage() {
  const st = $('#stage'), box = $('#devbox'), mode = S.settings.device;
  if (!st) return;
  if (mode === 'fit') { st.classList.remove('dev'); box.style.cssText = ''; return; }
  st.classList.add('dev');
  const W = +mode, sw = st.clientWidth - 24, sh = st.clientHeight - 24, k = Math.min(1, sw / W);
  box.style.width = W + 'px'; box.style.height = Math.max(200, sh / k) + 'px'; box.style.transform = k < 1 ? `scale(${k})` : ''; box.style.flex = 'none';
}
if (!S.settings.devMig) { if (S.settings.device === 'fit') S.settings.device = '1440'; S.settings.devMig = true; store.set('settings', S.settings); }
$('#pv-dev').value = S.settings.device;
new ResizeObserver(fitStage).observe($('#stage'));
$('#pv-dev').onchange = e => { S.settings.device = e.target.value; store.set('settings', S.settings); fitStage(); };
$('#pv-reload').onclick = () => runProject(true);
function updateTrustBtn() { const b = $('#pv-trust'); b.classList.toggle('on', !!S.settings.trustEmbeds); b.title = S.settings.trustEmbeds ? '外部ページの埋め込み: 許可中（クリックで解除）' : '外部ページの埋め込み（iframe）を許可'; }
function setTrust(v) { S.settings.trustEmbeds = v; store.set('settings', S.settings); updateTrustBtn(); runProject(true); }
$('#pv-trust').onclick = () => {
  if (S.settings.trustEmbeds) { setTrust(false); return; }
  openModal('外部ページの埋め込みを許可しますか？', h('div', {}, h('p', { class: 'dlg-note', style: { marginTop: 0 } }, 'GAS（Google Apps Script）などの外部ページを、プレビュー内の iframe に表示できるようにします。'), h('p', { class: 'dlg-note' }, 'その代わり、プレビュー内のコードがこのエディタと同じ権限で動きます（保存したプロジェクトの読み取りなどが可能になります）。自分で書いたコードだけで使い、他人のZIPやファイルを開いたときはオフにしてください。')),
    [h('span', { style: { flex: 1 } }), h('button', { class: 'btn sec', onclick: closeModal }, 'やめる'), h('button', { class: 'btn', onclick: () => { closeModal(); setTrust(true); } }, '許可する')]);
};
updateTrustBtn();
async function standaloneDoc() {
  const built = await buildDoc();
  return built.doc;
}
$('#pv-tab').onclick = async () => {
  let doc; try { doc = await standaloneDoc(); } catch (e) { toast('ビルドに失敗しました: ' + (e && e.message || e)); return; }
  const url = URL.createObjectURL(new Blob([doc], { type: 'text/html' }));
  const w = window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  if (!w) toast('新しいタブを開けませんでした。右のボタンで単体HTMLとして保存してください');
};
$('#pv-save').onclick = async () => {
  let doc; try { doc = await standaloneDoc(); } catch (e) { toast('ビルドに失敗しました: ' + (e && e.message || e)); return; }
  const stem = S.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'project';
  const name = stem + '.html'; const blob = new Blob([doc], { type: 'text/html' });
  reportDeliver(await deliverBlob(name, blob), name, () => toast('保存できませんでした'));
};
$('#btn-run').onclick = () => runProject(true);
