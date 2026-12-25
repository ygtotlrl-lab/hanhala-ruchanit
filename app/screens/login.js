// app/screens/login.js — הכניסה, תפריט המשתמש והחלפת משתמש
import { MSG_FILL_LOGIN, MSG_LOCKED, MSG_LOGIN_ERR, MSG_NO_CRYPTO, MSG_OFF_NO_CRYPTO, MSG_OFF_NO_FP,
         MSG_OFF_UNKNOWN, MSG_SERVER_ERR, dayToday, errMsg, isNetErr,
         netTimeout } from '../../core/util.js';
import { ctxSwitch } from '../../core/sync.js';
import { lsGet, lsSet } from '../../core/storage.js';
import { mirrorLoadOne } from '../../core/mirror.js';
import { AUTH_USER_COLS, authLog, authUsersTable, authVerify, isAdminOf, lkReset, lkStop, usersGet,
         usersSaveOne } from '../../core/auth.js';
import { closeModal, esc, openModal, shellBare, toast } from '../../core/ui.js';
import { HEB_DOW, hebrewDate } from '../../core/hebrew.js';
import { HR_LOGIN_NET_MS, HR_PERMS_KEY, MSG_BAD_LOGIN, MSG_NO_FP_ONLINE, MSG_OFFLINE_LOGIN_LATER,
         MSG_OFF_FIRST_LOGIN, MSG_SERVER_DOWN_LOCAL, MSG_SWITCHED_AS,
         MSG_SWITCH_NEED_PASS, MSG_SWITCH_TITLE,
         MSG_SWITCH_WRONG_PASS } from '../constants.js';
import { AUTH, S, shell } from '../state.js';
import { hrApplyPerms, hrCfgGet, hrSetPending,
         hrScopeMirror, uiShown } from '../domain.js';
import { icon } from '../icons.js';
import { dbAuth, deviceKey, gateForget, gateLogin, gateRenew } from '../gate.js';
import { pushPrompt, pushRefresh, pushSignOut } from '../../core/push.js';
import { stIcon } from '../../core/icons.js';

// ── המסכים ──
// mountView() מציירת אותם לפני כל קוד שמחפש אלמנט בתוכם — אין להזיז את הקריאה אליה מטה.
function screenLoginHTML() {
  return `
<div id="auth-screen" class="auth-screen">
  <div class="auth-band">
    <div class="auth-logo"><svg role="img" aria-label="לוגו"><use href="#app-mark"/></svg></div>
    <div class="auth-title">הנהלה רוחנית</div>
    <div class="auth-sub">מערכת ניהול הישיבה</div>
  </div>
  <div class="auth-box" data-ks>
    <div class="auth-field"><label for="auth-user">שם משתמש</label><input aria-label="שם משתמש" type="text" id="auth-user" placeholder="שם משתמש" autocomplete="username"></div>
    <div class="auth-field"><label for="auth-pass">סיסמה</label><input type="password" id="auth-pass" class="auth-pass" placeholder="••••••••" maxlength="20" inputmode="numeric" autocomplete="current-password"></div>
    <button class="auth-btn" id="auth-btn" data-act="login" data-busy="&lt;span class=&quot;btn-spin&quot; role=&quot;status&quot; aria-label=&quot;בודק&quot;&gt;&lt;/span&gt;" data-ksave data-noguard>כניסה למערכת</button>
    <div class="auth-err" id="auth-err"></div>

  </div>
</div>
`;
}

// supabase-js אינו מטיל timeout — ברשת חצי מחוברת ה-fetch לא מצליח ולא נכשל.
// העטיפה הופכת כל זריקה ב-async להודעה גלויה; הכפתור מנוטרל ב-actRun ולא כאן.
async function doLogin() {
  try {
    await _doLoginInner();
  } catch (e) {
    console.error('[login] unexpected:', e);
    try {
      var el = document.getElementById('auth-err');
      // כשל מערכת בטוסט ולא ב-auth-err, ששמור למה שהמשתמש מתקן בהקלדה.
      if (el) el.textContent = '';
      toast(MSG_LOGIN_ERR + (e ? errMsg(e) : MSG_SERVER_ERR), null, 'bad');
    } catch (e2) {}
  }
}

async function _doLoginInner() {
  // טעינת המראה כאן ולא בעלייה — העלייה רצה אחרי הכניסה, והכניסה האופליין היא הקוראת הראשונה.
  mirrorLoadOne(authUsersTable());
  var username = document.getElementById('auth-user').value.trim();
  var pass = document.getElementById('auth-pass').value.trim();
  var errEl   = document.getElementById('auth-err');
  // הבדיקה מוצגת בכפתור עצמו (data-busy) — ספינר אחד.
  function showErr(msg, kind){ errEl.innerHTML=stIcon(kind || 'warn')+esc(msg); }
  function dbg(msg){ console.log('[login] '+msg); }
  errEl.textContent='';
  if (!username || !pass) { showErr(MSG_FILL_LOGIN); return; }
  // מסלול מהיר — מכשיר מאושר (יש בו מפתח) ומשתמש שהטביעה העדכנית שלו במכשיר: האימות במכשיר והכניסה מיד,
  // והשרת (hr-auth) — ברקע: אישור — הסשן והשורה מתעדכנים; דחייה סמכותית (סיסמה שהוחלפה, משתמש שהושבת, מכשיר שבוטל) — יציאה.
  // סיסמה שגויה במכשיר — לא כאן: היא עוברת לשרת, ונספרת בנעילה.
  var c0 = null;
  try { var cache0 = usersGet(); c0 = Array.isArray(cache0) ? cache0.find(function (u) { return u && u.username === username; }) : null; } catch (e0) { c0 = null; }
  if (deviceKey() && navigator.onLine !== false && c0 && c0.active !== false && c0.pass_fp && (await authVerify(c0, pass)) === 'ok') {
    dbg('[1/4] אימות במכשיר — נכנס, והשרת ברקע');
    var bgA = dbAuth({ username: username }, pass);
    ctxSwitch();
    AUTH.user = c0;
    AUTH.offlineLogin = true;
    gateLogin(username, pass);
    bgA.then(function (a0) {
      if (a0 && a0.kind === 'ok') {
        AUTH.user = a0.user; AUTH.offlineLogin = false;
        usersSaveOne(a0.user);
        authLog(true, 'online', username);
        loadPerms(permsFetch()).catch(function () { /* העותק המקומי נשאר */ });
        return;
      }
      if (a0 && (a0.kind === 'bad' || a0.kind === 'locked')) {
        if (!a0.logged) authLog(false, 'fast_rejected', username);
        gateForget();
        location.reload();
        return;
      }
      authLog(true, 'offline', username);
    }, function () { authLog(true, 'offline', username); });
    await afterLogin(Promise.resolve(null));
    return;
  }
  dbg('[1/4] שולח בקשה לשרת...');
  // הכניסה בשרת (hr-auth): הוא בודק את הסיסמה מול הטביעה ומחזיר את שורת המשתמש וסשן במסד; ההרשאות — אחרי הסשן,
  // כי המסד פתוח רק למשתמש מחובר. בלי רשת, פסק זמן או תקלה בשרת — העותק שבמכשיר.
  var permsP = null, a = null, netFail = false;
  try {
    // בלי רשת כלל — אין למה לחכות לתקרת הזמן; ישר לעותק שבמכשיר.
    if (navigator.onLine === false) throw new Error('offline');
    a = await netTimeout(dbAuth({ username: username }, pass), HR_LOGIN_NET_MS);
  } catch(e) {
    // פסק זמן נחשב כאין רשת שמישה.
    console.error('[login] hr-auth threw:', e && e.message);
    netFail = true;
  }
  if (a && a.kind === 'net') netFail = true;
  var serverErr = (!netFail && a && a.kind === 'server') ? { message: MSG_SERVER_ERR } : null;
  // authoritativeNo — אין משתמש פעיל כזה או שהסיסמה לא התאימה: תשובה סמכותית, ואסור ליפול אחריה לעותק המקומי,
  // אחרת סיסמה שהוחלפה בענן או משתמש שהושבת ממשיכים להיכנס מהמטמון.
  if (a && a.kind === 'locked') { showErr(MSG_LOCKED, 'bad'); return; }
  if (a && a.kind === 'bad' && a.why === 'nofp') {
    if (!a.logged) authLog(false, 'no_fp_online', username);
    showErr(MSG_NO_FP_ONLINE); return;
  }
  var authoritativeNo = !!(a && a.kind === 'bad');
  var onlineUser = (a && a.kind === 'ok') ? a.user : null;
  permsP = permsFetch();

  if (onlineUser) {
    ctxSwitch();
    AUTH.user = onlineUser;
    AUTH.offlineLogin = false;
    // נשמרת מיד, כדי שכניסה אופליין תעבוד גם אם הרענון המלא שאחרי הכניסה ייכשל.
    usersSaveOne(onlineUser);
    authLog(true, 'online', username);
    // שער השרת (התגובות לטפסים) — ברקע, בלי להמתין
    gateLogin(username, pass);
  } else if (authoritativeNo) {
    if (!a.logged) authLog(false, 'wrong_credentials_online', username);
    showErr(MSG_BAD_LOGIN, 'bad'); return;
  } else {
    // שגיאת שרת (פרויקט מושהה, מפתח פג, RLS) אינה תשובה סמכותית — ולכן מנסים את העותק המקומי.
    dbg(netFail ? 'אין רשת — מנסה אימות מקומי (מראת המשתמשים)'
               : 'שגיאת שרת — מנסה אימות מקומי (מראת המשתמשים)');
    authLog(false, netFail ? 'net_error' : 'server_error', username);
    var cache = usersGet();
    // Array.isArray ולא length — ערך JSON שאינו מערך עובר את length, ו-find זורק בשקט והספינר נתקע.
    if (!Array.isArray(cache) || !cache.length) {
      authLog(false, 'no_cache_offline', username);
      // שגיאת שרת בטוסט, והיעדר מטמון בערוץ המשתמש — שני סיווגים, שתי קריאות.
      if (serverErr) toast(MSG_LOGIN_ERR + errMsg(serverErr), null, 'bad');
      else showErr(MSG_OFF_FIRST_LOGIN);
      return;
    }
    // «לא במטמון» ו«אין טביעה» אינם «סיסמה שגויה» — הודעה כזו שולחת את המשתמש לנסות סיסמאות שוב ושוב.
    var cu = null;
    try {
      cu = cache.find(function(u){ return u && u.username === username; });
    } catch(eF) { console.warn('[login] cache.find failed:', eF); }
    if (!cu) {
      authLog(false, 'unknown_user_offline', username);
      showErr(MSG_OFF_UNKNOWN);
      return;
    }
    var verdict = await authVerify(cu, pass);
    if (verdict === 'no-fp') {
      authLog(false, 'no_fp_offline', username);
      showErr(MSG_OFF_NO_FP); return;
    }
    if (verdict === 'no-crypto') {
      authLog(false, 'no_crypto_offline', username);
      showErr(MSG_OFF_NO_CRYPTO); return;
    }
    if (verdict !== 'ok') {
      authLog(false, 'wrong_credentials_offline', username);
      showErr(MSG_BAD_LOGIN, 'bad'); return;
    }
    // כניסה אופליין — רק במכשיר שהשרת כבר נתן לו מפתח (מכשיר מאושר ברשימה הלבנה)
    if (!deviceKey()) {
      authLog(false, 'device_unapproved_offline', username);
      showErr(serverErr ? MSG_SERVER_ERR : MSG_OFF_FIRST_LOGIN); return;
    }
    var lu = cu;
    ctxSwitch();
    AUTH.user = lu;
    AUTH.offlineLogin = true;
    authLog(true, 'offline', username);
    // שער השרת — יתחבר כשתהיה רשת, בלי לבקש שוב את הסיסמה
    gateLogin(username, pass);
    toast(serverErr ? MSG_SERVER_DOWN_LOCAL
                    : MSG_OFFLINE_LOGIN_LATER, null, 'bad');
  }
  await afterLogin(permsP);
}

// משיכת ההרשאות — בלי רשת כלל, או בכשל, מחזירה null, ו-loadPerms נופלת לעותק המקומי.
function permsFetch() {
  if (navigator.onLine === false) return Promise.resolve(null);
  try { return Promise.resolve(hrCfgGet('perms', true)).catch(function () { return null; }); }
  catch (e) { return Promise.resolve(null); }
}

// מה שאחרי אימות מוצלח — ההרשאות, הכותרת, תפריט המשתמש והמעבר לבית; משותף לכניסה ולמסירה שאחרי עדכון.
async function afterLogin(permsP) {
  var u = AUTH.user;
  function dbg(msg){ console.log('[login] '+msg); }
  dbg('[2/4] משתמש אומת — טוען הרשאות...');
  gateRenew(); // הצפייה בתגובות — מתחדשת בשקט, גם ברענון מהבאנר
  // התראות שהופעלו במכשיר — נרשמות מחדש על שם מי שנכנס, אחרי שהשער התחבר ברקע
  setTimeout(function () { pushRefresh().then(function () { pushPrompt(); }); }, 4000);
  try { await loadPerms(permsP); } catch(e) { console.warn('[login] loadPerms failed:', e); }
  hrScopeMirror();
  dbg('[3/4] מנווט לדף הבית...');
  // הסתרת מסך הכניסה והמעבר לבית רצים תמיד; כל עדכון משני עטוף בנפרד —
  // data מוגדר רק בענף המקוון, וקריאה ממנו באופליין זורקת.
  document.getElementById('auth-screen').classList.add('hidden');
  shellBare(false);
  try {
    var wrap = document.getElementById('user-avatar-wrap');
    var hdru = document.getElementById('hdr-username');
    if (hdru) hdru.textContent = u.full_name;
    hrSetInitials(u);
    if (wrap) wrap.classList.remove('hidden');
    var mn = document.getElementById('user-menu-name');
    if (mn) mn.textContent = u.full_name;
    var mr = document.getElementById('user-menu-role');
    if (mr) mr.textContent = AUTH.ROLE_LABELS[u.role] || u.role;
    menuPassSync(u);
    var hr = document.getElementById('hdr-role'); if (hr) hr.textContent = AUTH.ROLE_LABELS[u.role] || '';
  } catch(e) { console.warn('[login] header update failed:', e); }
  try { lkReset(); } catch(e) { console.warn('[login] lkReset:', e); }
  try { initDateFields(); } catch(e) { console.warn('[login] initDateFields:', e); }
  dbg('[4/4] טוען נתונים...');
  shell.showPage('home');
  if (_afterHook) try { _afterHook(); } catch (e) { console.warn('[login] afterHook:', e); }
}
// אחרי הכניסה — המקום שממנו יצאו להיכנס מחדש (התגובות), במקום הבית; נרשם ב-app/main.js
var _afterHook = null;
function onAfterLogin(fn) { _afterHook = fn; }

// ── מסירה ברענון העדכון ──
// המשתמש המחובר בזיכרון בלבד (שורת «המשתמש המחובר» בטבלה), אבל רענון העדכון — מהבאנר ומעצמו — אינו מוציא: לפני הרענון המזהה נמסר
// ב-sessionStorage לחצי דקה, ובעלייה הוא נקרא ונמחק מיד. הכניסה ממשיכה מיד מהעותק שבמכשיר — בלי מסך הכניסה בינתיים —
// והשורה נבדקת מול הענן ברקע: מושבת או שהסיסמה הוחלפה — יציאה; בלי רשת — כמו כניסה אופליין, ומאומתת מחדש כשהרשת חוזרת.
var HANDOFF_KEY = 'hr_sw_handoff', HANDOFF_MS = 30000;
function hrHandoffSave() {
  try {
    // עקבה לבדיקה — האם המסירה נשמרה לפני הרענון (נקראת בעלייה ונרשמת ב-hr_handoff_last)
    sessionStorage.setItem(HANDOFF_KEY + '_t', JSON.stringify({ t: Date.now(), u: !!AUTH.user }));
    if (AUTH.user && AUTH.user.client_id != null) sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ id: String(AUTH.user.client_id), t: Date.now() }));
  } catch (e) { console.warn('[handoff] save', e); }
}
// הסיבה שהמסירה נכשלה או בוטלה — בקונסולה ובמכשיר (hr_handoff_last)
function _handoffNo(why) { console.warn('[handoff] ' + why); lsSet('hr_handoff_last', JSON.stringify({ why: why, t: Date.now() })); return false; }
async function hrHandoffResume() {
  var h = null;
  var tr = null;
  try {
    h = JSON.parse(sessionStorage.getItem(HANDOFF_KEY) || 'null'); sessionStorage.removeItem(HANDOFF_KEY);
    tr = JSON.parse(sessionStorage.getItem(HANDOFF_KEY + '_t') || 'null'); sessionStorage.removeItem(HANDOFF_KEY + '_t');
  } catch (e) { return false; }
  var age = h ? Date.now() - Number(h.t) : -1;
  if (!h) {
    if (tr) _handoffNo('nouser-at-save ' + JSON.stringify(tr));
    else { try { lsSet('hr_boot_last', JSON.stringify({ t: Date.now(), nav: (performance.getEntriesByType('navigation')[0] || {}).type || '' })); } catch (e) { /* */ } }
    return false;
  }
  if (!h.id || !(age >= 0 && age < HANDOFF_MS)) return _handoffNo('stale ' + age);
  mirrorLoadOne(authUsersTable());
  var cache = usersGet();
  var cu = Array.isArray(cache) ? cache.find(function (u) { return u && String(u.client_id) === h.id; }) : null;
  if (!cu || cu.active === false) return _handoffNo('nocache');
  ctxSwitch();
  AUTH.user = cu;
  AUTH.offlineLogin = true;
  // מסך הכניסה יורד מיד — ההרשאות נטענות בינתיים, והמשתמש אינו רואה טופס שאינו צריך
  var as = document.getElementById('auth-screen');
  if (as) as.classList.add('hidden');
  // ההרשאות — מהעותק שבמכשיר מיד (קודם ממתינה לענן), ומהענן ברקע אחרי האימות
  var go = afterLogin(Promise.resolve(null));
  _handoffVerify(h.id, cu);
  await go;
  return true;
}
// הבדיקה מול הענן — אחרי שהמסך כבר עלה; מושבת או סיסמה שהוחלפה — יציאה, ובלי רשת — נשאר כמו כניסה אופליין
async function _handoffVerify(id, cu) {
  var row = null;
  try {
    var res = await netTimeout(S.SB.from(authUsersTable()).select(AUTH_USER_COLS.join(',')).eq('client_id', id).maybeSingle());
    if (res && res.error) { if (!isNetErr(res.error)) _handoffNo('db ' + (res.error.code || res.error.message)); return; }
    row = res ? res.data : null;
  } catch (e) { return; }
  if (!AUTH.user || String(AUTH.user.client_id) !== String(id)) return;
  if (!row || row.active !== true || String(row.pass_rev) !== String(cu.pass_rev)) {
    _handoffNo(!row ? 'norow' : row.active !== true ? 'inactive' : 'rev');
    doLogout();
    return;
  }
  AUTH.user = row;
  AUTH.offlineLogin = false;
  usersSaveOne(row);
  authLog(true, 'online', row.username);
  try { await loadPerms(); } catch (e) { console.warn('[handoff] perms', e); }
}

function doLogout() {
  // המכשיר יורד מרשימת ההתראות לפני שהאסימון של השער נמחק — הבקשה נושאת אותו
  pushSignOut();
  gateForget();
  ctxSwitch();
  AUTH.user = null;
  hrScopeMirror();
  lkStop();
  document.getElementById('auth-screen').classList.remove('hidden');
  shellBare(true);
  var wrap = document.getElementById('user-avatar-wrap');
  if (wrap) wrap.classList.add('hidden');
  document.getElementById('auth-user').value = '';
  document.getElementById('auth-pass').value = '';
  document.getElementById('auth-err').textContent = '';
  shell.showPageInternal('home');
}

// permsP — משיכה שכבר יצאה (במקביל לאימות); בלעדיה — נמשכות כאן.
async function loadPerms(permsP) {
  // supabase-js אינו זורק בכשל רשת אלא מחזיר error — חובה לבדוק אותו במפורש.
  // הקריאה דרך hrCfgGet ולא בשאילתה נפרדת: single מסמן מפתח חסר כשגיאה, והמסלול היה נופל לעותק המקומי.
  var res = null;
  try {
    res = await (permsP || permsFetch());
  } catch(e) {
    res = null;
  }
  if (res && res.ok && res.value && !hrSetPending('perms')) {
    try {
      hrApplyPerms(res.value);
      return;
    } catch(eP) { console.warn('[perms] ערך פגום בענן:', eP); }
  }
  try {
    var c = lsGet(HR_PERMS_KEY);
    if (c) {
      hrApplyPerms(JSON.parse(c));
      console.log('[perms] נטען מעותק מקומי', res && res.ok ? '(אין ערך בענן)' : '(אין רשת)');
      return;
    }
  } catch(e2) { console.warn('[perms] עותק מקומי פגום:', e2); }
  console.log('[perms] נטענו ברירות מחדל');
  // ברירות המחדל אינן נכתבות לעותק המקומי — היעדרו אומר שמעולם לא נטענה מטריצה.
  AUTH.perms = AUTH.DEFAULT_PERMS;
}

async function toggleUserMenu() {
  var m = document.getElementById('user-menu');
  if (uiShown(m)) { m.classList.add('hidden'); return; }
  m.classList.remove('hidden');
  var othersEl = document.getElementById('user-menu-others');
  if (!othersEl) return;
  // מהמכשיר תחילה (מראת המשתמשים), ואחר כך מהענן — בלי «טוען» כשיש מה להראות
  var draw = function (data) {
    var currentId = AUTH.user ? String(AUTH.user.client_id) : '';
    var others = (data || []).filter(function (u) { return u && u.active !== false && String(u.client_id) !== currentId; });
    if (!others.length) { othersEl.innerHTML = ''; return; }
    othersEl.innerHTML = '<div class="user-menu-lbl">החלף משתמש</div>' +
      others.map(function(u){
        return '<button data-uid="'+esc(u.client_id)+'" data-uname="'+esc(u.full_name)+'" data-act="user-switch" class="user-switch"><span class=\"user-switch-ico\">'+icon('user')+'</span><span>'+esc(u.full_name)+'</span></button>';
      }).join('');
  };
  var local = usersGet().slice().sort(function (a, b) {
    var x = a.sort == null ? Infinity : a.sort, y = b.sort == null ? Infinity : b.sort;
    return x - y || String(a.full_name || '').localeCompare(String(b.full_name || ''), 'he');
  });
  if (local.length) draw(local); else othersEl.innerHTML = '<div class="user-menu-empty">טוען...</div>';
  // בלי timeout התפריט נשאר על «טוען...» לנצח ברשת חצי מחוברת.
  var res = null;
  try { res = await netTimeout(S.SB.from('hr_users').select('client_id,full_name,role,active').eq('active',true)
    .order('sort',{ascending:true,nullsFirst:false}).order('full_name')); } catch (e) {}
  var data = (res && !res.error) ? res.data : null;
  if (Array.isArray(data)) draw(data);
  else if (!local.length) othersEl.innerHTML = '';
}

// שינוי הסיסמה העצמי — למנהל בלבד; סיסמה של מנהל אחר נקבעת בניהול המשתמשים.
function menuPassSync(u) {
  var b = document.getElementById('user-menu-pass');
  if (b) b.classList.toggle('hidden', !isAdminOf(u));
}

function closeUserMenu() {
  document.getElementById('user-menu').classList.add('hidden');
}

function switchUserEl(el) {
  if (!el) return;
  switchUser(String(el.getAttribute('data-uid')), el.getAttribute('data-uname') || '');
}

function switchUser(id, name) {
  closeUserMenu();
  var subTitle = 'הכנס סיסמא';
  var cancelTxt = 'ביטול';
  var enterTxt = 'כניסה';
  S._hrSwitchId = id;
  openModal(MSG_SWITCH_TITLE,
    '<div class="switch-name" id="switch-name"></div>'+
    '<div class="switch-sub">'+subTitle+'</div>'+
    '<input type="password" aria-label="סיסמת המשתמש שאליו עוברים" id="switch-pass" placeholder="סיסמה" maxlength="20" inputmode="numeric" autocomplete="current-password" class="switch-pass">'+
    '<div id="switch-err" class="switch-err"></div>',
    '<button data-act="modal-close" class="md-btn-ghost-lg">'+cancelTxt+'</button>'+
    '<button data-act="switch-confirm" data-ksave data-noguard class="md-btn-primary-lg">'+enterTxt+'</button>', icon('user'));
  document.getElementById('switch-name').textContent = name;
  document.getElementById('switch-pass').focus();
}

async function confirmSwitch() {
  var pass=document.getElementById('switch-pass').value.trim();
  var errEl=document.getElementById('switch-err');
  if(!pass){errEl.textContent=MSG_SWITCH_NEED_PASS;return;}
  var a=null, netFail=false;
  // כמו בכניסה: הבדיקה בשרת (hr-auth, לפי המזהה), וההרשאות — אחרי הסשן; בלי רשת או בתקלה — העותק שבמכשיר.
  try {
    if(navigator.onLine===false) throw new Error('offline');
    a=await netTimeout(dbAuth({ id: String(S._hrSwitchId) }, pass), HR_LOGIN_NET_MS);
  } catch(eSw){ netFail=true; }
  if(!a||a.kind==='net'||a.kind==='server') netFail=true;
  if(a&&a.kind==='locked'){errEl.textContent=MSG_LOCKED;return;}
  var permsP=null;
  var u=null;
  // .single() מחזיר error גם כשאין שורה — אין כאן תשובה סמכותית, וכל כישלון מנסה את העותק המקומי.
  if(netFail){
    // המטמון מחזיק את כל המשתמשים הפעילים, ולכן החלפה אופליין עובדת;
    // מצבי כישלון שאינם «סיסמה שגויה» מקבלים הודעה משלהם.
    var cache=usersGet();
    var cu=null;
    try {
      cu=(Array.isArray(cache)?cache:[]).find(function(x){return x&&String(x.client_id)===String(S._hrSwitchId);});
    } catch(eF){ console.warn('[switch] cache.find failed:', eF); cu=null; }
    if(!cu){authLog(false,'switch_unknown_user_offline',String(S._hrSwitchId));errEl.textContent=MSG_OFF_UNKNOWN;return;}
    // החלפה אופליין — רק במכשיר שהשרת כבר נתן לו מפתח (מאושר ברשימה הלבנה)
    if(!deviceKey()){authLog(false,'switch_device_unapproved_offline',cu.username);errEl.textContent=MSG_OFF_FIRST_LOGIN;return;}
    var verdict=await authVerify(cu,pass);
    if(verdict==='no-fp'){authLog(false,'switch_no_fp_offline',cu.username);errEl.textContent=MSG_OFF_NO_FP;return;}
    if(verdict==='no-crypto'){authLog(false,'switch_no_crypto_offline',cu.username);errEl.textContent=MSG_OFF_NO_CRYPTO;return;}
    if(verdict!=='ok'){authLog(false,'switch_wrong_credentials_offline',cu.username);errEl.textContent=MSG_SWITCH_WRONG_PASS;return;}
    u=cu;
    AUTH.offlineLogin=true;
  } else {
    if(a.kind==='bad'&&a.why==='nofp'){if(!a.logged)authLog(false,'switch_no_fp_online',String(S._hrSwitchId));errEl.textContent=MSG_NO_FP_ONLINE;return;}
    if(a.kind!=='ok'){if(!a.logged)authLog(false,'switch_wrong_credentials_online',String(S._hrSwitchId));errEl.textContent=MSG_SWITCH_WRONG_PASS;return;}
    u=a.user;
    AUTH.offlineLogin=false;
    // u נשמר במפורש — הרענון המלא רץ מ-authLog, אחרי AUTH.user=u.
    usersSaveOne(u);
  }
  var _gatePass = pass;
  closeModal();
  ctxSwitch();
  AUTH.user=u;
  authLog(true,AUTH.offlineLogin?'switch_offline':'switch_online',u.username);
  if(_gatePass) gateLogin(u.username,_gatePass);
  setTimeout(function () { pushRefresh().then(function () { pushPrompt(); }); }, 4000);
  permsP=permsFetch();
  await loadPerms(permsP);
  hrScopeMirror();
  var hdru=document.getElementById('hdr-username');
  if(hdru) hdru.textContent=u.full_name;
  hrSetInitials(u);
  var mn=document.getElementById('user-menu-name');
  if(mn) mn.textContent=u.full_name;
  var mr=document.getElementById('user-menu-role');
  if(mr) mr.textContent=AUTH.ROLE_LABELS[u.role]||u.role;
  menuPassSync(u);
  lkReset();
  shell.showPage('home');
  toast(MSG_SWITCHED_AS+u.full_name, null, 'good');
}

// נקרא אחרי הכניסה ולא בעלייה.
function initDateFields(){
  var dpEl=document.getElementById('dp');
  var rmEl=document.getElementById('rm');
  if(dpEl) dpEl.value=dayToday();
  if(rmEl) rmEl.value=dayToday().substring(0,7);
  // שם היום מורכב כאן ולא במנוע — המנוע מחזיר תאריך עברי, ושם היום הוא לוח לועזי.
  // בראש המסך הראשי — היום בשבוע מעל, והתאריך העברי בגדול.
  var dwEl=document.getElementById('home-dow'), hdEl=document.getElementById('home-heb');
  var _now=new Date();
  if(dwEl) dwEl.textContent='יום '+HEB_DOW[_now.getDay()];
  if(hdEl) hdEl.textContent=hebrewDate(_now);
}

export { closeUserMenu, confirmSwitch, doLogin, doLogout, hrHandoffResume, hrHandoffSave, loadPerms, screenLoginHTML,
         switchUserEl, toggleUserMenu, onAfterLogin };

// ראשי התיבות לעיגול המשתמש בטלפון — לפי שם המשתמש (השם המלא, בלי «הרב»): שם פרטי ושם משפחה
function hrSetInitials(u){
  var el=document.getElementById('hdr-initials'); if(!el) return;
  var w=String(u.username||u.full_name||'').trim().split(/\s+/).filter(Boolean), name=u.full_name||'';
  el.textContent=w.length?w[0].charAt(0)+(w.length>1?w[w.length-1].charAt(0):''):'';
  var b=el.closest('.avatar-btn'); if(b){b.title=name;b.setAttribute('aria-label',name);}
}
