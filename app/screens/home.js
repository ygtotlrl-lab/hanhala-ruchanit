// app/screens/home.js — מסך הראשי
import { dayToday } from '../../core/util.js';
import { esc } from '../../core/ui.js';
import { HR_CLS_CHIP, HR_CLS_LIST } from '../constants.js';
import { S, shell } from '../state.js';
import { getStudents, hrAwayAbsences, hrDayWin, hrMarks, hrMirrorRecs, hrStudentsPull } from '../domain.js';
import { HR_STREAMS, hrCachedCfg, hrCfgOf, hrIsLate, hrPullSessions } from '../domain.sessions.js';
import { icon } from '../icons.js';
import { hrStudentOn } from '../domain.periods.js';
import { statsHomeHTML } from './stats.js';

function screenHomeHTML() {
  return `
<div class="pg on pg-home" id="pg-home">
  <div class="kpi-wrap">
    <div class="home-date"><span class="home-date-ic">${icon('calendar')}</span><div class="home-date-t"><span class="home-dow" id="home-dow"></span><strong class="home-heb" id="home-heb"></strong></div>${statsHomeHTML()}</div>
    <div class="tdy" id="home-today"></div>
  </div>
  <div class="mods-wrap">
    <div class="mods-lbl">מודולים</div>
    <div class="mods">
      <button class="mod mod-tone-brand" data-pg="students" data-act="page" data-page="students"><div class="mod-ic">${icon('students')}</div><div class="mod-info"><div class="mod-name">מצבת התלמידים</div><div class="mod-desc">רשימת תלמידים, פרטים אישיים, ניהול ועריכה</div></div><span class="mod-go">${icon('prev')}</span></button>
      <button class="mod mod-tone-brand" data-pg="attend" data-act="page" data-page="attend"><div class="mod-ic">${icon('attend')}</div><div class="mod-info"><div class="mod-name">שמירת הסדרים</div><div class="mod-desc">רישום נוכחות יומית לשיעורים וסדרי לימוד</div></div><span class="mod-go">${icon('prev')}</span></button>
      <button class="mod mod-tone-brand" data-pg="sleep" data-act="page" data-page="sleep"><div class="mod-ic">${icon('sleep')}</div><div class="mod-info"><div class="mod-name">זמן שינה</div><div class="mod-desc">מעקב שעות שינה וכיבוי אורות</div></div><span class="mod-go">${icon('prev')}</span></button>
      <button class="mod mod-tone-brand" data-pg="exams" data-act="page" data-page="exams"><div class="mod-ic">${icon('exams')}</div><div class="mod-info"><div class="mod-name">מבחנים</div><div class="mod-desc">ניהול בחינות, ציונים ותוצאות</div></div><span class="mod-go">${icon('prev')}</span></button>
      <button class="mod mod-tone-brand" data-pg="reports" data-act="page" data-page="reports"><div class="mod-ic">${icon('reports')}</div><div class="mod-info"><div class="mod-name">גיליונות חודשיים</div><div class="mod-desc">דוחות נוכחות, סטטיסטיקות וסיכומים</div></div><span class="mod-go">${icon('prev')}</span></button>
      <button class="mod mod-tone-brand" data-pg="forms" data-act="page" data-page="forms"><div class="mod-ic">${icon('forms')}</div><div class="mod-info"><div class="mod-name">טפסים</div><div class="mod-desc">טופס רישום, קבלה לישיבה ואסיפת הורים</div></div><span class="mod-go">${icon('prev')}</span></button>

    </div>
  </div>
</div>
`;
}

// hebrewDate כבר כולל את שם היום — אין להוסיף אותו כאן.

async function refreshDashStats() {
  var todayIso = dayToday();

  var allSts = getStudents();
  // פעילים — בחודש הנוכחי, לפי תקופות הפעילות
  var activeSts = allSts.filter(function(s){ return hrStudentOn(s); });

  var presentCount = activeSts.filter(function(s){
    var aa = hrAwayAbsences(s);
    return !aa || aa.length === 0;
  }).length;

  // סדר שנמחק נשאר במערך כסימון — ולכן מסוננים המחוקים.
  // מהזיכרון או מהמראה, בלי להמתין לרשת — הכרטיסים מתמלאים מיד, ומתעדכנים אחרי המשיכה (hrPullDraw)
  var atData = (S._atData || hrMirrorRecs('hr_sessions') || [])
    .filter(function(r){ return !(r && r.deleted); });
  var todaySess = atData.filter(function(r){ return r.session_date === todayIso; });

  // חיסורים — e ו-x; נוכחות — p וכל איחור; כל סדר נספר בנפרד
  var absCount = 0, presMarks = 0;
  todaySess.forEach(function(rec){
    Object.values(hrMarks(rec)).forEach(function(m){
      if(m.status === 'e' || m.status === 'x') absCount++;
      if(m.status === 'p' || hrIsLate(m.status)) presMarks++;
    });
  });

  // אחוז נוכחות: נוכחים ומאחרים מתוך מי שסומן נוכח או נעדר (e · x) — תלמיד שטרם סומן, באישור או בבית אינו נספר,
  // אחרת סדר שנפתח ועוד לא מולא היה מוריד את האחוז
  var denom = presMarks + absCount, rate = denom > 0 ? Math.round(presMarks / denom * 100) : null;
  var tot = activeSts.length, el = document.getElementById('home-today');
  // שורה לכל שיעור, ועוגה קטנה משלו — הנוכחים מתוך תלמידיו; שיעור בלי תלמידים אינו מוצג
  var clsCols = HR_CLS_LIST.map(function (c) {
    var all = activeSts.filter(function (s) { return s.cls === c; });
    var on = all.filter(function (s) { return !(hrAwayAbsences(s) || []).length; }).length;
    return { n: on, p: all.length ? on / all.length * 100 : null, l: HR_CLS_CHIP[c], t: on + ' מתוך ' + all.length, on: all.length > 0 };
  }).filter(function (c) { return c.on; });
  // שורה לכל סדר, בסדר היום — אחוז הנוכחות בו; סדר שעוד לא נפתח — בלי נתון
  var names = ((hrCachedCfg(HR_STREAMS.attend) || hrCfgOf(HR_STREAMS.attend)).sessions || []).map(function (x) { return x.name; });
  todaySess.forEach(function (r) { if (names.indexOf(r.session) < 0) names.push(r.session); });
  var sessCols = names.map(function (nm) {
    var on = 0, off = 0, open = false;
    todaySess.forEach(function (r) {
      if (r.session !== nm) return;
      open = true;
      Object.values(hrMarks(r)).forEach(function (m) {
        if (m.status === 'e' || m.status === 'x') off++;
        else if (m.status === 'p' || hrIsLate(m.status)) on++;
      });
    });
    var p = on + off ? on / (on + off) * 100 : null;
    return { n: p === null ? '' : Math.round(p) + '%', p: p, l: nm, t: !open ? 'עוד לא נפתח' : on + ' נוכחים · ' + off + ' חיסורים' };
  });
  // עוגה: הנוכחים מלאים, ומי שאינו — פלח חיוור שנמשך החוצה, ממורכז בראש — כך שהמספר יושב תמיד בחלק המלא; בלי נתון — מסגרת מקווקוות
  function wedge(r, p, dy) {
    var h = (1 - p) * Math.PI, x = r * Math.sin(h), y = r * Math.cos(h), big = p < .5 ? 1 : 0;
    return { on: 'M0 0L' + x.toFixed(2) + ' ' + (-y).toFixed(2) + 'A' + r + ' ' + r + ' 0 ' + (1 - big) + ' 1 ' + (-x).toFixed(2) + ' ' + (-y).toFixed(2) + 'Z',
      off: 'M0 ' + (-dy) + 'L' + (-x).toFixed(2) + ' ' + (-y - dy).toFixed(2) + 'A' + r + ' ' + r + ' 0 ' + big + ' 1 ' + x.toFixed(2) + ' ' + (-y - dy).toFixed(2) + 'Z' };
  }
  function pie(r, p, dy) {
    if (p === null) return '<circle class="p-no" r="' + (r - 1) + '"/>';
    p = p / 100;
    if (p > .999 || p < .001) return '<circle class="' + (p < .5 ? 'p-off' : 'p-on') + '" r="' + r + '"/>';
    var w = wedge(r, p, dy);
    return '<path class="p-off" d="' + w.off + '"/><path class="p-on" d="' + w.on + '"/>';
  }
  function card(t, n, lbl, sub, p, rows) {
    return '<div class="tdy-c"><svg class="tdy-p' + (p === null || p < 40 ? ' lo' : '') + '" viewBox="-60 -66 120 128" aria-hidden="true">' + pie(58, p, 6) +
      '<text y="24">' + n + '</text><text class="s" y="40">' + lbl + '</text></svg>' +
      '<div class="tdy-r"><h3>' + t + '</h3><span class="tdy-s">' + sub + '</span>' + rows.map(function (c) {
        return '<div class="tdy-l' + (c.p === null ? ' no' : '') + '" title="' + esc(c.l + ' — ' + c.t) + '"><svg viewBox="-10 -10 20 20" aria-hidden="true">' + pie(10, c.p, 0) + '</svg><span>' + esc(c.l) + '</span><b>' + (c.n === '' ? '—' : c.n) + '</b></div>';
      }).join('') + '</div></div>';
  }
  if (el) el.innerHTML =
    card('בישיבה היום', presentCount, 'נוכחים', 'מתוך ' + tot + ' · ' + (tot - presentCount) + ' אינם נוכחים', tot ? presentCount / tot * 100 : null, clsCols) +
    card('בסדרים היום', rate === null ? '—' : rate + '%', 'נוכחות', 'סדרים שנפתחו: ' + todaySess.length + ' · חיסורים: ' + absCount, rate, sessCols);
}

// הליבה עלתה עם הדף (bootRun ב-app/main.js) — כאן רק המשיכה והציור של המסך.
// הכרטיסים מציגים את היום בלבד — ולכן נמשכים התלמידים וסדרי הנוכחות של היום, במקביל («מסך מציג מיד ומרענן ברקע» · «משיכה מסוננת בשרת»);
// המשיכה המלאה שייכת לסנכרון ולגיבוי, לא למסך.
async function loadDash(){
  refreshDashStats();
  await Promise.all([hrStudentsPull(), hrPullSessions(HR_STREAMS.attend, hrDayWin())]);
  refreshDashStats();
  shell.renderStudents();
  // plTick רץ כל 3 שניות על שורת החותמת בלבד, ומושך רק בשינוי אמיתי.
}

export { loadDash, refreshDashStats, screenHomeHTML };
