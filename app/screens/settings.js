// app/screens/settings.js — ההגדרות, המשתמשים וההרשאות
import { MSG_LOCKED, MSG_MY_PASS_TITLE, MSG_OFF_USER_WRITE,
         MSG_PASS_CUR_BAD, MSG_PASS_LEN, MSG_PASS_UPDATE_FAIL, MSG_PASS_VERIFY_FAIL,
         MSG_PULL_STALE, MSG_SERVER_ERR, errMsg, uniqHas, netTimeout } from '../../core/util.js';
import { AUTH_ROLE_ADMIN, AUTH_USER_COLS, authPassFields, isAdmin, isAdminOf, usersRefresh,
         usersGet, usersSaveAll, usersSaveOne, writeUser } from '../../core/auth.js';
import { appVersionHTML, ask, closeModal, dragDef, dragOrder, esc, openModal, toast, uiNoDialog } from '../../core/ui.js';
import { bellHTML, pushDevices, usersCount } from '../../core/push.js';
import { lsGet, lsSet } from '../../core/storage.js';
import { dbCheck } from '../gate.js';
import { MSG_ACTION_FAILED, MSG_FILL_ALL_X, MSG_NO_LINK,
         MSG_NO_USER_SESSION, MSG_PASS_MISMATCH_X, MSG_PASS_NEEDS_NET,
         MSG_PASS_UPDATED_NO_FP, MSG_PASS_UPDATED_X,
         MSG_USER_OFF, MSG_USER_ON, MSG_USER_SAVED, MSG_USER_SAVED_NO_FP,
         MSG_USER_SWITCHED_MID } from '../constants.js';
import { AUTH, S, shell } from '../state.js';
import { getAbsenceReasons, hrApplyPerms, hrCfgSet, hrTouchLastChanged } from '../domain.js';
import { HR_STREAMS } from '../domain.sessions.js';
import { icon } from '../icons.js';
import { contactsPaneHTML, renderContactsSettings } from './contacts.js';
import { renderFormsSettings } from './forms.js';
import { clockAdminRender } from './clock.js';
import { stIcon } from '../../core/icons.js';

function screenSettingsHTML() {
  return `
<div class="pg pg-settings" id="pg-settings">
  <div class="inner">

    <!-- דף ראשי הגדרות -->
    <div id="settings-home">
      <div class="set-tiles">
        <button data-act="settings-module" data-mod="students" class="set-module-tile">
          <span class="tile-ico">${icon('students')}</span>
          <span class="set-module-label">מצבת תלמידים</span>
        </button>
        <button data-act="settings-module" data-mod="attend" class="set-module-tile">
          <span class="tile-ico">${icon('attend')}</span>
          <span class="set-module-label">סדרים</span>
        </button>
        <button data-act="settings-module" data-mod="sleep" class="set-module-tile">
          <span class="tile-ico">${icon('sleep')}</span>
          <span class="set-module-label">זמן שינה</span>
        </button>
        <button data-act="settings-module" data-mod="reports" class="set-module-tile">
          <span class="tile-ico">${icon('reports')}</span>
          <span class="set-module-label">דוחות</span>
        </button>
        <button data-act="settings-module" data-mod="forms" class="set-module-tile">
          <span class="tile-ico">${icon('forms')}</span>
          <span class="set-module-label">טפסים</span>
        </button>
        <button data-act="settings-module" data-mod="system" class="set-module-tile">
          <span class="tile-ico">${icon('settings')}</span>
          <span class="set-module-label">הגדרות מערכת</span>
        </button>
      </div>
      ${appVersionHTML()}
    </div>

    <!-- הגדרות הטפסים — שורה לכל טופס, ולחיצה פותחת את דף ההגדרות שלו -->
    <div id="settings-forms" class="hidden">
      <div class="fm-rows" id="set-forms-list"></div>
    </div>

    <!-- הגדרות מצבת תלמידים -->
    <div id="settings-students" class="hidden">
      <div class="ss" data-autosave="absence-reasons-save">
        <div class="ss-t">סיבות היעדרות לפי סוג</div>
        <div class="reason-cols">
          <div>
            <div class="reason-head-ok">${icon('approved')}אישור</div>
            <div id="reasons-approved" class="reason-list"></div>
            <button data-act="absence-reason-add" data-kind="approved" class="reason-add-ok">+ הוספת סיבה</button>
          </div>
          <div>
            <div class="reason-head-bad">${icon('suspended')}השעיה</div>
            <div id="reasons-suspended" class="reason-list"></div>
            <button data-act="absence-reason-add" data-kind="suspended" class="reason-add-bad">+ הוספת סיבה</button>
          </div>
          <div>
            <div class="reason-head-warn">${icon('suspended')}פנימייה</div>
            <div id="reasons-dorm" class="reason-list"></div>
            <button data-act="absence-reason-add" data-kind="dorm" class="reason-add-warn">+ הוספת סיבה</button>
          </div>
          <div>
            <div class="reason-head-info">${icon('left')}לא שב</div>
            <div id="reasons-left" class="reason-list"></div>
            <button data-act="absence-reason-add" data-kind="left" class="reason-add-info">+ הוספת סיבה</button>
          </div>
        </div>
      </div>
    </div>

    <!-- הגדרות מודול סדרים -->
    <div id="settings-attend" class="hidden">
      <div class="ss" data-autosave="at-settings-save">
        <div class="set-stack">
          <!-- סדרים -->
          <div class="cfg-card">
            <div class="panel-head">רשימת סדרים</div>
            <div id="at-cfg-sessions" class="sess-list"></div>
            <button data-act="at-session-add" class="add-dashed-btn">+ הוספת סדר</button>
          </div>
          <!-- טיפולים -->
          <div class="cfg-card">
            <div class="panel-head">סוגי טיפולים</div>
            <div id="at-cfg-treats" class="sess-list"></div>
            <button data-act="at-treat-row-add" class="add-dashed-btn">+ הוספת טיפול</button>
          </div>
        </div>
      </div>
    </div>
    <div id="settings-sleep" class="hidden">
      <div class="ss" data-autosave="sl-settings-save">
        <div class="set-box">
          <div class="panel-head">סוגי טיפולים</div>
          <div id="sl-cfg-treats" class="sess-list"></div>
          <button data-act="sl-treat-row-add" class="add-dashed-btn">+ הוספת טיפול</button>
        </div>
      </div>
    </div>
${contactsPaneHTML()}
    <!-- הגדרות מערכת - משתמשים והרשאות -->
    <div id="settings-system" class="hidden">
      <div class="ss" id="ss-users">
        <div class="ss-t">ניהול משתמשים <span class="ga-cnt" id="users-count" title="משתמשים פעילים"></span><button class="btn sm" data-act="user-add-open">${icon('plus')}הוסף</button></div>
        <div id="users-list"><div class="ld">טוען...</div></div>
      </div>
      <div class="ss" id="ss-perms" data-autosave="perms-save">
        <div class="ss-t">הרשאות לפי תפקיד</div>
        <div class="table-scroll">
          <table class="pt">
            <thead><tr>
              <th>מודול</th><th>מנהל</th><th>צוות בכיר</th><th>צוות</th>
            </tr></thead>
            <tbody id="perm-tbody"></tbody>
          </table>
        </div>
      </div>
      <div class="ss hidden" id="ss-clock">
        <div class="ss-t">שעון נוכחות</div>
        <div id="ck-admin"></div>
      </div>
      <!-- אזור מצב — שני האלמנטים האחרונים במסך, בסדר הזה -->
    </div>

  </div>
</div>
`;
}

// נאכפת ביצירה ובשינוי בלבד — אכיפה בכניסה נועלת בחוץ סיסמה תקפה שאינה בתבנית.
var PASS_LEN_RE = /^[0-9]{8,20}$/;

function showSettingsHome() {
  ['students','attend','sleep','reports','forms','system'].forEach(function(m) {
    var el = document.getElementById('settings-'+m);
    if (el) el.classList.add('hidden');
  });
  var h = document.getElementById('settings-home');
  if (h) h.classList.remove('hidden');
  shell.hdrTitle('הגדרות מערכת');
}
// שם החלק בפס העליון — כשם האריח שפותח אותו
var SETTINGS_TITLES = { students: 'הגדרות מצבת תלמידים', attend: 'הגדרות סדרים', sleep: 'הגדרות שינה',
                        reports: 'הגדרות דוחות', forms: 'הגדרות הטפסים', system: 'הגדרות מערכת' };

// אין להוסיף שער סיסמה מעל מסך ההגדרות — ההרשאה נגזרת מהמשתמש המחובר, ושער כזה נופל בהתקנה טרייה לערך ברירת מחדל.
// אין לזרוע ברירת מחדל לסיסמה או לתפקיד בשום מקום — תפקיד נכתב במפורש ביצירת המשתמש.
// כאן ההרשאה נגזרת מ-hr_users.role דרך canAccess, והעמודה NOT NULL בלי DEFAULT.
function showSettingsModule(mod) {
  document.getElementById('settings-home').classList.add('hidden');
  ['students','attend','sleep','reports','forms','system'].forEach(function(m) {
    var el = document.getElementById('settings-'+m);
    if (el) el.classList.add('hidden');
  });
  var target = document.getElementById('settings-'+mod);
  if (target) target.classList.remove('hidden');
  shell.hdrTitle(SETTINGS_TITLES[mod] || 'הגדרות מערכת');
  if (mod === 'system') { renderUsersList(); renderPermsTable(); clockAdminRender(0); }
  if (mod === 'students') { renderAbsenceReasons(); }
  if (mod === 'reports') { renderContactsSettings(); }
  if (mod === 'forms') { renderFormsSettings(); }
  if (HR_STREAMS[mod]) shell.hrRenderSettings(HR_STREAMS[mod]);
}

async function saveAbsenceReasons() {
  var reasons = {approved:[], suspended:[], dorm:[], left:[]};
  ['approved','suspended','dorm','left'].forEach(function(type) {
    // ערך שכבר נאסף אינו נאסף שוב — הרשימה מזינה בורר, ואפשרות כפולה בו אינה ניתנת להבחנה.
    document.querySelectorAll('#reasons-'+type+' input').forEach(function(inp) {
      var v = inp.value.trim();
      if (!v || uniqHas(reasons[type], v)) return;
      reasons[type].push(v);
    });
  });
  // הטוסט אחרי הכתיבה לדיסק, שסינכרונית בראש hrCfgSet; ההמתנה שאחריה היא הרשת בלבד.
  // ההבטחה מוחזרת כדי שנקודת הניתוב תשחרר את הכפתור לפיה.
  return hrCfgSet('absence_reasons', reasons);
}

function renderAbsenceReasons() {
  var reasons = getAbsenceReasons();
  ['approved','suspended','dorm','left'].forEach(function(type) {
    var el = document.getElementById('reasons-'+type);
    if (!el) return;
    el.innerHTML = '';
    (reasons[type]||[]).forEach(function(r) {
      var row = document.createElement('div');
      row.className = 'edit-row';
      var inp = document.createElement('input');
      inp.value = r;
      inp.className = 'sess-field';
      inp.setAttribute('aria-label', 'סיבה');
      var btn = document.createElement('button');
      btn.innerHTML = icon('close');
      btn.setAttribute('aria-label', 'הסרה');
      btn.className = 'row-del-btn';
      btn.dataset.act = 'reason-row-del';
      row.appendChild(inp);
      row.appendChild(btn);
      el.appendChild(row);
    });
  });
}

function addAbsenceReason(type) {
  var el = document.getElementById('reasons-'+type);
  if (!el) return;
  var div = document.createElement('div');
  div.className = 'edit-row';
  var inp = document.createElement('input');
  inp.placeholder = 'סיבה חדשה...';
  inp.className = 'sess-field';
  inp.setAttribute('aria-label', 'סיבה חדשה');
  var btn = document.createElement('button');
  btn.innerHTML = icon('close');
  btn.setAttribute('aria-label', 'הסרה');
  btn.className = 'row-del-btn';
  btn.dataset.act = 'reason-row-del';
  div.appendChild(inp);
  div.appendChild(btn);
  el.appendChild(div);
  inp.focus();
}

// ── מסך ההגדרות ──
function renderSettings() {
  showSettingsHome();
  var admin = isAdmin();
  var su = document.getElementById('ss-users');
  var sp = document.getElementById('ss-perms');
  if (su) su.classList.toggle('hidden', !admin);
  if (sp) sp.classList.toggle('hidden', !admin);
}

// ── ניהול משתמשים, הרשאות ושינוי סיסמה ──
// בכל מסלול כתיבה הטביעה נגזרת ליד הסיסמה ובאותה פעולה — גזירה מאוחרת היא חלון
// שבו הכניסה האופליין עובדת עם הסיסמה הקודמת.
function openAddUser() {
  openUserModal('הוספת משתמש');
  document.getElementById('um-role').value = 'junior';
  document.getElementById('um-pass-hint').classList.add('hidden');
  document.getElementById('um-pass-label').textContent = 'סיסמה (8 ספרות לפחות) *';
}

function openEditUser(u) {
  openUserModal('עריכת משתמש');
  document.getElementById('um-id').value = u.client_id;
  document.getElementById('um-name').value = u.full_name;
  document.getElementById('um-username').value = u.username;
  document.getElementById('um-role').value = u.role;
  document.getElementById('um-notify').checked = !!u.notify;
  document.getElementById('um-pass-label').textContent = 'סיסמה חדשה (השאר ריק לשמור קיימת)';
}

function userFormHTML() {
  return '<input type="hidden" id="um-id">'+
    '<label for="um-name">שם מלא *</label>'+
    '<input type="text" id="um-name">'+
    '<label for="um-username">שם משתמש * (לכניסה)</label>'+
    '<input type="text" id="um-username">'+
    '<label for="um-role">תפקיד</label>'+
    '<select id="um-role" class="um-role">'+
      '<option value="admin">מנהל</option>'+
      '<option value="manager">צוות בכיר</option>'+
      '<option value="junior">צוות</option>'+
    '</select>'+
    // התראות על טופס חדש (רישום · קבלה · אסיפת הורים) — במכשירים שהמשתמש הפעיל בהם התראות; המייל — לבעלים בלבד
    '<label class="ga-sw" for="um-notify"><span>'+icon('bell')+'מקבל התראות</span><input type="checkbox" class="ga-swi" id="um-notify"></label>'+
    // אין שדה «סיסמה נוכחית» — אין עמודת סיסמה גלויה לקרוא ממנה.
    '<label id="um-pass-label" for="um-pass">סיסמה חדשה (8 ספרות לפחות)</label>'+
    '<input type="password" id="um-pass" placeholder="••••••••" maxlength="20" inputmode="numeric" autocomplete="new-password" class="um-pass">'+
    '<div class="um-pass-hint" id="um-pass-hint">השאר ריק כדי לשמור סיסמה קיימת</div>'+
    '<div class="auth-err" id="um-err"></div>';
}

function openUserModal(title) {
  openModal(title, userFormHTML(),
    '<button class="btn out" data-act="modal-close">ביטול</button>'+
    '<button class="btn" data-act="user-save" data-ksave>' + icon('save') + 'שמירה</button>', icon('user'));
}

// מגן השליחה הכפולה בנקודת הניתוב ולא כאן — שומר שני היה משחרר כפתור שהראשון עוד מחזיק.
async function saveUser() {
  var id = document.getElementById('um-id').value;
  var fullName = document.getElementById('um-name').value.trim();
  var username = document.getElementById('um-username').value.trim();
  var role = document.getElementById('um-role').value;
  var pass = document.getElementById('um-pass').value.trim();
  var errEl = document.getElementById('um-err');
  errEl.textContent = '';
  if (!fullName || !username) { errEl.textContent = 'שם מלא ושם משתמש הם שדות חובה'; return; }
  var obj = {full_name: fullName, username: username, role: role, active: true,
             notify: document.getElementById('um-notify').checked};
  if (!id && !pass) { errEl.textContent = 'יש להזין סיסמה עבור משתמש חדש'; return; }
  var noFp = false;
  if (pass) {
    if (!PASS_LEN_RE.test(pass)) { errEl.textContent = MSG_PASS_LEN; return; }
    var made = await authPassFields(pass);
    obj.pass_salt = made.pass_salt; obj.pass_fp = made.pass_fp;
    if (!made.pass_fp) noFp = true;
  }
  if (!navigator.onLine) { errEl.textContent = MSG_OFF_USER_WRITE; return; }
  var res;
  try {
    res = await writeUser(id, obj);
  } catch (e) { errEl.textContent = MSG_OFF_USER_WRITE; return; }
  if (!res || res.error) { errEl.textContent = (res && res.error) ? errMsg(res.error) : MSG_SERVER_ERR; return; }
  // טבלת המשתמשים אינה בשכבת הדחיפה — בלי קידום אות הבדיקה המחזורית השינוי אינו נראה במכשירים אחרים.
  await hrTouchLastChanged();
  closeModal();
  // שתי קריאות ולא אחת — סיווג ההודעה שונה בין שני המסלולים.
  if (noFp) toast(MSG_USER_SAVED_NO_FP, null, 'warn');
  else toast(MSG_USER_SAVED, null, 'good');
  usersRefresh();
  renderUsersList();
}

async function toggleUserActive(id, current) {
  // supabase-js אינו זורק — בלי בדיקת res.error הטוסט הירוק מופיע גם בכישלון.
  if (!navigator.onLine) { toast(MSG_OFF_USER_WRITE, null, 'off'); return; }
  var res;
  try { res = await writeUser(id, {active: !current}); }
  catch (e) { toast(MSG_OFF_USER_WRITE, null, 'off'); return; }
  if (res && res.error) {
    toast(MSG_ACTION_FAILED + errMsg(res.error), null, 'bad');
    return;
  }
  // טבלת המשתמשים אינה בשכבת הדחיפה — בלי קידום אות הבדיקה המחזורית השינוי אינו נראה במכשירים אחרים.
  await hrTouchLastChanged();
  // משתמש שהושבת חייב לרדת מהעותק המקומי — אחרת הוא נשאר בר-כניסה אופליין.
  usersRefresh();
  renderUsersList();
  toast(current ? MSG_USER_OFF : MSG_USER_ON, null, 'good');
}

function renderPermsTable() {
  var p = AUTH.perms || AUTH.DEFAULT_PERMS;
  var opts = [
    {v:'edit', l:'עריכה'},
    {v:'view', l:'צפייה'},
    {v:'none', l:'ללא גישה'}
  ];
  var html = AUTH.MODULES.map(function(m) {
    var row = '<tr><td>'+m.label+'</td>';
    ['admin','manager','junior'].forEach(function(role) {
      var cur = (p[m.id] || AUTH.DEFAULT_PERMS[m.id] || {})[role] || 'none';
      var selHTML = '<select class="ps" aria-label="הרשאה למודול" data-mod="'+m.id+'" data-role="'+role+'">';
      opts.forEach(function(o) {
        selHTML += '<option value="'+o.v+'"'+(cur===o.v?' selected':'')+'>'+o.l+'</option>';
      });
      selHTML += '</select>';
      // מנהל תמיד בעריכה בהגדרות
      if (m.id === 'settings' && role === AUTH_ROLE_ADMIN) {
        row += '<td><span class="um-edit">עריכה</span></td>';
      } else {
        row += '<td>'+selHTML+'</td>';
      }
    });
    return row + '</tr>';
  }).join('');
  document.getElementById('perm-tbody').innerHTML = html;
}

async function savePerms() {
  var p = {};
  AUTH.MODULES.forEach(function(m) {
    p[m.id] = {};
    ['admin','manager','junior'].forEach(function(role) {
      var sel = document.querySelector('.ps[data-mod="'+m.id+'"][data-role="'+role+'"]');
      p[m.id][role] = sel ? sel.value : 'none';
    });
    p[m.id]['admin'] = (m.id === 'settings') ? 'edit' : p[m.id]['admin'];
  });
  hrApplyPerms(p);
  await hrCfgSet('perms', p);
}

// ── שינוי סיסמה אישית ──
// שלושה שדות ולא שניים — שגיאת הקלדה בסיסמה החדשה נועלת את המשתמש בחוץ בלי דרך לגלות מה הוקלד.
function myPasswordModal() {
  if (!isAdmin()) return;
  var fld = 'mp-fld';
  var lbl = 'mp-lbl';
  openModal(MSG_MY_PASS_TITLE,
    '<label class="' + lbl + '" for="mp-cur">סיסמה נוכחית</label>' +
    '<input type="password" id="mp-cur" maxlength="20" inputmode="numeric" autocomplete="current-password" class="' + fld + '">' +
    '<label class="' + lbl + '" for="mp-new">סיסמה חדשה (8 ספרות לפחות)</label>' +
    '<input type="password" id="mp-new" maxlength="20" inputmode="numeric" autocomplete="new-password" class="' + fld + '">' +
    '<label class="' + lbl + '" for="mp-new2">אימות סיסמה חדשה</label>' +
    '<input type="password" id="mp-new2" maxlength="20" inputmode="numeric" autocomplete="new-password" class="' + fld + '">' +
    '<div id="mp-err" class="mp-err"></div>',
    '<button data-act="modal-close" class="md-btn-ghost-lg">ביטול</button>' +
    '<button id="mp-save" data-act="my-pass-save" data-ksave class="md-btn-primary-lg">' + icon('save') + 'שמירה</button>');
  document.getElementById('mp-cur').focus();
}

async function changeMyPassword() {
  // המשתמש נלכד בכניסה ולא נקרא מהגלובלי אחרי ההמתנות — נעילה או כניסה מחדש בין הנסיעות לרשת
  // היו מפנות את הכתיבה לשורה של משתמש אחר.
  var _u = AUTH.user;
  if (!_u || !_u.client_id) { toast(MSG_NO_USER_SESSION, null, 'bad'); return; }
  if (!isAdminOf(_u)) return;
  var c1 = document.getElementById('mp-cur');
  var n1 = document.getElementById('mp-new');
  var n2 = document.getElementById('mp-new2');
  if (!c1 || !n1 || !n2) { uiNoDialog('changeMyPassword', 'mp-cur'); return; }
  var oldPass = c1.value.trim(), newPass = n1.value.trim(), newPass2 = n2.value.trim();
  if (!navigator.onLine) { toast(MSG_OFF_USER_WRITE, null, 'off'); return; }
  if (!oldPass || !newPass || !newPass2) { toast(MSG_FILL_ALL_X, null, 'bad'); return; }
  if (!PASS_LEN_RE.test(newPass)) { toast(MSG_PASS_LEN, null, 'warn'); return; }
  if (newPass !== newPass2) { toast(MSG_PASS_MISMATCH_X, null, 'bad'); return; }
  // הסיסמה הנוכחית נבדקת בשרת הכניסה — הטביעה סגורה לקריאה, והבדיקה נספרת בנעילה כמו כניסה.
  var vOld;
  try { vOld = await netTimeout(dbCheck(_u.client_id, oldPass)); }
  catch (e) { toast(MSG_PASS_NEEDS_NET, null, 'bad'); return; }
  if (vOld === 'net')    { toast(MSG_PASS_NEEDS_NET, null, 'bad'); return; }
  if (vOld === 'locked') { toast(MSG_LOCKED, null, 'bad'); return; }
  if (vOld === 'server') { toast(MSG_PASS_VERIFY_FAIL + MSG_SERVER_ERR, null, 'bad'); return; }
  if (vOld !== 'ok')     { toast(MSG_PASS_CUR_BAD, null, 'bad'); return; }
  var made = await authPassFields(newPass);
  var updObj = { pass_salt: made.pass_salt, pass_fp: made.pass_fp };
  // אין נפילה-חזרה כשעמודות הטביעה חסרות — היא הייתה כותבת סיסמה גלויה; השינוי נכשל בקול.
  var upd;
    // המשתמש המחובר התחלף בזמן השינוי — נכשל-סגור: עדיף שינוי שלא נעשה מסיסמה שנכתבה על חשבון זר.
  if (!AUTH.user || AUTH.user.client_id !== _u.client_id) { toast(MSG_USER_SWITCHED_MID, null, 'bad'); return; }
  try { upd = await writeUser(_u.client_id, updObj); }
  catch (e2) { toast(MSG_OFF_USER_WRITE, null, 'off'); return; }
  if (upd && upd.error) { toast(MSG_PASS_UPDATE_FAIL + errMsg(upd.error), null, 'bad'); return; }
  // טבלת המשתמשים אינה בשכבת הדחיפה — בלי קידום אות הבדיקה המחזורית השינוי אינו נראה במכשירים אחרים.
  await hrTouchLastChanged();
  // בלי זה הטביעה במטמון נשארת של הסיסמה הישנה, והכניסה האופליין מקבלת את הישנה ודוחה את החדשה.
  try {
    usersSaveOne({ client_id: _u.client_id, username: _u.username, full_name: _u.full_name,
                   role: _u.role, active: true,
                   pass_salt: made.pass_salt, pass_fp: made.pass_fp });
  } catch (e3) {}
  // אין ניקוי שדות — closeModal מרוקן את גוף חלון הדו-שיח.
  closeModal();
  if (made.pass_fp) toast(MSG_PASS_UPDATED_X, null, 'good');
  else toast(MSG_PASS_UPDATED_NO_FP, null, 'warn');
}

async function renderUsersList() {
  var el = document.getElementById('users-list');
  if (!el) return;
  // קודם מהמכשיר (מראת המשתמשים), ואחר כך מהענן — בלי «טוען» כשיש מה להראות
  var local = usersGet().slice().sort(function (a, b) {
    var x = a.sort == null ? Infinity : a.sort, y = b.sort == null ? Infinity : b.sort;
    return x - y || String(a.full_name || '').localeCompare(String(b.full_name || ''), 'he');
  });
  // הפעמונים והמכשירים — גם הם מהמכשיר תחילה (USERS_CACHE), ומתעדכנים מהענן כמו שאר הרשימה
  _cacheRead();
  el.innerHTML = local.length ? _usersHTML(local) : '<div class="ld">טוען...</div>';
  // לא var {data} = await — פירוק בולע את res.error, וכשל רשת היה מוצג כ«אין משתמשים».
  // שלוש המשיכות במקביל: המשתמשים · הפעמונים (מהשער) · המכשירים (hr_devices, למנהל בלבד)
  // הסדר נשמר ב-hr_users.sort ומסתנכרן — סדר שנשמר במכשיר בלבד שונה בכל מכשיר.
  var got = await Promise.all([
    netTimeout(S.SB.from('hr_users').select(AUTH_USER_COLS.join(','))
      .order('sort', { ascending: true, nullsFirst: false }).order('full_name'))
      .catch(function (e) { return { error: { message: (e && e.message) || 'timeout' } }; }),
    pushDevices().catch(function () { return null; }),
    netTimeout(S.SB.from('hr_devices').select('device,user_key,status,devname,ip,org,city,first_at,last_at,note'))
      .catch(function () { return null; })
  ]);
  var res = got[0];
  if (got[1] && typeof got[1] === 'object') _devs = got[1];
  var dv = got[2];
  if (dv && !dv.error && Array.isArray(dv.data)) _wl = dv.data;
  _cacheWrite();
  // החלון «מכשירים» שפתוח — מתעדכן, אלא אם מקלידים בו שם
  if (!(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('wl-in'))) _wlModalRefresh();
  if (!res || res.error || !Array.isArray(res.data)) {
    if (local.length) { toast(MSG_PULL_STALE, null, 'off'); return; }
    var em = (res && res.error) ? errMsg(res.error) : MSG_NO_LINK;
    el.innerHTML = '<div class="load-err ld">' + stIcon('bad') + 'לא ניתן לטעון את רשימת המשתמשים' +
      '<div class="load-err-detail">' + esc(em) + '</div>' +
      '<button data-act="users-render" class="retry-btn">ניסיון נוסף</button></div>';
    return;
  }
  var data = res.data;
  if (!data.length) { el.innerHTML = '<div class="ld">אין משתמשים</div>'; return; }
  usersSaveAll(data);
  // גרירה או עריכה שהתחילו בזמן המשיכה — הציור נדחה
  if (el.querySelector('.dragging') || el.contains(document.activeElement)) return;
  el.innerHTML = _usersHTML(data);
}

var _devs = {};
var _wl = null;
// מטמון המסך במכשיר — הפעמונים והמכשירים של כל משתמש; הציור הראשון ממנו, בלי להמתין לרשת
var USERS_CACHE = 'hr_users_screen';
function _cacheRead() {
  try { var c = JSON.parse(lsGet(USERS_CACHE) || 'null'); if (c) { if (c.devs) _devs = c.devs; if (Array.isArray(c.wl)) _wl = c.wl; } } catch (e) { /* */ }
}
function _cacheWrite() { try { lsSet(USERS_CACHE, JSON.stringify({ devs: _devs, wl: _wl })); } catch (e) { /* */ } }
function _wlWhen(t) {
  try { var d = new Date(t); return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  catch (e) { return ''; }
}
function _wlLabel(d) { return d.note || d.devname || d.device; }
function _wlOf(uid) {
  return (_wl || []).filter(function (d) { return d.user_key === String(uid) && d.status !== 'blocked'; }).sort(function (a, b) {
    return (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || String(_wlLabel(a)).localeCompare(String(_wlLabel(b)), 'he');
  });
}
// כפתור המכשירים — בין הפעמון לעיפרון; ממתין — נקודה על האייקון
function _wlBtnHTML(uid) {
  var rows = _wlOf(uid), pend = rows.some(function (d) { return d.status === 'pending'; });
  return '<button data-act="dev-open" data-uid="' + esc(String(uid)) + '" class="ua-dev' + (pend ? ' has-pend' : '') + '" aria-label="מכשירים" title="' +
    (pend ? 'מכשיר ממתין לאישור' : 'מכשירים · ' + rows.length) + '">' + icon('devices') + '</button>';
}
// החלון «מכשירים» של משתמש — לפי הא״ב (ממתינים ראשונים): שם שנערך במקום · הפרטים · אישור וחסימה, או ביטול האישור
var _wlUid = null;
function openDevices(uid) {
  _wlUid = String(uid);
  var u = usersGet().filter(function (x) { return String(x.client_id) === _wlUid; })[0];
  openModal('מכשירים' + (u ? ' — ' + u.full_name : ''), _wlModalHTML(_wlUid), '', icon('devices'));
}
function _wlModalHTML(uid) {
  var rows = _wlOf(uid);
  if (!_wl) return '<p class="wl-empty">הרשימה אינה זמינה בלי חיבור.</p>';
  if (!rows.length) return '<p class="wl-empty">אין מכשירים למשתמש הזה.</p>';
  return '<div class="wl">' + rows.map(function (d) {
    var pend = d.status === 'pending';
    var where = [d.org, d.city].filter(Boolean).join(' · ');
    var a = ' data-dev="' + esc(d.device) + '" data-uid="' + esc(d.user_key) + '"';
    return '<div class="wl-row' + (pend ? ' is-pend' : '') + '">' +
      '<div class="wl-name"><input class="wl-in" data-kent data-chg="dev-name"' + a + ' value="' + esc(_wlLabel(d)) + '" aria-label="שם המכשיר">' +
        '<small>' + esc([d.devname, d.device, where, _wlWhen(d.last_at)].filter(Boolean).join(' · ')) + '</small></div>' +
      (pend
        ? '<button class="btn sm wl-ok" data-act="dev-set"' + a + ' data-st="approved">' + icon('check') + 'אישור</button>' +
          '<button class="btn sm wl-no" data-act="dev-set"' + a + ' data-st="blocked">' + icon('close') + 'חסימה</button>'
        : '<span class="wl-tag">מאושר</span><button class="wl-x" data-act="dev-set"' + a + ' data-st="pending" aria-label="ביטול האישור" title="ביטול האישור">' + icon('close') + '</button>') +
      _wlDelHTML(a) +
      '</div>';
  }).join('') + '</div>';
}
function _wlModalRefresh() {
  var b = document.getElementById('modal-body');
  if (_wlUid && b && b.querySelector('.wl, .wl-empty')) b.innerHTML = _wlModalHTML(_wlUid);
}
// שם המכשיר — note בלבד; הפרטים הטכניים אינם נערכים
async function setDeviceName(el) {
  var device = el.getAttribute('data-dev'), uid = el.getAttribute('data-uid'), name = String(el.value || '').trim().slice(0, 80);
  if (!navigator.onLine) { toast(MSG_OFF_USER_WRITE, null, 'off'); return; }
  var res;
  try { res = await netTimeout(S.SB.from('hr_devices').update({ note: name || null }).eq('device', device).eq('user_key', uid)); }
  catch (e) { res = { error: e }; }
  if (res && res.error) { toast(MSG_ACTION_FAILED + errMsg(res.error), null, 'bad'); return; }
  (_wl || []).forEach(function (d) { if (d.device === device && d.user_key === uid) d.note = name || null; });
  _cacheWrite();
  toast('השם נשמר', null, 'good');
}
// הסרה — המכשיר יורד מהרשימות; ניסיון חוזר ממנו — ממתין לאישור, כמו מכשיר חדש
function _wlDelHTML(a) { return '<button class="wl-x" data-act="dev-del"' + a + ' aria-label="הסרה" title="הסרה">' + icon('del') + '</button>'; }
async function removeDevice(device, uid) {
  if (!(await ask('הסרת המכשיר', 'המכשיר יירד מהרשימה, וניסיון כניסה ממנו יחזור כממתין לאישור.', 'הסרה', 'del', null, true))) return;
  if (!navigator.onLine) { toast(MSG_OFF_USER_WRITE, null, 'off'); return; }
  var res;
  try { res = await netTimeout(S.SB.from('hr_devices').delete().eq('device', device).eq('user_key', uid)); }
  catch (e) { res = { error: e }; }
  if (res && res.error) { toast(MSG_ACTION_FAILED + errMsg(res.error), null, 'bad'); return; }
  _wl = (_wl || []).filter(function (d) { return !(d.device === device && d.user_key === uid); });
  _cacheWrite();
  _wlModalRefresh();
  renderUsersList();
}
function _wlBlockedHTML() {
  if (!_wl) return '';
  var rows = _wl.filter(function (d) { return d.status === 'blocked'; });
  if (!rows.length) return '';
  return '<details class="wl-blk"><summary>מכשירים חסומים · ' + rows.length + '</summary>' + rows.map(function (d) {
    return '<div class="wl-row"><div class="wl-name">' + esc(d.note || d.devname || d.device) + '<small>' + esc(d.device + ' · ' + (d.devname || '')) + '</small></div>' +
      _wlDelHTML(' data-dev="' + esc(d.device) + '" data-uid="' + esc(d.user_key) + '"') + '</div>';
  }).join('') + '</details>';
}
// אישור · חסימה · ביטול אישור — עדכון השורה במסד (המנהל בלבד, RLS), והרשימה נמשכת מחדש
async function setDeviceStatus(device, uid, st) {
  if (!navigator.onLine) { toast(MSG_OFF_USER_WRITE, null, 'off'); return; }
  var patch = { status: st, approved_at: st === 'approved' ? new Date().toISOString() : null, approved_by: AUTH.user ? AUTH.user.full_name : null };
  var res;
  try { res = await netTimeout(S.SB.from('hr_devices').update(patch).eq('device', device).eq('user_key', uid)); }
  catch (e) { res = { error: e }; }
  if (res && res.error) { toast(MSG_ACTION_FAILED + errMsg(res.error), null, 'bad'); return; }
  (_wl || []).forEach(function (d) { if (d.device === device && d.user_key === uid) d.status = st; });
  _cacheWrite();
  _wlModalRefresh();
  renderUsersList();
}
function _usersHTML(data) {
  var cnt = document.getElementById('users-count');
  if (cnt) cnt.textContent = usersCount(data);
  return data.map(function(u) {
    var roleClass = 'role-'+u.role;
    var roleLabel = AUTH.ROLE_LABELS[u.role] || u.role;
    var activeCls = u.active ? '' : ' is-inactive';
    return '<div class="ur'+activeCls+'" data-drag="user" data-id="'+esc(u.client_id)+'" data-sort="'+esc(u.sort == null ? '' : u.sort)+'">' +
      '<span class="grip" data-grip aria-hidden="true">⠿</span>' +
      '<div class="ur-name">'+esc(u.full_name)+'<br><small class="user-handle">@'+esc(u.username)+'</small></div>' +
      '<span class="ur-role '+esc(roleClass)+'">'+esc(roleLabel)+'</span>' +
      bellHTML(u.notify, _devs[u.client_id]) +
      '<div class="ua">' + _wlBtnHTML(u.client_id) +
        '<button data-act="user-edit" data-uid="'+esc(u.client_id)+'" data-uname="'+esc(u.full_name)+
        '" data-uusername="'+esc(u.username)+'" data-urole="'+esc(u.role)+'" data-unotify="'+(u.notify?'1':'')+'" aria-label="עריכה" title="עריכה">'+icon('edit')+'</button>' +
        '<button data-act="user-toggle" data-id="'+esc(u.client_id)+'" data-active="'+(u.active?'1':'0')+'" title="'+(u.active?'השבת':'הפעל')+'" aria-label="'+(u.active?'השבת':'הפעל')+'" class="'+(u.active?'ua-off':'ua-on')+'">'+icon('power')+'</button>' +
      '</div>' +
    '</div>';
  }).join('') + _wlBlockedHTML();
}

// השחרור כותב sort לכל שורה שהשתנתה, ב-writeUser — הסדר נגזר מה-DOM הסופי, והרשימה נמשכת מחדש מהרשת.
// שורה שכתיבתה נכשלה — הרשימה נמשכת מחדש ומראה את הסדר שבענן.
async function usersDragApply(list, kind) {
  var rows = Array.prototype.filter.call(list.children, function (x) { return x.getAttribute('data-drag') === kind; });
  var ids = dragOrder(list, kind, 'data-id'), was = {}, i, n = 0, bad = null;
  rows.forEach(function (x) { was[x.getAttribute('data-id')] = x.getAttribute('data-sort'); });
  if (!navigator.onLine) { toast(MSG_OFF_USER_WRITE, null, 'off'); renderUsersList(); return; }
  for (i = 0; i < ids.length; i++) {
    if (was[ids[i]] === String(i + 1)) continue;
    var res;
    try { res = await writeUser(ids[i], { sort: i + 1 }); } catch (e) { res = { error: e }; }
    if (res && res.error) { bad = res.error; break; }
    n++;
  }
  if (n) await hrTouchLastChanged();
  if (bad) toast(MSG_ACTION_FAILED + errMsg(bad), null, 'bad');
  renderUsersList();
}
dragDef('user', usersDragApply);

export { addAbsenceReason, changeMyPassword, myPasswordModal, openAddUser, openEditUser,
         renderSettings, renderUsersList, saveAbsenceReasons, savePerms, saveUser, openDevices, removeDevice, setDeviceName, setDeviceStatus, USERS_CACHE,
         screenSettingsHTML, showSettingsHome, showSettingsModule,
         toggleUserActive };
