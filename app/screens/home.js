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
  // פלח ושורה לכל שיעור — הנוכחים מתוך תלמידיו; שיעור בלי תלמידים אינו מוצג
  var clsCols = HR_CLS_LIST.map(function (c) {
    var all = activeSts.filter(function (s) { return s.cls === c; });
    var on = all.filter(function (s) { return !(hrAwayAbsences(s) || []).length; }).length;
    return { n: on, l: HR_CLS_CHIP[c], t: on + ' מתוך ' + all.length, on: all.length > 0 };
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
    return { n: p === null ? '' : Math.round(p) + '%', l: nm, t: !open ? 'עוד לא נפתח' : on + ' נוכחים · ' + off + ' חיסורים' };
  });
  // עוגה — הפלחים מראש העוגה שמאלה, כסדר המקרא; גוון לכל פלח (tdy-0 הכהה … tdy-off מי שאינו); בלי נתון — מסגרת מקווקוות
  function pie(parts) {
    var sum = parts.reduce(function (a, x) { return a + x.v; }, 0), at = 0;
    function pt(t) { return (-58 * Math.sin(t * 2 * Math.PI)).toFixed(2) + ' ' + (-58 * Math.cos(t * 2 * Math.PI)).toFixed(2); }
    if (!sum) return '<circle class="tdy-no" r="57"/>';
    return parts.map(function (x) {
      var q = x.v / sum, from = at;
      at += q;
      if (!q) return '';
      if (q > .999) return '<circle class="' + x.k + '" r="58"/>';
      return '<path class="' + x.k + '" d="M0 0L' + pt(from) + 'A58 58 0 ' + (q > .5 ? 1 : 0) + ' 0 ' + pt(at) + 'Z"/>';
    }).join('');
  }
  function card(t, n, lbl, parts, rows) {
    return '<div class="tdy-c"><svg class="tdy-p" viewBox="-60 -60 120 120" aria-hidden="true">' + pie(parts) + '</svg>' +
      '<div class="tdy-r"><div class="tdy-h"><h3>' + t + '</h3><b>' + n + '<small>' + lbl + '</small></b></div>' + rows.map(function (c) {
        return '<div class="tdy-l' + (c.n === '' ? ' no' : '') + '" title="' + esc(c.l + (c.t ? ' — ' + c.t : '')) + '">' + (c.k ? '<i class="' + c.k + '"></i>' : '') + '<span>' + esc(c.l) + '</span><b>' + (c.n === '' ? '—' : c.n) + '</b></div>';
      }).join('') + '</div></div>';
  }
  var away = tot - presentCount;
  clsCols.forEach(function (c, i) { c.k = 'tdy-' + i; });
  if (tot) clsCols.push({ n: away, l: 'אינם נוכחים', k: 'tdy-off' });
  if (el) el.innerHTML =
    card('בישיבה היום', presentCount, 'נוכחים', clsCols.map(function (c) { return { v: c.n, k: c.k }; }), clsCols) +
    card('בסדרים היום', rate === null ? '—' : rate + '%', 'נוכחות', [{ v: presMarks, k: 'tdy-0' }, { v: absCount, k: 'tdy-off' }], sessCols);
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
