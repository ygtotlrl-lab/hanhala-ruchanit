// app/files.js — הקבצים המצורפים במכשיר: סריקות וחומרי המבחנים, התיקים האישיים, הטפסים ושעון הנוכחות.
// כל קובץ שהמשתמש רשאי לראות יורד פעם אחת ברקע ונשמר (Cache Storage, מטמון משלו), ונפתח בתוך האפליקציה — גם בלי רשת.
// נתיב הוא חדש בכל העלאה, ולכן קובץ שנשמר אינו מתיישן. מה שאין עליו הרשאה יורד מהמכשיר (fileScope ⟵ hrScopeMirror).
import { openFile, shareFile } from '../core/share.js';
import { esc, toast } from '../core/ui.js';
import { lsGet, lsKeys } from '../core/storage.js';
import { MIRROR } from '../core/mirror.js';
import { MSG_FILE_NET, MSG_FILE_NO_PERM, MSG_FILE_OPEN_FAIL } from './constants.js';
import { AUTH } from './state.js';
import { icon } from './icons.js';

var FS_CACHE = 'files-hanhala-ruchanit';
// המפתח — כתובת שאינה בתחום האפליקציה: מטמון שמפתחותיו בתחום נמחק בעדכון גרסה (swOwnsCache ב-core/sw.js)
var FS_HOST = 'https://files.invalid/';
var FS_BATCH = 40, FS_GAP_MS = 10 * 60 * 1000;
var FS_PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
var FS_XL = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel' };
// המודול של כל תיקייה; clock — של המשתמש עצמו
var FS_MOD = { exams: 'exams', files: 'files', enroll: 'forms', intake: 'forms' };

function _area(p) { return String(p).split('/')[0]; }
function _can(area, canAccess) { return area === 'clock' ? !!AUTH.user : canAccess(FS_MOD[area] || ''); }
async function fileGet(path) {
  try { var r = await (await caches.open(FS_CACHE)).match(FS_HOST + path); return r ? await r.blob() : null; } catch (e) { return null; }
}
async function filePut(path, blob) {
  try { await (await caches.open(FS_CACHE)).put(FS_HOST + path, new Response(blob, { headers: { 'Content-Type': blob.type || 'application/octet-stream' } })); }
  catch (e) { console.warn('[files] לא נשמר', e); } // מכסה שנגמרה — הקובץ נפתח, ורק אינו נשמר
}
function _b64(b, done) { var fr = new FileReader(); fr.onload = function () { done(String(fr.result).split(',')[1] || ''); }; fr.readAsDataURL(b); }
async function _down(path, url) {
  var r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  var b = await r.blob();
  await filePut(path, b);
  return b;
}

// ── מה יש להוריד ──
function _paths(canAccess, rowsOf) {
  var out = {}, add = function (p) { if (typeof p === 'string' && p && _can(_area(p), canAccess)) out[p] = 1; };
  var live = function (t) { return (MIRROR[t] || []).filter(function (r) { return r && !r.deleted; }); };
  live('hr_exams').forEach(function (r) { add(r.material_file); add(r.draft_file); });
  live('hr_exam_marks').forEach(function (r) { add(r.scan); });
  live('hr_file_events').forEach(function (r) { add(r.scan); });
  ['enroll', 'intake'].forEach(function (m) { (rowsOf(m) || []).forEach(function (r) { var f = r.files || {}; Object.keys(f).forEach(function (k) { add(f[k] && f[k].path); }); }); });
  lsKeys().forEach(function (k) {
    if (k.indexOf('hr_clock_') !== 0) return;
    try { (JSON.parse(lsGet(k) || 'null').rows || []).forEach(function (r) { (r.files || []).forEach(add); }); } catch (e) { /* מפתח שאינו שורות */ }
  });
  return Object.keys(out);
}
var _at = 0, _busy = false;
// ברקע, אחרי הכניסה והסנכרון ולכל היותר פעם בעשר דקות: התגובות של הטפסים, ואחריהן הקבצים שחסרים
async function filesSync(d) {
  if (_busy || !AUTH.user || !navigator.onLine || !window.caches || Date.now() - _at < FS_GAP_MS) return;
  _busy = true; _at = Date.now();
  var u = AUTH.user.client_id, same = function () { return AUTH.user && AUTH.user.client_id === u; };
  try {
    if (d.canAccess('forms')) await Promise.all(['enroll', 'intake', 'meeting'].map(d.gateList));
    if (!same()) return;
    var c = await caches.open(FS_CACHE), have = {};
    (await c.keys()).forEach(function (r) { have[r.url] = 1; });
    var need = _paths(d.canAccess, d.gateRows).filter(function (p) { return !have[new URL(FS_HOST + p).href]; });
    for (var i = 0; i < need.length && same(); i += FS_BATCH) {
      var part = need.slice(i, i + FS_BATCH), urls = await d.links(part);
      for (var j = 0; j < part.length && same(); j++) {
        if (urls[part[j]]) try { await _down(part[j], urls[part[j]]); } catch (e) { console.warn('[files]', part[j], e); }
      }
    }
  } catch (e) { console.warn('[files] sync', e); }
  finally { _busy = false; if (!same()) { _at = 0; fileScope(d.canAccess); } }
}
// בכניסה, בהחלפת משתמש, ביציאה ובשינוי ההרשאות; סריקות המבחנים נשארות ביציאה, כמו הציונים שבמראה
var _owner = null;
async function fileScope(canAccess) {
  if (!window.caches) return;
  var u = AUTH.user ? AUTH.user.client_id : '', swap = _owner !== u;
  if (_owner !== u) _at = 0;
  _owner = u;
  try {
    var c = await caches.open(FS_CACHE), ks = await c.keys();
    await Promise.all(ks.map(function (r) {
      var a = _area(r.url.slice(FS_HOST.length));
      var keep = a === 'clock' ? !!u && !swap : a === 'exams' && !u ? true : _can(a, canAccess);
      return keep ? null : c.delete(r);
    }));
  } catch (e) { console.warn('[files] scope', e); }
}

// ── פתיחה — link: הבטחה לכתובת חתומה ({ url } · { login } · { perm }), רק כשהקובץ עוד אינו במכשיר ──
async function fileOpen(path, link, relogin) {
  if (!path) return;
  var b = await fileGet(path), v = b ? null : _view();
  if (!b) {
    if (!navigator.onLine) { v.close(); toast(MSG_FILE_NET, null, 'off'); return; }
    var r = null;
    try { r = await link(); if (r && r.url) b = await _down(path, r.url); } catch (e) { console.warn('[files] open', e); }
    if (!b) { v.close(); toast(r && r.login ? relogin : r && r.perm ? MSG_FILE_NO_PERM : MSG_FILE_OPEN_FAIL, null, 'bad'); return; }
    if (v.closed()) return;
  }
  // גיליון — אין לו תצוגה כאן: ישר לאפליקציה שבמכשיר, בלי חלון ביניים
  var xl = (/\.(xlsx?)$/i.exec(path) || [])[1];
  if (xl) { if (v) v.close(); _b64(b, function (d) { openFile(d, FS_XL[xl.toLowerCase()], path.split('/').pop()); }); return; }
  v = v || _view();
  v.show(path, b);
}

// ── התצוגה — חלון מעל הכל: תמונה, או PDF עמוד אחר עמוד; הקשה מגדילה, ו«שיתוף» מוציא את הקובץ עצמו ──
function _view() {
  var el = document.createElement('div'), url = '', off = false;
  el.className = 'fv';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'קובץ מצורף');
  el.innerHTML = '<div class="fv-bar"><button type="button" class="btn out fv-share" hidden>' + icon('upload') + 'שיתוף</button><button type="button" class="btn out fv-x">' + icon('close') + 'סגירה</button></div>' +
    '<div class="fv-bd"><span class="view-spin" role="status" aria-label="טוען"></span></div>';
  document.body.appendChild(el);
  var bd = el.querySelector('.fv-bd'), sh = el.querySelector('.fv-share');
  function key(e) { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); } }
  function close() { if (off) return; off = true; document.removeEventListener('keydown', key, true); if (url) URL.revokeObjectURL(url); el.remove(); }
  document.addEventListener('keydown', key, true);
  el.querySelector('.fv-x').onclick = close;
  bd.onclick = function (e) { if (/^(IMG|CANVAS)$/.test(e.target.tagName)) bd.classList.toggle('big'); };
  async function show(path, b) {
    var name = path.split('/').pop(), pdf = b.type === 'application/pdf' || /\.pdf$/i.test(name);
    sh.hidden = false;
    sh.onclick = function () { _b64(b, function (d) { shareFile(d, b.type || 'application/octet-stream', name); }); };
    try {
      if (pdf) await _pdf(bd, b, function () { return off; });
      else if (/^image\//.test(b.type)) { url = URL.createObjectURL(b); bd.innerHTML = '<img src="' + url + '" alt="">'; }
      else bd.innerHTML = '<p class="fv-no">' + esc('אין תצוגה לקובץ מסוג זה — «שיתוף» פותח אותו באפליקציה אחרת') + '</p>';
    } catch (e) { console.warn('[files] view', e); bd.innerHTML = '<p class="fv-no">' + esc(MSG_FILE_OPEN_FAIL) + '</p>'; }
  }
  return { show: show, close: close, closed: function () { return off; } };
}
function _script(src) {
  return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = function () { no(new Error('script')); }; document.head.appendChild(s); });
}
async function _pdf(bd, b, gone) {
  if (!window.pdfjsLib) { await _script(FS_PDFJS + 'pdf.min.js'); window.pdfjsLib.GlobalWorkerOptions.workerSrc = FS_PDFJS + 'pdf.worker.min.js'; }
  var doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await b.arrayBuffer()) }).promise;
  bd.innerHTML = '';
  for (var i = 1; i <= doc.numPages && !gone(); i++) {
    var pg = await doc.getPage(i), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 1600 / v0.width }), c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    bd.appendChild(c);
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  }
}

export { fileGet, fileOpen, filePut, fileScope, filesSync };
