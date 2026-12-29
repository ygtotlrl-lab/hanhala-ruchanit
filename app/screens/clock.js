// app/screens/clock.js — שעון הנוכחות של הצוות: חלון מתפריט המשתמש («שעון נוכחות»), לכל מי שנכנס, בלי הרשאה.
// ההחתמה נכתבת רק בשרת (hr-clock), והמיקום נבדק שם; בלי רשת — ההחתמה שלי נשמרת במכשיר בשעה ובמיקום של הטלפון (התור, _q*),
// ונשלחת כשהרשת חוזרת, מסומנת «נרשמה בלי רשת» (offline). דיווח על רב אחר — בסיסמה שלו: ברשת — בשרת; ובלי רשת — מול הטביעה שבמכשיר,
// כמו הכניסה בלי רשת (רק למי שכבר נכנס במכשיר), ומסומן «אומת בטלפון» (local_auth).
// החתמה שנחסמה (מחוץ לטווח, בלי מיקום או במיקום לא מדויק) — שאלה אם לשלוח בכל זאת לאישור המנהל: כן — החתמה מרחוק (remote), שנספרת ומסומנת «מרחוק»; לא — נשארת ניסיון שנחסם.
// הערה או קובץ בלי החתמה (kind «note») — אותה שורה ואותו תור, בלי מיקום: מוצגים ביום שלהם, ואינם נספרים כהחתמה ולא משנים את הפעולה הבאה.
// הקריאה — מ-hr_clock (RLS: שלי ושדיווחתי, והמנהל — הכל), ועותק במכשיר — כך שההחתמות והדוח מוצגים גם בלי רשת.
// התצוגה במסך, האקסל החודשי והרדיוס — למנהל, בכרטיס «שעון נוכחות» שבהגדרות המערכת (clockAdminRender).
import { fileOpen } from '../files.js';
import { fnUrl, getDeviceId, netTimeout } from '../../core/util.js';
import { authVerify, isAdminOf, usersGet } from '../../core/auth.js';
import { ask, esc, openModal, toast } from '../../core/ui.js';
import { lsGet, lsKeys, lsRemove, lsSet, lsSpace } from '../../core/storage.js';
import { HEB_DOW, hebDate } from '../../core/hebrew.js';
import { exportXlsx } from '../../core/export.js';
import { hrCfgGet, hrCfgSet } from '../domain.js';
import { AUTH, S } from '../state.js';
import { icon } from '../icons.js';

var CK_CFG = 'clock_cfg';
var CK_GEO_MS = 20000;
var CK_FILE_MAX = 15 * 1024 * 1024, CK_FILES_MAX = 4;
var CK_LS = 'hr_clock_';
var CK_GREG = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
var CK_WHY = {
  noloc: 'המכשיר לא נתן מיקום',
  acc: 'המיקום לא מדויק מספיק',
  far: 'מחוץ לטווח הישיבה'
};
var CK_NO_NET = 'ההחתמה לא נרשמה — אין חיבור לשרת. נסו שוב כשתהיה רשת';
var CK_QUEUED = 'אין רשת — ההחתמה נשמרה במכשיר ותישלח כשהרשת תחזור';
var CK_QUEUED_NOTE = 'אין רשת — נשמר במכשיר ויישלח כשהרשת תחזור';
var CK_OTHER_NET = 'אין רשת, והסיסמה של הרב הזה אינה שמורה במכשיר — בלי רשת אפשר לדווח רק על מי שכבר נכנס במכשיר הזה';
var CK_FLUSH_MS = 60000;
// משמרת — יציאה עד 16 שעות אחרי הכניסה נסגרת מולה, גם אחרי חצות, והזוג מוצג ביום שבו המשמרת התחילה
var CK_SHIFT_MS = 16 * 3600 * 1000;
var CK_DUP_MS = 60 * 1000;
var CK_NO_SESSION = 'ההחתמה לא נרשמה — צריך לצאת ולהיכנס שוב לאפליקציה';
var ck = { open: false, noteOpen: false, note: '', rows: [], busy: false, files: [], other: null, off: 0, rep: [] };

function _me() { return AUTH.user ? String(AUTH.user.client_id) : ''; }
function _pad(n) { return (n < 10 ? '0' : '') + n; }
function _hm(d) { return _pad(d.getHours()) + ':' + _pad(d.getMinutes()); }
function _dayKey(d) { return d.getFullYear() + '-' + _pad(d.getMonth() + 1) + '-' + _pad(d.getDate()); }
function _monthWin(off) {
  var n = new Date(), a = new Date(n.getFullYear(), n.getMonth() + off, 1), b = new Date(n.getFullYear(), n.getMonth() + off + 1, 1);
  return { from: a, to: b, key: a.getFullYear() + '-' + _pad(a.getMonth() + 1), label: CK_GREG[a.getMonth()] + ' ' + a.getFullYear() };
}
function _greg(d) { return d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear(); }
function _heb(d) { var h = hebDate(d); return h && h.ok ? h.dayLabel + ' ב' + h.monthName + ' ' + h.yearLabelFull : ''; }
function _dow(d) { return 'יום ' + HEB_DOW[d.getDay()]; }
// משך במילים — «6 ש׳ 18 ד׳»
function _durTxt(ms) {
  var m = Math.round(ms / 60000), h = Math.floor(m / 60), r = m % 60;
  return h ? h + ' ש׳' + (r ? ' ' + r + ' ד׳' : '') : r + ' ד׳';
}
function _name(uid) {
  var u = usersGet().filter(function (x) { return x && String(x.client_id) === String(uid); })[0];
  return u ? u.full_name : '';
}

// ── העותק במכשיר ──
// המפתחות במרשם האחסון — מפתח שאינו במרשם נמחק בכל עלייה, והעותק והתור היו נעלמים
lsSpace({ keys: function () { return lsKeys().filter(function (k) { return k.indexOf(CK_LS) === 0; }); }, owns: function (k) { return String(k).indexOf(CK_LS) === 0; } });
function _cacheGet(k) { try { return JSON.parse(lsGet(CK_LS + k) || 'null'); } catch (e) { return null; } }
function _cacheSet(k, rows) { lsSet(CK_LS + k, JSON.stringify({ at: Date.now(), rows: rows })); }

// ── התור: החתמות שנרשמו בלי רשת ──
function _qKey() { return CK_LS + 'q_' + _me(); }
function _qGet() { try { var a = JSON.parse(lsGet(_qKey()) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function _qSet(a) { if (a.length) lsSet(_qKey(), JSON.stringify(a)); else lsRemove(_qKey()); }
// ההחתמות שבתור — כשורות, כדי שהיום, הכפתור הבא והרשימה יראו אותן
function _qRows() {
  var me = _me();
  return _qGet().map(function (q) {
    return { client_id: q.qid, user_key: q.id || me, by_key: me, local_auth: !!q.id, kind: q.kind, at: new Date(q.at).toISOString(), ok: true, note: q.note || null, files: [], offline: true, pending: true };
  });
}
function _withQ(rows) {
  var have = {};
  rows.forEach(function (r) { have[r.client_id] = true; });
  return rows.concat(_qRows().filter(function (r) { return !have[r.client_id]; }));
}
function _uuid() {
  try { return crypto.randomUUID(); } catch (e) { return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return (Math.random() * 16 | 0).toString(16); }); }
}
function _mKey(d) { return d.getFullYear() + '-' + _pad(d.getMonth() + 1); }
var _qBusy = false;
// שליחת התור — כשהרשת חוזרת, בפתיחת החלון ופעם בדקה; כל החתמה במזהה שלה, כך ששליחה כפולה אינה כפולה בשרת
async function clockFlush() {
  if (_qBusy || !_me() || !navigator.onLine) return;
  var q = _qGet();
  if (!q.length) return;
  _qBusy = true;
  var sent = 0, bad = 0;
  try {
    for (var i = 0; i < q.length; i++) {
      var it = q[i], res;
      try {
        res = await _call({ kind: it.kind, note: it.note || '', files: it.files || [], lat: it.lat, lng: it.lng, acc: it.acc, offline_at: it.at, qid: it.qid, id: it.id || undefined, local: it.id ? true : undefined });
      } catch (e) { break; }
      if (res.status === 200 && res.body && res.body.row) {
        var row = res.body.row, k = 'mine_' + _mKey(new Date(row.at)), c = _cacheGet(k), rows = (c ? c.rows : []).filter(function (r) { return r.client_id !== row.client_id; });
        rows.push(row);
        _cacheSet(k, rows);
        if (k === 'mine_' + _monthWin(0).key) ck.rows = rows;
        _qSet(_qGet().filter(function (x) { return x.qid !== it.qid; }));
        sent++;
      } else if (res.status === 400) {
        _qSet(_qGet().filter(function (x) { return x.qid !== it.qid; }));
        bad++;
      } else break;
    }
  } finally { _qBusy = false; }
  if (sent) toast(sent === 1 ? 'מה שנרשם בלי רשת נשלח' : sent + ' רישומים שנשמרו בלי רשת נשלחו', null, 'ok');
  if (bad) toast('רישום שנשמר בלי רשת לא נקלט בשרת', null, 'bad');
  if (sent || bad) _render();
}
try {
  window.addEventListener('online', function () { clockFlush(); });
  setInterval(function () { if (_qGet().length) clockFlush(); }, CK_FLUSH_MS);
} catch (e) { /* */ }

// החתמה שנספרת — שעברה, או החתמה מרחוק: נחסמה, ומי שהחתים בחר לשלוח בכל זאת
function _counts(r) { return r.kind !== 'note' && (r.ok || !!r.remote); }
// יום שיש בו החתמה או ניסיון — יום של הערה או קובץ בלבד אינו נספר כיום עבודה
function _punched(d) { return d.pairs.length > 0 || d.tries.length > 0; }
// סימון ליד השעה: ממתינה לשליחה · מרחוק · נרשמה בלי רשת
function _flag(r) { return r.pending ? 'pend' : !r.ok ? 'rem' : r.local_auth ? 'loc' : r.offline ? 'off' : ''; }
var CK_FLAG = { pend: 'ממתינה לשליחה', off: 'נרשמה בלי רשת', loc: 'בלי רשת · אומת בטלפון', rem: 'מרחוק' };
// התגית — בשורת הכותרת «כניסה» · «יציאה», ולכן קצרה: אינה דוחפת את השעה ואת הזוג שמתחתיה
var CK_CHIP = { pend: 'ממתינה', off: 'בלי רשת', loc: 'אומת בטלפון', rem: 'מרחוק' };
function _flagHTML(f) { return CK_CHIP[f] ? '<span class="ck-off">' + CK_CHIP[f] + '</span>' : ''; }
function _flagTxt(f) { return f === 'pend' || !CK_FLAG[f] ? '' : ' (' + CK_FLAG[f] + ')'; }
// ניסיון שנחסם — בשורה אחת: «יציאה 01:42 — נחסמה: מחוץ לטווח הישיבה (691 מ׳)»
function _tryTxt(t) {
  return (t.kind === 'in' ? 'כניסה' : 'יציאה') + ' ' + _hm(new Date(t.at)) + ' — נחסמה: ' + (CK_WHY[t.why] || '') + (t.dist != null ? ' (' + t.dist + ' מ׳)' : '');
}
// כניסה בלי יציאה שעוד בתוך המשמרת — אינה חסר
function _open(p) { return p.in && !p.out && Date.now() - p.in < CK_SHIFT_MS; }

// היום של כל משתמש: זוגות כניסה ⟵ יציאה מההחתמות שנספרות, וכניסה בלי יציאה — חסר;
// יציאה נסגרת מול הכניסה הפתוחה האחרונה בתוך המשמרת (CK_SHIFT_MS), גם כשהיא ביום שאחריו — והזוג ביום הכניסה
function _days(rows) {
  var by = {}, open = {};
  function day(u, d) {
    var k = u + '|' + _dayKey(d);
    return by[k] || (by[k] = { user: u, day: _dayKey(d), date: d, pairs: [], tries: [], notes: [], files: [] });
  }
  rows.slice().sort(function (a, b) { return a.at < b.at ? -1 : 1; }).forEach(function (r) {
    var d = new Date(r.at), u = r.user_key, x = day(u, d), o = open[u];
    if (r.note) x.notes.push(r.note);
    (r.files || []).forEach(function (f) { x.files.push(f); });
    if (r.kind === 'note') return;
    if (!_counts(r)) { x.tries.push(r); return; }
    // כניסה שנייה בתוך דקה מכניסה פתוחה — לחיצה כפולה מלפני שהשרת סינן אותה
    if (r.kind === 'in' && o && d - o.in < CK_DUP_MS) return;
    if (r.kind === 'in') { var p = { in: d, out: null, inF: _flag(r) }; x.pairs.push(p); open[u] = p; }
    else if (o && d - o.in < CK_SHIFT_MS) { o.out = d; o.outF = _flag(r); open[u] = null; }
    else x.pairs.push({ in: null, out: d, outF: _flag(r) });
  });
  return Object.keys(by).map(function (k) {
    var x = by[k];
    // יום שיש בו רק ניסיונות שנחסמו — חסר; ויום של יציאה בלבד, שנסגרה מול כניסה מאתמול, עם הערה — אינו חסר
    x.missing = (x.tries.length > 0 && !x.pairs.length) || x.pairs.some(function (p) { return !p.in || (!p.out && !_open(p)); });
    return x;
  }).filter(function (x) { return x.pairs.length || x.tries.length || x.notes.length || x.files.length; })
    .sort(function (a, b) { return a.day < b.day ? 1 : -1; });
}

// כל ימי החודש הם ימי עבודה — יום בלי רישום מוצג ריק (none), ומי צריך לעבוד בו — הכרעת המנהל; שישי ושבת מודגשים קלות
function _weekend(d) { return d.getDay() === 5 || d.getDay() === 6; }
function _filled(days, off, users) {
  var w = _monthWin(off), n = new Date(), now = new Date(n.getFullYear(), n.getMonth(), n.getDate(), 23, 59), end = w.to < now ? new Date(w.to.getTime() - 1) : now, by = {}, out = [];
  days.forEach(function (d) { by[d.user + '|' + d.day] = d; });
  users.forEach(function (u) {
    for (var d = new Date(w.from.getFullYear(), w.from.getMonth(), 1, 12); d <= end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)) {
      var k = _dayKey(d);
      out.push(by[u + '|' + k] || { user: u, day: k, date: new Date(d), pairs: [], tries: [], notes: [], files: [], missing: false, none: true });
    }
  });
  return out;
}
function _staff() {
  return usersGet().filter(function (u) { return u && u.active !== false; }).map(function (u) { return String(u.client_id); });
}

async function _load(off, all) {
  var w = _monthWin(off);
  var q = S.SB.from('hr_clock').select('*').eq('deleted', false).gte('at', w.from.toISOString()).lt('at', w.to.toISOString());
  if (!all) q = q.eq('user_key', _me());
  var r = await netTimeout(q.order('at', { ascending: true }));
  if (r.error) throw r.error;
  return r.data || [];
}

// ── השרת ──
function _where() {
  return new Promise(function (ok) {
    if (!navigator.geolocation) { ok(null); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
    }, function () { ok(null); }, { enableHighAccuracy: true, timeout: CK_GEO_MS, maximumAge: 0 });
  });
}

async function _call(body) {
  var s = await S.SB.auth.getSession();
  var jwt = s && s.data && s.data.session ? s.data.session.access_token : '';
  var k = self.APP.supabase.key, dev = '';
  try { dev = getDeviceId(); } catch (e) { dev = ''; }
  var r = await fetch(fnUrl('hr-clock'), { method: 'POST',
    headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ jwt: jwt, device: dev }, body)) });
  var j = await r.json().catch(function () { return {}; });
  return { status: r.status, body: j };
}

function _result(res, who, nf) {
  if (res.status === 429) return { ok: false, text: 'יותר מדי ניסיונות שגויים — נסו שוב בעוד רבע שעה' };
  if (res.status === 401 && res.body.why === 'session') return { ok: false, text: CK_NO_SESSION };
  if (res.status === 401) return { ok: false, text: 'הסיסמה שגויה' };
  if (res.status === 400 && res.body.why === 'file') return { ok: false, text: 'הקובץ אינו נתמך או גדול מדי (עד 15MB)' };
  if (res.status !== 200 || !res.body.row) return { ok: false, text: CK_NO_NET };
  var r = res.body.row, t = _hm(new Date(r.at));
  if (r.kind === 'note') return { ok: true, text: _noteWhat(r.note, (r.files || []).length) + (who ? ' — ' + who : '') };
  var what = r.kind === 'in' ? 'כניסה' : 'יציאה';
  if (_counts(r)) return { ok: true, text: 'נרשמה ' + what + (r.ok ? '' : ' מרחוק') + (who ? ' ל' + who : '') + ' ב-' + t };
  return { ok: false, row: true, text: 'ההחתמה נחסמה: ' + (CK_WHY[r.why] || '') +
    (r.why === 'far' && r.dist != null ? ' (' + r.dist + ' מ׳ מהישיבה, הטווח ' + res.body.radius + ' מ׳)' : '') +
    (r.why === 'acc' && r.acc != null ? ' (סטייה של ' + Math.round(r.acc) + ' מ׳)' : '') +
    ' — הניסיון נרשם' + (nf ? ', עם ההערה והקבצים' : '') };
}

function _noteWhat(note, n) {
  return note && n ? (n > 1 ? 'ההערה והקבצים נשלחו' : 'ההערה והקובץ נשלחו') : note ? 'ההערה נשלחה' : n > 1 ? 'הקבצים נשלחו' : 'הקובץ נשלח';
}

// הדיאלוג של החתמה מרחוק — למה נחסמה, ושאלה אם לשלוח בכל זאת
function _remoteTxt(res) {
  var r = res.body.row;
  var why = r.why === 'far' && r.dist != null ? 'המיקום שלך ' + r.dist + ' מ׳ מהישיבה, והטווח ' + res.body.radius + ' מ׳.'
    : r.why === 'acc' ? 'המיקום של המכשיר לא מדויק מספיק.' : 'המכשיר לא נתן מיקום.';
  return 'אתה מחתים מרחוק — ' + why + ' לשלוח בכל זאת את ה' + (r.kind === 'in' ? 'כניסה' : 'יציאה') + ' לאישור המנהל? היא תופיע בדוח כהחתמה מרחוק.';
}

// ── החלון ──
async function clockOpen() {
  ck.open = false; ck.files = []; ck.other = null; ck.noteOpen = false; ck.note = '';
  var c = _cacheGet('mine_' + _monthWin(0).key);
  ck.rows = c ? c.rows : [];
  openModal('שעון נוכחות', '<div id="ck-body" class="ck"></div>',
    '<button data-act="clock-list" class="md-btn-ghost-lg" id="ck-list-btn"></button>', 'clock');
  _render();
  try {
    ck.rows = await _load(0, false);
    _cacheSet('mine_' + _monthWin(0).key, ck.rows);
  } catch (e) { /* בלי רשת — מה שבמכשיר */ }
  _render();
  clockFlush();
}

// הפעולה הבאה — יציאה כשההחתמה האחרונה היא כניסה בתוך המשמרת, גם מאתמול
function _todayState(rows, uid) {
  var mine = rows.filter(function (r) { return _counts(r) && r.user_key === uid; }).sort(function (a, b) { return a.at < b.at ? -1 : 1; });
  var last = mine[mine.length - 1];
  return { kind: last && last.kind === 'in' && Date.now() - new Date(last.at) < CK_SHIFT_MS ? 'out' : 'in', last: last };
}
// הזוגות של היום — שנכנס או יצא בהם היום, והמשמרת הפתוחה
function _todayPairs(rows, uid) {
  var t = _dayKey(new Date()), out = [];
  _days(rows.filter(function (r) { return r.user_key === uid; })).forEach(function (d) {
    d.pairs.forEach(function (p) { if ((p.in && _dayKey(p.in) === t) || (p.out && _dayKey(p.out) === t) || _open(p)) out.push(p); });
  });
  return out.sort(function (a, b) { return (a.in || a.out) - (b.in || b.out); });
}

// ראש החלון והכפתור — אחד לדיווח הרגיל ולדיווח על רב אחר
// החלון — «השעון במרכז»: השעה בפס, עיגול אחד לפעולה הבאה, וכפתור קטן לשנייה (שכחו להחתים כניסה · חזרו אחרי הפסקה);
// שורת היום, ואריחי ההערה והקבצים. אחד לדיווח הרגיל ולדיווח על רב אחר.
function _punchHTML(name, rows, uid, act) {
  var now = new Date(), st = _todayState(rows, uid), other = st.kind === 'in' ? 'out' : 'in';
  var pairs = _todayPairs(rows, uid);
  var tl = pairs.length ? pairs.map(function (p) {
    var done = p.in && p.out;
    return '<div class="ck-tl"><span>כניסה <b>' + (p.in ? _hm(p.in) : '—') + '</b>' + _flagHTML(p.inF) + '</span><i class="ck-dot on"></i>' +
      '<span class="ck-ln' + (done ? ' on' : '') + '"></span><i class="ck-dot' + (p.out ? ' on' : '') + '"></i>' +
      '<span>יציאה <b>' + (p.out ? _hm(p.out) : '—') + '</b>' + (done ? ' · ' + _durTxt(p.out - p.in) : '') + _flagHTML(p.outF) + '</span></div>';
  }).join('') : '<div class="ck-tl"><span>היום</span><i class="ck-dot"></i><span class="ck-ln"></span><i class="ck-dot"></i><span>עוד אין החתמה</span></div>';
  var noteOpen = ck.noteOpen;
  return '<div class="ck-hero"><div class="ck-time" id="ck-time">' + _hm(now) + '</div>' +
      '<div class="ck-hd">' + esc(_dow(now) + ' · ' + _greg(now)) + '</div>' +
      '<div class="ck-hs">' + esc(_heb(now) + ' · ' + name) + '</div></div>' +
    '<button class="ck-circle" data-act="' + act + '" data-kind="' + st.kind + '">' + icon(st.kind === 'in' ? 'login' : 'logout') +
      '<span>' + (st.kind === 'in' ? 'כניסה' : 'יציאה') + '</span></button>' +
    '<button class="ck-pill" data-act="' + act + '" data-kind="' + other + '">' + icon(other === 'in' ? 'login' : 'logout') +
      '<span>' + (other === 'in' ? 'כניסה' : 'יציאה') + '</span></button>' +
    '<div id="ck-msg" class="ck-msg"></div>' +
    '<div class="ck-tls">' + tl + '</div>' +
    '<div class="ck-tiles">' +
      '<button type="button" class="ck-tile' + (noteOpen ? ' on' : '') + '" data-act="clock-note">' + icon('edit') + '<span>הערה</span></button>' +
      '<label class="ck-tile">' + icon('upload') + '<span>קובץ</span>' +
        '<input type="file" accept="image/*,application/pdf" class="hidden" data-chg="clock-file"></label>' +
      '<button type="button" class="ck-tile" data-act="clock-cam">' + window.Capture.icon + '<span>צילום</span></button>' +
      (act === 'clock-punch' ? '<button type="button" class="ck-tile" data-act="clock-other">' + icon('user') + '<span>רב אחר</span></button>' : '') +
    '</div>' +
    '<textarea id="ck-note" class="ck-note' + (noteOpen ? '' : ' hidden') + '" rows="3" data-inp="clock-note" maxlength="1000" aria-label="הערה" placeholder="הערה — תקלה, איחור, אישור…"></textarea>' +
    '<div id="ck-flist" class="ck-flist">' + _filesHTML() + '</div>' +
    '<button type="button" id="ck-send" class="ck-send hidden" data-act="' + act + '" data-kind="note">' + icon('send') + '<span>שליחה בלי החתמה</span></button>';
}
// השעה שבפס — מתעדכנת כל עוד החלון פתוח
var _ckTick = 0;
function _tickStart() {
  if (_ckTick) clearInterval(_ckTick);
  _ckTick = setInterval(function () {
    var t = document.getElementById('ck-time');
    if (!t) { clearInterval(_ckTick); _ckTick = 0; return; }
    t.textContent = _hm(new Date());
  }, 15000);
}
// הכפתור «שליחה בלי החתמה» — רק כשיש מה לשלוח: הערה שנכתבה או קובץ שצורף; והחתמה שנלחצה — שולחת אותם איתה
function clockSendSync() {
  var b = document.getElementById('ck-send'), n = document.getElementById('ck-note');
  if (b) b.classList.toggle('hidden', !(ck.files.length || (n && n.value.trim())));
}
// ציור מחדש אינו מוחק הערה שנכתבת
function _noteKeep(note) {
  var n = document.getElementById('ck-note');
  if (n && note) { n.value = note; n.classList.remove('hidden'); }
  clockSendSync();
}
function clockNote() {
  ck.noteOpen = !ck.noteOpen;
  var n = document.getElementById('ck-note'), b = document.querySelector('[data-act="clock-note"]');
  if (n) { n.classList.toggle('hidden', !ck.noteOpen); if (ck.noteOpen) n.focus(); }
  if (b) b.classList.toggle('on', ck.noteOpen);
}

function _filesHTML() {
  return ck.files.map(function (f, i) {
    return '<span class="ck-fchip">' + icon(f.ext === 'pdf' ? 'pdf' : 'image') + '<span>' + esc(f.name) + '</span>' +
      '<button type="button" data-act="clock-file-del" data-i="' + i + '" aria-label="הסרת הקובץ">' + icon('close') + '</button></span>';
  }).join('');
}

function _render() {
  var el = document.getElementById('ck-body');
  if (!el) return;
  var me = _me();
  var rows = _withQ(ck.rows);
  var w = _monthWin(0), days = _days(rows.filter(function (r) { return r.user_key === me; })), all = _filled(days, 0, [me]).reverse();
  var wd = days.filter(_punched).length;
  var btn = document.getElementById('ck-list-btn');
  if (btn) btn.textContent = ck.open ? 'חזרה' : 'ההחתמות החודש';
  if (ck.open) {
    el.innerHTML = '<div class="ck-month"><div class="ck-mhead"><span class="ck-mt">' + esc(w.label) + '</span>' +
      '<span class="ck-ms">' + (!wd ? 'אין החתמות' : wd === 1 ? 'יום אחד' : wd + ' ימים') + '</span></div>' + _daysHTML(all) + '</div>';
    return;
  }
  var nt = document.getElementById('ck-note'), note = nt ? nt.value : ck.note;
  ck.note = '';
  el.innerHTML = _punchHTML(AUTH.user ? AUTH.user.full_name : '', rows, me, 'clock-punch');
  _noteKeep(note);
  _tickStart();
}

// יום שנרשם בו משהו — כרטיס יום; וימים בלי רישום — שורה נמוכה אחת, כדי שהימים שיש בהם תוכן יבלטו
function _daysHTML(days) {
  if (!days.length) return '<div class="ck-empty">אין עדיין החתמות בחודש הזה</div>';
  function io(l, d, f, none, cls) { return '<span><span class="ck-il">' + l + _flagHTML(f) + '</span><b' + (d ? '' : ' class="' + cls + '"') + '>' + (d ? _hm(d) : none) + '</b></span>'; }
  function line(ic, body, bad) { return '<div class="ck-x' + (bad ? ' bad' : '') + '">' + icon(ic) + '<span>' + body + '</span></div>'; }
  function dm(d) { return d.date.getDate() + '.' + (d.date.getMonth() + 1); }
  return '<div class="ck-days">' + days.map(function (d, i) {
    var dow = HEB_DOW[d.date.getDay()], heb = hebDate(d.date), ht = heb && heb.ok ? heb.dayLabel + ' ב' + heb.monthName : '';
    // ימים רצופים בלי רישום — שורה אחת לכולם: «10.12–20.12 · 11 ימים»
    if (d.none) {
      if (i && days[i - 1].none) return '';
      var j = i;
      while (days[j + 1] && days[j + 1].none) j++;
      return '<div class="ck-day ck-none"><span class="ck-nd">' + (j > i ? dm(days[j]) + '–' : '') + dm(d) + '</span><span class="ck-nt">' + (j > i ? (j - i + 1) + ' ימים' : esc(dow)) + '</span><span class="ck-dt">אין החתמה</span></div>';
    }
    var x = d.tries.map(function (t) { return line('warn', esc(_tryTxt(t)), true); })
      .concat(d.notes.map(function (n) { return line('edit', esc(n)); }));
    if (d.files.length) x.push('<div class="ck-x">' + icon('pdf') + '<div class="ck-dfiles">' + d.files.map(function (f, i) {
      return '<button type="button" data-act="clock-file-open" data-path="' + esc(f) + '">' + (/\.pdf$/.test(f) ? 'מסמך' : 'תמונה') + (d.files.length > 1 ? ' ' + (i + 1) : '') + '</button>';
    }).join('') + '</div></div>');
    return '<div class="ck-day' + (d.missing ? ' ck-miss' : '') + '"><div class="ck-dc"><div class="mh-cal"><small>' + esc(dow) + '</small><b>' + d.date.getDate() + '</b></div><span class="ck-dt">' + esc(ht) + '</span></div>' +
      '<div class="ck-db">' + (_punched(d) ? '' : '<span class="ck-dt">אין החתמה</span>') +
        d.pairs.map(function (p) {
          return '<div class="ck-io">' + io('כניסה', p.in, p.inF, 'חסרה', 'no') + io('יציאה', p.out, p.outF, _open(p) ? 'עוד לא' : 'חסרה', _open(p) ? 'yet' : 'no') + '</div>';
        }).join('') + (x.length ? '<div class="ck-xl">' + x.join('') + '</div>' : '') + '</div></div>';
  }).join('') + '</div>';
}

// «ההחתמות החודש» — בחלון עצמו, במקום השעון; «חזרה» — לשעון, והערה או קובץ שלא נשלחו נשארים
function clockList() {
  var n = document.getElementById('ck-note');
  if (n) ck.note = n.value;
  ck.open = !ck.open;
  _render();
}

// ── הקבצים ──
function _b64(blob) {
  return new Promise(function (ok, bad) {
    var fr = new FileReader();
    fr.onload = function () { ok(String(fr.result).split(',')[1] || ''); };
    fr.onerror = bad;
    fr.readAsDataURL(blob);
  });
}
function _ext(f) {
  var t = String(f.type || '').toLowerCase();
  if (t === 'application/pdf') return 'pdf';
  if (t === 'image/png') return 'png';
  if (t === 'image/webp') return 'webp';
  if (t === 'image/heic') return 'heic';
  if (t.indexOf('image/') === 0) return 'jpg';
  var m = String(f.name || '').toLowerCase().match(/\.([a-z0-9]{1,5})$/);
  return m ? (m[1] === 'jpeg' ? 'jpg' : m[1]) : '';
}
async function _addFile(file, name) {
  if (!file) return;
  if (ck.files.length >= CK_FILES_MAX) { toast('עד ' + CK_FILES_MAX + ' קבצים בשליחה', null, 'warn'); return; }
  if (String(file.type || '').indexOf('image/') === 0) file = await window.Capture.compress(file, {});
  var ext = _ext(file);
  if (['pdf', 'jpg', 'png', 'webp', 'heic'].indexOf(ext) < 0) { toast('אפשר לצרף תמונה או PDF', null, 'warn'); return; }
  if (file.size > CK_FILE_MAX) { toast('הקובץ גדול מדי (עד 15MB)', null, 'warn'); return; }
  ck.files.push({ name: name || file.name || ('קובץ.' + ext), ext: ext, b64: await _b64(file) });
  var l = document.getElementById('ck-flist');
  if (l) l.innerHTML = _filesHTML();
  clockSendSync();
}
function clockFilePicked(input) {
  var f = input && input.files && input.files[0];
  if (input) input.value = '';
  return _addFile(f);
}
function clockCam() {
  return window.Capture.camera({ title: 'צילום אישור', name: 'אישור' }).then(function (f) { if (f) return _addFile(f, 'צילום.pdf'); });
}
function clockFileDel(el) {
  ck.files.splice(Number(el.getAttribute('data-i')), 1);
  var l = document.getElementById('ck-flist');
  if (l) l.innerHTML = _filesHTML();
  clockSendSync();
}
// פתיחת קובץ מצורף — מהעותק שבמכשיר (app/files.js), ובלעדיו — קישור חתום לשעה מהשרת, שבודק שהוא שלי, שדיווחתי אותו, או שאני מנהל (כמו gateOpen)
function clockFileOpen(el) {
  var path = el.getAttribute('data-path');
  return fileOpen(path, async function () { var r = await _call({ a: 'file', path: path }); return r.status === 200 ? r.body : null; }, '');
}

// ── ההחתמה ──
async function _punch(el, extra, who, after) {
  if (ck.busy) return;
  ck.busy = true;
  var kind = el.getAttribute('data-kind'), msg = document.getElementById('ck-msg'), note = (document.getElementById('ck-note') || {}).value || '';
  var plain = kind === 'note';
  if (msg) { msg.className = 'ck-msg'; msg.textContent = plain ? 'שולח…' : 'בודק מיקום…'; }
  el.disabled = true;
  var other = extra && extra.id ? extra.id : '', pos = null;
  try {
    if (!plain) pos = await _where();
    if (!navigator.onLine || (ck.other && ck.other.local && other)) throw new Error('offline');
    if (msg) msg.textContent = ck.files.length && !plain ? 'שולח את ההחתמה והקבצים…' : 'שולח…';
    var res = await _call(Object.assign({ kind: kind, note: note, files: ck.files.map(function (f) { return { ext: f.ext, b64: f.b64 }; }) }, extra, pos || {}));
    // נחסמה — שאלה אם לשלוח בכל זאת, כהחתמה מרחוק; ובלי — נשארת ניסיון שנחסם
    if (res.status === 200 && res.body.row && !res.body.row.ok && !plain && (await ask('החתמה מרחוק', _remoteTxt(res), 'שליחה בכל זאת', 'clock', 'ביטול', true))) {
      var rr = await _call({ a: 'remote', cid: res.body.row.client_id });
      if (rr.status === 200 && rr.body.row) res.body.row = rr.body.row;
    }
    var out = _result(res, who, ck.files.length);
    if (res.body && res.body.row) { ck.files = []; ck.noteOpen = false; var nt = document.getElementById('ck-note'); if (nt) nt.value = ''; after(res.body.row); }
    else el.disabled = false;
    var m = document.getElementById('ck-msg');
    if (m) { m.className = 'ck-msg ' + (out.ok ? 'ck-ok' : 'ck-bad'); m.textContent = out.text; }
    if (out.ok) toast(out.text, null, 'ok');
  } catch (e) {
    var m2 = document.getElementById('ck-msg');
    // רב אחר בלי רשת — רק אחרי שהסיסמה שלו אומתה במכשיר (clockOtherGo)
    if (!other || (ck.other && ck.other.local)) {
      // בלי רשת — נשמרת במכשיר, בשעה ובמיקום של הטלפון, ונשלחת כשהרשת חוזרת
      var q = _qGet(), item = Object.assign({ qid: _uuid(), kind: kind, note: note, at: Date.now(), files: ck.files.map(function (f) { return { ext: f.ext, b64: f.b64 }; }) }, pos || {});
      if (other) item.id = other;
      q.push(item);
      _qSet(q);
      ck.files = []; ck.noteOpen = false;
      var nt2 = document.getElementById('ck-note'); if (nt2) nt2.value = '';
      if (other) _otherRedraw(); else _render();
      var okTxt = plain ? CK_QUEUED_NOTE : CK_QUEUED;
      var m3 = document.getElementById('ck-msg');
      if (m3) { m3.className = 'ck-msg ck-ok'; m3.textContent = okTxt; }
      toast(okTxt, null, 'ok');
    } else {
      if (m2) { m2.className = 'ck-msg ck-bad'; m2.textContent = CK_OTHER_NET; }
      el.disabled = false;
    }
  } finally { ck.busy = false; }
}

function clockPunch(el) {
  return _punch(el, {}, '', function (row) {
    ck.rows.push(row);
    _cacheSet('mine_' + _monthWin(0).key, ck.rows);
    _render();
  });
}

// ── דיווח על רב אחר: השם ⟵ דיאלוג הסיסמה ⟵ חלון הדיווח, כמו הרגיל ובלי הסיכום החודשי ──
function clockOther() {
  var me = _me();
  ck.other = null; ck.files = [];
  var list = usersGet().filter(function (u) { return u && u.active !== false && String(u.client_id) !== me; })
    .sort(function (a, b) { return String(a.full_name || '').localeCompare(String(b.full_name || ''), 'he'); });
  openModal('דיווח נוכחות על רב אחר', '<div class="ck"><div class="ck-people">' +
    list.map(function (u) {
      return '<button class="user-switch" data-act="clock-other-pick" data-uid="' + esc(u.client_id) + '" data-uname="' + esc(u.full_name) + '">' +
        '<span class="user-switch-ico">' + icon('user') + '</span><span>' + esc(u.full_name) + '</span></button>';
    }).join('') + '</div></div>',
    '<button data-act="clock-back" class="md-btn-ghost-lg">חזרה</button>', 'clock');
}

function clockOtherPick(el) {
  var uid = el.getAttribute('data-uid'), name = el.getAttribute('data-uname') || '';
  openModal('הסיסמה של ' + name,
    '<div class="ck"><input type="password" id="ck-pass" class="switch-pass" maxlength="20" inputmode="numeric" autocomplete="off" aria-label="הסיסמה של ' + esc(name) + '">' +
    '<div id="ck-msg" class="ck-msg"></div></div>',
    '<button data-act="clock-other-go" data-uid="' + esc(uid) + '" data-uname="' + esc(name) + '" class="md-btn-primary-lg">המשך</button>' +
    '<button data-act="clock-other" class="md-btn-ghost-lg">רב אחר</button>', 'clock');
  var p = document.getElementById('ck-pass');
  if (p) {
    p.focus();
    p.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var b = document.querySelector('[data-act="clock-other-go"]'); if (b) b.click(); } });
  }
}

async function clockOtherGo(el) {
  if (ck.busy) return;
  var pass = ((document.getElementById('ck-pass') || {}).value || '').trim(), msg = document.getElementById('ck-msg');
  if (!pass) { var p0 = document.getElementById('ck-pass'); if (p0) p0.focus(); return; }
  var uid = el.getAttribute('data-uid'), name = el.getAttribute('data-uname') || '';
  ck.busy = true; el.disabled = true;
  if (msg) { msg.className = 'ck-msg'; msg.textContent = 'בודק…'; }
  try {
    if (!navigator.onLine) { await _otherLocal(uid, name, pass, el); return; }
    // הסיסמה מתאימה לטביעה שבמכשיר — החלון נפתח מיד מהעותק, וההחתמות מתרעננות מהשרת ברקע
    var u = usersGet().filter(function (x) { return x && String(x.client_id) === String(uid); })[0];
    if (u && (await authVerify(u, pass)) === 'ok') {
      ck.other = { uid: uid, name: name, pass: pass, rows: _cacheGet('other_' + uid) ? _cacheGet('other_' + uid).rows : [] };
      _renderOther();
      _otherPeek(ck.other);
      return;
    }
    var res;
    try { res = await _call({ a: 'peek', id: uid, password: pass }); }
    catch (e0) { await _otherLocal(uid, name, pass, el); return; }
    if (res.status !== 200 || !res.body.ok) {
      var out = _result(res, name);
      if (msg) { msg.className = 'ck-msg ck-bad'; msg.textContent = res.status >= 500 || !res.status ? 'אין חיבור לשרת — נסו שוב כשתהיה רשת' : out.text; }
      el.disabled = false;
      return;
    }
    ck.other = { uid: uid, name: name, pass: pass, rows: _peekRows(uid, res) };
    _renderOther();
  } catch (e) {
    if (msg) { msg.className = 'ck-msg ck-bad'; msg.textContent = 'אין חיבור לשרת — נסו שוב כשתהיה רשת'; }
    el.disabled = false;
  } finally { ck.busy = false; }
}

function _peekRows(uid, res) {
  var rows = (res.body.rows || []).map(function (r) { return Object.assign({ user_key: uid }, r); });
  _cacheSet('other_' + uid, rows);
  return rows;
}
// הרענון שברקע — ההחתמות מהשרת; וסיסמה שהשרת דחה (הוחלפה בינתיים) — חזרה לבחירת הרב
async function _otherPeek(o) {
  var res;
  try { res = await _call({ a: 'peek', id: o.uid, password: o.pass }); } catch (e) { return; }
  if (ck.other !== o) return;
  if (res.status === 200 && res.body.ok) { o.rows = _peekRows(o.uid, res); _otherRedraw(); return; }
  if (res.status === 401 || res.status === 429) { toast(_result(res, o.name).text, null, 'bad'); clockOther(); }
}

// בלי רשת — הסיסמה מול הטביעה שבמכשיר, כמו הכניסה בלי רשת; רק מי שכבר נכנס במכשיר הזה
async function _otherLocal(uid, name, pass, el) {
  var msg = document.getElementById('ck-msg');
  var u = usersGet().filter(function (x) { return x && String(x.client_id) === String(uid); })[0];
  var v = u ? await authVerify(u, pass) : 'no-fp';
  if (v !== 'ok') {
    if (msg) { msg.className = 'ck-msg ck-bad'; msg.textContent = v === 'bad' ? 'הסיסמה שגויה' : CK_OTHER_NET; }
    el.disabled = false;
    return;
  }
  ck.other = { uid: uid, name: name, pass: null, local: true, rows: [] };
  _renderOther();
}
function _otherRows(o) { return _withQ(o.rows).filter(function (r) { return r.user_key === o.uid; }); }
function _otherRedraw() {
  var o = ck.other, b = document.getElementById('ck-body');
  if (!o || !b) return;
  var note = (document.getElementById('ck-note') || {}).value || '';
  b.innerHTML = _punchHTML(o.name, _otherRows(o), o.uid, 'clock-other-send');
  _noteKeep(note);
}
function _renderOther() {
  var o = ck.other;
  if (!o) return;
  openModal('נוכחות — ' + o.name, '<div id="ck-body" class="ck">' + _punchHTML(o.name, _otherRows(o), o.uid, 'clock-other-send') + '</div>',
    '<button data-act="clock-back" class="md-btn-ghost-lg">סיום</button>', 'clock');
  _tickStart();
}

function clockOtherSend(el) {
  var o = ck.other;
  if (!o) return;
  return _punch(el, { id: o.uid, password: o.pass }, o.name, function (row) {
    o.rows.push(row);
    _otherRedraw();
  });
}

// חזרה לחלון שלי — והסיסמה של הרב האחר יורדת מהזיכרון
function clockBack() { ck.other = null; ck.files = []; return clockOpen(); }

// ── כרטיס «שעון נוכחות» בהגדרות המערכת (מנהל): החודש, האקסל והרדיוס ──
async function clockAdminRender(off) {
  var card = document.getElementById('ss-clock'), el = document.getElementById('ck-admin');
  if (!card || !el) return;
  if (!isAdminOf(AUTH.user)) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');
  ck.off = typeof off === 'number' ? off : 0;
  var w = _monthWin(ck.off), c = _cacheGet('rep_' + w.key);
  ck.rep = c ? c.rows : [];
  _repDraw(null);
  try {
    ck.rep = await _load(ck.off, true);
    _cacheSet('rep_' + w.key, ck.rep);
    _repDraw(null);
  } catch (e) { /* בלי רשת — מה שבמכשיר */ }
}

function _repDraw() {
  var el = document.getElementById('ck-admin');
  if (!el) return;
  var w = _monthWin(ck.off), radius = (_cacheGet('cfg') || {}).rows;
  el.innerHTML =
    // רכיב אחד בשורה — החודש בחצים של ההשגחה (sup-nav), כפתור Excel של הארכיון, ומשמאלו הרדיוס שנשמר מיד (data-autosave)
    '<div class="ck-bar" data-autosave="clock-cfg-save">' +
      '<div class="ck-mon"><button data-act="clock-rep-nav" data-d="-1" class="sup-nav" aria-label="החודש הקודם">' + icon('prev') + '</button>' +
        '<span class="ck-ml">' + esc(w.label) + '</span>' +
        '<button data-act="clock-rep-nav" data-d="1" class="sup-nav' + (ck.off >= 0 ? ' sup-nav-off" disabled' : '"') + ' aria-label="החודש הבא">' + icon('next') + '</button></div>' +
      '<span class="ck-out"><button class="export-xls-btn ck-view" data-act="clock-rep-view"' + (ck.rep.length ? '' : ' disabled') + '>' + icon('details') + 'תצוגה</button>' +
      '<button class="export-xls-btn" data-act="clock-rep-xlsx"' + (ck.rep.length ? '' : ' disabled') + '>' + icon('table') + 'Excel</button></span>' +
      '<label class="ck-rad">רדיוס <input id="ck-radius" type="number" min="50" max="1000" step="10" value="' + esc(radius || '') + '"> מ׳</label></div>';
  if (!radius) hrCfgGet(CK_CFG).then(function (c) {
    var r = c && c.radius ? c.radius : 150, i = document.getElementById('ck-radius');
    lsSet(CK_LS + 'cfg', JSON.stringify({ rows: r }));
    if (i && !i.value) i.value = r;
  }).catch(function () { var i = document.getElementById('ck-radius'); if (i && !i.value) i.value = 150; });
}

function clockRepNav(el) { return clockAdminRender(ck.off + Number(el.getAttribute('data-d') || 0)); }

async function clockCfgSave() {
  var v = Number((document.getElementById('ck-radius') || {}).value);
  if (!isFinite(v) || v < 50 || v > 1000) { toast('רדיוס בין 50 ל-1000 מטר', null, 'bad'); return; }
  var c = (await hrCfgGet(CK_CFG).catch(function () { return null; })) || {};
  c.radius = Math.round(v);
  hrCfgSet(CK_CFG, c);
  lsSet(CK_LS + 'cfg', JSON.stringify({ rows: c.radius }));
  toast('הרדיוס נשמר — ' + c.radius + ' מטר', null, 'ok');
}

function _repLines() {
  var days = _days(ck.rep || []), ids = _staff();
  days.forEach(function (d) { if (ids.indexOf(d.user) < 0) ids.push(d.user); });
  return _filled(days, ck.off, ids).sort(function (a, b) { return _name(a.user).localeCompare(_name(b.user), 'he') || (a.day < b.day ? -1 : 1); });
}

// תצוגה במסך — אותו חודש ואותם נתונים כמו באקסל: בראש טבלת הסיכום (לפי רב — ימים וחסרים),
// ומתחתיה כרטיס לכל רב שהחתים, ובו רק הימים שיש בהם החתמה, ניסיון, הערה או קובץ, כמו ב«ההחתמות החודש»
function clockRepView() {
  var w = _monthWin(ck.off), by = {}, order = [];
  _repLines().forEach(function (d) { if (!by[d.user]) { by[d.user] = []; order.push(d.user); } by[d.user].push(d); });
  var sum = order.map(function (u) {
    var ds = by[u], x = { u: u, n: 0, miss: 0, act: [] };
    ds.forEach(function (d) { if (_punched(d)) x.n++; if (!d.none) x.act.push(d); if (d.missing) x.miss++; });
    return x;
  });
  var html = '<div class="ck-sum"><table><thead><tr><th>שם</th><th>ימים</th><th>חסרים</th></tr></thead><tbody>' +
    sum.map(function (x) {
      return '<tr' + (x.n ? '' : ' class="ck-zero"') + '><td>' + esc(_name(x.u) || '') + '</td><td>' + x.n + '</td>' +
        '<td' + (x.miss ? ' class="ck-mmiss"' : '') + '>' + x.miss + '</td></tr>';
    }).join('') + '</tbody></table></div>' +
    sum.filter(function (x) { return x.act.length; }).map(function (x) {
      return '<div class="ck-month ck-rep"><div class="ck-mhead"><span class="ck-mt">' + esc(_name(x.u) || '') + '</span>' +
        '<span class="ck-ms">' + (!x.n ? 'אין החתמות' : x.n === 1 ? 'יום אחד' : x.n + ' ימים') + '</span></div>' +
        _daysHTML(x.act.slice().reverse()) + '</div>';
    }).join('');
  openModal('שעון נוכחות — ' + w.label, '<div class="ck ck-reps">' + html + '</div>',
    '<button data-act="modal-close" class="md-btn-ghost-lg">סגירה</button>', 'clock');
}

async function clockRepXlsx() {
  var w = _monthWin(ck.off), lines = _repLines();
  var detail = lines.map(function (d) {
    var p = d.pairs;
    return [_name(d.user), _dayKey(d.date), _heb(d.date), _weekend(d.date) ? { v: _dow(d.date), tone: 'info' } : _dow(d.date),
      p.map(function (x) { return x.in ? _hm(x.in) + _flagTxt(x.inF) : ''; }).filter(Boolean).join(' · ') || (d.missing ? { v: 'חסר', tone: 'bad' } : ''),
      p.map(function (x) { return x.out ? _hm(x.out) + _flagTxt(x.outF) : ''; }).filter(Boolean).join(' · ') || (d.missing ? { v: 'חסר', tone: 'bad' } : ''),
      d.tries.map(_tryTxt).concat(d.notes).join(' | '),
      d.files.length || ''];
  });
  var per = {};
  lines.forEach(function (d) { var p = per[d.user] || (per[d.user] = [_name(d.user), 0, 0]); if (_punched(d)) p[1]++; if (d.missing) p[2]++; });
  var sum = Object.keys(per).map(function (k) { var p = per[k]; return [p[0], p[1], p[2] ? { v: p[2], tone: 'bad' } : 0]; });
  await exportXlsx({ name: 'שעון נוכחות ' + w.label, sheets: [
    { name: 'לפי רב', cols: [{ label: 'שם', type: 'text' }, { label: 'ימים עם החתמה', type: 'number' }, { label: 'ימים חסרים', type: 'number' }], rows: sum },
    { name: 'פירוט', cols: [{ label: 'שם', type: 'text' }, { label: 'תאריך', type: 'date' }, { label: 'תאריך עברי', type: 'text' }, { label: 'יום', type: 'text' },
      { label: 'כניסה', type: 'text' }, { label: 'יציאה', type: 'text' }, { label: 'הערות', type: 'text', width: 50 },
      { label: 'קבצים', type: 'number' }], rows: detail }
  ] });
}

var CLOCK_ACTIONS = {
  'clock-open': function () { var m = document.getElementById('user-menu'); if (m) m.classList.add('hidden'); clockOpen(); },
  'clock-punch': function (el) { return clockPunch(el); },
  'clock-list': function () { clockList(); },
  'clock-note': function () { clockNote(); },
  'clock-cam': function () { return clockCam(); },
  'clock-file-del': function (el) { clockFileDel(el); },
  'clock-file-open': function (el) { return clockFileOpen(el); },
  'clock-other': function () { clockOther(); },
  'clock-other-pick': function (el) { clockOtherPick(el); },
  'clock-other-go': function (el) { return clockOtherGo(el); },
  'clock-other-send': function (el) { return clockOtherSend(el); },
  'clock-back': function () { return clockBack(); },
  'clock-rep-nav': function (el) { return clockRepNav(el); },
  'clock-rep-view': function () { clockRepView(); },
  'clock-rep-xlsx': function () { return clockRepXlsx(); },
  'clock-cfg-save': function () { return clockCfgSave(); }
};

export { CLOCK_ACTIONS, clockAdminRender, clockFilePicked, clockOpen, clockSendSync };
