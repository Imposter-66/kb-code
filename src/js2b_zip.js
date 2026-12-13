/* ===================== ZIP (書き出し / 読み込み) ===================== */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = ~0; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const pipeBytes = async (u8, stream) => { const w = stream.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(stream.readable).arrayBuffer()); };
const deflateRaw = async u8 => typeof CompressionStream === 'undefined' ? null : pipeBytes(u8, new CompressionStream('deflate-raw'));
const inflateRaw = async u8 => { if (typeof DecompressionStream === 'undefined') throw new Error('このブラウザは圧縮ZIPの展開に未対応です'); return pipeBytes(u8, new DecompressionStream('deflate-raw')); };

async function makeZip(entries) {
  const parts = [], central = [], enc = new TextEncoder(), now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name), crc = crc32(e.data);
    let comp = await deflateRaw(e.data), method = 8;
    if (!comp || comp.length >= e.data.length) { comp = e.data; method = 0; }
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, method, true);
    lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true); lh.setUint32(18, comp.length, true); lh.setUint32(22, e.data.length, true); lh.setUint16(26, name.length, true);
    parts.push(new Uint8Array(lh.buffer), name, comp);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, (3 << 8) | 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, method, true);
    ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, comp.length, true); ch.setUint32(24, e.data.length, true);
    ch.setUint16(28, name.length, true); ch.setUint32(38, (((e.mode || 0o644) | 0o100000) << 16) >>> 0, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + comp.length;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

async function readZip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let e = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('ZIPファイルとして読み込めませんでした');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = [];
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const flag = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const nb = u8.subarray(p + 46, p + 46 + nl); let name = new TextDecoder().decode(nb);
    if (!(flag & 0x800) && name.includes('\ufffd')) { try { name = new TextDecoder('shift_jis').decode(nb); } catch { /* そのまま */ } }
    p += 46 + nl + el + cl;
    if (name.endsWith('/')) continue;
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true), raw = u8.subarray(start, start + csize);
    out.push({ name, size: usize, get: async () => method === 0 ? raw : method === 8 ? inflateRaw(raw) : Promise.reject(new Error('未対応の圧縮方式')) });
  }
  return out;
}

const MIME_BY_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm' };
function dataUrlToBytes(url) {
  const i = url.indexOf(','); if (i < 0) return new Uint8Array();
  if (!/;base64$/.test(url.slice(0, i))) return new TextEncoder().encode(decodeURIComponent(url.slice(i + 1)));
  const bin = atob(url.slice(i + 1)), u8 = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k); return u8;
}
const relPath = (fromDir, to) => { const a = fromDir ? fromDir.split('/') : [], b = to.split('/'); let i = 0; while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++; return '../'.repeat(a.length - i) + b.slice(i).join('/'); };
function fixSpecs(code, from, files) {
  return code.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"\n]+)\2/g, (m, pre, q, spec) => {
    const b = joinPath(dirOf(from), spec);
    const hit = [b, b + '.js', b + '.ts', b + '.mjs', b.replace(/\.m?js$/, '.ts'), b + '/index.js', b + '/index.ts'].find(c => c in files);
    if (!hit) return m;
    let rel = relPath(dirOf(from), hit.replace(/\.ts$/, '.js')); if (!rel.startsWith('.')) rel = './' + rel;
    return pre + q + rel + q;
  });
}

async function buildZip(extras) {
  const files = projectData().files, enc = new TextEncoder();
  if (!extras) {
    const list = [];
    for (const p of Object.keys(files).sort(cmpPath)) list.push({ name: p, data: isBin(p) ? dataUrlToBytes(files[p]) : enc.encode(files[p]) });
    for (const d of S.folders) if (!Object.keys(files).some(f => f.startsWith(d + '/'))) list.push({ name: d + '/', data: new Uint8Array(0) });
    return makeZip(list);
  }
  const out = new Map();
  const put = (name, data, mode) => out.set(name, { name, data: typeof data === 'string' ? enc.encode(data) : data, mode });
  let usesModules = false, hasHtml = false, usesTs = false;
  for (const p of Object.keys(files).sort(cmpPath)) {
    const c = files[p];
    if (isBin(p)) put(p, dataUrlToBytes(c));
    else if (isTS(p)) { usesTs = true; put(p, c); const js = fixSpecs(await transpileTS(p), p, files); if (/^\s*(import|export)\s/m.test(js)) usesModules = true; put(p.replace(/\.ts$/, '.js'), js); }
    else if (/\.m?js$/i.test(p)) { if (/^[ \t]*(import\s+[\s\S]*?\s+from\s+['"]|import\s+['"]|export\s+)/m.test(c)) usesModules = true; put(p, fixSpecs(c, p, files)); }
    else if (/\.html?$/i.test(p)) { hasHtml = true; if (/type\s*=\s*["']module["']/i.test(c)) usesModules = true; put(p, c.replace(/(<script\b[^>]*?\bsrc\s*=\s*)(["'])([^"']+?)\.ts\2/gi, '$1$2$3.js$2')); }
    else put(p, c);
  }
  if (!hasHtml) {
    const entry = ['main.js', 'index.js', 'main.ts', 'index.ts'].find(n => n in files) || Object.keys(files).sort(cmpPath).find(p => /\.(m?js|ts)$/i.test(p));
    const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    put('index.html', `<!DOCTYPE html>\n<html lang="ja">\n<head>\n  <meta charset="UTF-8" />\n  <title>${esc2(S.name)}</title>\n</head>\n<body>\n  <p>結果はブラウザの開発者ツール（F12 → Console）に表示されます。</p>\n${entry ? `  <script${usesModules ? ' type="module"' : ''} src="${esc2(entry.replace(/\.ts$/, '.js'))}"><\/script>\n` : ''}</body>\n</html>\n`);
  }
  const needServer = usesModules || Object.values(files).some(c => typeof c === 'string' && !c.startsWith('data:') && /\bfetch\s*\(/.test(c));
  const stamp = new Date().toLocaleString('ja-JP');
  let readme = `${S.name}\n${'='.repeat(Math.min(40, S.name.length * 2))}\n\n【動かし方】\n1. このZIPを展開（解凍）します。\n2. 展開したフォルダの index.html をダブルクリックすると、ブラウザで開きます。\n`;
  if (needServer) readme += `\n【重要】このプロジェクトは ES Modules または fetch を使っています。\nブラウザの制限で、index.html を直接開くだけでは動かないことがあります。\n・Windows: start.bat をダブルクリック\n・Mac / Linux: start.command をダブルクリック（開けない場合はターミナルで bash start.command）\n  （どちらも Python が必要です。手動なら、このフォルダで  python3 -m http.server 8000  を実行し、\n   ブラウザで http://localhost:8000/ を開いてください）\n`;
  readme += `\n【コンソールの確認】\nブラウザで F12 キー（Mac は Option+Command+I）→ Console タブ。\n`;
  if (usesTs) readme += `\n【TypeScript】\n.ts ファイルは変換済みの .js も同梱しています。index.html は .js を読み込みます。\n`;
  readme += `\n【Node.js で実行する場合】\nHTMLを使わない JavaScript なら、 node ファイル名.js でも実行できます。\n\nCode Playground から書き出し: ${stamp}\n`;
  put('README.txt', readme);
  if (needServer) {
    put('start.bat', '@echo off\r\ncd /d "%~dp0"\r\nstart "" http://localhost:8000/\r\npy -m http.server 8000 || python -m http.server 8000\r\npause\r\n');
    put('start.command', '#!/bin/bash\ncd "$(dirname "$0")"\n(sleep 1; open http://localhost:8000/ 2>/dev/null || xdg-open http://localhost:8000/ 2>/dev/null) &\npython3 -m http.server 8000\n', 0o755);
  }
  return makeZip([...out.values()]);
}

let dlCap;
async function getDownloads() {
  if (dlCap) return dlCap;
  try { dlCap = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch { dlCap = null; }
  return dlCap;
}
setTimeout(() => { getDownloads(); }, 1500);
// 'saved' | 'declined' | 'busy' | 'tried' | 'failed'
async function deliverBlob(filename, blob) {
  const dl = await getDownloads();
  if (dl) {
    try { await dl.save({ filename, data: blob }); return 'saved'; }
    catch (e) {
      const c = e && e.code;
      if (c === 'declined') return 'declined';
      if (c === 'rate_limited') return 'busy';
      if (c !== 'unavailable' && c !== 'host_unavailable' && c !== 'not_granted' && c !== 'capability_disabled' && c !== 'capability_removed') return 'failed';
    }
  }
  try {
    const a = h('a', { href: URL.createObjectURL(blob), download: filename, style: { display: 'none' } });
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 8000);
    return 'tried';
  } catch { return 'failed'; }
}
function reportDeliver(r, label, retry) {
  if (r === 'saved') toast(`${label} を保存しました`);
  else if (r === 'tried') toast(`${label} のダウンロードを開始しました。ブラウザの保存先を確認してください`);
  else if (r === 'declined') toast('保存をキャンセルしました');
  else if (r === 'busy') toast('保存の確認が開いています。少し待ってからもう一度お試しください');
  else retry();
}
async function exportZip() {
  let blob;
  try { blob = await buildZip(!!S.settings.zipExtras); } catch (e) { toast('ZIPの作成に失敗しました: ' + (e && e.message || e)); return; }
  const stem = S.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'project';
  const name = stem + '.zip';
  reportDeliver(await deliverBlob(name, blob), name, () => openZipHelp(blob, name));
}
function openZipHelp(blob, filename) {
  const body = h('div', {}, h('p', { class: 'dlg-note', style: { marginTop: 0 } }, 'ZIPを保存できませんでした。もう一度お試しいただくか、このページを「チャットの横」ではなく単独のタブで開いてお試しください。'),
  h('p', { class: 'dlg-note' }, `ZIPの中身: ${Object.keys(S.files).length} 個のファイル（画像を含む、エディタ内のファイルそのまま）`));
  openModal('ZIPを保存できませんでした', body, [h('span', { style: { flex: 1 } }), h('button', { class: 'btn sec', onclick: closeModal }, '閉じる'), h('button', { class: 'btn', onclick: async () => { closeModal(); reportDeliver(await deliverBlob(filename, blob), filename, () => openZipHelp(blob, filename)); } }, 'もう一度保存')]);
}

async function openZip(f) {
  if (f.size > 30e6) { toast('ZIPが大きすぎます (30MBまで)'); return; }
  let list;
  try { list = await readZip(await f.arrayBuffer()); } catch (e) { toast(e.message || 'ZIPを読み込めませんでした'); return; }
  list = list.filter(x => !/(^|\/)(__MACOSX|\.git|node_modules)\//.test(x.name) && !/(^|\/)(\.DS_Store|Thumbs\.db)$/.test(x.name));
  if (list.length > 2000) { toast('ファイル数が多すぎます (2000個まで)'); return; }
  const tops = new Set(list.map(x => x.name.split('/')[0])); const strip = list.length && tops.size === 1 && list.every(x => x.name.includes('/')) ? [...tops][0] + '/' : '';
  const files = {}; let skipped = 0, total = 0;
  for (const x of list) {
    const p = x.name.slice(strip.length);
    if (!validPath(p) || x.size > 3e6 || (total += x.size) > 40e6) { skipped++; continue; }
    try {
      const data = await x.get();
      if (isBin(p)) files[p] = await readDataURL(new Blob([data], { type: MIME_BY_EXT[extOf(p)] || 'application/octet-stream' }));
      else { const t = new TextDecoder('utf-8', { fatal: true }).decode(data); if (t.includes('\u0000')) throw 0; files[p] = t; }
    } catch { skipped++; }
  }
  if (!Object.keys(files).length) { toast('取り込めるファイルがありませんでした'); return; }
  const names = Object.keys(files).sort(cmpPath);
  const entry = names.find(n => n === 'index.html') || names.find(n => /\.html?$/i.test(n)) || names.find(n => /\.(m?js|ts)$/i.test(n)) || names[0];
  const snap = snapshotProject(), nm = f.name.replace(/\.zip$/i, '') || '読み込んだプロジェクト';
  loadProject({ name: nm, files, folders: [], open: [entry], active: entry, pid: null }); clearConsole(); runProject(true); renderTemplates();
  toast(`「${nm}」を開きました（${names.length} ファイル${skipped ? `、${skipped} 個は未対応のためスキップ` : ''}）`, { label: '元に戻す', run: () => { loadProject(snap); runProject(true); renderTemplates(); } }, 9000);
}
