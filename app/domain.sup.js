// app/domain.sup.js — סדרים ושינה: השגחה, טיפולים והגדרות המודול, לשני הזרמים
import { MSG_DELETE, dayToday, readNum, uniqHas } from '../core/util.js';
import { idEq, newClientId, pullStale, tombKill } from '../core/sync.js';
import { sessUserId, usersNameOf } from '../core/auth.js';
import { ask, closeModal, esc, openModal, toast } from '../core/ui.js';
import { ABS_TYPE_ICON, HR_ALERT_ABS, HR_ALERT_LATE, HR_CLS_NAME, HR_CLS_SHORT, MSG_CARE_MISSING, MSG_CARE_SAVED, MSG_DELETED_MARK, MSG_DEL_CARE_BODY, MSG_EDIT_MARK, MSG_LATE_OVER_30, MSG_MARK_UPDATED, MSG_MONTH_DETAIL, MSG_NEED_MINUTES, MSG_ROW_MISSING } from './constants.js';
import { S } from './state.js';
import { atvCls, getActiveAbsences, getStudents, hrDayWin, hrMarks, hrSortStudents, hrSupervisionAccess } from './domain.js';
import { _hcMN, _hcYL, hrDayHeb, hrDayHebFmt, hrHebMonthWin, hrSessHeb } from './domain.hebdate.js';
import { hebDayLabel } from '../core/hebrew.js';
import { hrCachedArr, hrCachedCfg, hrCfgOf, hrDow, hrIsPrayer, hrLiveTreats, hrLoadData, hrLoadTreats,
         hrMarkLabels, hrPullCfg, hrPullSessions, hrPullTreats, hrRenderTodaySessions, hrSaveCfg,
         hrSaveData, hrSaveTreats, hrSortAbsenceRows, hrSortSupRecords, hrSortTreats,
         hrSupMonth } from './domain.sessions.js';
import { hrRenderArchive } from './domain.arc.js';
import { icon } from './icons.js';
import { hrFirstMonthKey, hrKeyParts, hrMonthKey, hrMonthKeyAdd, hrMonthKeyNow, hrStudentInHebMonth } from './domain.periods.js';
import { stIcon } from '../core/icons.js';

// ── השגחה, טיפולים והתראה ──
// המעבר בין החודשים — מהחודש הראשון שבו תלמיד כלשהו פעיל ועד החודש הנוכחי.
function hrSupNav(st, dir) {
  var k=hrMonthKeyAdd(hrMonthKey(S[st.v+'SupHY'], S[st.v+'SupMI']), dir);
  if(!k||k<hrFirstMonthKey()||k>hrMonthKeyNow()) return;
  var p=hrKeyParts(k);
  S[st.v+'SupHY']=p.hy;S[st.v+'SupMI']=p.mi;
  hrRenderSupervision(st);
}

async function hrRenderSupervision(st) {
  var el=document.getElementById(st.p+'-sup-content');
  if(!el) return;
  if(!hrSupervisionAccess()){
    el.innerHTML='<div class="empty-note">'+stIcon(icon('key'))+'גישה לחניכים בכירים ומנהלים בלבד</div>';return;
  }
  // מציג מיד — ניווט בין חודשים אינו ממתין לרשת; הרענון נשאר ובא אחרי הציור, כי המשגיח צריך נתון טרי
  var cD=hrCachedArr(st.v+'Data',st.table);
  var cT=hrCachedArr(st.v+'Treats',st.treatsLs);
  if(cD&&cT) _hrSupPaint(st,el,cD,cT);
  else el.innerHTML='<div class="loading-note" role="status" aria-label="טוען"><span class="view-spin"></span></div>';
  var ok=await Promise.all([hrPullSessions(st, hrHebMonthWin(hrSupMonth(st), S[st.v+'SupMI'])), hrPullTreats(st)]);
  _hrSupPaint(st, el, hrCachedArr(st.v+'Data',st.table)||[], hrCachedArr(st.v+'Treats',st.treatsLs)||[]);
  // כשל משיכה מסומן גלוי — המשגיח מחליט על סמך מה שהוא רואה; בפס המצב של הליבה
  pullStale(!(ok[0]&&ok[1]));
}

function _hrSupPaint(st, el, rawData, rawTreats) {
  var data=(rawData||[]).filter(function(r){ return !(r && r.deleted); });
  hrSupMonth(st);
  var hy=S[st.v+'SupHY'],mi=S[st.v+'SupMI'];
  // מי שבישיבה בחודש המוצג — תקופות הפעילות
  var students=hrSortStudents(getStudents()).filter(function(s){return hrStudentInHebMonth(s,hy,mi);});
  var treats=hrLiveTreats(rawTreats);
  var p=st.p;
  var mLabel=_hcMN(hy)[mi]+' '+_hcYL(hy);

  var vk=hrMonthKey(hy,mi),pk=hrMonthKeyAdd(vk,-1),nk=hrMonthKeyAdd(vk,1);
  var hasPrev=!!pk&&pk>=hrFirstMonthKey();
  var hasNext=!!nk&&nk<=hrMonthKeyNow();

  var navStyle='sup-nav';
  var navHTML='<div class="sup-nav-bar">'+
    '<button data-act="'+p+'-sup-nav" data-dir="-1" class="'+navStyle+(hasPrev?'':' sup-nav-off')+'"'+(hasPrev?'':' disabled')+' aria-label="החודש הקודם">'+icon('prev')+'</button>'+
    '<span class="sup-nav-label">'+mLabel+'</span>'+
    '<button data-act="'+p+'-sup-nav" data-dir="1" class="'+navStyle+(hasNext?'':' sup-nav-off')+'"'+(hasNext?'':' disabled')+' aria-label="החודש הבא">'+icon('next')+'</button>'+
  '</div>';
  // המיון — מתחת לחודש, בשבבים (ולא במתג המקטעים של הלשוניות): חיסורים · שם · שיעור
  var sortBy=S[st.v+'SupSort']||'abs';
  navHTML+='<div class="sup-sort"><span class="sup-sort-l">מיון</span><div class="fchips">'+
    [['abs','חיסורים'],['name','שם'],['cls','שיעור']].map(function(x){
      var on=x[0]===sortBy;
      return '<button type="button" class="fchip'+(on?' on':'')+'" aria-pressed="'+on+'" data-act="'+p+'-sup-sort" data-id="'+x[0]+'"><span class="fchip-l">'+x[1]+'</span></button>';
    }).join('')+'</div></div>';

  if(!data||!data.length){
    el.innerHTML=navHTML+'<div class="empty-note">אין נתונים עדיין</div>';return;
  }

  var stats={};
  // חיסור בתפילה ובסדר נספרים בנפרד ויחד; האיחור בדקות — בסדרים בלבד, ובתפילה — קל ומשמעותי, שאינם חיסור
  students.forEach(function(s){stats[s.client_id]={name:s.name,cls:s.cls,absent:0,absSed:0,absPr:0,lateMin:0,lk:0,lm:0,records:[]};});
  data.forEach(function(rec){
    var dh=rec.session_date?hrSessHeb(rec):null;
    if(!dh||dh.hy!==hy||dh.mi!==mi) return;
    Object.entries(hrMarks(rec)).forEach(function(e){
      var sid=e[0],m=e[1];
      if(!stats[sid]) return;
      var r={client_id:rec.client_id,session:rec.session,session_date:rec.session_date,mark:m.status,minutes:m.minutes||0};
      if(st.note) r.note=m.note||'';
      // נספרים רק חיסור ו-x — לא אישור, בבית או מנוחה
      var pr=hrIsPrayer(st, rec.session);
      if(m.status==='e' || m.status==='x'){
        stats[sid].absent++;
        if(pr) stats[sid].absPr++; else stats[sid].absSed++;
        stats[sid].records.push(r);
      }
      if(m.status==='l'){
        stats[sid].lateMin+=m.minutes||0;
        stats[sid].records.push(r);
      }
      if(m.status==='lk'||m.status==='lm'){
        stats[sid][m.status]++;
        stats[sid].records.push(r);
      }
    });
  });

  // הרשימה נבנית מסדר התלמידים ולא מ-Object.entries — מפתח שנראה כמספר שלם ממוין מספרית לפני השאר
  var rows=students.map(function(s){return [String(s.client_id), stats[s.client_id]];})
    .filter(function(e){return e[1]&&(e[1].absent>0||e[1].lateMin>0||e[1].lk>0||e[1].lm>0);});
  // שם ושיעור — בסדר המצבה (students כבר ממוין: שיעור ובתוכו א״ב); חיסורים — מהרב למעט
  if(sortBy==='name') rows.sort(function(a,b){return String(a[1].name||'').localeCompare(String(b[1].name||''),'he');});
  else if(sortBy!=='cls') rows=hrSortAbsenceRows(rows);

  // מי שמושעה עכשיו — האריח שלו מוקפא ויורד לתחתית, מתחת לקו «בהשעיה»; המיון נשמר בכל חלק
  var susp={};
  students.forEach(function(s){ if(getActiveAbsences(s).some(function(a){return a.type==='suspended';})) susp[s.client_id]=1; });
  rows=rows.filter(function(e){return !susp[e[0]];}).concat(rows.filter(function(e){return susp[e[0]];}));
  var nSusp=rows.filter(function(e){return susp[e[0]];}).length, lined=false;

  if(!rows.length){
    el.innerHTML=navHTML+'<div class="empty-note">אין '+st.absMany+' ב'+mLabel+'</div>';return;
  }

  S[st.v+'SupRecords']={};
  S[st.v+'SupStats']={};
  rows.forEach(function(e){S[st.v+'SupRecords'][e[0]]=e[1].records||[];S[st.v+'SupStats'][e[0]]=e[1];});

  var cfg=hrCfgOf(st);
  var html=navHTML+'<div class="sup-tiles">';
  rows.forEach(function(e){
    var sid=e[0],sr=e[1];
    var stuTreats=treats.filter(function(t){return String(t.student_client_id)===String(sid);});
    sr.treats=stuTreats.length;
    var lastTreat=stuTreats.length?hrSortTreats(stuTreats)[0]:null;
    var lastHTML='';
    if(lastTreat){
      var ltIso=lastTreat.treat_date||'';
      var ltDateStr=ltIso?hrDayHebFmt(ltIso):'';
      lastHTML='<span class="badge-ok">'+stIcon(icon('edit'))+'יום '+hrDow(ltIso)+' '+esc(ltDateStr)+'</span>';
    }
    // חריגה מהסף (20 חיסורים או 300 דקות איחור בחודש) — מסגרת אדומה לאריח, בלי תג
    var frozen=!!susp[sid];
    if(frozen&&!lined){ lined=true; html+='</div><div class="sup-frz-line"><span>'+icon(ABS_TYPE_ICON.suspended)+'בהשעיה · '+nSusp+'</span></div><div class="sup-tiles">'; }
    var over=!frozen&&(sr.absent>=HR_ALERT_ABS||sr.lateMin>=HR_ALERT_LATE);
    var clsLabel=HR_CLS_SHORT[sr.cls]||sr.cls||'';
    // אריח לכל תלמיד: שיעור וחץ למעלה, השם, ושני מספרים גדולים — חיסורים וטיפולים; «פירוט» לרוחב האריח
    html+='<div id="'+p+'-sup-card-'+sid+'" class="sup-card-pane sup-card'+(over?' sup-over':'')+(frozen?' sup-frozen':'')+'"'+(over?' title="חרג מהסף החודשי"':'')+'>';
    html+='<div class="sup-card-head" data-act="toggle-next" data-chev="'+p+'-sup-chev">';
    html+='<div class="sup-tile-top"><span class="sup-card-class">'+esc(HR_CLS_NAME[sr.cls]||clsLabel)+'</span><span class="sup-chev-icon '+p+'-sup-chev">'+icon('down')+'</span></div>';
    html+='<div class="rec-main"><div class="rec-title">'+esc(sr.name)+'</div>'+(lastHTML?'<div class="rec-last">'+lastHTML+'</div>':'')+'</div>';
    html+='<div class="sup-card-stats">';
    html+='<div class="sup-st sup-st-abs"><b>'+sr.absent+'</b><span>'+st.absMany+'</span></div>';
    // בזרם שיש בו תפילות — חיסורים וטיפולים בלבד, והשאר בפירוט
    if(!st.prayers) html+='<div class="sup-st sup-st-late"><b>'+sr.lateMin+'</b><span>דקות</span></div>';
    html+='<div class="sup-st sup-st-treat"><b>'+stuTreats.length+'</b><span>טיפולים</span></div>';
    html+='</div>';
    html+='<button data-act="'+p+'-sup-detail" data-id="'+esc(sid)+'" class="sup-detail-btn">'+icon('search')+'פירוט</button>';
    html+='</div>';
    html+='<div class="sup-card-body hidden" data-ks-area>';
    html+='<div class="treat-add">';
    html+='<div class="panel-head-sm">הוספת טיפול</div>';
    html+='<div class="chip-row" data-ks>';
    html+='<select aria-label="סוג הטיפול" id="'+p+'-treat-type-'+sid+'" class="treat-select">'+
      cfg.treats.map(function(t){return '<option>'+esc(t)+'</option>';}).join('')+'</select>';
    html+='<input aria-label="הערה (אופציונלי)" id="'+p+'-treat-note-'+sid+'" placeholder="הערה (אופציונלי)" class="treat-note-input">';
    html+='<button data-act="'+p+'-add-treat" data-ksave data-id="'+esc(sid)+'" class="treat-save-btn">' + icon('plus') + 'הוספה</button>';
    html+='</div></div>';
    if(stuTreats.length){
      html+='<div class="panel-head-sm">היסטוריית טיפולים</div>';
      html+=stuTreats.slice().reverse().map(function(t){
        var dl=t.treat_date?hrDayHebFmt(t.treat_date):'';
        return '<div class="treat-row">'+
          '<span class="rec-muted">'+esc(dl)+'</span>'+
          '<span class="treat-type">'+esc(t.type)+'</span>'+
          (t.note?'<span class="rec-muted">— '+esc(t.note)+'</span>':'')+
          '<span class="gap"></span>'+
          '<span class="unit-hint">'+esc(usersNameOf(t.created_by_client_id))+'</span>'+
          '<button data-act="'+p+'-del-treat" data-id="'+esc(t.id)+'" aria-label="מחיקה" title="מחיקה" class="treat-del-btn">'+icon('del')+'</button>'+
        '</div>';
      }).join('');
    }
    html+='</div></div>';
  });
  html+='</div>';
  el.innerHTML=html;
}

// ── טיפולים ופירוט תלמיד ──
async function hrAddTreat(st, sid) {
  var typeEl=document.getElementById(st.p+'-treat-type-'+sid);
  var noteEl=document.getElementById(st.p+'-treat-note-'+sid);
  if(!typeEl) return;
  var now=new Date();
  var rec={
    id:newClientId(),
    student_client_id:sid,
    treat_date:dayToday(),
    type:typeEl.value,
    note:noteEl?noteEl.value:'',
    created_by_client_id:sessUserId(),
    created_at:now.toISOString(),
    updated_at:now.getTime() // חובה למיזוג — רשומה בלי updated_at נופלת
  };
  var treats=await hrLoadTreats(st);
  treats.push(rec);
  // הכתיבה למכשיר סינכרונית בראש hrSaveTreats — הציור מהעותק מיד, והענן ברקע
  var _p=hrSaveTreats(st, treats);
  if(noteEl) noteEl.value='';
  _hrSupRepaint(st);
  toast(MSG_CARE_SAVED, null, 'good');
  await _p;
}

function hrDeleteTreat(st, id) {
  ask(MSG_DELETE, MSG_DEL_CARE_BODY, MSG_DELETE, icon('del'), null, true)
    .then(function (yes) { if (yes) _hrDeleteTreatConfirmed(st, id); });
}

async function _hrDeleteTreatConfirmed(st, id) {
  closeModal();
  var treats=await hrLoadTreats(st);
  // tombstone ולא filter — רשומה שנעלמת בלי סימון חוזרת מהענן במיזוג הבא
  var ts=Date.now(), found=false;
  treats.forEach(function(t){
    if(!t||String(t.id)!==String(id)||t.deleted) return;
    tombKill(t, ts); found=true;
  });
  if(!found){ toast(MSG_CARE_MISSING, null, 'warn'); hrRenderSupervision(st); return; }
  var _p=hrSaveTreats(st, treats);
  _hrSupRepaint(st);
  toast(MSG_DELETED_MARK, null, 'good');
  await _p;
}

// הציור שאחרי פעולה — מהעותק שבמכשיר בלבד, בלי משיכה מהענן (hrRenderSupervision מושך)
function _hrSupRepaint(st) {
  var el=document.getElementById(st.p+'-sup-content');
  if(el) _hrSupPaint(st, el, hrCachedArr(st.v+'Data',st.table)||[], hrCachedArr(st.v+'Treats',st.treatsLs)||[]);
}

// ── פירוט חודשי לתלמיד ──
function hrSupDetail(st, sid) {
  var students=getStudents();
  var stu=students.find(function(s){return String(s.client_id)===String(sid);});
  var name=stu?stu.name:'תלמיד';
  var records=(S[st.v+'SupRecords']&&S[st.v+'SupRecords'][sid])||[];
  var LBL=hrMarkLabels(st);
  var sum=(S[st.v+'SupStats']&&S[st.v+'SupStats'][sid])||null;
  var sumHTML='';
  if(st.prayers&&sum){
    var cell=function(lbl,n,code){return '<div class="sup-sum-cell"><span class="'+(code?atvCls(code)+' ':'')+'sup-sum-n">'+n+'</span><span class="sup-sum-l">'+lbl+'</span></div>';};
    // שורה עליונה — טיפולים · סה״כ חיסורים · דקות איחור; ומתחתיה ארבעת הפילוחים
    sumHTML='<div class="sup-sum sup-sum-3">'+cell('טיפולים',sum.treats||0,'p')+cell('סה״כ חיסורים',sum.absent,'e')+cell('דקות איחור',sum.lateMin,'l')+'</div>'+
      '<div class="sup-sum sup-sum-4">'+cell('חיסורים בסדרים',sum.absSed,'e')+cell('חיסורים בתפילות',sum.absPr,'e')+
      cell('איחורים קלים בתפילה',sum.lk,'lk')+cell('איחורים משמעותיים בתפילה',sum.lm,'lm')+'</div>';
  }

  var rowsHTML='';
  if(!records.length){rowsHTML='<div class="loading-note">אין '+st.absMany+' בחודש זה</div>';}
  else{
    // לפי ימים — תג לוח אחד ליום, ובתוכו הסדרים לפי סדר היום (שעת ההתחלה שבהגדרות)
    var lastDay=null;
    hrSortSupRecords(records, hrCfgOf(st).sessions).forEach(function(r){
      var lbl=r.mark==='l'?('איחור — '+(r.minutes||0)+' ד׳'):(LBL[r.mark]||r.mark);
      var noteStr=r.note?(' — '+r.note):'';
      if(r.session_date!==lastDay){
        if(lastDay!==null) rowsHTML+='</div></div>';
        lastDay=r.session_date;
        var dh=hrDayHeb(r.session_date);
        rowsHTML+='<div class="mh-day"><span class="mh-cal"><small>'+esc(hrDow(r.session_date))+'</small><b>'+esc(hebDayLabel(dh.day))+'</b><small>'+esc(_hcMN(dh.hy)[dh.mi]||'')+'</small></span><div class="mh-day-rows">';
      }
      rowsHTML+='<div class="mark-hist-row">';
      rowsHTML+='<span class="mh-main"><span class="mark-hist-sess">'+esc(r.session)+'</span>'+
        '<span class="'+atvCls(r.mark)+' hist-mark">'+esc(lbl)+esc(noteStr)+'</span></span>';
      rowsHTML+='<button data-act="'+st.p+'-mark-edit" data-rec="'+esc(r.client_id)+'" data-sid="'+esc(sid)+'" data-code="'+esc(r.mark)+'" class="mark-edit-btn">'+icon('edit')+'עריכה</button>';
      rowsHTML+='</div>';
    });
    rowsHTML+='</div></div>';
  }

  openModal(MSG_MONTH_DETAIL+name,
    sumHTML+'<div class="scroll-pane">'+rowsHTML+'</div>','', icon('calendar'));
}

function hrSupEditMarkDlg(st, recId, sid, curMark) {
  var rec=(S[st.v+'Data']||[]).find(function(r){return idEq(r.client_id,recId);});
  var pr=!!rec&&hrIsPrayer(st, rec.session);
  var CODES=[
    {c:'p', lbl:icon('check')+'נוכח'}
  ].concat(pr?[{c:'lk', lbl:icon('clock')+'איחור קל'},{c:'lm', lbl:icon('clock')+'איחור משמעותי'}]:[{c:'l', lbl:icon('clock')+'איחור'}],[
    {c:'e', lbl:icon('minus')+'חיסור'},
    {c:'x', lbl:icon('close')+st.xOne},
    {c:'ap', lbl:'א באישור'},
    {c:'ak', lbl:'ב בבית'},
    {c:'a', lbl:'ג מנוחה'}
  ]);
  // איחור בסדר — עם דקות: הבחירה פותחת את שדה הדקות, והשמירה — ממנו (hrSupLateDlg)
  var btnsHTML=CODES.map(function(cd){
    var active=cd.c===curMark?'mark-on':'mark-off';
    return '<button data-act="'+st.p+(cd.c==='l'?'-mark-late':'-mark-set')+'" data-rec="'+esc(recId)+'" data-sid="'+esc(sid)+'" data-code="'+esc(cd.c)+'" '+
      'class="'+atvCls(cd.c)+' '+active+' mark-pick">'+cd.lbl+'</button>';
  }).join('');
  openModal(MSG_EDIT_MARK,
    '<div class="chip-row">'+btnsHTML+'</div>',
    // ביטול חוזר לפירוט של אותו תלמיד, ולא לרשימה
    '<button data-act="'+st.p+'-sup-detail" data-id="'+esc(sid)+'" class="md-btn-ghost">ביטול</button>', icon('edit'));
}

function hrSupLateDlg(st, recId, sid) {
  var rec=(S[st.v+'Data']||[]).find(function(r){return idEq(r.client_id,recId);});
  var m=rec&&rec.marks?rec.marks[sid]:null, cur=m&&m.status==='l'&&m.minutes?m.minutes:'';
  openModal('דקות האיחור',
    // שדה הדקות של הרישום כמות שהוא — השדה, «דק׳» ו«אישור»
    '<div class="late-field"><input id="'+st.p+'-sup-min" aria-label="דק׳" type="text" inputmode="numeric" maxlength="2" value="'+cur+'" placeholder="דק׳" class="late-input">'+
      '<span class="unit-hint">דק׳</span>'+
      '<button data-act="'+st.p+'-mark-set" data-rec="'+esc(recId)+'" data-sid="'+esc(sid)+'" data-code="l" class="late-ok-btn">'+icon('check')+'אישור</button></div>',
    '<button data-act="'+st.p+'-sup-detail" data-id="'+esc(sid)+'" class="md-btn-ghost">ביטול</button>', icon('clock'));
  var i=document.getElementById(st.p+'-sup-min');
  if(i) i.focus();
}

async function hrEditMark(st, recId, sid, newCode) {
  // איחור — הדקות מהשדה, 1–30 כמו ברישום
  var min=0;
  if(newCode==='l'){
    min=readNum(document.getElementById(st.p+'-sup-min'), 0);
    if(!min||min<=0){toast(MSG_NEED_MINUTES, null, 'warn');return;}
    if(min>30){toast(MSG_LATE_OVER_30, null, 'warn');return;}
  }
  var data=await hrLoadData(st);
  var rec=data.find(function(r){return idEq(r.client_id,recId);});
  if(!rec){toast(MSG_ROW_MISSING, null, 'warn');return;}
  if(!rec.marks||typeof rec.marks!=='object') rec.marks={};
  if(!rec.marks[sid]) rec.marks[sid]={};
  rec.marks[sid].status=newCode;
  rec.marks[sid].minutes=min;
  rec.updated_at=Date.now();
  // הטוסט אחרי הכתיבה לדיסק, שסינכרונית בראש השמירה; ההמתנה שאחריה היא הרשת בלבד.
  // ההבטחה מוחזרת כדי שנקודת הניתוב תשחרר את הכפתור לפיה.
  var _p=hrSaveData(st, data, hrDayWin(rec.session_date));
  hrRenderTodaySessions(st);
  // הציור מהמכשיר בלבד — בלי משיכה מהענן בכל סימון: הארכיון מהרשומות שבזיכרון, וההשגחה מהעותק;
  // הסיכומים כבר מעודכנים כשהפירוט נפתח שוב, והמשגיח נשאר בפירוט של אותו תלמיד
  hrRenderArchive(st, data.filter(function(r){ return !(r && r.deleted); }));
  _hrSupRepaint(st);
  hrSupDetail(st, sid);
  toast(MSG_MARK_UPDATED, null, 'good');
  await _p;
}

// ── הגדרות המודול ──
// רשימת הסדרים נערכת רק בזרם שהצהיר עליה (sessEdit) — בשינה הדו"ח אחד, ואין מה לערוך.
async function hrRenderSettings(st) {
  hrCachedCfg(st);
  _hrPaintSettings(st);
  await hrPullCfg(st);
  _hrPaintSettings(st);
}

function _hrPaintSettings(st) {
  var cfg=hrCfgOf(st);
  var sc=st.sessEdit?document.getElementById(st.p+'-cfg-sessions'):null;
  var tc=document.getElementById(st.p+'-cfg-treats');
  if(sc){
    sc.innerHTML=cfg.sessions.map(function(s){
      return '<div data-sess-row="1" class="sess-edit-row">'+
        '<input aria-label="שם הסדר" data-sess-name="1" value="'+esc(s.name)+'" placeholder="שם הסדר" class="sess-field">'+
        '<input data-sess-time="1" aria-label="שעת הסדר" type="time" value="'+esc(s.start_time||'')+'" class="cfg-row-input">'+
        '<button data-act="row-remove" class="row-del-btn" aria-label="הסרה">'+icon('close')+'</button>'+
      '</div>';
    }).join('');
  }
  if(tc){
    tc.innerHTML=cfg.treats.map(function(t,i){
      return '<div class="badge-row">'+
        '<input aria-label="שם הטיפול" value="'+esc(t)+'" id="'+st.p+'-treat-inp-'+i+'" class="sess-field">'+
        '<button data-act="row-remove" class="row-del-btn" aria-label="הסרה">'+icon('close')+'</button>'+
      '</div>';
    }).join('');
  }
}

function hrAddSessionRow(st) {
  var sc=document.getElementById(st.p+'-cfg-sessions');
  if(!sc) return;
  var div=document.createElement('div');
  div.setAttribute('data-sess-row','1');
  div.className='edit-row sess-edit-row-gap';
  div.innerHTML='<input aria-label="שם הסדר" data-sess-name="1" placeholder="שם הסדר" class="sess-field">'+
    '<input data-sess-time="1" aria-label="שעת הסדר" type="time" class="cfg-row-input">'+
    '<button data-act="row-remove" class="row-del-btn" aria-label="הסרה">'+icon('close')+'</button>';
  sc.appendChild(div);div.querySelector('[data-sess-name]').focus();
}

function hrAddTreatRow(st) {
  var tc=document.getElementById(st.p+'-cfg-treats');
  if(!tc) return;
  var div=document.createElement('div');
  div.className='edit-row';
  div.innerHTML='<input aria-label="שם הטיפול" placeholder="שם הטיפול" class="sess-field"><button data-act="row-remove" class="row-del-btn" aria-label="הסרה">'+icon('close')+'</button>';
  tc.appendChild(div);div.querySelector('input').focus();
}

async function hrSaveSettingsCfg(st) {
  var cfg=hrCfgOf(st);
  var oldSessions=(cfg.sessions||[]).slice();
  var sc=st.sessEdit?document.getElementById(st.p+'-cfg-sessions'):null;
  if(sc){
    var newSess=[];
    sc.querySelectorAll('[data-sess-row]').forEach(function(row,i){
      var nameInp=row.querySelector('[data-sess-name]');
      var timeInp=row.querySelector('[data-sess-time]');
      var name=(nameInp?nameInp.value.trim():''); if(!name) return;
      // השם הוא הזהות כאן — שורה שנייה באותו שם הייתה מקבלת את אותו id
      if(uniqHas(newSess, {name:name}, function(x){return x.name;})) return;
      var sessStart=(timeInp?timeInp.value.trim():'');
      var existing=oldSessions.find(function(s){return s.name===name;});
      var entry={id:existing?existing.id:('s_'+Date.now()+'_'+i),name:name};
      if(sessStart) entry.start_time=sessStart;
      newSess.push(entry);
    });
    cfg.sessions=newSess;
  }
  var tc=document.getElementById(st.p+'-cfg-treats');
  if(tc){
    var newTreats=[];
    // טיפול באותו שם אינו נאסף פעמיים — שתי אפשרויות זהות בבורר אינן ניתנות להבחנה
    tc.querySelectorAll('input').forEach(function(inp){
      var v=inp.value.trim();
      if(!v||uniqHas(newTreats, v)) return;
      newTreats.push(v);
    });
    cfg.treats=newTreats;
  }
  S[st.v+'Cfg']=null;
  await hrSaveCfg(st, cfg);
  S[st.v+'Cfg']=cfg;
}

export { hrAddSessionRow, hrAddTreat, hrAddTreatRow, hrDeleteTreat, hrEditMark, hrRenderSettings,
         hrRenderSupervision, hrSaveSettingsCfg, hrSupDetail, hrSupEditMarkDlg, hrSupLateDlg, hrSupNav };
