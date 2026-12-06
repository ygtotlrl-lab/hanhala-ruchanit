// app/screens/clock.js — שעון הנוכחות של הצוות: חלון מתפריט המשתמש («נוכחות»), לכל מי שנכנס, בלי הרשאה.
// ההחתמה נכתבת רק בשרת (hr-clock): המיקום נבדק שם מול clock_cfg, ודיווח על רב אחר — בסיסמה שלו.
// הקריאה — מ-hr_clock (RLS: שלי ושדיווחתי, והמנהל — הכל). הדוח החודשי — למנהל: PDF ואקסל, והימים החסרים מסומנים.
import { getDeviceId, netTimeout } from '../../core/util.js';
import { isAdminOf, usersGet } from '../../core/auth.js';
import { esc, openModal, toast } from '../../core/ui.js';
import { HEB_DOW, hebDate } from '../../core/hebrew.js';
import { exportPdf, exportXlsx } from '../../core/export.js';
import { HR_ORG } from '../constants.js';
import { hrCfgGet, hrCfgSet } from '../domain.js';
import { AUTH, S } from '../state.js';
import { icon } from '../icons.js';

var CK_CFG = 'clock_cfg';
var CK_GEO_MS = 20000;
var CK_GREG = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
var CK_WHY = {
  noloc: 'הטלפון לא נתן מיקום',
  acc: 'המיקום לא מדויק מספיק',
  far: 'מחוץ לטווח הישיבה'
};
var ck = { open: false, rows: [], all: false, off: 0, busy: false };

function _me() { return AUTH.user ? String(AUTH.user.client_id) : ''; }
function _pad(n) { return (n < 10 ? '0' : '') + n; }
function _hm(d) { return _pad(d.getHours()) + ':' + _pad(d.getMinutes()); }
function _dayKey(d) { return d.getFullYear() + '-' + _pad(d.getMonth() + 1) + '-' + _pad(d.getDate()); }
function _monthWin(off) {
  var n = new Date(), a = new Date(n.getFullYear(), n.getMonth() + off, 1), b = new Date(n.getFullYear(), n.getMonth() + off + 1, 1);
  return { from: a, to: b, label: CK_GREG[a.getMonth()] + ' ' + a.getFullYear() };
}
function _greg(d) { return d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear(); }
function _heb(d) { var h = hebDate(d); return h && h.ok ? h.dayLabel + ' ב' + h.monthName + ' ' + h.yearLabelFull : ''; }
function _dow(d) { return 'יום ' + HEB_DOW[d.getDay()]; }
function _dur(ms) { var m = Math.round(ms / 60000); return Math.floor(m / 60) + ':' + _pad(m % 60); }
function _name(uid) {
  var u = usersGet().filter(function (x) { return x && String(x.client_id) === String(uid); })[0];
  return u ? u.full_name : '';
}

// היום של כל משתמש: זוגות כניסה ⟵ יציאה מההחתמות שעברו, השעות, וכניסה בלי יציאה — חסר
function _days(rows) {
  var by = {};
  rows.slice().sort(function (a, b) { return a.at < b.at ? -1 : 1; }).forEach(function (r) {
    var d = new Date(r.at), k = r.user_key + '|' + _dayKey(d);
    var x = by[k] || (by[k] = { user: r.user_key, day: _dayKey(d), date: d, pairs: [], tries: [], notes: [] });
    if (r.note) x.notes.push(r.note);
    if (!r.ok) { x.tries.push(r); return; }
    var last = x.pairs[x.pairs.length - 1];
    if (r.kind === 'in') x.pairs.push({ in: d, out: null });
    else if (last && !last.out) last.out = d;
    else x.pairs.push({ in: null, out: d });
  });
  return Object.keys(by).map(function (k) {
    var x = by[k];
    x.ms = x.pairs.reduce(function (a, p) { return a + (p.in && p.out ? p.out - p.in : 0); }, 0);
    x.missing = x.pairs.some(function (p) { return !p.in || !p.out; });
    return x;
  }).sort(function (a, b) { return a.day < b.day ? 1 : -1; });
}

async function _load(off, all) {
  var w = _monthWin(off);
  var q = S.SB.from('hr_clock').select('*').eq('deleted', false).gte('at', w.from.toISOString()).lt('at', w.to.toISOString());
  if (!all) q = q.eq('user_key', _me());
  var r = await netTimeout(q.order('at', { ascending: true }));
  if (r.error) throw r.error;
  return r.data || [];
}

// ── החלון ──
async function clockOpen() {
  ck.open = false; ck.off = 0;
  openModal('נוכחות', '<div id="ck-body" class="ck"><div class="ck-wait">טוען…</div></div>',
    '<button data-act="modal-close" class="md-btn-ghost-lg">סגירה</button>', 'clock');
  try { ck.rows = await _load(0, false); } catch (e) { ck.rows = []; toast('אין חיבור — ההחתמות יוצגו כשתהיה רשת', null, 'warn'); }
  _render();
}

function _todayState() {
  var t = _dayKey(new Date());
  var mine = ck.rows.filter(function (r) { return r.ok && r.user_key === _me() && _dayKey(new Date(r.at)) === t; });
  var last = mine[mine.length - 1];
  return { kind: last && last.kind === 'in' ? 'out' : 'in', last: last };
}

function _render() {
  var el = document.getElementById('ck-body');
  if (!el) return;
  var now = new Date(), st = _todayState();
  var w = _monthWin(0), days = _days(ck.rows.filter(function (r) { return r.user_key === _me(); }));
  var tot = days.reduce(function (a, d) { return a + d.ms; }, 0);
  var lastLine = st.last ? (st.last.kind === 'in' ? 'נכנסת היום ב-' : 'יצאת היום ב-') + _hm(new Date(st.last.at)) : 'עוד לא החתמת היום';
  el.innerHTML =
    '<div class="ck-head"><div class="ck-who">' + esc(AUTH.user ? AUTH.user.full_name : '') + '</div>' +
      '<div class="ck-date">' + esc(_dow(now) + ' · ' + _greg(now)) + '<br>' + esc(_heb(now)) + '</div></div>' +
    '<button class="ck-big ck-' + st.kind + '" data-act="clock-punch" data-kind="' + st.kind + '">' +
      icon('clock') + '<span>' + (st.kind === 'in' ? 'כניסה' : 'יציאה') + '</span></button>' +
    '<div class="ck-last">' + esc(lastLine) + '</div>' +
    '<input id="ck-note" class="ck-note" maxlength="300" placeholder="הערה (רשות) — תקלה, איחור, יציאה מוקדמת…">' +
    '<div id="ck-msg" class="ck-msg"></div>' +
    '<button class="ck-other" data-act="clock-other">' + icon('user') + '<span>דיווח נוכחות על רב אחר</span></button>' +
    '<div class="ck-month">' +
      '<button class="ck-mhead" data-act="clock-list" aria-expanded="' + ck.open + '">' +
        '<span class="ck-mt">ההחתמות שלי · ' + esc(w.label) + '</span>' +
        '<span class="ck-ms">' + days.length + ' ימים · ' + _dur(tot) + ' שעות</span>' + icon(ck.open ? 'prev' : 'down') + '</button>' +
      (ck.open ? _daysHTML(days) : '') +
    '</div>' +
    (isAdminOf(AUTH.user) ? '<button class="ck-other" data-act="clock-report">' + icon('table') + '<span>דוח חודשי — כל הצוות</span></button>' : '');
}

function _daysHTML(days) {
  if (!days.length) return '<div class="ck-empty">אין עדיין החתמות החודש</div>';
  return '<div class="ck-days">' + days.map(function (d) {
    return '<div class="ck-day' + (d.missing ? ' ck-miss' : '') + '">' +
      '<div class="ck-dd"><b>' + esc(_dow(d.date) + ' · ' + _greg(d.date)) + '</b><span>' + esc(_heb(d.date)) + '</span></div>' +
      '<div class="ck-pairs">' + d.pairs.map(function (p) {
        return '<span class="ck-pair">' + (p.in ? _hm(p.in) : '—') + ' ⟵ ' + (p.out ? _hm(p.out) : '—') + '</span>';
      }).join('') + (d.ms ? '<span class="ck-hrs">' + _dur(d.ms) + '</span>' : '') + '</div>' +
      d.tries.map(function (t) {
        return '<div class="ck-try">נחסם (' + (t.kind === 'in' ? 'כניסה' : 'יציאה') + ' ' + _hm(new Date(t.at)) + '): ' + esc(CK_WHY[t.why] || '') +
          (t.dist != null ? ' · ' + t.dist + ' מ׳' : '') + '</div>';
      }).join('') +
      d.notes.map(function (n) { return '<div class="ck-dn">' + esc(n) + '</div>'; }).join('') +
    '</div>';
  }).join('') + '</div>';
}

function clockList() { ck.open = !ck.open; _render(); }

// ── ההחתמה ──
function _where() {
  return new Promise(function (ok) {
    if (!navigator.geolocation) { ok(null); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
    }, function () { ok(null); }, { enableHighAccuracy: true, timeout: CK_GEO_MS, maximumAge: 0 });
  });
}

async function _send(body) {
  var s = await S.SB.auth.getSession();
  var jwt = s && s.data && s.data.session ? s.data.session.access_token : '';
  var k = self.APP.supabase.key, dev = '';
  try { dev = getDeviceId(); } catch (e) { dev = ''; }
  var r = await fetch(self.APP.supabase.url + '/functions/v1/hr-clock', { method: 'POST',
    headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ jwt: jwt, device: dev }, body)) });
  var j = await r.json().catch(function () { return {}; });
  return { status: r.status, body: j };
}

function _result(res, who) {
  if (res.status === 429) return { ok: false, text: 'יותר מדי ניסיונות שגויים — נסו שוב בעוד רבע שעה' };
  if (res.status === 401 && res.body.why === 'session') return { ok: false, text: 'החיבור לשרת פג — צאו והיכנסו שוב' };
  if (res.status === 401) return { ok: false, text: 'הסיסמה שגויה' };
  if (res.status !== 200 || !res.body.row) return { ok: false, text: 'השרת לא ענה — נסו שוב' };
  var r = res.body.row, t = _hm(new Date(r.at)), what = r.kind === 'in' ? 'כניסה' : 'יציאה';
  if (r.ok) return { ok: true, text: 'נרשמה ' + what + (who ? ' ל' + who : '') + ' ב-' + t };
  return { ok: false, row: true, text: 'ההחתמה נחסמה: ' + (CK_WHY[r.why] || '') +
    (r.why === 'far' && r.dist != null ? ' (' + r.dist + ' מ׳ מהישיבה, הטווח ' + res.body.radius + ' מ׳)' : '') +
    (r.why === 'acc' && r.acc != null ? ' (סטייה של ' + Math.round(r.acc) + ' מ׳)' : '') +
    ' — הניסיון וההערה נרשמו' };
}

async function clockPunch(el) {
  if (ck.busy) return;
  ck.busy = true;
  var kind = el.getAttribute('data-kind'), msg = document.getElementById('ck-msg'), note = (document.getElementById('ck-note') || {}).value || '';
  if (msg) { msg.className = 'ck-msg'; msg.textContent = 'בודק מיקום…'; }
  el.disabled = true;
  try {
    var pos = await _where();
    var res = await _send(Object.assign({ kind: kind, note: note }, pos || {}));
    var out = _result(res, '');
    if (res.body && res.body.row) ck.rows.push(res.body.row);
    _render();
    var m = document.getElementById('ck-msg');
    if (m) { m.className = 'ck-msg ' + (out.ok ? 'ck-ok' : 'ck-bad'); m.textContent = out.text; }
    if (out.ok) toast(out.text, null, 'ok');
  } catch (e) {
    if (msg) { msg.className = 'ck-msg ck-bad'; msg.textContent = 'אין חיבור — ההחתמה לא נרשמה'; }
    el.disabled = false;
  } finally { ck.busy = false; }
}

// ── דיווח על רב אחר: בחירה ⟵ סיסמה ⟵ כניסה או יציאה ──
function clockOther() {
  var me = _me();
  var list = usersGet().filter(function (u) { return u && u.active !== false && String(u.client_id) !== me; })
    .sort(function (a, b) { return String(a.full_name || '').localeCompare(String(b.full_name || ''), 'he'); });
  var el = document.getElementById('ck-body');
  if (!el) return;
  el.innerHTML = '<div class="ck-sub">דיווח נוכחות על רב אחר — בחרו רב</div><div class="ck-people">' +
    list.map(function (u) {
      return '<button class="user-switch" data-act="clock-other-pick" data-uid="' + esc(u.client_id) + '" data-uname="' + esc(u.full_name) + '">' +
        '<span class="user-switch-ico">' + icon('user') + '</span><span>' + esc(u.full_name) + '</span></button>';
    }).join('') + '</div><button class="ck-back" data-act="clock-back">' + icon('back') + '<span>חזרה</span></button>';
}

function clockOtherPick(el) {
  var uid = el.getAttribute('data-uid'), name = el.getAttribute('data-uname') || '';
  var b = document.getElementById('ck-body');
  if (!b) return;
  b.innerHTML = '<div class="ck-sub">' + esc(name) + '</div>' +
    '<input type="password" id="ck-pass" class="switch-pass" maxlength="20" inputmode="numeric" autocomplete="off" placeholder="הסיסמה של ' + esc(name) + '" aria-label="הסיסמה של הרב">' +
    '<input id="ck-note" class="ck-note" maxlength="300" placeholder="הערה (רשות)">' +
    '<div class="ck-two">' +
      '<button class="ck-big ck-in" data-act="clock-other-send" data-kind="in" data-uid="' + esc(uid) + '" data-uname="' + esc(name) + '">' + icon('clock') + '<span>כניסה</span></button>' +
      '<button class="ck-big ck-out" data-act="clock-other-send" data-kind="out" data-uid="' + esc(uid) + '" data-uname="' + esc(name) + '">' + icon('clock') + '<span>יציאה</span></button>' +
    '</div><div id="ck-msg" class="ck-msg"></div>' +
    '<button class="ck-back" data-act="clock-other">' + icon('back') + '<span>רב אחר</span></button>';
  var p = document.getElementById('ck-pass');
  if (p) p.focus();
}

async function clockOtherSend(el) {
  if (ck.busy) return;
  var pass = ((document.getElementById('ck-pass') || {}).value || '').trim(), msg = document.getElementById('ck-msg');
  if (!pass) { if (msg) { msg.className = 'ck-msg ck-bad'; msg.textContent = 'הקלידו את הסיסמה של הרב'; } return; }
  ck.busy = true;
  if (msg) { msg.className = 'ck-msg'; msg.textContent = 'בודק מיקום…'; }
  try {
    var pos = await _where();
    var res = await _send(Object.assign({ id: el.getAttribute('data-uid'), password: pass, kind: el.getAttribute('data-kind'),
      note: (document.getElementById('ck-note') || {}).value || '' }, pos || {}));
    var out = _result(res, el.getAttribute('data-uname'));
    if (msg) { msg.className = 'ck-msg ' + (out.ok ? 'ck-ok' : 'ck-bad'); msg.textContent = out.text; }
    if (out.ok) { toast(out.text, null, 'ok'); var p = document.getElementById('ck-pass'); if (p) p.value = ''; }
  } catch (e) { if (msg) { msg.className = 'ck-msg ck-bad'; msg.textContent = 'אין חיבור — ההחתמה לא נרשמה'; } }
  finally { ck.busy = false; }
}

function clockBack() { _render(); }

// ── הדוח החודשי (מנהל) ──
async function clockReport(off) {
  ck.off = typeof off === 'number' ? off : 0;
  var el = document.getElementById('ck-body');
  if (!el) return;
  el.innerHTML = '<div class="ck-wait">טוען…</div>';
  var rows, cfg;
  try { rows = await _load(ck.off, true); cfg = await hrCfgGet(CK_CFG).catch(function () { return null; }); }
  catch (e) { el.innerHTML = '<div class="ck-empty">אין חיבור — הדוח דורש רשת</div>'; return; }
  ck.rep = rows;
  var w = _monthWin(ck.off), days = _days(rows), per = {};
  days.forEach(function (d) { var p = per[d.user] || (per[d.user] = { days: 0, ms: 0, miss: 0 }); p.days++; p.ms += d.ms; if (d.missing) p.miss++; });
  var ids = Object.keys(per).sort(function (a, b) { return _name(a).localeCompare(_name(b), 'he'); });
  var c = cfg || {};
  el.innerHTML =
    '<div class="ck-nav"><button data-act="clock-rep-nav" data-d="-1" aria-label="החודש הקודם">' + icon('next') + '</button>' +
      '<b>' + esc(w.label) + '</b>' +
      '<button data-act="clock-rep-nav" data-d="1" aria-label="החודש הבא"' + (ck.off >= 0 ? ' disabled' : '') + '>' + icon('prev') + '</button></div>' +
    (ids.length ? '<div class="ck-rep">' + ids.map(function (id) {
      var p = per[id];
      return '<div class="ck-rrow"><span class="ck-rn">' + esc(_name(id) || id) + '</span><span>' + p.days + ' ימים</span><span>' + _dur(p.ms) + ' ש׳</span>' +
        (p.miss ? '<span class="ck-rmiss">' + p.miss + ' חסרים</span>' : '<span></span>') + '</div>';
    }).join('') + '</div>' : '<div class="ck-empty">אין החתמות בחודש הזה</div>') +
    '<div class="ck-two"><button class="btn out" data-act="clock-rep-pdf">' + icon('pdf') + ' PDF</button>' +
      '<button class="btn out" data-act="clock-rep-xlsx">' + icon('table') + ' אקסל</button></div>' +
    '<div class="ck-cfg"><label>רדיוס מהישיבה (מטר) <input id="ck-radius" type="number" min="50" max="1000" step="10" value="' + esc(c.radius || 150) + '"></label>' +
      '<button class="btn out" data-act="clock-cfg-save">שמירה</button></div>' +
    '<button class="ck-back" data-act="clock-back">' + icon('back') + '<span>חזרה</span></button>';
}

function clockRepNav(el) { clockReport(ck.off + Number(el.getAttribute('data-d') || 0)); }

async function clockCfgSave() {
  var v = Number((document.getElementById('ck-radius') || {}).value);
  if (!isFinite(v) || v < 50 || v > 1000) { toast('רדיוס בין 50 ל-1000 מטר', null, 'bad'); return; }
  var c = (await hrCfgGet(CK_CFG).catch(function () { return null; })) || {};
  c.radius = Math.round(v);
  hrCfgSet(CK_CFG, c);
  toast('הרדיוס נשמר — ' + c.radius + ' מטר', null, 'ok');
}

function _repLines() {
  return _days(ck.rep || []).sort(function (a, b) { return _name(a.user).localeCompare(_name(b.user), 'he') || (a.day < b.day ? -1 : 1); });
}

async function clockRepXlsx() {
  var w = _monthWin(ck.off), lines = _repLines();
  var detail = lines.map(function (d) {
    var p = d.pairs;
    return [_name(d.user), _dayKey(d.date), _heb(d.date), _dow(d.date),
      p.map(function (x) { return x.in ? _hm(x.in) : ''; }).filter(Boolean).join(' · ') || (d.missing ? { v: 'חסר', tone: 'bad' } : ''),
      p.map(function (x) { return x.out ? _hm(x.out) : ''; }).filter(Boolean).join(' · ') || (d.missing ? { v: 'חסר', tone: 'bad' } : ''),
      d.ms ? _dur(d.ms) : '', d.notes.concat(d.tries.map(function (t) { return 'נחסם: ' + (CK_WHY[t.why] || ''); })).join(' | ')];
  });
  var per = {};
  lines.forEach(function (d) { var p = per[d.user] || (per[d.user] = [_name(d.user), 0, 0, 0]); p[1]++; p[2] += d.ms; if (d.missing) p[3]++; });
  var sum = Object.keys(per).map(function (k) { var p = per[k]; return [p[0], p[1], _dur(p[2]), p[3] ? { v: p[3], tone: 'bad' } : 0]; });
  await exportXlsx({ name: 'נוכחות הצוות ' + w.label, sheets: [
    { name: 'לפי רב', cols: [{ label: 'שם', type: 'text' }, { label: 'ימים', type: 'number' }, { label: 'שעות', type: 'text' }, { label: 'ימים חסרים', type: 'number' }], rows: sum },
    { name: 'פירוט', cols: [{ label: 'שם', type: 'text' }, { label: 'תאריך', type: 'date' }, { label: 'תאריך עברי', type: 'text' }, { label: 'יום', type: 'text' },
      { label: 'כניסה', type: 'text' }, { label: 'יציאה', type: 'text' }, { label: 'שעות', type: 'text' }, { label: 'הערות', type: 'text', width: 50 }], rows: detail }
  ] });
}

async function clockRepPdf() {
  var w = _monthWin(ck.off), lines = _repLines(), groups = [], cur = null, tot = 0, miss = 0;
  lines.forEach(function (d) {
    if (!cur || cur.uid !== d.user) { cur = { uid: d.user, label: _name(d.user), rows: [] }; groups.push(cur); }
    tot += d.ms; if (d.missing) miss++;
    cur.rows.push([_greg(d.date), _heb(d.date),
      d.pairs.map(function (p) { return (p.in ? _hm(p.in) : '—') + '–' + (p.out ? _hm(p.out) : '—'); }).join(' · '),
      d.missing ? { text: 'חסר', tone: 'bad' } : (d.ms ? _dur(d.ms) : ''),
      d.notes.join(' | ')]);
  });
  await exportPdf({ title: 'נוכחות הצוות', sub: HR_ORG + ' · ' + w.label, date: _heb(new Date()), name: 'נוכחות הצוות ' + w.label,
    kpis: [{ n: groups.length, label: 'אנשי צוות', tone: 'info' }, { n: _dur(tot), label: 'שעות', tone: 'ok' }, { n: miss, label: 'ימים חסרים', tone: 'bad' }],
    sections: [{ title: 'לפי רב', cols: [{ label: 'תאריך' }, { label: 'תאריך עברי' }, { label: 'כניסה–יציאה' }, { label: 'שעות', num: true }, { label: 'הערות' }], groups: groups }] });
}

var CLOCK_ACTIONS = {
  'clock-open': function () { var m = document.getElementById('user-menu'); if (m) m.classList.add('hidden'); return clockOpen(); },
  'clock-punch': function (el) { return clockPunch(el); },
  'clock-list': function () { clockList(); },
  'clock-other': function () { clockOther(); },
  'clock-other-pick': function (el) { clockOtherPick(el); },
  'clock-other-send': function (el) { return clockOtherSend(el); },
  'clock-back': function () { clockBack(); },
  'clock-report': function () { return clockReport(0); },
  'clock-rep-nav': function (el) { return clockRepNav(el); },
  'clock-rep-pdf': function () { return clockRepPdf(); },
  'clock-rep-xlsx': function () { return clockRepXlsx(); },
  'clock-cfg-save': function () { return clockCfgSave(); }
};

export { CLOCK_ACTIONS, clockOpen };
