// app/gate.js — שער השרת (פונקציית Edge‏ hr-gate, שהקוד שלה ב-Supabase): הכניסה, הקריאות, והקבצים.
// האסימון נשמר במכשיר לכל משתמש (30 יום), ומתחדש בשקט מהסיסמה שהוזנה בכניסה; הזנת סיסמה בתגובות — רק כשאין ממה לחדש (רענון מהבאנר שאחריו פג האסימון).
// הקבצים — במאגר הפרטי hanhala-ruchanit-files, רק דרך השער: העלאה בגוף הבקשה, ופתיחה בקישור חתום שהשער מגיש.
import { toast } from '../core/ui.js';
import { logFlush } from '../core/log.js';
import { rtyKick } from '../core/sync.js';
import { lsGet, lsRemove, lsSet } from '../core/storage.js';
import { errMsg, fnUrl, getDeviceId } from '../core/util.js';
import { MSG_UPLOAD_FAIL, MSG_UPLOAD_NEEDS_NET, MSG_NO_PERM } from './constants.js';
import { AUTH, S } from './state.js';
import { fileOpen, filePut } from './files.js';

var GATE_KEY = 'hr_gate';
var MSG_GATE_RELOGIN = 'הקבצים דורשים כניסה מקוונת — יש לצאת ולהיכנס שוב, עם רשת';

function _gateUrl(qs) { return fnUrl('hr-gate', qs); }
// האסימונים — לכל משתמש בנפרד, במפת uid ⟵ {token, exp}; החלפת משתמש אינה מוחקת את האסימון של האחר
function _gateMap() {
  var g = null;
  try { g = JSON.parse(lsGet(GATE_KEY) || 'null'); } catch (e) { g = null; }
  if (g && g.token) { var o = {}; o[String(g.uid)] = { token: g.token, exp: g.exp }; return o; } // הצורה הישנה — אסימון אחד
  return (g && typeof g === 'object') ? g : {};
}
function _uid() { return AUTH.user ? String(AUTH.user.client_id) : ''; }
function _gateTok() {
  var e = AUTH.user ? _gateMap()[_uid()] : null;
  return (e && e.exp > Date.now()) ? e.token : null;
}
function _hdrs(x) { var k = self.APP.supabase.key; return Object.assign({ apikey: k, Authorization: 'Bearer ' + k }, x || {}); }
async function _gatePost(body) {
  var r = await fetch(_gateUrl(), { method: 'POST', headers: _hdrs({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
  var j = null;
  try { j = await r.json(); } catch (e) { j = null; }
  return { status: r.status, body: j || {} };
}
// בכל כניסה — ברקע, בלי להמתין: כשל כאן אינו נוגע בכניסה.
// הסיסמה שהוזנה בכניסה נשמרת בזיכרון בלבד (לא בדיסק), למשך הכניסה: כשאין אסימון, או שהשער דחה אותו, או שהרשת חזרה —
// השער מתחבר מחדש בשקט, והתגובות אינן מבקשות שוב את הסיסמה.
var _cred = null;
function _credOk() { return !!(_cred && AUTH.user && AUTH.user.username === _cred.u); }
// החשבון האישי במסד (hr-auth): הכניסה עצמה — השרת בודק את שם המשתמש (או המזהה, בהחלפת משתמש) והסיסמה מול הטביעה,
// ומחזיר את שורת המשתמש וסשן Supabase שלו; הלקוח של המסד עובר אליו, והמסד פתוח רק למשתמש מחובר שברשימה (hr_is_user).
// התשובה: ok — המשתמש; bad — תשובה סמכותית (why: nouser · bad · nofp); net — אין רשת שמישה; server — תקלה בשרת.
function _device() { try { return getDeviceId(); } catch (e) { return ''; } }
// מפתח המכשיר — השרת נותן אותו בכניסה הראשונה של מכשיר שאושר ברשימה הלבנה, ובודק אותו בכל כניסה; בלעדיו אין גם כניסה אופליין
// במרשם המפתחות (LS_CFG.keys ב-main.js) — מפתח שאינו במרשם נמחק בכל עלייה, והמכשיר היה נחסם בכניסה הבאה
var DKEY = 'hr_dkey';
function deviceKey() { return lsGet(DKEY) || ''; }
// בקשת כניסה אחת בכל רגע — שתיים במקביל (פסק זמן, ואחריו הכניסה ברקע) מתנגשות בשרת, ואחת מהן נכשלת
var _authP = null;
function dbAuth(who, pass) {
  if (_authP) return _authP;
  _authP = _dbAuth(who, pass);
  _authP.then(function () { _authP = null; }, function () { _authP = null; });
  return _authP;
}
// הכניסה רצה באזור של המסד — המסד בסידני, ובלי זה הפונקציה רצה באזור הקרוב למשתמש, וכל אחת מכעשר הפניות שלה למסד חוצה את העולם
function _authUrl() { return fnUrl('hr-auth'); }
async function _dbAuth(who, pass) {
  var r, j;
  try {
    r = await fetch(_authUrl(), { method: 'POST', headers: _hdrs({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(Object.assign({ password: pass, device: _device(), dkey: deviceKey() }, who)) });
  } catch (e) { return { kind: 'net' }; }
  j = await r.json().catch(function () { return {}; });
  if (r.status === 200 && typeof j.dkey === 'string' && j.dkey) lsSet(DKEY, j.dkey);
  // logged — השרת רשם את הכישלון ביומן בעצמו, מיד; הלקוח רושם רק מה שהשרת לא ראה
  if (r.status === 401) return { kind: 'bad', why: j.why || 'bad', logged: j.logged === true };
  // נעילה אחרי ניסיונות שגויים — תשובה סמכותית, ואינה נופלת לעותק שבמכשיר
  if (r.status === 429) return { kind: 'locked', logged: j.logged === true };
  if (r.status !== 200 || !j.session || !j.user) return { kind: 'server' };
  var x = await S.SB.auth.setSession({ access_token: j.session.access_token, refresh_token: j.session.refresh_token });
  if (x.error) return { kind: 'server' };
  return { kind: 'ok', user: j.user };
}
// בדיקת סיסמה בלבד, בלי סשן — הסיסמה הנוכחית בשינוי סיסמה; נספרת בנעילה כמו כניסה
async function dbCheck(id, pass) {
  var r, j;
  try {
    r = await fetch(_authUrl(), { method: 'POST', headers: _hdrs({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ id: String(id), password: pass, device: _device(), check: true }) });
  } catch (e) { return 'net'; }
  j = await r.json().catch(function () { return {}; });
  if (r.status === 429) return 'locked';
  if (r.status === 401) return 'bad';
  return (r.status === 200 && j.ok === true) ? 'ok' : 'server';
}
// הסשן במסד — של המשתמש המחובר בלבד: בכניסה או בהחלפה בלי רשת נשאר במכשיר הסשן של מי שהיה לפניו, והכתיבות היו יוצאות בשמו
// ובהרשאות שלו; סשן כזה יורד מיד — מהאחסון, כי signOut בלי רשת משאיר אותו — והממתינים נשארים עד שנוצר הסשן הנכון.
async function dbSessionOk() {
  var au = S.SB.auth, s = null;
  try { s = JSON.parse(await au.storage.getItem(au.storageKey) || 'null'); } catch (e) { s = null; }
  if (!s) return false;
  if (String((s.user && s.user.email) || '').indexOf('hr-' + _uid().toLowerCase() + '@') === 0) return true;
  await au.storage.removeItem(au.storageKey);
  return false;
}
// כשאין סשן כזה — הוא נוצר בשקט מהסיסמה שבזיכרון, ובלי רשת או בתקלה — שוב כל חצי דקה: הרשת יכולה לחזור בלי אירוע online
var SESS_RETRY_MS = 30000, _sessT = 0;
async function dbSessionEnsure() {
  clearTimeout(_sessT);
  if (!_credOk()) return;
  var c = _cred;
  if (await dbSessionOk() || _cred !== c) return;
  var a = await dbAuth({ username: c.u }, c.p);
  if (_cred !== c || a.kind === 'bad' || a.kind === 'locked') return;
  if (a.kind === 'ok') { logFlush(); rtyKick(); } // מה שהמתין לסשן נשלח מיד
  _sessT = setTimeout(dbSessionEnsure, SESS_RETRY_MS);
}
async function gateLogin(username, pass) {
  _cred = { u: username, p: pass };
  dbSessionEnsure();
  try {
    var r = await _gatePost({ action: 'login', username: username, password: pass });
    if (r.status !== 200 || !r.body.token) { if (r.status === 401) _cred = null; return false; }
    var m = _gateMap(); m[_uid()] = { token: r.body.token, exp: r.body.exp };
    lsSet(GATE_KEY, JSON.stringify(m));
    return true;
  } catch (e) { console.warn('[gate] הכניסה לשער נכשלה — תנוסה שוב כשתהיה רשת', e); return false; }
}
self.addEventListener('online', function () {
  if (_credOk() && !_gateTok()) gateLogin(_cred.u, _cred.p);
  else dbSessionEnsure();
});
// יציאה — האסימון של המשתמש היוצא והסיסמה שבזיכרון יורדים
function gateForget() {
  var m = _gateMap(); delete m[_uid()];
  lsSet(GATE_KEY, JSON.stringify(m));
  _cred = null;
  try { S.SB.auth.signOut({ scope: 'local' }); } catch (e) { /* בלי לקוח — אין סשן */ }
}
function _drop() { var m = _gateMap(); delete m[_uid()]; lsSet(GATE_KEY, JSON.stringify(m)); }
// חידוש — אסימון שנשארו לו פחות מ-25 יום מוחלף בחדש ל-30 יום, בלי סיסמה (renew בשער);
// נקרא בכל עלייה ובכל כניסה, גם ברענון מהבאנר — כך הצפייה בתגובות אינה פגה כל עוד האפליקציה בשימוש
async function gateRenew() {
  var e = AUTH.user ? _gateMap()[_uid()] : null;
  if (!e || !(e.exp > Date.now()) || e.exp - Date.now() > 25 * 864e5) return;
  try {
    var r = await _gatePost({ action: 'renew', token: e.token });
    if (r.status === 200 && r.body.token) { var m = _gateMap(); m[_uid()] = { token: r.body.token, exp: r.body.exp }; lsSet(GATE_KEY, JSON.stringify(m)); }
  } catch (x) { /* בלי רשת — בפעם הבאה */ }
}
// אסימון תקף, ואם אין — חיבור שקט עם הסיסמה שבזיכרון
async function _tokEnsure(fresh) {
  if (fresh) _drop();
  var t = _gateTok();
  if (!t && _credOk()) { await gateLogin(_cred.u, _cred.p); t = _gateTok(); }
  return t;
}
// אסימון השער של המשתמש המחובר — גם לשער ההתראות (sh-gate), שמזהה בו את המשתמש
function gateToken() { return _tokEnsure(false); }
// mod — המודול שההרשאה שלו נבדקת, והטבלה שהשער קורא (enroll ⟵ hr_enroll · intake ⟵ hr_intake)
async function gateCall(mod, action, body) {
  var t = await _tokEnsure(false);
  if (!t) return { login: true };
  var r;
  try { r = await _gatePost(Object.assign({ action: action, token: t, mod: mod }, body || {})); }
  catch (e) { return { net: true }; }
  // השער דחה את האסימון — חיבור מחדש בשקט, וניסיון אחד נוסף
  if (r.status === 401) {
    t = await _tokEnsure(true);
    if (!t) return { login: true };
    try { r = await _gatePost(Object.assign({ action: action, token: t, mod: mod }, body || {})); } catch (e) { return { net: true }; }
    if (r.status === 401) { _drop(); return { login: true }; }
  }
  if (r.status === 403) return { perm: true };
  if (r.status !== 200) return { error: true };
  return r.body;
}

// ── התגובות של שלושת הטפסים — עותק במכשיר למי שרשאי לצפות בטפסים: נפתחות ממנו מיד, ומתעדכנות מהשער ──
// יורדות מהמכשיר ביציאה, בהחלפת משתמש ובשינוי ההרשאה (gateRowsDrop ⟵ hrScopeMirror), כמו הטבלאות שב-HR_SCOPED; הקבצים עצמם — רק בשער.
var RESP_KEY = 'hr_resp_rows', _wrote = {};
function _respAll() { try { return JSON.parse(lsGet(RESP_KEY) || 'null') || {}; } catch (e) { return {}; } }
function gateRows(mod) { var r = _respAll()[mod]; return Array.isArray(r) ? r : null; }
function _rowsSave(mod, rows) { var o = _respAll(); if (rows) o[mod] = rows; else delete o[mod]; lsSet(RESP_KEY, JSON.stringify(o)); }
// אחרי שינוי מהמכשיר (מעקב · מחיקה) — הרשימה שבמסך היא העותק
function gateRowsPut(mod, rows) { _wrote[mod] = (_wrote[mod] || 0) + 1; _rowsSave(mod, rows); }
function gateRowsDrop() { if (lsGet(RESP_KEY)) lsRemove(RESP_KEY); }
async function gateList(mod) {
  var w = _wrote[mod] || 0, u = _uid(), r = await gateCall(mod, 'list');
  if (u !== _uid()) return { net: true }; // המשתמש התחלף בזמן המשיכה
  if (r.perm) _rowsSave(mod, null);
  if (!Array.isArray(r.rows)) return r;
  if (w !== (_wrote[mod] || 0)) return { rows: gateRows(mod) || r.rows }; // נכתב שינוי בזמן המשיכה — התשובה קדמה לו
  _rowsSave(mod, r.rows);
  return r;
}

// ── הקבצים ──
// סיומת הקובץ — אותיות לטיניות וספרות בלבד, עד חמש
function gateExt(file) { return (String(file && file.name || '').split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin'; }

// העלאה לנתיב חדש (exams/ · files/) — מחזירה את הנתיב, או null אחרי הודעה
async function gatePut(path, file) {
  if (!navigator.onLine) { toast(MSG_UPLOAD_NEEDS_NET, null, 'off'); return null; }
  var t = await _tokEnsure(false);
  if (!t) { toast(MSG_GATE_RELOGIN, null, 'warn'); return null; }
  try {
    var put = function (tk) { return fetch(_gateUrl('a=put&p=' + encodeURIComponent(path)), {
      method: 'POST', headers: _hdrs({ 'Content-Type': file.type || 'application/octet-stream', 'x-gate-token': tk }), body: file }); };
    var r = await put(t);
    if (r.status === 401) { t = await _tokEnsure(true); r = t ? await put(t) : r; }
    if (r.status === 401) { _drop(); toast(MSG_GATE_RELOGIN, null, 'warn'); return null; }
    if (r.status === 403) { toast(MSG_UPLOAD_FAIL + MSG_NO_PERM, null, 'bad'); return null; }
    if (!r.ok) throw new Error(String(r.status));
    await filePut(path, file);
    return path;
  } catch (e) { toast(MSG_UPLOAD_FAIL + errMsg(e), null, 'bad'); return null; }
}

// קישורים חתומים — לשעה, או בלי תפוגה (ttl:'forever' — סריקות המבחנים בגיליון שנשלח להורים); { נתיב: קישור }
async function gateLinks(paths, ttl) {
  if (!paths.length || !navigator.onLine) return {};
  var r = await gateCall('', 'links', { paths: paths, ttl: ttl || '' });
  return (r && r.urls) || {};
}

// פתיחת קובץ — מהעותק שבמכשיר, ובלעדיו מהשער (app/files.js)
function gateOpen(path) {
  return fileOpen(path, async function () {
    var r = await gateCall('', 'links', { paths: [path] });
    return r && r.urls && r.urls[path] ? { url: r.urls[path] } : r;
  }, MSG_GATE_RELOGIN);
}

export { DKEY, deviceKey, GATE_KEY, RESP_KEY, gateCall, gateList, gateRows, gateRowsDrop, gateRowsPut, gateToken, gateExt, gateForget, gateLinks, gateLogin, gateOpen, gatePut, gateRenew, dbAuth, dbCheck };
