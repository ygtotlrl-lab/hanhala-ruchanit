// app/constants.js — הנתונים: שמות הטבלאות, המחרוזות והקבועים
import { appConfigure } from '../core/util.js';

// ── מסירת התצורה ──
// כאן הנתונים שהליבה קוראת, והחיווט — ב-main.js; הקובץ הזה נטען ראשון, לפני כל קריאה לליבה.
// העידן עולה בשינוי צורת רשומה או מפתחה, ושינוי שם טבלה הוא שינוי כזה — המראה ממופתחת בשם.
// עותק בעידן ישן אינו נדחף — הממתין בו נרשם ביומן, והוא נזרק ונמשך מלא.
var DATA_ERA = 8;

appConfigure({ DATA_ERA: DATA_ERA });

// מחזיר true אם המטריצה השתנתה.
var HR_PERMS_KEY = 'hr_perms_cache';

// אין מסלול שכותב סיסמה מקוד שרץ בכל טעינה — .single() מחזירה data:null גם בלי התאמה,
// ולכן כתיבה כזו הייתה דורסת כל סיסמה שאינה ברירת המחדל.

// ── כניסה ──
// MSG_BAD_LOGIN הוא נוסח האפליקציה הזו בהחלטת מנהל, ולכן אינו במודול המשותף.
var MSG_BAD_LOGIN = 'שם משתמש או סיסמה שגויים';

// actRun קורא את התווית מ-data-busy — ספינר בלבד, בלי טקסט.
var MSG_BUSY_CHECK = '<span class="btn-spin" role="status" aria-label="בודק"></span>';

// אין לאחד עם «סיסמה שגויה» — משתמש בלי טביעה צריך שמנהל יקבע לו סיסמה, ולא לנסות שוב ושוב.
var MSG_NO_FP_ONLINE = 'למשתמש הזה אין סיסמה מוגדרת במערכת — יש לקבוע לו סיסמה חדשה במסך ניהול המשתמשים';

// ── הודעות פר-אפליקציה ──
var MSG_PERMS_CHANGED_PRE = 'ההרשאות שלך עודכנו — ';

var MSG_PERMS_CHANGED_POST = ' אינו זמין עוד';

var MSG_SERVER_DOWN_LOCAL = 'השרת לא זמין — כניסה מקומית, יאומת מחדש בהמשך';

var MSG_OFFLINE_LOGIN_LATER = 'כניסה במצב אופליין — יאומת מחדש כשהרשת תחזור';

var MSG_PICK_REASON = 'יש לבחור סיבה';

var MSG_PICK_START_DATE = 'יש לבחור תאריך התחלה';

var MSG_PICK_END_DATE = 'יש לבחור תאריך סיום, או להסיר את שורת תאריך הסיום';
var MSG_END_BEFORE_START = 'יש לבחור תאריך סיום אחרי תאריך ההתחלה';
var MSG_PICK_END_CHOICE = 'יש להוסיף תאריך סיום, או לבחור «ללא תאריך סיום»';

var MSG_ABSENCE_DUP = 'היעדרות זהה כבר רשומה לתלמיד';


var MSG_ACCESS_LIMITED = 'ללא גישה';


var MSG_USER_SAVED_NO_FP = 'משתמש נשמר — אך ללא הכנה לכניסה ללא רשת';

var MSG_USER_SAVED = 'משתמש נשמר!';

var MSG_ACTION_FAILED = 'הפעולה נכשלה: ';

var MSG_NO_LINK = 'אין חיבור';

var MSG_USER_OFF = 'משתמש הושבת';

var MSG_USER_ON = 'משתמש הופעל';


var MSG_NO_USER_SESSION = 'אין משתמש מחובר';

var MSG_FILL_ALL_X = 'נא למלא את כל השדות';

var MSG_PASS_MISMATCH_X = 'שתי הסיסמאות החדשות אינן זהות';

var MSG_PASS_NEEDS_NET = 'אין חיבור — לא ניתן לשנות סיסמה כעת';

var MSG_USER_SWITCHED_MID = 'המשתמש המחובר התחלף — הסיסמה לא שונתה';

var MSG_PASS_UPDATED_X = 'סיסמה עודכנה!';

var MSG_PASS_UPDATED_NO_FP = 'סיסמה עודכנה — אך ללא הכנה לכניסה ללא רשת';

// כאן הכניסה הראשונה דורשת חיבור — המראה ריקה עד המשיכה הראשונה.
var MSG_OFF_FIRST_LOGIN = 'אין חיבור לאינטרנט — נדרשת כניסה ראשונה עם חיבור לאינטרנט';

// טבלת המשתמשים נקראת בעלייה, וטבלה חסרה נאמרת לפני הכניסה ולא כ«סיסמה שגויה».
var MSG_TABLES_MISSING = 'טבלאות המערכת חסרות — יש להריץ את קובץ ההתקנה מול המסד';

var MSG_STUDENT_MISSING = 'תלמיד לא נמצא';

var MSG_MARKED_INACTIVE = ' סומן כלא פעיל';

var MSG_MARKED_ACTIVE = ' הוחזר לפעיל';
// תקופות הפעילות — כמו בשכר לימוד
var MSG_PERIOD_OVERLAP = 'התקופה חופפת לתקופה אחרת של התלמיד';
var MSG_PERIOD_OPEN_LAST = 'תקופה פתוחה — רק האחרונה; לתקופה שלפני אחרת נדרש חודש עזיבה';
var MSG_PERIOD_END_BEFORE = 'חודש העזיבה מוקדם מחודש ההצטרפות';
var MSG_PERIOD_NONE = 'לתלמיד נדרשת תקופת פעילות אחת לפחות';

var MSG_ADMINS_ONLY = 'גישה למנהלים בלבד';

var MSG_STUDENTS_ADMIN = 'ניהול רשימת תלמידים';

var MSG_MARK_INACTIVE_TITLE = 'סמן תלמיד כלא פעיל';

var MSG_YEAR_ROLL_TITLE = 'מעבר שנתי';

var MSG_YEAR_ROLL_C = '• שיעור ג\'';

var MSG_YEAR_UNSET = 'שנת הלימודים לא נקבעה בהגדרות — המעבר השנתי אינו זמין';
var MSG_YEAR_ROLL_A = '• שיעור א\' יישאר ריק לתלמידים חדשים';

var MSG_YEAR_ROLL_DONE = 'מעבר שנתי הושלם — ';

var MSG_STUDENTS_UPDATED = ' תלמידים עודכנו';

var MSG_STATUS_REVERTED = 'הסטטוס בוטל ל-';

var MSG_STATUS_HISTORY = 'היסטוריית סטטוסים';

var MSG_LIB_LOADING = 'הספרייה עדיין נטענת — יש לנסות שוב';

var MSG_FILE_READ_FAIL = 'שגיאה בקריאת הקובץ: ';

var MSG_WIPE_STUDENTS_BODY = 'למחוק את כל התלמידים מהמצבה?';

var MSG_STUDENTS_WIPED = ' תלמידים נמחקו';

var MSG_NO_STUDENTS_WIPE = 'אין תלמידים למחיקה';


var MSG_PDF_BUILDING = 'מייצר PDF...';

var MSG_PDF_FAIL = 'יצירת ה-PDF נכשלה: ';

var MSG_SESSION_OPEN_TODAY = 'סדר פתוח מהיום';

var MSG_CLOSE_SESSION_FIRST = 'יש לסגור תחילה את הסדר הנוכחי';


var MSG_SESSION_DONE = 'סדר כבר מולא';

var MSG_SESSION_OPEN_ELSEWHERE = 'הסדר כבר נפתח במכשיר אחר — הסימונים נשמרים לרשומה הקיימת';

var MSG_NEED_MINUTES = 'יש להזין מספר דקות';

var MSG_LATE_OVER_30 = 'מעל 30 דקות איחור יש לסמן כחיסור';

var MSG_DEL_SESSION_BODY = 'למחוק את הסדר?';

var MSG_ROW_DELETED = 'רשומה נמחקה';

var MSG_EXPORT_PDF = 'ייצוא PDF';

var MSG_EXPORT_XLS = 'ייצוא Excel';

var MSG_NO_EXPORT_DATA = 'אין נתונים לייצוא';

var MSG_NO_DATA_IN_RANGE = 'אין נתונים בטווח התאריכים שנבחר';


var MSG_EXPORT_FAIL = 'שגיאה בייצוא: ';

var MSG_CARE_SAVED = 'טיפול נשמר';

var MSG_DEL_CARE_BODY = 'למחוק את הטיפול?';

var MSG_CARE_MISSING = 'הטיפול לא נמצא';

var MSG_DELETED_MARK = 'נמחק';

var MSG_MONTH_DETAIL = 'פירוט חודשי — ';

var MSG_EDIT_MARK = 'עדכן סימון';

var MSG_ROW_MISSING = 'רשומה לא נמצאה';

var MSG_MARK_UPDATED = 'סימון עודכן';

var MSG_ABSENCE_ALERT = 'התראת חיסורים';
// שם המוסד — בראש כל מסמך מיוצא ובשוליו.
var HR_ORG = 'ישיבת תומכי תמימים ראשון לציון';
// גופן האפליקציה (Heebo המשתנה, core/fonts) — מוטמע בכל מסמך מיוצא.
var HR_FONT_RANGE_HE = 'U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F';
var HR_FONT_RANGE_LAT = 'U+0000-00FF,U+2000-206F,U+20AC,U+2122,U+2212,U+FEFF,U+FFFD';
var HR_EXPORT_FONTS = [
  { url: 'core/fonts/heebo-hebrew.woff2', weight: '100 900', range: HR_FONT_RANGE_HE },
  { url: 'core/fonts/heebo-latin.woff2', weight: '100 900', range: HR_FONT_RANGE_LAT }
];
// סף החריגה החודשי — בהתראה ובמסגרת האריח בהשגחה.
var HR_ALERT_ABS = 30, HR_ALERT_ABS_SLEEP = 3, HR_ALERT_LATE = 300;
// מראה שהבדיקה המחזורית (כל 3 שניות) אישרה בתוך החלון הזה — טרייה דיה לבדיקת הכפילות בפתיחת סדר.
var HR_FRESH_MS = 5000;
// תקרת ההמתנה לשרת בכניסה — אחריה נכנסים מהעותק שבמכשיר; ובלי רשת כלל — מיד. שרת שהתעורר משינה עונה בכ-4 שניות, ולכן 10.
var HR_LOGIN_NET_MS = 10000;


var MSG_SLEEP_OPEN = 'בדיקת שינה פתוחה';

var MSG_CLOSE_REPORT_FIRST = 'יש לסגור תחילה את הדו"ח הנוכחי';

var MSG_REPORT_DONE = 'דו"ח כבר מולא';

var MSG_REPORT_OPEN_ELSEWHERE = 'הדו"ח כבר נפתח במכשיר אחר — הסימונים נשמרים לרשומה הקיימת';

var MSG_DEL_ROW_BODY = 'למחוק את הרשומה?';

var MSG_SWITCH_TITLE = 'כניסה משתמש';

var MSG_SWITCH_NEED_PASS = 'נא להזין סיסמה';

var MSG_SWITCH_WRONG_PASS = 'סיסמא שגויה';

var MSG_SWITCHED_AS = 'נכנסת כ-';

var MSG_SOON_TITLE = 'המודול בבנייה';

var MSG_ADD_STUDENT_TITLE = 'הוספת תלמיד';

var MSG_EDIT_STUDENT_TITLE = 'עריכת תלמיד';

var MSG_NEED_STUDENT_NAME = 'נא להזין שם';

// ── מדיניות האחסון המקומי ──
var KV_TABLE = 'hr_settings';

// ── MIRROR_CFG ──
// tables היא פונקציה: PUSH_TABLES מוצהר אחרי הבלוק, וקריאה כאן הייתה מקבלת undefined.
// empty מחזירה null ולא מערך ריק — מפתח שאינו על הדיסק נופל לברירת המחדל, ורשימה ריקה אינה.
var HR_MIRROR_TABLES = ['hr_sessions', 'hr_marks', 'hr_sleep_sessions',
                        'hr_sleep_marks', 'hr_exams', 'hr_exam_marks', 'hr_report_vals', 'hr_file_events', 'hr_students_rows', KV_TABLE, 'hr_users'];

// המסמך הוא מודול ושם שמוגדר בו אינו גלובלי — השמות שנקראים מתגית וממפת הפעולות מוצבים על window במפורש.

// ── PUSH_CFG ──
// hr_users אינה נדחפת לעולם — המראה בלי סיסמאות, ודחיפתה הייתה כותבת סיסמה ריקה; מסלולה writeUser.
// הסדר קובע: הסדרים לפני המצבה, וההגדרות — בלי אב ובלי בן — אחרונות.
var PUSH_TABLES = ['hr_sessions', 'hr_marks', 'hr_sleep_sessions', 'hr_sleep_marks', 'hr_exams', 'hr_exam_marks', 'hr_report_vals', 'hr_file_events', 'hr_students_rows', KV_TABLE];

// ── שכבת השורות ──
// סימון נוכחות נכתב כשורה — ערך שלם נדרס כולו בכל כתיבה. session_date משוכפל ל-hr_marks — עמודת הסינון בשרת של טבלת הבן, בשם עמודת האב, כדי שהחלון והדוח פר-תלמיד לא יצטרפו לאב.
// deleted של הסדר יורד לכל סימוניו — אותו דוח, שאינו מצטרף לאב, היה קורא סימון של סדר מחוק כחי.

// השינה היא תצורה של אותו מסלול ולא העתקה שלו.
// note בשינה בלבד — ל-hr_marks אין עמודה כזו, ושורה שנושאת אותו נדחית ב-upsert כולו.
// pcols / mcols — עמודות שרק לזרם הזה, באב ובבן: המבחן נושא את חומרו וקבציו, והסימון — ציון וסריקה.
// flags — מתוך pcols, דגל שבמסד NOT NULL: נשלח תמיד כ-true או false — null נדחה, והשורה לא עולה לעולם.
var HR_ROWS_KINDS = {
  attend: { parent: 'hr_sessions',       child: 'hr_marks',       pk: PK_AT_SESS, note: false },
  sleep:  { parent: 'hr_sleep_sessions', child: 'hr_sleep_marks', pk: PK_SL_SESS, note: true  },
  exams:  { parent: 'hr_exams',          child: 'hr_exam_marks',  pk: PK_EX_SESS, note: true,
            pcols: ['material', 'material_file', 'draft_file', 'cls', 'extra'], flags: ['extra'], mcols: ['grade', 'scan'] }
};

// ── מקור הקריאה ──
// אין לקרוא ל-hrCfgGet ישירות למפתח שיש לו טבלה — הקריאה עוברת ב-hrCloudGet בלבד.
// הקורא דורש שחותמת שורת הסימון לא תהיה ישנה מחותמת האב — סימון שנמחק אינו מתעדכן ונשאר מאחור.
var HR_ROWS_READ_KEYS = { hr_sessions: 'attend', hr_students_rows: 'students', hr_sleep_sessions: 'sleep', hr_exams: 'exams' };

// ── DEV_CFG ──

// הדחיפה היא דחיפת-מצב של המפתח כולו — לכן האישור הוא pendConfirmPush(prefix, t0):
// דחיפה מוצלחת מאשרת כל סימון שנרשם לפני שהצילום נלקח.
var PK_AT_SESS = 'at-sess:', PK_SL_SESS = 'sl-sess:', PK_STUDENT = 'student:',
    PK_SET = 'setting:', PK_AT_MARK = 'at-mark:', PK_SL_MARK = 'sl-mark:',
    PK_EX_SESS = 'ex-sess:', PK_EX_MARK = 'ex-mark:', PK_RP_VAL = 'rp-val:', PK_FILE_EV = 'file-ev:';

var PEND_KV_PREFIX = {
  'hr_sessions': PK_AT_SESS, 'hr_marks': PK_AT_MARK,
  'hr_sleep_sessions': PK_SL_SESS, 'hr_sleep_marks': PK_SL_MARK,
  'hr_exams': PK_EX_SESS, 'hr_exam_marks': PK_EX_MARK, 'hr_report_vals': PK_RP_VAL,
  'hr_file_events': PK_FILE_EV, 'hr_students_rows': PK_STUDENT
};

// טבלאות שאינן לכל המשתמשים — הקריאה במסד לפי הרשאת הצפייה במודול (hr_can_view), ובמכשיר — רק למי שרשאי לקרוא:
// בלי הרשאה אין משיכה (משיכה ריקה הייתה מחיה את השורות שבמכשיר כממתינות), והשורות יורדות מהעותק.
var HR_SCOPED = {
  hr_report_vals: { mod: 'reports', cols: 'client_id,month,student_client_id,field,value,deleted,updated_at,deleted_at,deleted_by' },
  hr_file_events: { mod: 'files',   cols: 'client_id,student_client_id,event_date,body,scan,created_by_client_id,deleted,updated_at,deleted_at,deleted_by' }
};

// הגדרות שהעותק המקומי שלהן שטוח — מפתח משלו, ולא שורה במראת ההגדרות.
var HR_SET_FLAT = { attend_treats: 'hr_attend_treats', sleep_treats: 'hr_sleep_treats' };

// התפילות — קבועות בקוד ואינן נערכות בהגדרות; סדר שזה שמו הוא תפילה (איחור קל / משמעותי, בלי דקות).
var HR_PRAYER_NAMES = ['שחרית', 'מנחה', 'מעריב', 'ערבית'];

// הלימודים שנבחנים בהם — קבועים בקוד, בסדר גיליון הציונים; מבחן נפתח לאחד מהם.
var HR_EXAM_SUBJECTS = ['חסידות בוקר', 'נגלה עיונא', 'הלכה', 'נגלה גירסא', 'גאולה ומשיח', 'חסידות ערב'];

// תיקיית הלימוד במאגר הקבצים — באותו סדר כמו HR_EXAM_SUBJECTS; שם תיקייה — אותיות לטיניות בלבד.
// דוגמה בשדה החומר — באותו סדר כמו HR_EXAM_SUBJECTS.
var HR_EXAM_HINTS = ['המשך ס"ו, ד"ה יו"ט של ראש השנה', 'בבא קמא, דף ב. – ב:', 'שו״ע אדה״ז, סימן תלא – תלג', 'ראש השנה, דף ב. – ה:',
  'לקוטי שיחות חלק כז, שתי תקופות בימות המשיח', 'מלוקט ו׳, ד"ה והיה ביום ההוא'];
// המבחנים לפי שיעור — השלוחים נבחנים עם ג׳.
var HR_EXAM_CLS = ['a', 'b', 'g'];
var HR_EXAM_DIRS = ['chasidus-boker', 'nigle-iyun', 'halacha', 'nigle-girsa', 'geula', 'chasidus-erev'];
var MSG_UPLOAD_NEEDS_NET = 'העלאת קובץ דורשת חיבור לרשת';
var MSG_UPLOAD_FAIL = 'ההעלאה נכשלה: ';
var MSG_UPLOAD_OK = 'הקובץ הועלה';
var MSG_FILE_TOO_BIG = 'הקובץ גדול מדי (עד 15MB)';

// השיעורים — הקוד, השם והאות הקצרה; s — התלמידים השלוחים: בלי מחזור ובלי מעבר שנתי, רק הוספה והשבתה ידניות.
var HR_CLS_LIST = ['a', 'b', 'g', 's'];
var HR_CLS_NAME = { a: "שיעור א'", b: "שיעור ב'", g: "שיעור ג'", s: 'התלמידים השלוחים' };
var HR_CLS_SHORT = { a: 'א', b: 'ב', g: 'ג', s: 'של' };
// התפקידים בהערות האישיות שבגיליון, בסדרם; ר"מ ושני המשפיעים — לפי השיעור (הקבוצה שבאנשי הקשר מסומנת בשיעור), והשאר — לכל הישיבה.
var RP_ROLES = [['n1', 'ראש הישיבה'], ['n2', 'משגיח'], ['n3', 'ר"מ'], ['n4', 'משפיע חסידות בוקר'], ['n5', 'משפיע חסידות ערב'], ['n6', 'משיב'], ['n7', 'מדריך']];
var RP_ROLES_BY_CLS = { n3: 1, n4: 1, n5: 1 };
// טופס הרישום הציבורי — התצורה ההתחלתית (המצגת, השדות ועמודות המעקב), לפי הטופס שבגוגל; נכתבת ל-enroll_form כשאין בה ערך, ונערכת בהגדרות הטופס.
var ENROLL_DEFAULT = {"interval": 4, "images": [], "fields": [{"id": "s1", "type": "section", "label": "פרטי התלמיד"}, {"id": "first", "type": "text", "label": "שם פרטי", "req": true}, {"id": "last", "type": "text", "label": "שם משפחה", "req": true}, {"id": "nick", "type": "text", "label": "שם כינוי (אם יש)", "req": false}, {"id": "lineage", "type": "select", "label": "ייחוס", "req": true, "options": ["כהן", "לוי", "ישראל"]}, {"id": "prev", "type": "text", "label": "ישיבה קודמת", "req": true}, {"id": "idnum", "type": "idnum", "label": "מס' זהות", "req": true}, {"id": "hdob", "type": "hebdate", "label": "תאריך לידה עברי", "req": true}, {"id": "gdob", "type": "gdate", "label": "תאריך לידה לועזי", "req": true}, {"id": "sphone", "type": "tel", "label": "מספר טלפון תלמיד (אם יש)", "req": false}, {"id": "s2", "type": "section", "label": "פרטי ההורים"}, {"id": "father", "type": "text", "label": "שם האב", "req": true}, {"id": "fphone", "type": "tel", "label": "מספר טלפון האב", "req": true}, {"id": "femail", "type": "email", "label": "כתובת אימייל האב", "req": true}, {"id": "mother", "type": "text", "label": "שם האם", "req": true}, {"id": "mphone", "type": "tel", "label": "מספר טלפון האם", "req": true}, {"id": "memail", "type": "email", "label": "כתובת אימייל האם", "req": true}, {"id": "contact", "type": "select", "label": "נא לציין הורה ליצירת קשר (אם ישנה עדיפות)", "req": true, "options": ["אבא", "אמא", "גם וגם", "לא משנה"]}, {"id": "s3", "type": "section", "label": "כתובת"}, {"id": "city", "type": "text", "label": "עיר", "req": true}, {"id": "street", "type": "text", "label": "שם הרחוב, מספר הבית, (כניסה וקומה - אם יש)", "req": true}, {"id": "s4", "type": "section", "label": "מסמכים ומידע"}, {"id": "idscan", "type": "file", "label": "נא לצרף סריקה של תעודת זהות של התלמיד כולל הספח", "req": true, "help": "אם אין תעודת זהות - צילום דרכון"}, {"id": "medical", "type": "textarea", "label": "נא לציין אם יש מצב רפואי (כמו אלרגיה) או מידע אחר הנוגע לשהות התלמיד בישיבה / בפנימייה / ביציאה מחוץ לשטח המוסד", "req": false}, {"id": "consent", "type": "consent", "label": "נשמח לעדכן אתכם מדי פעם בחדשות הישיבה, באירועים ובאפשרויות להשתתף ולתמוך — בדוא״ל, ב־SMS ובוואטסאפ. אפשר להסיר את ההרשמה בכל עת.", "req": false}], "track": ["אישור רישום כללי", "תיוג", "רשימת תפוצה", "רישום לשבת ביקור", "אישור רישום לשבת", "מבחן", "התנהגות", "תאריך", "קבלה", "מכתב", "משוב רישום סופי", "הסדרת שכר לימוד", "חתימה על כלל המסמכים", "מצבת התלמידים", "מצבת משרד החינוך"], "privacy": "הפרטים נמסרים לישיבת תומכי תמימים ראשון לציון לצורך הרישום, הקשר עמכם וניהול הלימודים, ולא יועברו לאחרים אלא לפי דין (כגון דיווח למשרד החינוך). אפשר לעיין במידע ולבקש לתקנו בפנייה למזכירות הישיבה: ygtotlrl@gmail.com"};
// קבלה לישיבה — התצורה ההתחלתית: פרטי התלמיד · מסמכים לצפייה (docs: כותרת וקישור; link — קישור לדף ולא קובץ) · מסמכים לחתימה (items: כותרת · מסמך מצורף · שדות) · עמודות המעקב · הודעת הפרטיות (כבטופס הרישום);
// נכתבת ל-intake_form כשאין בה ערך, ונערכת ב«הגדרות הטופס» של «קבלה לישיבה». מסמך בלי קישור — בלי «צפייה במסמך».
var INTAKE_DEFAULT = {"fields": [{"id": "s1", "type": "section", "label": "פרטי התלמיד"}, {"id": "first", "type": "text", "label": "שם פרטי", "req": true}, {"id": "last", "type": "text", "label": "שם משפחה", "req": true}, {"id": "idnum", "type": "idnum", "label": "מס' זהות", "req": true}], "docs": [{"id": "d1", "title": "מכתב פתיחת שנת הלימודים", "url": ""}, {"id": "d2", "title": "לוח זמני השנה", "url": ""}, {"id": "d3", "title": "רשימת אנשי קשר", "url": ""}, {"id": "d4", "title": "סדר היום", "url": ""}], "items": [{"id": "i1", "title": "חתימה על תקנון הישיבה", "doc": "", "fields": []}, {"id": "i2", "title": "חוזה שכר לימוד", "doc": "", "fields": []}, {"id": "i3", "title": "הצהרת בריאות", "doc": "", "fields": []}, {"id": "i4", "title": "אישורי יציאה ל'מבצעים' וטיולים", "doc": "", "fields": []}, {"id": "i5", "title": "צילום תעודת זהות של שני ההורים", "doc": "", "fields": [{"id": "fid", "type": "file", "label": "צילום תעודת זהות של האב", "req": true, "help": "אם אין תעודת זהות - צילום דרכון"}, {"id": "mid", "type": "file", "label": "צילום תעודת זהות של האם", "req": true, "help": "אם אין תעודת זהות - צילום דרכון"}]}, {"id": "i6", "title": "בהמשך השנה — פרטי תעסוקה", "doc": "", "fields": []}, {"id": "i7", "title": "כרטיס טיסה לתשרי", "doc": "", "fields": []}], "track": [], "privacy": "הפרטים נמסרים לישיבת תומכי תמימים ראשון לציון לצורך הרישום, הקשר עמכם וניהול הלימודים, ולא יועברו לאחרים אלא לפי דין (כגון דיווח למשרד החינוך). אפשר לעיין במידע ולבקש לתקנו בפנייה למזכירות הישיבה: ygtotlrl@gmail.com"};
// שם השיעור בשבב הסינון — קצר, כדי שכל השבבים יהיו ברוחב אחד.
// «לא פעילים» ו«סמן תלמיד כלא פעיל»
var LBL_DEACT = 'לא פעיל';
var LBL_REACT = 'החזר לפעיל';
var MSG_DEACT_ASK_PRE = 'לסמן את ';
var MSG_DEACT_ASK_POST = ' כלא פעיל? אפשר להחזיר אותו מ«לא פעילים» בניהול הרשימה.';
var MSG_PL_NO_MATCH = 'אין תלמיד התואם את החיפוש';
var MSG_PL_NO_INACTIVE = 'אין תלמידים לא פעילים';
var MSG_PL_NO_ACTIVE = 'אין תלמידים פעילים';
// אות השיעור בטבלת המצבה — העמודה צרה, והשם המלא ברמז
var HR_CLS_LETTER = { a: 'א׳', b: 'ב׳', g: 'ג׳', s: 'ש׳' };
var HR_CLS_CHIP = { a: "שיעור א'", b: "שיעור ב'", g: "שיעור ג'", s: 'שלוחים' };

// סוגי הסטטוס של תלמיד — התווית והסמל, רשימה אחת לכל המסכים.
var ABS_TYPE_LBL = { approved: 'אישור', suspended: 'השעיה', dorm: 'פנימייה', left: 'לא שב' };
// «פנימייה» — נוכח במצבה, ובבית רק בסדרים האלה ובזמן השינה (hrAutoMark)
// סימון מהיום הזה ואילך — נרשם אחרי שהחלון ששואל על הסטטוס נכנס בכל מקום; לפניו סטטוס שהסתיים אינו מכריע (hrStatusMark)
var HR_STATUS_FROM = Date.parse('2026-12-28T00:00:00+02:00');
var HR_DORM_SESSIONS = ['חסידות בוקר', 'חסידות ערב', 'שחרית'];
var ABS_TYPE_ICON = { approved: 'approved', suspended: 'suspended', dorm: 'suspended', left: 'left' }; // שמות אייקון מהסט

// כשל רענון מהענן — המסך מציג את העותק שבמכשיר, ואומר זאת.

// מבחן נפתח רק אחרי שנבחר תאריך — השדה ריק כברירה.
var MSG_EXAM_PICK_DATE = 'יש לבחור תאריך למבחן';


// כותרות החלונות וההודעות — מחרוזת למשתמש היא קבוע.
var MSG_NO_PERM = 'אין הרשאה';
var MSG_FILE_NO_PERM = 'אין הרשאה לקובץ';
var MSG_FILE_NET = 'הקובץ עוד לא נשמר במכשיר — הפתיחה הראשונה דורשת רשת';
var MSG_FILE_OPEN_FAIL = 'הקובץ לא נפתח — אין חיבור לשרת';
var TTL_FILE = 'תיק אישי — ';
var MSG_FILE_NEED = 'יש לכתוב את האירוע או לצרף סריקה';
var MSG_FILE_ADDED = 'האירוע נוסף לתיק';
var MSG_FILE_DEL_BODY = 'למחוק את האירוע מהתיק האישי?';
var TTL_CONTACTS = 'דף אנשי הקשר';
var MSG_LINK_COPIED = 'הקישור הועתק';
var TTL_MEETING = 'שיבוץ לאסיפת הורים';
var TTL_RESP_PRE = 'התגובות — ';
var MSG_MEET_CANCEL_PRE = 'לבטל את השיבוץ של ';
var MSG_MEET_CANCEL_AT = ' אצל ';
var MSG_MEET_CANCEL_HOUR = ' בשעה ';
var MSG_MEET_CANCEL_OK = 'ביטול השיבוץ';
var MSG_MEET_CANCEL_FAIL = 'הביטול נכשל — אין חיבור לשרת';
var TTL_MEETING_SET = 'אסיפת הורים — הגדרות';
var MSG_MEET_NEW = 'נפתחה האסיפה של ';
var MSG_RP_EXAMS_PART = 'חלק מטפסי המבחנים לא צורפו — אין חיבור לשרת';
var TTL_INTAKE = 'קבלה לישיבה';
var MSG_RESP_RELOGIN = 'נדרשת כניסה מחדש לתגובות';
var MSG_SAVE_FAIL_NET = 'השמירה נכשלה — אין חיבור לשרת';
var MSG_RESP_DEL_PRE = 'למחוק את התגובה של ';
var MSG_DEL_FAIL_NET = 'המחיקה נכשלה — אין חיבור לשרת';
var TTL_SET_POST = ' — הגדרות';
var TTL_ENROLL = 'טופס רישום';
var MSG_IMG_NEED_NET = 'העלאת תמונה דורשת רשת';
var MSG_IMG_FAIL = 'העלאת התמונה נכשלה';
var TTL_INACTIVE = 'תלמידים לא פעילים';

export { LBL_DEACT, LBL_REACT, MSG_DEACT_ASK_POST, MSG_DEACT_ASK_PRE, MSG_PL_NO_ACTIVE, MSG_PL_NO_INACTIVE, MSG_PL_NO_MATCH, ABS_TYPE_ICON, HR_DORM_SESSIONS, HR_STATUS_FROM, MSG_EXAM_PICK_DATE, ABS_TYPE_LBL, HR_CLS_CHIP, HR_CLS_LETTER, HR_CLS_LIST, HR_CLS_NAME, HR_CLS_SHORT, HR_EXAM_CLS, HR_EXAM_DIRS, HR_EXAM_HINTS, HR_EXAM_SUBJECTS, HR_MIRROR_TABLES, RP_ROLES, RP_ROLES_BY_CLS, ENROLL_DEFAULT, INTAKE_DEFAULT, HR_PRAYER_NAMES,
         MSG_FILE_TOO_BIG, MSG_UPLOAD_FAIL, MSG_UPLOAD_NEEDS_NET, MSG_UPLOAD_OK, HR_PERMS_KEY, HR_ROWS_KINDS, HR_ROWS_READ_KEYS,
         HR_ALERT_ABS, HR_ALERT_ABS_SLEEP, HR_ALERT_LATE, HR_EXPORT_FONTS, HR_FRESH_MS, HR_LOGIN_NET_MS, HR_ORG, HR_SET_FLAT, KV_TABLE, MSG_ABSENCE_ALERT, MSG_ABSENCE_DUP, MSG_ACCESS_LIMITED,
         MSG_ACTION_FAILED, MSG_ADD_STUDENT_TITLE, MSG_ADMINS_ONLY, MSG_BAD_LOGIN,
         MSG_BUSY_CHECK, MSG_CARE_MISSING, MSG_CARE_SAVED, MSG_CLOSE_REPORT_FIRST,
         MSG_CLOSE_SESSION_FIRST, MSG_DELETED_MARK, MSG_DEL_CARE_BODY,
         MSG_DEL_ROW_BODY, MSG_DEL_SESSION_BODY,
         MSG_EDIT_MARK, MSG_EDIT_STUDENT_TITLE, MSG_EXPORT_FAIL,
         MSG_EXPORT_PDF, MSG_EXPORT_XLS, MSG_FILE_READ_FAIL, MSG_FILL_ALL_X,
         MSG_LATE_OVER_30, MSG_LIB_LOADING, MSG_MARKED_ACTIVE, MSG_MARKED_INACTIVE, MSG_PERIOD_END_BEFORE, MSG_PERIOD_NONE, MSG_PERIOD_OPEN_LAST, MSG_PERIOD_OVERLAP,
         MSG_MARK_INACTIVE_TITLE, MSG_MARK_UPDATED, MSG_MONTH_DETAIL, MSG_NEED_MINUTES,
         MSG_NEED_STUDENT_NAME, MSG_NO_DATA_IN_RANGE, MSG_NO_EXPORT_DATA,
         MSG_NO_FP_ONLINE, MSG_NO_LINK, MSG_NO_STUDENTS_WIPE, MSG_NO_USER_SESSION,
         MSG_OFFLINE_LOGIN_LATER, MSG_OFF_FIRST_LOGIN, MSG_PASS_MISMATCH_X,
         MSG_PASS_NEEDS_NET, MSG_PASS_UPDATED_NO_FP, MSG_PASS_UPDATED_X, MSG_PDF_BUILDING,
         MSG_PDF_FAIL, MSG_PERMS_CHANGED_POST, MSG_PERMS_CHANGED_PRE,
         MSG_PICK_END_CHOICE, MSG_END_BEFORE_START, MSG_PICK_END_DATE, MSG_PICK_REASON,
         MSG_PICK_START_DATE, MSG_REPORT_DONE,
         MSG_REPORT_OPEN_ELSEWHERE, MSG_ROW_DELETED, MSG_ROW_MISSING,
         MSG_SERVER_DOWN_LOCAL, MSG_SESSION_DONE, MSG_SESSION_OPEN_ELSEWHERE,
         MSG_SESSION_OPEN_TODAY, MSG_SLEEP_OPEN, MSG_SOON_TITLE,
         MSG_STATUS_HISTORY, MSG_STATUS_REVERTED, MSG_STUDENTS_ADMIN,
         MSG_STUDENTS_UPDATED, MSG_STUDENTS_WIPED, MSG_STUDENT_MISSING, MSG_SWITCHED_AS,
         MSG_SWITCH_NEED_PASS, MSG_SWITCH_TITLE, MSG_SWITCH_WRONG_PASS,
         MSG_TABLES_MISSING, MSG_USER_OFF, MSG_USER_ON, MSG_USER_SAVED,
         MSG_USER_SAVED_NO_FP, MSG_USER_SWITCHED_MID, MSG_WIPE_STUDENTS_BODY,
         MSG_YEAR_ROLL_A, MSG_YEAR_ROLL_C,
         MSG_YEAR_ROLL_DONE, MSG_YEAR_ROLL_TITLE, MSG_YEAR_UNSET, PEND_KV_PREFIX, PK_AT_SESS, PK_SET,
         PK_AT_MARK, PK_EX_MARK, PK_EX_SESS, PK_RP_VAL, PK_FILE_EV, HR_SCOPED, PK_SL_MARK, PK_SL_SESS, PK_STUDENT, PUSH_TABLES,
         MSG_NO_PERM, MSG_FILE_NET, MSG_FILE_NO_PERM, MSG_FILE_OPEN_FAIL, TTL_FILE, MSG_FILE_NEED, MSG_FILE_ADDED, MSG_FILE_DEL_BODY, TTL_CONTACTS, MSG_LINK_COPIED, TTL_MEETING, TTL_RESP_PRE, MSG_MEET_CANCEL_PRE, MSG_MEET_CANCEL_AT, MSG_MEET_CANCEL_HOUR, MSG_MEET_CANCEL_OK, MSG_MEET_CANCEL_FAIL, TTL_MEETING_SET, MSG_MEET_NEW, MSG_RP_EXAMS_PART, TTL_INTAKE, MSG_RESP_RELOGIN, MSG_SAVE_FAIL_NET, MSG_RESP_DEL_PRE, MSG_DEL_FAIL_NET, TTL_SET_POST, TTL_ENROLL, MSG_IMG_NEED_NET, MSG_IMG_FAIL, TTL_INACTIVE };
