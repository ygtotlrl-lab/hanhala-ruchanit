// app/main.js — העלייה, הניווט, מפת הפעולות ובורר התאריך העברי
import { MSG_OFF_USER_WRITE, appConfigure, dayIso, dayNoon, getDeviceId,
         netTimeout } from '../core/util.js';
import { ctxEpoch, ctxStale, eraKeys, pendCount,
         plStampRead, runSave, sbWatch } from '../core/sync.js';
import { lsOpen } from '../core/storage.js';
import { exportConfigure } from '../core/export.js';
import { logAwait } from '../core/log.js';
import { bootRun } from '../core/boot-run.js';
import { MIRROR, mirrorKey, mirrorTables } from '../core/mirror.js';
import { authUsersTable, lkReset, sessActive, sessGet, sessSet,
         usersSanitize } from '../core/auth.js';
import { actWire, alertClose, closeAsk, closeModal, comboInput, comboMore, comboPick, dragCancel, dragDown, dragMove, dragUp, esc,
         modalDismiss, openModal, swApply, swHideUpdate, toast } from '../core/ui.js';
import { HEB_DOW, hebDayLabel, hebToGreg, hebYearInfo } from '../core/hebrew.js';
import { HR_EXPORT_FONTS, HR_MIRROR_TABLES, HR_ORG, HR_PERMS_KEY, HR_SET_FLAT, KV_TABLE, MSG_ACCESS_LIMITED, MSG_SOON_TITLE, MSG_TABLES_MISSING, PEND_KV_PREFIX, PK_SET, PUSH_TABLES } from './constants.js';
import { AUTH, S, shell } from './state.js';
import { icon } from './icons.js';
import { _hrMarkSynced, canAccess, canEdit, hrLocalRecs, hrPullFromCloud, hrPushToCloud, hrSendMarks, hrSendRecs, hrSetRows, hrSetSend, hrSyncNow, hrWriteFail, modalOpen, uiShown } from './domain.js';
import { _hcFmt, _hcH, _hcMN, _hcYL } from './domain.hebdate.js';
import { HR_PER, hrFirstMonthKey, hrKeyParts, hrMonthKey, hrMonthKeyAdd } from './domain.periods.js';
import { loadAttend, screenAttendHTML } from './screens/attend.js';
import { loadDash, refreshDashStats, screenHomeHTML } from './screens/home.js';
import { closeUserMenu, confirmSwitch, doLogin, doLogout, onAfterLogin, hrHandoffResume, hrHandoffSave, loadPerms, screenLoginHTML,
         switchUserEl, toggleUserMenu } from './screens/login.js';
import { addAbsenceReason, changeMyPassword, myPasswordModal, openAddUser, openEditUser,
         renderSettings, renderUsersList, saveAbsenceReasons, savePerms, saveUser, openDevices, removeDevice, setDeviceName, setDeviceStatus, USERS_CACHE,
         screenSettingsHTML, showSettingsHome, showSettingsModule,
         toggleUserActive } from './screens/settings.js';
import { loadSleep, screenSleepHTML } from './screens/sleep.js';
import { loadReports, renderReports, rpExport, rpNav, rpFillOne, rpOpenFill, rpResetOpen, rpSetCls, rpToggleSec, screenReportsHTML } from './screens/reports.js';
import { addContactGroup, addContactRow, contactsCopyLink, contactsView, saveContacts } from './screens/contacts.js';
import { enrollAddStudent, enrollCopy, enrollDelete, enrollFieldAdd, enrollFile, enrollImgUpload, enrollResponses, enrollSave, enrollSettings, enrollTrack, enrollTrackAdd, enrollView, enrollYear, enrollOpenRow, enrollSearch } from './screens/enroll.js';
import { intakeAddStudent, intakeCopy, intakeDelete, intakeFieldAdd, intakeFile, intakeItemAdd, intakeItemDocClear,
         intakeResponses, intakeSave, intakeSettings, intakeTrack, intakeTrackAdd, intakeUpload, intakeView, intakeYear, intakeOpenRow, intakeSearch } from './screens/intake.js';
import { meetingBlockAdd, meetingCopy, meetingFlyerDel, meetingFlyerUpload, meetingDelete, meetingResponses, meetingSave, meetingSettings,
         meetingMode, meetingNew, meetingNewMake, meetingSearch, meetingView, meetingYear } from './screens/meeting.js';
import { fcChipAdd, fcChipDel, fcToggle, renderForms, screenFormsHTML } from './screens/forms.js';
import { renderStats, screenStatsHTML, statsNav, statsOpen } from './screens/stats.js';
import { DKEY, GATE_KEY, gateToken } from './gate.js';
import { PUSH_ACTIONS, pushModal } from '../core/push.js';
import { usageHeaders } from '../core/usage.js';
import { CLOCK_ACTIONS, clockFilePicked } from './screens/clock.js';
import { deleteFileEvent, fileScanPicked, openStudentFile, saveFileEvent } from './screens/file.js';
import { hrExamCamera, hrExamSetField, hrExamSetGrade, hrExamUpload, hrOpenFile } from './domain.exam.js';
import { MANAGE_PICK, cancelSingleAbsence, doYearTransition, editStudent, filterClass, importStudentsFromFile, openAttendanceEdit, openManageListDlg, openStatusForm, openStatusHistory, openStatusPickerModal, printStudents, confirmDeactivate, renderPickList, renderStudents, saveStudent, saveStudentStatus, screenStudentsHTML, setStudentActive, stClassChanged } from './screens/students.js';
import { HR_STREAMS, hrRenderTodaySessions } from './domain.sessions.js';
import { hrFixApply, hrFixKeep, hrFixOpen, hrFixPaint } from './domain.fix.js';
import { hrCancelStudentStatusFromReg, hrClearMark, hrCloseSession, hrConfirmLate, hrEditSession, hrExamToSheet,
         hrFillSessionBtns, hrOpenSession, hrRenderStudents, hrSetLateMin, hrSetMark, hrSetNote,
         hrRegHTML, hrRegLateOk, hrRegLoad, hrShowTab } from './domain.reg.js';
import { hrArcEdit, hrDeleteSession, hrExportConfirm, hrShowExportDialog } from './domain.arc.js';
import { hrAddSessionRow, hrAddTreat, hrAddTreatRow, hrDeleteTreat, hrEditMark, hrRenderSettings,
         hrRenderSupervision, hrSaveSettingsCfg, hrSupDetail, hrSupEditMarkDlg, hrSupLateDlg,
         hrSupNav } from './domain.sup.js';

// ── החיווט ──
// החיווט נמסר בשומרי קריאה — ה-CFG מוגדרים בהמשך, והשומר קורא אותם בזמן הקריאה ולא בזמן המסירה.
appConfigure({
  get LOG_CFG() { return LOG_CFG; },
  get DEV_CFG() { return DEV_CFG; },
  get DOM_ACTIONS() { return DOM_ACTIONS; },
  get ERA_CFG() { return ERA_CFG; },
  get LK_CFG() { return LK_CFG; },
  get LS_CFG() { return LS_CFG; },
  get MIRROR_CFG() { return MIRROR_CFG; },
  get PEND_CFG() { return PEND_CFG; },
  get PL_CFG() { return PL_CFG; },
  get NOTIFY_CFG() { return NOTIFY_CFG; },
  get PUSH_CFG() { return PUSH_CFG; },
  get RTY_CFG() { return RTY_CFG; },
  get USER_CFG() { return USER_CFG; },
  get saveRefresh() { return saveRefresh; },
  // רענון העדכון — גם האוטומטי — אינו מוציא: המשתמש נמסר לפניו
  get swBeforeReload() { return hrHandoffSave; }
});

var MIRROR_CFG = {
  prefix: self.APP.prefix + 'mirror_',
  tables: function () { return HR_MIRROR_TABLES; },
  noPush: [{ t: 'hr_users',       via: 'writeUser',  adds: 'secret' }],
  empty:  function () { return null; },
  clean:  function (t, rows) { return t === authUsersTable() ? usersSanitize(rows) : rows; },
  fail:   function (where, e) { hrWriteFail(where, e); },
};

var LS_CFG = {
  // cachePrefix נגזר משם האפליקציה שבתצורה ולא מקידומת האחסון — שם אחסון שישתנה היה מחזיר רשימה ריקה, והבאנר היה חוזר בכל טעינה.
  cachePrefix: self.APP.id + '-',
  logKey: 'hr_ls_log',
  // חובה בתחילית האפליקציה — ה-origin משותף, וסימן בלי תחילית נדרס בכל דחייה.
  dismissKey: 'hr_sw_dismissed',
  // מפתח שאינו במרשם נמחק בעלייה — ובהם האסימון של השער (GATE_KEY): בלעדיו כל עדכון היה מחייב כניסה מחדש לתגובות;
  // ומפתח המכשיר של הרשימה הלבנה (DKEY): בלעדיו המכשיר המאושר נחסם בכניסה הבאה.
  keys: function () {
    return [LS_CFG.logKey, LS_CFG.dismissKey, DEV_CFG.key, PEND_CFG.key,
            LOG_CFG.logQueueKey, HR_PERMS_KEY, GATE_KEY, DKEY, USERS_CACHE]
      .concat(eraKeys(), mirrorTables().map(mirrorKey),
              Object.keys(HR_SET_FLAT).map(function (k) { return HR_SET_FLAT[k]; }));
  }
};

// logQueueKey נשאר hr_login_log_queue — מכשיר שתורו ממתין תחת השם הזה היה מאבד אותו במחיקת המפתחות שאינם במרשם.
var LOG_CFG = {
  client: function () { return S.SB; },
  logQueueKey: 'hr_login_log_queue',
  device: function () { try { return getDeviceId(); } catch (e) { return null; } },
  user: function () { try { return (AUTH.user && AUTH.user.full_name) ? AUTH.user.full_name : null; } catch (e) { return null; } }
};

var PEND_CFG = {
  key: 'hr_pending',
  marks: function () {
    return [PK_SET].concat(Object.keys(PEND_KV_PREFIX).map(function (k) { return PEND_KV_PREFIX[k]; }));
  },
  // המסכים שמציירים pendTag אידמפוטנטיים וכותבים לאלמנטים קבועים גם כשהמסך מוסתר — כשל באחד אינו מפיל את השאר.
  redraw: function () {
    try { renderStudents(); } catch (e) { }
    Object.keys(HR_STREAMS).forEach(function (k) { try { hrRenderTodaySessions(HR_STREAMS[k]); } catch (e) { } });
  }
};

var RTY_CFG = {
  flush:   function () { return hrPushToCloud(); },
  pending: function () { try { return pendCount() > 0; } catch (e) { return false; } },
};

// אין להוסיף כאן הודעה — חלון האזהרה של הליבה הוא ההודעה, ונוסח שני נבדל ממנו בשקט.
var LK_CFG = {
  active: function () { return sessActive(); },
  lock:   function () { doLogout(); },
};

// החותמת בטבלת ההגדרות ונכתבת רק דרך plTouch — גם מכתיבת משתמש, ב-hrTouchLastChanged().
// ok() היא חותמת תצוגה בלבד.
var PL_CFG = {
  every:  3000,
  active: function () { return sessActive(); },
  seen:   function () { return S._hrLastTs; },
  note:   function (ts) { S._hrLastTs = ts; },
  ok:     function () { _hrMarkSynced(); },
  pull:   function () { return hrPullFromCloud(); },
  client: function () { return S.SB; },
  table:  function () { return KV_TABLE; },
};

// טבלאות הבן — שורת סימון נדחפת כפי שהיא במראה, בחותמת משלה.
// hr_report_vals · hr_file_events — שורה שטוחה לכל שדה בגיליון ולכל אירוע בתיק, נדחפת כפי שהיא במראה כמו שורות הבן.
var HR_MARK_TABLES = { hr_marks: 1, hr_sleep_marks: 1, hr_exam_marks: 1, hr_report_vals: 1, hr_file_events: 1 };

// ההתראות במכשיר (core/push.js) — המשתמש מזוהה מול שער ההתראות באסימון של שער השרת
var NOTIFY_CFG = {
  auth: async function () { return { body: { token: await gateToken() } }; },
  user: function () { return AUTH.user; }
};

var PUSH_CFG = {
  tables: PUSH_TABLES,
  chunk:  500,
  delay:  400,
  // ctx הוא המערך שהכותב כבר מחזיק, ובלעדיו העותק שבמראה — מחזור בלי קלט הוא «אין ראיה», וההגדרות היו נשארות ממתינות.
  rows:   function (t, ctx) {
    if (t === KV_TABLE) return hrSetRows();
    if (HR_MARK_TABLES[t]) return MIRROR[t] || [];
    return Array.isArray(ctx) ? ctx : hrLocalRecs(t);
  },
  key:    function (t, row) {
    if (t === KV_TABLE) return row ? PK_SET + row.key : null;
    var pk = PEND_KV_PREFIX[t];
    return (pk && row && row.client_id != null) ? (pk + row.client_id) : null;
  },
  send:   function (t, rows) {
    if (t === KV_TABLE) return hrSetSend(rows);
    return HR_MARK_TABLES[t] ? hrSendMarks(t, rows) : hrSendRecs(t, rows);
  },
  run:    function () { hrPushToCloud(); },
};

var ERA_CFG = {
  prefix: self.APP.prefix,
  client: function () { return S.SB; },
  table:  function () { return KV_TABLE; },
  refresh: function () { return hrSyncNow(); },
  log:    function (action, entries) { return logAwait(action, entries); }
};

var DEV_CFG = { key: 'hr_device_id' };

// רשומה מקומית ממתינה לסנכרון מנצחת בלי תלות בחותמת — אין להסיר את isPending: החותמת בענן מאוחרת מעריכה שטרם עלתה, והעריכה נמחקת בשקט.
// המחיר המודע: מכשיר שנותק זמן רב דורס בעלייתו עריכה מרוחקת חדשה יותר — והרשומה מתריעה כל אותו זמן.
// USER_CFG: מה שנבדל — הלקוח, הטבלה, הודעת הניתוק ומה שאחרי התשובה; הכתיבה עצמה משותפת.
var USER_CFG = {
  ready: function () { return !!S.SB && navigator.onLine; },
  // ההודעה נקראת בזמן הקריאה ולא בהשמה — הקבוע מוצהר מאוחר יותר בקובץ, וקריאה בהשמה נותנת undefined.
  offMsg: function () { return MSG_OFF_USER_WRITE; },
  from: function () { return S.SB.from(authUsersTable()); },
  run: function (q) { return netTimeout(q); },
  revalidated: function (row) {
    AUTH.user = row;
    AUTH.offlineLogin = false;
    try { loadPerms(); } catch (e) { console.warn('[perms] loadPerms', e); }
  },
  logout: function (msg) { toast(msg, null, 'bad'); doLogout(); },
  // התשובה מוחזרת כפי שהיא — הקוראים בודקים res.error ומרעננים את המטמון בעצמם.
  after: function (res) { return res; }
};

document.title = self.APP.name;

// המבחנים — הזרם השלישי, באותו מסך כמו הסדרים והשינה.
function screenExamsHTML() { return hrRegHTML(HR_STREAMS.exams); }

function mountView() {
  var v = document.getElementById('view');
  if (!v) { console.error('[ui] אין מיכל תוכן — #view'); return; }
  v.innerHTML = screenLoginHTML() + screenHomeHTML() +
    screenStudentsHTML() +
    screenAttendHTML() +
    screenReportsHTML() +
    screenSleepHTML() +
    screenExamsHTML() +
    screenFormsHTML() +
    screenStatsHTML() +
    screenSettingsHTML();
}

// AUTH.user הוא חלון אל מודול הסשן, שבזיכרון בלבד — שדה רגיל כאן הוא מסלול שדרכו הסשן נכתב לדיסק.
// {id, username, full_name, role}
Object.defineProperty(AUTH, 'user', { get: sessGet, set: sessSet, enumerable: true });

// האחסון נפתח לפני כל קריאה ממנו — אחרי שה-CFG הוגדרו, כי המרשם קורא אותם.
await lsOpen();
mountView();

// סוג המכשיר בכל בקשה למסד — מדידת השימוש (sh_history.devkind)
S.SB=sbWatch(supabase.createClient(self.APP.supabase.url,self.APP.supabase.key,{ global: { headers: usageHeaders() } }));

// ── הרישום ב-shell ──
// לפני כל אינטראקציה — מסך שמרנדר מסך אחר, והתחום שמנווט, עוברים דרכו.
shell.showPage = showPage;
shell.showDenied = showDenied;
shell.showPageInternal = showPageInternal;
shell.hdrTitle = hdrTitle;
shell.renderStudents = renderStudents;
shell.hrRenderSupervision = hrRenderSupervision;
shell.hrRenderSettings = hrRenderSettings;
shell.hrRenderStudents = hrRenderStudents;
shell.hrPullDraw = hrPullDraw;
shell.hrFixPaint = hrFixPaint;

// הייצוא — שם המוסד, הסמל הלבן לפס העליון של המסמך, וגופני האפליקציה (מוטמעים במסמך).
exportConfigure({ org: HR_ORG, logo: 'app/img/logo-white.png', fonts: HR_EXPORT_FONTS });

// שם המסך בפס העליון, ליד הסמל — בכל המסכים, גם בראשי.
// במסך ההגדרות — שם החלק שנפתח בו (shell.hdrTitle מ-showSettingsModule).
var PAGE_TITLES = { home: 'ראשי', students: 'מצבת התלמידים', reports: 'גיליונות ציונים והנהגה', forms: 'טפסים',
                    settings: 'הגדרות מערכת', stats: 'סטטיסטיקה' };
function hdrTitle(t) {
  var h = document.querySelector('header'), el = document.getElementById('hdr-page');
  if (!h || !el) return;
  el.textContent = t || '';
}
function showPageInternal(pg) {
  hdrTitle(PAGE_TITLES[pg] || (HR_STREAMS[pg] && HR_STREAMS[pg].title) || '');
  document.querySelectorAll('.pg').forEach(function(p){p.classList.remove('on');});
  document.querySelectorAll('[data-pg]').forEach(function(b){b.classList.remove('on');});
  var pgEl=document.getElementById('pg-'+pg);
  if(pgEl) pgEl.classList.add('on');
  // שני הסרגלים — העליון (מסך רחב) והתחתון (טלפון); הראשון שנמצא היה העליון בלבד, והתחתון נשאר בלי לשונית פעילה
  document.querySelectorAll('.nb[data-pg="'+pg+'"], .bn[data-pg="'+pg+'"]').forEach(function(b){b.classList.add('on');});
}

var UNDER_CONSTRUCTION = [];

function showPage(pg) {
  if (pg === 'home') { showPageInternal('home'); loadDash(); return; }
  if (!AUTH.user) { return; }
  if (UNDER_CONSTRUCTION.indexOf(pg) !== -1) { showConstruction(); return; }
  if (!canAccess(pg)) { showDenied(); return; }
  if (pg === 'reports') rpResetOpen();
  showPageInternal(pg);
  renderPage(pg);
}

// מעבר מסך ורענון אחרי שמירה מציירים אותו מסך — ולכן ניתוב הציור בנקודה אחת.
function renderPage(pg) {
  if (pg === 'students' && typeof renderStudents === 'function') renderStudents();
  if (pg === 'settings') renderSettings();
  if (pg === 'attend') loadAttend();
  if (pg === 'exams') hrRegLoad(HR_STREAMS.exams);
  if (pg === 'reports') loadReports();
  if (pg === 'sleep') loadSleep();
  if (pg === 'forms') renderForms();
  if (pg === 'stats') renderStats();
}

// רענון אינו ניווט — אין לקרוא כאן ל-showPage: שמירה שמנווטת מוציאה את המשתמש ממקומו.
function saveRefresh() {
  var on = document.querySelector('.pg.on');
  if (on && on.id) renderPage(String(on.id).replace(/^pg-/, ''));
}

// גבולות הבורר — מהחודש הראשון שבו תלמיד כלשהו פעיל (תקופות הפעילות), ועד היום;
// באישורים (sfmF · sfmT) — עד סוף שנת הלימודים, כי אישור ניתן מראש.
function _hcBounds(pfx){
  var tod=_hcH(new Date()), max;
  if(pfx==='sfmF'||pfx==='sfmT'){var ml=(hebYearInfo(tod.hy)||{ml:[]}).ml;max={hy:tod.hy,mi:ml.length-1,day:ml[ml.length-1]||30};}
  else max=tod;
  return {min:hrFirstMonthKey(),max:max,maxKey:hrMonthKey(max.hy,max.mi)};
}

function _hcNav(pfx,dir){
  var v=S._hcVw[pfx]||_hcH(new Date()),k=hrMonthKeyAdd(hrMonthKey(v.hy,v.mi),dir),b=_hcBounds(pfx);
  if(!k||k<b.min||k>b.maxKey)return;
  var p=hrKeyParts(k);
  S._hcVw[pfx]={hy:p.hy,mi:p.mi};_hcDraw(pfx);}

function _hcDraw(pfx){
  var v=S._hcVw[pfx],b=hebYearInfo(v.hy);if(!b)return;
  var pop=document.getElementById(pfx+'_pop');if(!pop)return;
  var mlen=b.ml[v.mi],fdow=hebToGreg(v.hy,v.mi,1).getDay();
  var selIso=(document.getElementById(pfx+'_iso')||{}).value;
  var selH=selIso?_hcH(dayNoon(selIso)):null;
  var todH=_hcH(new Date());
  var bs='hc-nav';
  var bnd=_hcBounds(pfx),vk=hrMonthKey(v.hy,v.mi);
  var pk=hrMonthKeyAdd(vk,-1),nk=hrMonthKeyAdd(vk,1);
  var hasPrev=!!pk&&pk>=bnd.min,hasNext=!!nk&&nk<=bnd.maxKey;
  var lastDay=vk===bnd.maxKey?bnd.max.day:99;
  // בגריד RTL התא הימני הוא יום ראשון, ולכן מספר התאים הריקים הוא fdow.
  var rtlOffset=fdow;
  var h='<div class="hc-cal">';
  // חץ ימני — החודש הקודם, שמאלי — הבא
  h+='<div class="hc-head">';
  h+='<button data-act="hc-nav" data-pfx="'+esc(pfx)+'" data-dir="-1" class="'+bs+(hasPrev?'':' hc-nav-off')+'"'+(hasPrev?'':' disabled')+' aria-label="החודש הקודם">'+icon('prev')+'</button>';
  h+='<span class="hc-month">'+_hcMN(v.hy)[v.mi]+'&nbsp;'+_hcYL(v.hy)+'</span>';
  h+='<button data-act="hc-nav" data-pfx="'+esc(pfx)+'" data-dir="1" class="'+bs+(hasNext?'':' hc-nav-off')+'"'+(hasNext?'':' disabled')+' aria-label="החודש הבא">'+icon('next')+'</button>';
  h+='</div>';
  h+='<div class="hc-dow-row">';
  ['א','ב','ג','ד','ה','ו','ש'].forEach(function(x){h+='<div class="hc-dow">'+x+'</div>';});
  h+='</div>';
  h+='<div class="hc-grid">';
  for(var i=0;i<rtlOffset;i++)h+='<div></div>';
  for(var d=1;d<=mlen;d++){
    var isSel=selH&&selH.hy===v.hy&&selH.mi===v.mi&&selH.day===d;
    var isToday=todH.hy===v.hy&&todH.mi===v.mi&&todH.day===d;
    var st=isSel?'hc-day-sel':isToday?'hc-day-today':'hc-day';
    // יום אחרי הגבול — מוצג ואינו נבחר
    if(d>lastDay){h+='<button class="hc-day-btn hc-day hc-day-off" disabled>'+hebDayLabel(d)+'</button>';continue;}
    h+='<button data-act="hc-pick" data-pfx="'+esc(pfx)+'" data-hy="'+v.hy+'" data-mi="'+v.mi+'" data-day="'+d+'" '+
      'class="hc-day-btn '+st+'">'+hebDayLabel(d)+'</button>';
  }
  h+='</div></div>';pop.innerHTML=h;}

function _hcOpen(pfx){
  var pop=document.getElementById(pfx+'_pop');if(!pop)return;
  if(uiShown(pop)){pop.classList.add('hidden');return;}
  document.querySelectorAll('.hc-pop').forEach(function(p){p.classList.add('hidden');});
  var iso=(document.getElementById(pfx+'_iso')||{}).value;
  var vh=iso?_hcH(dayNoon(iso)):_hcH(new Date()),b0=_hcBounds(pfx),vk0=hrMonthKey(vh.hy,vh.mi);
  // נפתח בתוך הגבולות — ערך שמור מחוץ להם נפתח בגבול הקרוב
  if(vk0<b0.min){var pm=hrKeyParts(b0.min);vh={hy:pm.hy,mi:pm.mi};}
  else if(vk0>b0.maxKey){vh={hy:b0.max.hy,mi:b0.max.mi};}
  S._hcVw[pfx]={hy:vh.hy,mi:vh.mi};_hcDraw(pfx);
  // position fixed מחושב מהטריגר — חסין ל-overflow:hidden בהורים; הערכים נכתבים למשתני CSS שהכלל .hc-pop קורא.
  // ולוח שאין לו מקום מתחת לטריגר (מעל שורת הניווט התחתונה) — נפתח מעליו, ובמסך נמוך מדי — צמוד לתחתית הפנויה.
  var trg=document.getElementById(pfx+'_trg');
  pop.classList.remove('hidden');
  if(trg){
    var r=trg.getBoundingClientRect(),h=pop.offsetHeight,nav=document.querySelector('.bottom-nav');
    var nr=nav&&nav.offsetParent!==null?nav.getBoundingClientRect():null;
    var floor=(nr&&nr.top>0?nr.top:window.innerHeight)-8;
    var top=r.bottom+4;
    if(top+h>floor) top=r.top-4-h>=8?r.top-4-h:Math.max(8,floor-h);
    pop.style.setProperty('--pop-top',top+'px');
    pop.style.setProperty('--pop-right',(window.innerWidth-r.right)+'px');
  }}

function _hcPick(pfx,hy,mi,day){
  var g=hebToGreg(hy,mi,day);if(!g)return;
  var iso=dayIso(g);
  var el=document.getElementById(pfx+'_iso');if(el)el.value=iso;
  var lb=document.getElementById(pfx+'_lbl');
  if(lb){
    var lbTxt=_hcFmt(hy,mi,day);
    if(pfx==='sfmF'||pfx==='sfmT'||_hcStream(pfx)){lbTxt='יום '+HEB_DOW[dayNoon(iso).getDay()]+' '+lbTxt;}
    lb.textContent=lbTxt;
  }
  var pop=document.getElementById(pfx+'_pop');if(pop)pop.classList.add('hidden');
  var st=_hcStream(pfx);
  if(st) hrRenderTodaySessions(st);}

// בורר התאריך של מסך רישום — <p>_date של הזרם; רשימת היום שלו נצבעת מחדש בבחירה.
function _hcStream(pfx){
  var ks=Object.keys(HR_STREAMS);
  for(var i=0;i<ks.length;i++){ if(pfx===HR_STREAMS[ks[i]].p+'_date') return HR_STREAMS[ks[i]]; }
  return null;}

function _hcToggle(){
  var btn=document.getElementById('sfmT_btn'),wr=document.getElementById('sfmT_wrap');
  if(!btn||!wr)return;
  var open=!uiShown(wr);
  wr.classList.toggle('hidden',!open);
  btn.classList.toggle('on',open);
  if(open){
    btn.innerHTML=icon('close')+'הסר תאריך סיום';
    var nb=document.getElementById('sfmN_btn'); if(nb) nb.classList.remove('on');
  } else {
    btn.innerHTML=icon('plus')+'הוספת תאריך סיום';
    var isoEl=document.getElementById('sfmT_iso'),tEl=document.getElementById('sfmT_t'),lbl=document.getElementById('sfmT_lbl');
    if(isoEl)isoEl.value='';if(tEl)tEl.value='';if(lbl)lbl.textContent='בחר תאריך עברי';
  }}

document.addEventListener('mousedown',function(e){
  var hit=e.target&&e.target.closest?e.target.closest('[data-pop],[data-pop-trg]'):null;
  var own=hit?(hit.getAttribute('data-pop')||hit.getAttribute('data-pop-trg')):'';
  document.querySelectorAll('[data-pop]').forEach(function(p){
    if(uiShown(p)&&p.getAttribute('data-pop')!==own)p.classList.add('hidden');
  });});

function showConstruction() {
  openModal(MSG_SOON_TITLE,
    '<p class="soon-note">' +
      'מקום זה נמצא בבנייה ויפתח בקרוב.<br>תודה על הסבלנות!</p>',
    '<button data-act="modal-close" class="soon-ok">הבנתי</button>', icon('settings'));
}

function showDenied() {
  openModal(MSG_ACCESS_LIMITED,
    '<p class="md-note-center">אין לך הרשאה לאפשרות זו.<br>פנה למנהל המערכת.</p>',
    '<button class="modal-ok btn" data-act="modal-close">הבנתי</button>', icon('key'));
}

// ── העברת מזהה ל-DOM ──
// ערך שחוזר מ-data-* הוא מחרוזת: idx + dir משרשר, ו-!'false' הוא false — ולכן ההמרה המפורשת כאן.
// מטפל שקורא לפונקציה אסינכרונית מחזיר את ההבטחה — הניתוב משבית את הכפתור לפיה, ואין להסיר את ה-return.
var _hrBack = '';
onAfterLogin(function () {
  var a = _hrBack; _hrBack = '';
  if (!a || !DOM_ACTIONS[a]) return;
  shell.showPage('forms');
  DOM_ACTIONS[a]();
});
var DOM_ACTIONS = {
  'sw-apply':            function (el) { swApply(el); },
  'sw-dismiss':          function () { swHideUpdate(); },
  'reason-row-del':      function (el) { return _hrRemoveRow(el, el.parentNode); },
  // התראות התשתית נבנות ב-JS — לכן הן מנותבות במפה ולא במאזין ישיר על הכפתור.
  'alert-close':         function (el) { alertClose(el); },
  'lk-stay':             function () { lkReset(); },
  'user-toggle': function (el) { return toggleUserActive(el.getAttribute('data-id'),
                                   el.getAttribute('data-active') === '1'); },
  'combo-pick':  function (el) { return comboPick(el); },
  'combo-more':  function (el) { return comboMore(el); },
  'st-activate': function (el) { setStudentActive(el.getAttribute('data-id')); },
  'per-add':     function (el) { HR_PER.addRow(el); },
  'per-remove':  function (el) { HR_PER.removeRow(el); },
  'st-attend':   function (el) { openAttendanceEdit(el.getAttribute('data-id')); },
  'st-edit':     function (el) { editStudent(el.getAttribute('data-id')); },
  'st-history':  function (el) { return openStatusHistory(el.getAttribute('data-id')); },
  'st-file':        function (el) { if (!canAccess('files')) { showDenied(); return; } openStudentFile(el.getAttribute('data-id')); },
  'file-event-save': function () { return saveFileEvent(); },
  'file-event-del': function (el) { deleteFileEvent(el.getAttribute('data-id')); },
  'ct-group-add':   function () { addContactGroup(); },
  'ct-row-add':     function (el) { addContactRow(el); },
  'ct-save':        function () { return saveContacts(); },
  'ct-view':        function () { contactsView(); },
  'ct-copy':        function () { return contactsCopyLink(); },
  'perms-save':     function () { return savePerms(); },
  'rp-nav':         function (el) { rpNav(Number(el.getAttribute('data-dir'))); },
  'rp-cls':         function (el) { rpSetCls(el.getAttribute('data-cls')); },
  'rp-fill':        function (el) { rpOpenFill(el.getAttribute('data-f')); },
  'rp-sec':         function (el) { rpToggleSec(el.getAttribute('data-k')); },
  'rp-export':      function (el) { return rpExport(el.getAttribute('data-id')); },
  'rp-export-all':  function () { return rpExport(null); },
  // page-nav הוא page ועוד סימון הכפתור הפעיל — הסרגל התחתון מסמן, וכפתורי הפנים אינם.
  'page':        function (el) { showPage(el.getAttribute('data-page')); },
  // סטטיסטיקה — הכפתור בראשי פותח את הסוג שלו, והלשונית במסך מחליפה סוג בלי לצאת
  'stats':       function (el) { statsOpen(el.getAttribute('data-k')); showPage('stats'); window.scrollTo(0, 0); },
  'stats-tab':   function (el) { statsOpen(el.getAttribute('data-k'), true); renderStats(); },
  'stats-nav':   function (el) { statsNav(+el.getAttribute('data-dir')); },
  'stats-more':  function (el) { var l = el.previousElementSibling; if (l) l.classList.add('open'); el.remove(); },
  'page-nav':    function (el) {
                   showPage(el.getAttribute('data-page'));
                   document.querySelectorAll('.bn').forEach(function (b) { b.classList.remove('on'); });
                   el.classList.add('on');
                 },
  'modal-close': function () { modalDismiss(); },
  'ask-no':      function () { closeAsk(false); },
  'ask-yes':     function () { closeAsk(true); },
  'manage-pick': function (el) {
                   var f = MANAGE_PICK[el.getAttribute('data-mk')];
                   closeModal();
                   if (f) f();
                 },
  'deact-st-pick': function (el) { confirmDeactivate(el.getAttribute('data-id')); },
  'year-transition-confirm': function () { doYearTransition(); closeModal(); },
  'hc-nav':           function (el) { _hcNav(el.getAttribute('data-pfx'),
                                        Number(el.getAttribute('data-dir'))); },
  'hc-pick':          function (el) { _hcPick(el.getAttribute('data-pfx'),
                                        Number(el.getAttribute('data-hy')),
                                        Number(el.getAttribute('data-mi')),
                                        Number(el.getAttribute('data-day'))); },
  'hc-open':          function (el) { _hcOpen(el.getAttribute('data-pfx')); },
  // closest('[data-act]') מחזיר את הפנימי ביותר — ולכן אין צורך ב-stopPropagation מול השורה העוטפת.
  'toggle-panel':     function (el) {
                        var e = document.getElementById(el.getAttribute('data-panel'));
                        if (e) e.classList.toggle('hidden', uiShown(e));
                      },
  'toggle-next':      function (el) {
                        var pnl = el.nextElementSibling;
                        if (!pnl) return;
                        var open = uiShown(pnl);
                        pnl.classList.toggle('hidden', open);
                        var chev = el.querySelector('.' + el.getAttribute('data-chev'));
                        if (chev) chev.classList.toggle('open', !open);
                      },
  'row-remove':  function (el) { return _hrRemoveRow(el, el.closest('[data-ct-row],[data-ct-group]') || el.parentNode); },
  'settings-home':   function () { showSettingsHome(); },
  'settings-module': function (el) { showSettingsModule(el.getAttribute('data-mod')); },
  'filter-class':    function (el) { filterClass(el.getAttribute('data-cls')); },
  // כיוון הדפדוף נכנס לחישוב אינדקס — ולכן מומר למספר כאן.
  'absence-reason-add':  function (el) { addAbsenceReason(el.getAttribute('data-kind')); },
  'status-form':         function (el) { openStatusForm(el.getAttribute('data-kind')); },
  'user-edit':           function (el) { openEditUser({
                           client_id: el.getAttribute('data-uid'),
                           notify: el.getAttribute('data-unotify') === '1',
                           full_name: el.getAttribute('data-uname'),
                           username: el.getAttribute('data-uusername'),
                           role: el.getAttribute('data-urole') }); },
  'absence-reasons-save': function () { return saveAbsenceReasons(); },
  'status-abs-cancel':    function (el) {
                            cancelSingleAbsence(el.getAttribute('data-id'));
                          },
  'status-picker-open':   function () { openStatusPickerModal(); },
  // אחרי השמירה — סימונים שכבר נרשמו בזמן הסטטוס ואינם תואמים לו
  'student-status-save':  function () {
    S._fixAfter = '';
    return runSave(function () { return saveStudentStatus(S._currentStatusType); }).then(function () { if (S._fixAfter && !modalOpen()) hrFixOpen(S._fixAfter); });
  },
  'fix-open': function () { hrFixOpen(); },
  'fix-one':  function (el) { hrFixApply(el.getAttribute('data-id')); },
  'fix-all':  function () { hrFixApply(); },
  'fix-keep': function (el) { hrFixKeep(el.getAttribute('data-id')); },
  'manage-list-open':     function () { openManageListDlg(); },
  'students-print':       function () { printStudents(); },
  // טופס הרישום — בבנייה; ההרשאה כבר נאכפת
  'en-view':              function () { enrollView(); },
  'en-copy':              function () { return enrollCopy(); },
  'en-resp':              function () { return enrollResponses(); },
  'en-year':              function (el) { enrollYear(el.getAttribute('data-y')); },
  'en-open':              function (el) { enrollOpenRow(el); },
  'en-file':              function (el) { return enrollFile(el); },
  'en-settings':          function () { return enrollSettings(); },
  'en-save':              function () { return enrollSave(); },
  'en-field-add':         function (el) { enrollFieldAdd(el); },
  'en-track-add':         function () { enrollTrackAdd(); },
  'en-del':               function (el) { return enrollDelete(el); },
  'en-add-student':       function (el) { enrollAddStudent(el); },
  'in-view':              function () { intakeView(); },
  'in-copy':              function () { return intakeCopy(); },
  'in-resp':              function () { return intakeResponses(); },
  'in-year':              function (el) { intakeYear(el.getAttribute('data-y')); },
  'in-open':              function (el) { intakeOpenRow(el); },
  'in-file':              function (el) { return intakeFile(el); },
  'in-settings':          function () { return intakeSettings(); },
  'in-save':              function () { return intakeSave(); },
  'in-field-add':         function (el) { intakeFieldAdd(el); },
  'in-item-add':          function () { intakeItemAdd(); },
  'in-item-doc-clear':    function (el) { intakeItemDocClear(el); },
  'in-track-add':         function () { intakeTrackAdd(); },
  'in-del':               function (el) { return intakeDelete(el); },
  'in-add-student':       function (el) { intakeAddStudent(el); },
  'mt-view':              function () { meetingView(); },
  'mt-copy':              function () { return meetingCopy(); },
  'mt-resp':              function () { return meetingResponses(); },
  'mt-settings':          function () { return meetingSettings(); },
  'mt-save':              function () { return meetingSave(); },
  'mt-block-add':         function () { meetingBlockAdd(); },
  'mt-flyer-del':         function () { return meetingFlyerDel(); },
  'mt-del':               function (el) { return meetingDelete(el); },
  'fc-fedit':             function (el) { fcToggle(el); },
  'mt-new':               function () { meetingNew(true); },
  'mt-new-cancel':        function () { meetingNew(false); },
  'mt-new-make':          function () { meetingNewMake(); },
  'mt-year':              function (el) { meetingYear(el.getAttribute('data-y')); },
  'fc-opt-del':           function (el) { fcChipDel(el); },
  'mt-mode':              function (el) { meetingMode(el.getAttribute('data-v')); },
  'users-render':         function () { return renderUsersList(); },
  'dev-open':             function (el) { return openDevices(el.getAttribute('data-uid')); },
  'dev-set':              function (el) { return setDeviceStatus(el.getAttribute('data-dev'), el.getAttribute('data-uid'), el.getAttribute('data-st')); },
  'dev-del':              function (el) { return removeDevice(el.getAttribute('data-dev'), el.getAttribute('data-uid')); },
  'hc-toggle':            function () { _hcToggle(); },
  // «ללא תאריך סיום» והוספת תאריך — אחד מהשניים; בחירה באחד מבטלת את השני
  'hc-noend':             function (el) {
                            var on=!el.classList.contains('on');
                            if(on && uiShown(document.getElementById('sfmT_wrap'))) _hcToggle();
                            el.classList.toggle('on',on);
                          },
  'login':            function () { return doLogin(); },
  'logout':           function () { doLogout(); },
  // יציאה וכניסה מחדש מהתגובות — ואחרי הכניסה חוזרים ישר לאותן תגובות, בלי הבית ובלי המסך הזה שוב
  'gate-relogin':     function (el) { _hrBack = el.getAttribute('data-back') || ''; closeModal(); doLogout(); },
  'menu-logout':      function () { closeUserMenu(); doLogout(); },
  'my-pass':          function () { closeUserMenu(); myPasswordModal(); },
  'my-push':          function () { closeUserMenu(); pushModal(); },
  // בלי return — פתיחת התפריט אינה כתיבה, והכפתור אינו ממתין לרענון רשימת המשתמשים מהענן
  'user-menu-toggle': function () { toggleUserMenu(); },
  'user-add-open':    function () { openAddUser(); },
  'user-save':        function () { return saveUser(); },
  'user-switch':      function (el) { switchUserEl(el); },
  'my-pass-save':     function () { return changeMyPassword(); },
  'switch-confirm':   function () { return confirmSwitch(); },
  'student-save':     function () { return runSave(saveStudent); },
};

// פעולות הסדרים והשינה — מפה אחת לשני הזרמים, ושם הפעולה בתחילית הזרם.
function hrStreamActions(st) {
  var a = {}, p = st.p + '-';
  var id = function (el) { return el.getAttribute('data-id'); };
  a[p + 'open-session']  = function (el) { return hrOpenSession(st, el.dataset.sid, el.dataset.sname, el.dataset.cls, el.dataset.extra === '1'); };
  a[p + 'resume-go']     = function (el) { var r = hrEditSession(st, id(el)); closeModal(); return r; };
  a[p + 'edit-session']  = function (el) { return hrEditSession(st, id(el)); };
  a[p + 'arc-edit']      = function (el) { return hrArcEdit(st, id(el)); };
  a[p + 'status-cancel'] = function (el) { hrCancelStudentStatusFromReg(st, id(el)); closeModal(); };
  a[p + 'set-mark']      = function (el) { hrSetMark(st, id(el), el.getAttribute('data-code')); };
  a[p + 'clear-mark']    = function (el) { hrClearMark(st, id(el)); };
  a[p + 'confirm-late']  = function (el) { hrConfirmLate(st, id(el)); };
  a[p + 'reg-late-ok']   = function (el) { hrRegLateOk(st, id(el)); };
  a[p + 'session-close'] = function () { return hrCloseSession(st); };
  a[p + 'tab']           = function (el) { hrShowTab(st, el.getAttribute('data-tab')); };
  a[p + 'export']        = function (el) { hrShowExportDialog(st, el.getAttribute('data-fmt')); };
  a[p + 'export-go']     = function (el) { return hrExportConfirm(st, el.getAttribute('data-type')); };
  a[p + 'del-session']   = function (el) { hrDeleteSession(st, id(el)); };
  // כיוון הדפדוף נכנס לחישוב אינדקס — ולכן מומר למספר כאן.
  a[p + 'sup-nav']       = function (el) { hrSupNav(st, Number(el.getAttribute('data-dir'))); };
  a[p + 'sup-sort']      = function (el) { S[st.v + 'SupSort'] = el.getAttribute('data-id'); hrRenderSupervision(st); };
  a[p + 'sup-detail']    = function (el) { hrSupDetail(st, id(el)); };
  a[p + 'mark-edit']     = function (el) { hrSupEditMarkDlg(st, el.getAttribute('data-rec'),
                                             el.getAttribute('data-sid'), el.getAttribute('data-code')); };
  a[p + 'mark-late']     = function (el) { hrSupLateDlg(st, el.getAttribute('data-rec'), el.getAttribute('data-sid')); };
  a[p + 'mark-set']      = function (el) { return hrEditMark(st, el.getAttribute('data-rec'),
                                             el.getAttribute('data-sid'), el.getAttribute('data-code')); };
  a[p + 'add-treat']     = function (el) { return hrAddTreat(st, id(el)); };
  a[p + 'del-treat']     = function (el) { hrDeleteTreat(st, id(el)); };
  a[p + 'settings-save'] = function () { return hrSaveSettingsCfg(st); };
  a[p + 'treat-row-add'] = function () { hrAddTreatRow(st); };
  a[p + 'session-add']   = function () { hrAddSessionRow(st); };
  a[p + 'open-file']     = function (el) { return hrOpenFile(el.getAttribute('data-path')); };
  if (st.exam) a[p + 'scan-cam'] = function (el) { return hrExamCamera(st, el); };
  if (st.exam) a[p + 'to-sheet'] = function () { return hrExamToSheet(st); };
  return a;
}
Object.keys(HR_STREAMS).forEach(function (k) { Object.assign(DOM_ACTIONS, hrStreamActions(HR_STREAMS[k])); });

// ── אכיפת «צפייה» ──
// רמת «צפייה» במודול חוסמת כל פעולה שכותבת בו — בנקודה אחת, לפני החיווט; קריאה, ניווט, ייצוא ופתיחת קבצים — פתוחים.
var HR_STREAM_WRITES = ['add-treat', 'arc-edit', 'clear-mark', 'confirm-late', 'del-session', 'del-treat', 'edit-session', 'mark-edit', 'mark-late', 'mark-set',
  'open-session', 'reg-late-ok', 'resume-go', 'scan-cam', 'session-add', 'session-close', 'set-mark', 'settings-save', 'status-cancel', 'to-sheet', 'treat-row-add'];
var HR_WRITE_MODULE = {
  'st-activate': 'students', 'st-edit': 'students', 'st-attend': 'students', 'student-save': 'students', 'status-form': 'students',
  'student-status-save': 'students', 'status-abs-cancel': 'students', 'status-picker-open': 'students', 'per-add': 'students',
  'per-remove': 'students', 'manage-list-open': 'students', 'manage-pick': 'students', 'deact-st-pick': 'students',
  'year-transition-confirm': 'students',
  'rp-fill': 'reports',
  'file-event-save': 'files', 'file-event-del': 'files',
  'en-save': 'forms', 'en-field-add': 'forms', 'en-track-add': 'forms', 'en-del': 'forms', 'en-add-student': 'forms',
  'in-save': 'forms', 'in-field-add': 'forms', 'in-item-add': 'forms', 'in-item-doc-clear': 'forms',
  'in-track-add': 'forms', 'in-del': 'forms', 'in-add-student': 'forms',
  'mt-save': 'forms', 'mt-block-add': 'forms', 'mt-flyer-del': 'forms', 'mt-del': 'forms', 'fc-opt-del': 'forms', 'mt-new': 'forms', 'mt-new-make': 'forms'
};
Object.keys(HR_STREAMS).forEach(function (k) {
  HR_STREAM_WRITES.forEach(function (a) { HR_WRITE_MODULE[HR_STREAMS[k].p + '-' + a] = k; });
});
// הכל גלוי לכולם; פעולה שאין עליה הרשאה — אותו דיאלוג «ללא גישה» כמו מסך חסום.
function hrCanWrite(mod) {
  if (!mod || canEdit(mod)) return true;
  showDenied();
  return false;
}
Object.keys(HR_WRITE_MODULE).forEach(function (a) {
  var fn = DOM_ACTIONS[a];
  if (typeof fn !== 'function') return;
  DOM_ACTIONS[a] = function (el) { if (!hrCanWrite(HR_WRITE_MODULE[a])) return; return fn.apply(this, arguments); };
});

Object.assign(DOM_ACTIONS, PUSH_ACTIONS, CLOCK_ACTIONS);
actWire(DOM_ACTIONS);

// הסרגלים והתפריט במעטפת הסטטית — האייקון נכנס מכאן, כי index.html אינו נושא את הסט.
document.querySelectorAll('.nb[data-page], .nb[data-ic]').forEach(function (b) {
  b.insertAdjacentHTML('afterbegin', icon(b.getAttribute('data-ic') || b.getAttribute('data-page')));
});
document.querySelectorAll('.bn[data-page] .bn-ic').forEach(function (s) {
  s.innerHTML = icon(s.parentElement.getAttribute('data-page'));
});
document.querySelectorAll('.avatar-ico[data-ic], .user-menu-item[data-ic], .user-menu-logout[data-ic]').forEach(function (el) {
  el.insertAdjacentHTML('afterbegin', icon(el.getAttribute('data-ic')));
});

// הגרירה לסידור במנגנון שבליבה; המחיל לכל סוג — ליד renderUsersList.
document.addEventListener('pointerdown', dragDown);
document.addEventListener('pointermove', dragMove);
document.addEventListener('pointerup', dragUp);
document.addEventListener('pointercancel', dragCancel);


// שדה שנערך במודול לקריאה בלבד — ההקלדה אינה נשמרת, והמסך מצויר מחדש מהנתונים.
var _hrVoAt = 0;
function _hrViewOnlyRevert(el) {
  if (Date.now() - _hrVoAt > 3000) { _hrVoAt = Date.now(); showDenied(); }
  if (el && el.type === 'file') el.value = '';
  saveRefresh();
}

document.addEventListener('input', function (e) {
  if (comboInput(e)) return;
  var el = e.target; if (!el || !el.dataset) return;
  var k = el.dataset.inp;
  if (k === 'pl-search') { renderPickList(); return; }
  if (k === 'en-q') { enrollSearch(el.value); return; }
  if (k === 'in-q') { intakeSearch(el.value); return; }
  if (k === 'mt-q') { meetingSearch(el.value); return; }
  if (k === 'rp-fill-one') { if (!canEdit('reports')) { _hrViewOnlyRevert(el); return; } rpFillOne(el, false); return; }
  Object.keys(HR_STREAMS).forEach(function (kind) {
    var st = HR_STREAMS[kind];
    if (k && k.indexOf(st.p + '-') === 0 && !canEdit(kind)) { _hrViewOnlyRevert(el); return; }
    if (k === st.p + '-late') hrSetLateMin(st, el.dataset.id, el.value);
    else if (k === st.p + '-note') hrSetNote(st, el.dataset.id, el.value);
    else if (k === st.p + '-grade') hrExamSetGrade(st, el.dataset.id, el.value, false);
    else if (k === st.p + '-material') hrExamSetField(st, 'material', el.value);
  });
});

// מסך הגדרות נשמר מיד, בלי כפתור («שמירה אוטומטית — נתון קיים» בטבלה): מיכל שנושא data-autosave — שינוי שדה בו (ביציאה או בבחירה)
// והסרת שורה ממנו מפעילים את פעולת השמירה שלו; שדה בו נושא data-kent — Enter משחרר אותו ושומר.
function _hrAutosave(el) {
  var box = el && el.closest ? el.closest('[data-autosave]') : null;
  var fn = box && DOM_ACTIONS[box.getAttribute('data-autosave')];
  return fn ? fn(box) : undefined;
}
function _hrRemoveRow(el, row) {
  var box = el.closest('[data-autosave]');
  if (row) row.remove();
  return box ? _hrAutosave(box) : undefined;
}
document.addEventListener('focusin', function (e) {
  var t = e.target;
  if (t && t.tagName === 'INPUT' && t.closest('[data-autosave]')) t.setAttribute('data-kent', '');
});

document.addEventListener('change', function (e) {
  var el = e.target;
  if (el && el.dataset && el.dataset.chg === 'import-students') importStudentsFromFile(el);
  if (el && el.dataset && el.dataset.chg === 'st-class') stClassChanged();
  var c = el && el.dataset ? el.dataset.chg : null, ex = HR_STREAMS.exams;
  if (c === 'en-img') { if (!canEdit('forms')) { _hrViewOnlyRevert(el); return; } enrollImgUpload(el); return; }
  if (el && el.hasAttribute && el.hasAttribute('data-en-key')) { if (!canEdit('forms')) { _hrViewOnlyRevert(el); return; } enrollTrack(el); return; }
  if (c === 'mt-flyer-up') { if (!canEdit('forms')) { _hrViewOnlyRevert(el); return; } meetingFlyerUpload(el); return; }
  if (c === 'in-doc-new' || c === 'in-doc-up' || c === 'in-item-doc') { if (!canEdit('forms')) { _hrViewOnlyRevert(el); return; } intakeUpload(el); return; }
  if (el && el.hasAttribute && el.hasAttribute('data-in-key')) { if (!canEdit('forms')) { _hrViewOnlyRevert(el); return; } intakeTrack(el); return; }
  if (el && el.classList && el.classList.contains('fc-chip-add')) { if (!canEdit('forms')) { _hrViewOnlyRevert(el); return; } fcChipAdd(el); }
  if (c === 'dev-name') { setDeviceName(el); return; }
  if (c === 'clock-file') { clockFilePicked(el); return; }
  if (c === 'rp-fill-one') { if (!canEdit('reports')) { _hrViewOnlyRevert(el); return; } rpFillOne(el, true); return; }
  _hrAutosave(el);
  if (c && c.indexOf(ex.p + '-') === 0 && !canEdit('exams')) { _hrViewOnlyRevert(el); return; }
  if (c === 'file-scan-pick') { if (!canEdit('files')) { _hrViewOnlyRevert(el); return; } fileScanPicked(el); }
  if (c === ex.p + '-grade') hrExamSetGrade(ex, el.dataset.id, el.value, true);
  else if (c === ex.p + '-scan' || c === ex.p + '-file') hrExamUpload(ex, el);
});


// אין להחזיר כאן setInterval — הבדיקה המחזורית היא plBoot() שבעליית הליבה, והיא ממתינה לסשן: בדיקה מחזורית לפני הכניסה מושכת נתון ש-hrApplyPerms זורקת.

setTimeout(async function() {
  // משתמש שהתחלף באמצע היה מקבל לחשבונו את הרישום שאחרי ה-await.
  var _ep = ctxEpoch();
  try {
    // דרך plStampRead בלבד — קורא שני לאותה שורה נסחף מהראשון.
    var r = await plStampRead();
    if (!r.ok) {
      // אין יצירה אוטומטית של הטבלה — טבלה חסרה היא תקלת תשתית, ולא משהו שהלקוח מתקן.
      console.warn('[sync] קריאת החותמת בעלייה נכשלה');
      return;
    }
    if (r.ts !== null) {
      if (ctxStale(_ep)) return;
      S._hrLastTs = r.ts;
      await hrPullFromCloud();
    }
  } catch(e) { console.log('[sync] init:', e.message||e); }
}, 1500);

// ── הגדרה ראשונית של המסד ──
// אין ליצור כאן משתמש עם סיסמת ברירת מחדל — הקוד רץ אצל כל מבקר, וטבלה שהתרוקנה לרגע הייתה נפתחת לסיסמה שבקוד הציבורי.
// המסלול מדווח מה חסר ומפנה ליצירה ידנית של המשתמש הראשון.
async function ensureFirstAdmin() {
  try {
    var {data, error} = await S.SB.from('hr_users').select('client_id').limit(1);
    var tableError = error && (
      error.code === '42P01' ||
      (error.message && error.message.indexOf('hr_users') !== -1)
    );
    // אזור השגיאה במסך הכניסה הוא דיווח בלבד — אין כאן מסך התקנה; טבלה חסרה מטופלת בהרצת migrations/000_schema.sql.
    var e = document.getElementById('auth-err');
    if (tableError) {
      if (e) {
        e.textContent = '';
        toast(MSG_TABLES_MISSING, null, 'bad');
      }
      return;
    }
    // רשימה ריקה כאן אינה «טבלה ריקה»: לפני הכניסה אין סשן, והמסד סגור (RLS: hr_is_user()) — כל קריאה חוזרת ריקה.
  } catch(e) { console.error('[users] setup error:', e); }
}

// הליבה עולה עם הדף ולא אחרי הכניסה, כמו בכל האפליקציות — הבדיקה המחזורית ממתינה לסשן (PL_CFG.active),
// ומשיכה לפני הכניסה אינה מגיעה ל-hrApplyPerms.
bootRun();

ensureFirstAdmin();

window.bootOk();

// רענון מבאנר העדכון — המשתמש שנמסר לפניו חוזר מחובר (שורת «המשתמש המחובר» בטבלה); בלי מסירה — מסך הכניסה כרגיל.
hrHandoffResume().catch(function (e) { console.warn('[handoff] resume', e); });

// עובר ב-pullRender — כמה משתמשים עובדים יחד, ומשיכה עלולה להגיע באמצע סימון.
function hrPullDraw() {
  try {
    Object.keys(HR_STREAMS).forEach(function (k) {
      var st = HR_STREAMS[k];
      if (document.getElementById(st.p + '-view-reg')) { hrFillSessionBtns(st); hrRenderTodaySessions(st); }
    });
  } catch (eRf) { console.error('[pull] רענון בוררי הסדר נכשל', eRf); }
  if (typeof renderStudents === 'function') renderStudents();
  if (typeof refreshDashStats === 'function') refreshDashStats();
  var rpPg = document.getElementById('pg-reports');
  if (rpPg && rpPg.classList.contains('on') && !modalOpen()) renderReports();
  var stPg = document.getElementById('pg-stats');
  if (stPg && stPg.classList.contains('on') && !modalOpen()) renderStats();
}
