// app/domain.fix.js — סימונים שאינם תואמים לסטטוס: חיסור או איחור שנרשם לתלמיד בזמן שהיה באישור, מושעה או בפנימייה
// כך נרשם כשהסטטוס הוזן אחרי הסדר, או כשהטאבלט היה בלי רשת ולא הכיר אותו. הרשימה נגזרת בכל ציור מהעותק שבמכשיר, ולכן היא
// מופיעה מעצמה גם כשהטאבלט חוזר לרשת; ורק התשובה «להשאיר» נשמרת (HR_FIX_KEY), כדי שלא תישאל שוב.
import { dayToday, sortCompare } from '../core/util.js';
import { idEq } from '../core/sync.js';
import { closeModal, esc, openModal, toast } from '../core/ui.js';
import { HR_FIX_CODES, HR_FIX_DAYS, HR_FIX_KEY, MSG_FIX_DONE, MSG_FIX_TITLE } from './constants.js';
import { S, shell } from './state.js';
import { canEdit, getActiveAbsences, getStudents, hrCfgLocalGet, hrCfgSet, hrMarks, modalOpen } from './domain.js';
import { hrDayHebFmt } from './domain.hebdate.js';
import { HR_STREAMS, hrAutoMark, hrCachedArr, hrCachedCfg, hrCfgOf, hrDow, hrMarkLabels, hrMarkOf, hrSaveData, hrSortSupRecords } from './domain.sessions.js';
import { icon } from './icons.js';

function _hrFixTime(st, name) {
  var d = (hrCfgOf(st).sessions || []).filter(function (x) { return x.name === name; })[0];
  return (d && d.start_time) || '';
}

// sid — התלמיד שהסטטוס שלו נשמר עכשיו: כל הסדרים שבזמן הסטטוס; בלעדיו — כל התלמידים, HR_FIX_DAYS ימים אחורה.
function hrFixList(sid) {
  var since = sid ? '' : dayToday(-HR_FIX_DAYS), kept = hrCfgLocalGet(HR_FIX_KEY) || [], out = [];
  var sts = getStudents().filter(function (s) {
    return (!sid || idEq(s.client_id, sid)) && Array.isArray(s.absences) && s.absences.some(function (a) { return a && !a.deleted; });
  });
  if (!sts.length) return out;
  Object.keys(HR_STREAMS).forEach(function (kind) {
    var st = HR_STREAMS[kind];
    if (st.exam || !canEdit(kind)) return;
    hrCachedCfg(st);
    var lbl = hrMarkLabels(st), rows = [];
    (hrCachedArr(st.v + 'Data', st.table) || []).forEach(function (rec) {
      if (!rec || rec.deleted || String(rec.session_date || '') < since) return;
      var marks = hrMarks(rec), time = _hrFixTime(st, rec.session);
      sts.forEach(function (s) {
        var m = marks[String(s.client_id)];
        if (!m || HR_FIX_CODES.indexOf(m.status) < 0) return;
        var to = hrAutoMark(s, rec.session_date, time, rec.session, st);
        if (!to) return;
        var key = st.p + ':' + rec.client_id + ':' + s.client_id + ':' + m.status;
        if (kept.indexOf(key) >= 0) return;
        var ref = new Date(rec.session_date + 'T' + (time || (kind === 'sleep' ? '23:59' : '12:00')) + ':00');
        var ab = getActiveAbsences(s, ref).filter(function (a) { return (a.type === 'approved') === (to === 'ap'); })[0] || {};
        rows.push({ key: key, kind: kind, rec: rec.client_id, sid: String(s.client_id), name: s.name, session: rec.session, session_date: rec.session_date,
                    from: lbl[m.status], to: to, toLbl: lbl[to], reason: ab.reason || '' });
      });
    });
    out = out.concat(hrSortSupRecords(rows, hrCfgOf(st).sessions));
  });
  // האחרון ראשון, ובתוך היום — לפי סדר היום
  return out.map(function (x, i) { return [x, i]; }).sort(function (a, b) { return sortCompare(b[0].session_date, a[0].session_date) || a[1] - b[1]; }).map(function (p) { return p[0]; });
}

// הכרטיס שבראש הרישום — רק כשיש מה לבדוק; לחיצה פותחת את הרשימה
function hrFixPaint(st) {
  var el = document.getElementById(st.p + '-fix');
  if (!el) return;
  var n = hrFixList().filter(function (x) { return x.kind === st.kind; }).length;
  el.innerHTML = n ? '<button data-act="fix-open" class="fix-card">' + icon('warn') + '<span><b>' + esc(MSG_FIX_TITLE) + '</b><small>נרשם חיסור או איחור בזמן אישור או השעיה</small></span>' +
    '<span class="day-card-n">' + n + '</span></button>' : '';
}

function hrFixOpen(sid) {
  var list = hrFixList(sid);
  S._fixSid = sid || '';
  if (!list.length) { if (modalOpen()) closeModal(); return; }
  var id = function (x) { return ' data-id="' + esc(x.key) + '"'; };
  openModal(MSG_FIX_TITLE,
    '<p class="pl-lead"><b>' + (list.length === 1 ? 'סימון אחד נרשם' : list.length + ' סימונים נרשמו') + ' בזמן שהתלמיד היה באישור או מושעה</b></p>' +
    '<div class="pl-scroll"><ul class="stx-pl fix-list">' + list.map(function (x) {
      return '<li><span class="stx-pw"><b>' + esc(x.name) + '</b><small>' + esc(x.session + ' · יום ' + hrDow(x.session_date) + ' ' + hrDayHebFmt(x.session_date)) + '</small>' +
        '<small class="fix-to">' + esc(x.from) + icon('next') + '<b>' + esc(x.toLbl) + '</b>' + (x.reason ? esc(' · ' + x.reason) : '') + '</small></span>' +
        '<span class="fix-acts"><button class="pl-act" data-act="fix-one"' + id(x) + '>' + icon('check') + 'תיקון</button>' +
        '<button class="pl-act fix-keep" data-act="fix-keep"' + id(x) + '>להשאיר</button></span></li>';
    }).join('') + '</ul></div>',
    '<button data-act="modal-close" class="md-btn-ghost">סגירה</button>' +
    (list.length > 1 ? '<button data-act="fix-all" class="md-btn-primary">תיקון הכל · ' + list.length + '</button>' : ''), icon('warn'));
}

// התיקון — הסימון עובר לזה שהסדר היה מקבל מעצמו (באישור / בבית); key ריק — כולם
function hrFixApply(key) {
  var list = hrFixList(S._fixSid).filter(function (x) { return !key || x.key === key; });
  Object.keys(HR_STREAMS).forEach(function (kind) {
    var st = HR_STREAMS[kind], mine = list.filter(function (x) { return x.kind === kind; });
    if (!mine.length) return;
    var data = hrCachedArr(st.v + 'Data', st.table), days = mine.map(function (x) { return x.session_date; }).sort();
    mine.forEach(function (x) {
      var rec = data.filter(function (r) { return r && idEq(r.client_id, x.rec); })[0];
      if (!rec) return;
      rec.marks[x.sid] = hrMarkOf(st, x.to, 0, (rec.marks[x.sid] || {}).note);
      rec.updated_at = Date.now();
      // סדר שפתוח כרגע במכשיר — גם הסימון שבזיכרון, אחרת השמירה הבאה שלו מחזירה את הישן
      if (idEq(S[st.v + 'CurrentSessionId'], rec.client_id)) {
        S[st.v + 'Marks'][x.sid] = hrMarkOf(st, x.to, 0, (S[st.v + 'Marks'][x.sid] || {}).note);
        delete S[st.v + 'Pending'][x.sid];
        shell.hrRenderStudents(st);
      }
    });
    hrSaveData(st, data, { col: 'session_date', from: days[0], to: days[days.length - 1] });
  });
  if (list.length) toast(MSG_FIX_DONE, null, 'good');
  _hrFixNext();
}

function hrFixKeep(key) {
  // מזהים של סדרים שיצאו מהחלון או נמחקו אינם נצברים — נשמרים רק מהרשומות שעוד בעותק
  var live = {};
  Object.keys(HR_STREAMS).forEach(function (k) {
    var st = HR_STREAMS[k];
    if (!st.exam) (hrCachedArr(st.v + 'Data', st.table) || []).forEach(function (r) { if (r && !r.deleted) live[st.p + ':' + r.client_id] = 1; });
  });
  var kept = (hrCfgLocalGet(HR_FIX_KEY) || []).filter(function (x) { return x !== key && live[x.split(':').slice(0, 2).join(':')]; });
  hrCfgSet(HR_FIX_KEY, kept.concat(key));
  _hrFixNext();
}

function _hrFixNext() {
  hrFixOpen(S._fixSid);
  Object.keys(HR_STREAMS).forEach(function (k) { hrFixPaint(HR_STREAMS[k]); });
}

export { hrFixApply, hrFixKeep, hrFixList, hrFixOpen, hrFixPaint };
