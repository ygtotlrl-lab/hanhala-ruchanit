// app/screens/file.js — התיק האישי: אירועים לכל תלמיד, עם תאריך, טקסט חופשי וסריקה
// האירועים — שורה לכל אירוע ב-hr_file_events, טבלה משלה: הקריאה במסד לפי הרשאת הצפייה בתיקים, והכתיבה — לפי העריכה.
import { richHTML, richShow } from '../../core/rich.js';
import { MSG_DELETE, dayToday } from '../../core/util.js';
import { idEq, newClientId, pendMark, schedulePush, tombKill } from '../../core/sync.js';
import { MIRROR, mirrorSave } from '../../core/mirror.js';
import { sessUserId, usersNameOf } from '../../core/auth.js';
import { ask, esc, openModal, toast } from '../../core/ui.js';
import { MSG_FILE_TOO_BIG, MSG_UPLOAD_NEEDS_NET, MSG_FILE_ADDED, MSG_FILE_DEL_BODY, MSG_FILE_NEED, PK_FILE_EV, TTL_FILE } from '../constants.js';
import { gateExt, gatePut } from '../gate.js';
import { S } from '../state.js';
import { getStudents } from '../domain.js';
import { hrDayHebFmt } from '../domain.hebdate.js';
import { icon } from '../icons.js';

var FILE_MAX_BYTES = 15 * 1024 * 1024;
var FE_T = 'hr_file_events';

function _feRows() { return Array.isArray(MIRROR[FE_T]) ? MIRROR[FE_T] : []; }

function _fileEvents(s) {
  return _feRows()
    .filter(function (e) { return e && !e.deleted && idEq(e.student_client_id, s.client_id); })
    .sort(function (a, b) { return String(b.event_date || '') < String(a.event_date || '') ? -1 : String(b.event_date || '') > String(a.event_date || '') ? 1 : 0; });
}

function _feSave(row) {
  var rows = _feRows().filter(function (r) { return !(r && idEq(r.client_id, row.client_id)); });
  rows.push(row);
  MIRROR[FE_T] = rows;
  mirrorSave(FE_T);
  pendMark(PK_FILE_EV + row.client_id);
  schedulePush();
}

function openStudentFile(sid) {
  var s = getStudents().find(function (x) { return idEq(x.client_id, sid); });
  if (!s) return;
  S._fileSid = String(sid);
  openModal(TTL_FILE + s.name, _fileBodyHTML(s), '<button class="btn out" data-act="modal-close">סגירה</button>', icon('files'));
}

function _fileBodyHTML(s) {
  var ed = true; // הכל גלוי; ההוספה והמחיקה נבדקות בלחיצה (HR_WRITE_MODULE) — «ללא גישה» למי שבצפייה
  var form = ed ? (
    '<div class="file-form" data-ks>' +
      '<div class="file-form-row">' +
        '<label class="field-label" for="file-date">תאריך</label>' +
        '<input type="date" id="file-date" value="' + dayToday() + '">' +
      '</div>' +
      '<div class="field-label">האירוע</div>' +
      richHTML('file-text', '', { cls: 'ex-material', ph: 'תיאור האירוע…', label: 'האירוע' }) +
      '<div class="file-form-foot">' +
        '<label class="ex-file-up">' + icon('upload') + '<span id="file-scan-lbl">צירוף סריקה</span>' +
          '<input type="file" id="file-scan" accept="image/*,application/pdf" class="hidden" data-chg="file-scan-pick"></label>' +
        '<button class="btn" data-act="file-event-save" data-ksave>' + icon('plus') + 'הוספה</button>' +
      '</div>' +
    '</div>') : '';
  var list = _fileEvents(s);
  var rows = list.length ? list.map(function (e) {
    return '<div class="file-ev">' +
      '<div class="file-ev-head">' +
        '<span class="file-ev-date">' + esc(e.event_date ? hrDayHebFmt(e.event_date) : '—') + '</span>' +
        '<span class="file-ev-by">' + esc(usersNameOf(e.created_by_client_id) || '') + '</span>' +
        (e.scan ? '<button data-act="ex-open-file" data-path="' + esc(e.scan) + '" class="ex-scan-open">' + icon('pdf') + 'סריקה</button>' : '') +
        (ed ? '<button data-act="file-event-del" data-id="' + esc(e.client_id) + '" class="treat-del-btn" aria-label="מחיקה" title="מחיקה">' + icon('del') + '</button>' : '') +
      '</div>' +
      '<div class="file-ev-text">' + richShow(e.body) + '</div>' +
    '</div>';
  }).join('') : '<div class="empty-note">אין אירועים בתיק</div>';
  return form + '<div class="file-list">' + rows + '</div>';
}

function _repaint() {
  var s = getStudents().find(function (x) { return idEq(x.client_id, S._fileSid); });
  var box = document.getElementById('modal-body');
  if (s && box) box.innerHTML = _fileBodyHTML(s);
}

function fileScanPicked(input) {
  var f = input && input.files && input.files[0];
  var lbl = document.getElementById('file-scan-lbl');
  if (lbl) lbl.textContent = f ? f.name : 'צירוף סריקה';
}

async function saveFileEvent() {
  var text = (document.getElementById('file-text') || { value: '' }).value.trim();
  var date = (document.getElementById('file-date') || { value: '' }).value || dayToday();
  var inp = document.getElementById('file-scan');
  var file = inp && inp.files && inp.files[0];
  if (!text && !file) { toast(MSG_FILE_NEED, null, 'warn'); return; }
  var sid = S._fileSid, scan = null, eid = newClientId();
  if (file) {
    if (!navigator.onLine) { toast(MSG_UPLOAD_NEEDS_NET, null, 'off'); return; }
    if (file.size > FILE_MAX_BYTES) { toast(MSG_FILE_TOO_BIG, null, 'warn'); return; }
    // files/<מזהה תלמיד>/<מזהה האירוע>.<סיומת>
    scan = await gatePut('files/' + sid + '/' + eid + '.' + gateExt(file), file);
    if (!scan) return;
  }
  if (!getStudents().some(function (x) { return idEq(x.client_id, sid); })) return;
  _feSave({ client_id: eid, student_client_id: String(sid), event_date: date, body: text, scan: scan,
            created_by_client_id: sessUserId(), deleted: false, updated_at: Date.now(), deleted_at: null, deleted_by: null });
  _repaint();
  toast(MSG_FILE_ADDED, null, 'good');
}

function deleteFileEvent(id) {
  ask(MSG_DELETE, MSG_FILE_DEL_BODY, MSG_DELETE, icon('del'), null, true).then(function (yes) {
    if (!yes) return;
    var e = _feRows().find(function (r) { return r && idEq(r.client_id, id) && !r.deleted; });
    if (!e) return;
    _feSave(tombKill(Object.assign({}, e)));
    _repaint();
  });
}

export { deleteFileEvent, fileScanPicked, openStudentFile, saveFileEvent };
