const CORE_SUBJECTS = ['ریاضی','علوم','فارسی','نگارش و ادبیات','مطالعات اجتماعی','عربی','زبان انگلیسی','تفکر و سواد رسانه‌ای','کار و فناوری'];
const JALALI_MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const K = { accounts:'Plan_v8_accounts', activeAccountId:'Plan_v8_active_account', timerRun:'Plan_v9_timer_run', theme:'Plan_pastel_theme', iconStyle:'Plan_icon_style' };
const ICON_PATHS = { dark:{src:'./darkplan.jpg',label:'تیره (darkplan.jpg)'}, light:{src:'./lightplan.jpg',label:'روشن (lightplan.jpg)'} };
const DAYS = { 6:'شنبه',0:'یکشنبه',1:'دوشنبه',2:'سه‌شنبه',3:'چهارشنبه',4:'پنجشنبه',5:'جمعه' };
const QUOTES = ['یک ساعت تمرکز واقعی از سه ساعت ورق زدن بی‌هدف باارزش‌تر است.','استمرار کوچک هر روز، نتیجه بزرگی که در شب امتحان می‌خواهی می‌سازد.'];
const todayKey = () => new Date().toISOString().slice(0,10);

function createEmptyAccount(id,name,goalHours=4){return{id,name,goalHours:Math.max(1,Math.min(8,Number(goalHours)||4)),courses:[],tasks:[],note:'',history:{},sessionsLog:[],alarms:[],missedAlarms:[],streak:0,lastStudyDay:''};}
function loadAccounts(){let list=JSON.parse(localStorage.getItem(K.accounts)||'null');return Array.isArray(list)?list:[];}
function toAsciiDigits(str){const m={'۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9'};return String(str).replace(/[۰-۹]/g,c=>m[c]??c);}
function getJalaliParts(d){const p=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric'}).formatToParts(d);const jy=Number(toAsciiDigits(p.find(x=>x.type==='year')?.value||'1405'));const jm=Number(toAsciiDigits(p.find(x=>x.type==='month')?.value||'1'));const jd=Number(toAsciiDigits(p.find(x=>x.type==='day')?.value||'1'));return{jy,jm,jd,key:`${jy}-${String(jm).padStart(2,'0')}-${String(jd).padStart(2,'0')}`};}

function initJalaliPicker(){
  const nowJ=getJalaliParts(new Date()),ySel=document.getElementById('jalali-year'),mSel=document.getElementById('jalali-month'),dSel=document.getElementById('jalali-day');
  ySel.innerHTML=[nowJ.jy,nowJ.jy+1,nowJ.jy+2].map(y=>`<option value="${y}">${y}</option>`).join('');
  mSel.innerHTML=JALALI_MONTHS.map((n,i)=>`<option value="${i+1}">${n}</option>`).join('');
  function fill(){const m=Number(mSel.value),y=Number(ySel.value),leap=((y+38)*31)%128<31,maxD=m<=6?31:(m<=11?30:(leap?30:29));dSel.innerHTML=Array.from({length:maxD},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join('');dSel.value=String(Math.min(Number(dSel.value||nowJ.jd),maxD));}
  ySel.value=String(nowJ.jy);mSel.value=String(nowJ.jm);fill();dSel.value=String(nowJ.jd);
  ySel.addEventListener('change',fill);mSel.addEventListener('change',fill);
  document.getElementById('set-today-jalali').addEventListener('click',()=>{const t=getJalaliParts(new Date());ySel.value=String(t.jy);mSel.value=String(t.jm);fill();dSel.value=String(t.jd);});
}
initJalaliPicker();

const accounts=loadAccounts(),savedActive=localStorage.getItem(K.activeAccountId),activeAcc=accounts.find(a=>a.id===savedActive)||accounts[0]||null;
const state={accounts,activeAccountId:activeAcc?activeAcc.id:'',theme:localStorage.getItem(K.theme)||'light',iconStyle:localStorage.getItem(K.iconStyle)||'dark',quoteIdx:0,mode:'stopwatch',running:false,accumulatedSec:0,interval:null,filterDay:'all',statsRange:'1d'};
function currentAccount(){return state.accounts.find(a=>a.id===state.activeAccountId)||null;}
function persistAccounts(){localStorage.setItem(K.accounts,JSON.stringify(state.accounts));if(state.activeAccountId)localStorage.setItem(K.activeAccountId,state.activeAccountId);else localStorage.removeItem(K.activeAccountId);}

function applyIconStyle(k){const key=ICON_PATHS[k]?k:'dark';state.iconStyle=key;localStorage.setItem(K.iconStyle,key);document.querySelectorAll('.logo img').forEach(img=>img.src=ICON_PATHS[key].src);const el=document.getElementById('icon-style-status');if(el)el.textContent=ICON_PATHS[key].label;}
document.querySelectorAll('[data-icon-style]').forEach(b=>b.addEventListener('click',()=>applyIconStyle(b.dataset.iconStyle)));
function applyTheme(t){state.theme=t==='dark'?'dark':'light';document.body.setAttribute('data-theme',state.theme);localStorage.setItem(K.theme,state.theme);document.getElementById('quick-theme-btn').textContent=state.theme==='light'?'🌙 دارک':'☀️ لایت';}
window.setTheme=applyTheme;document.getElementById('quick-theme-btn').addEventListener('click',()=>applyTheme(state.theme==='light'?'dark':'light'));applyTheme(state.theme);applyIconStyle(state.iconStyle);

function switchTab(id,idx){document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));document.getElementById(id)?.classList.add('active');const items=[...document.querySelectorAll('.dock-item')];const btn=items.find(b=>b.dataset.target===id)||items[idx];const i=btn?Number(btn.dataset.index):0;items.forEach(b=>b.classList.remove('active'));btn?.classList.add('active');document.getElementById('dock-indicator').style.transform=`translateX(-${i*100}%)`;if(id==='view-settings')refreshBackupBox();if(id==='view-focus')syncTimerFromClock();if(id==='view-stats')renderStats();}
window.switchTab=switchTab;document.querySelectorAll('.dock-item').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.target,Number(b.dataset.index))));

function fmtSecSmart(s){s=Math.max(0,Math.floor(s));if(s<60)return`${s} ثانیه`;const m=Math.floor(s/60);return s<3600?`${m} دقیقه`:`${Math.floor(s/3600)} ساعت و ${m%60} دقیقه`;}
function nextQuote(){state.quoteIdx=(state.quoteIdx+1)%QUOTES.length;document.getElementById('quote-text').textContent=QUOTES[state.quoteIdx];}
window.nextQuote=nextQuote;
function fmtClock(s){s=Math.max(0,Math.floor(s));return`${String(Math.floor(s/3600)).padStart(2,'0')}:${String(Math.floor((s%3600)/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;}

// Timer (external-app sync + notification on exit + separate Pause/Save)
function readTimerData(){try{return JSON.parse(localStorage.getItem(K.timerRun)||'null');}catch(_){return null;}}
function writeTimerData(o){if(!o)localStorage.removeItem(K.timerRun);else localStorage.setItem(K.timerRun,JSON.stringify(o));}
function setTimerStatus(msg){const el=document.getElementById('timer-status');if(el)el.textContent=msg;}
function computeCurrentElapsedSec(){const saved=readTimerData();if(!saved)return state.accumulatedSec;const base=Number(saved.accumulatedSec||0);if(!saved.running||!saved.startedAtTs)return base;return base+Math.max(0,Math.floor((Date.now()-saved.startedAtTs)/1000));}
function syncTimerFromClock(){
  const saved=readTimerData(),mode=saved?.mode||state.mode;state.mode=mode;
  document.querySelectorAll('.seg button').forEach(b=>b.classList.remove('active'));
  document.getElementById('mode-'+mode)?.classList.add('active');
  const elapsed=computeCurrentElapsedSec();state.accumulatedSec=elapsed;state.running=Boolean(saved?.running);
  const planned=Number(saved?.totalPlanned||(mode==='pomodoro'?1500:(mode==='deep'?3600:0)));
  const displaySec=mode==='stopwatch'?elapsed:Math.max(0,planned-elapsed);
  document.getElementById('timer-display').textContent=fmtClock(displaySec);
  document.getElementById('timer-bg-status').textContent=(state.running?'در حال اجرا (همگام با ساعت سیستم)':'متوقف / آماده')+` — زمان قابل ثبت: ${fmtSecSmart(elapsed)}`;
}
function startTimerLoop(){clearInterval(state.interval);state.interval=setInterval(syncTimerFromClock,500);}
function startTimer(){if(!currentAccount()){setTimerStatus('خطا: ابتدا وارد حساب کاربری شو.');return;}const saved=readTimerData()||{};const base=computeCurrentElapsedSec();const planned=state.mode==='pomodoro'?1500:(state.mode==='deep'?3600:0);writeTimerData({running:true,mode:state.mode,accumulatedSec:base,startedAtTs:Date.now(),totalPlanned:planned});startTimerLoop();syncTimerFromClock();setTimerStatus('کرنومتر شروع شد.');}
function pauseTimer(){const saved=readTimerData();const elapsed=computeCurrentElapsedSec();writeTimerData({running:false,mode:saved?.mode||state.mode,accumulatedSec:elapsed,startedAtTs:null,totalPlanned:saved?.totalPlanned||0});clearInterval(state.interval);state.interval=null;syncTimerFromClock();setTimerStatus(`توقف موقت انجام شد (${fmtSecSmart(elapsed)} محفوظ است).`);}
function saveTimerSession(){
  const acc=currentAccount();if(!acc){setTimerStatus('خطا: حساب فعالی پیدا نشد.');return;}
  const elapsed=computeCurrentElapsedSec();if(elapsed<=0){setTimerStatus('خطا: زمانی برای ثبت وجود ندارد.');return;}
  const subj=document.getElementById('focus-subject-select').value||CORE_SUBJECTS[0];
  const note=document.getElementById('session-note-input').value.trim()||'بدون یادداشت';
  const now=new Date();
  acc.sessionsLog.unshift({id:Date.now(),ts:Date.now(),subject:subj,durationSec:elapsed,weekday:DAYS[now.getDay()],timeFa:now.toLocaleTimeString('fa-IR'),note});
  const k=todayKey();acc.history[k]=Number(acc.history[k]||0)+elapsed;acc.streak=Math.max(1,Number(acc.streak||0));
  persistAccounts();clearInterval(state.interval);state.interval=null;state.accumulatedSec=0;state.running=false;writeTimerData(null);
  document.getElementById('session-note-input').value='';syncTimerFromClock();renderAll();setTimerStatus(`جلسه ${subj} به مدت ${fmtSecSmart(elapsed)} ثبت شد.`);
}
function resetTimer(){clearInterval(state.interval);state.interval=null;state.accumulatedSec=0;state.running=false;writeTimerData(null);syncTimerFromClock();setTimerStatus('کرنومتر ریست شد.');}
document.getElementById('timer-start').addEventListener('click',startTimer);
document.getElementById('timer-pause').addEventListener('click',pauseTimer);
document.getElementById('timer-save').addEventListener('click',saveTimerSession);
document.getElementById('timer-reset').addEventListener('click',resetTimer);
['stopwatch','pomodoro','deep'].forEach(m=>document.getElementById('mode-'+m).addEventListener('click',()=>{state.mode=m;const saved=readTimerData();if(saved){saved.mode=m;saved.totalPlanned=m==='pomodoro'?1500:(m==='deep'?3600:0);writeTimerData(saved);}syncTimerFromClock();}));

let lastBgNotifAt=0;
async function showStopwatchExitNotification(){
  const saved=readTimerData();if(!saved?.running)return;
  const elapsed=computeCurrentElapsedSec(),subj=document.getElementById('focus-subject-select')?.value||'مطالعه';
  if(!('Notification' in window))return;
  if(Notification.permission==='default'){try{await Notification.requestPermission();}catch(_){}}
  if(Notification.permission!=='granted')return;
  const now=Date.now();if(now-lastBgNotifAt<1500)return;lastBgNotifAt=now;
  const opts={body:`درس: ${subj} — زمان تا این لحظه: ${fmtClock(elapsed)}`,tag:'plan-stopwatch',renotify:true,silent:true,icon:ICON_PATHS[state.iconStyle]?.src||'./darkplan.jpg'};
  try{const reg=await navigator.serviceWorker?.getRegistration();if(reg?.showNotification){await reg.showNotification('کرنومتر Plan در حال اجراست',opts);return;}}catch(_){}
  try{new Notification('کرنومتر Plan در حال اجراست',opts);}catch(_){}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){const s=readTimerData();if(s?.running){s.accumulatedSec=computeCurrentElapsedSec();s.startedAtTs=Date.now();writeTimerData(s);showStopwatchExitNotification();}}else syncTimerFromClock();});
window.addEventListener('pageshow',syncTimerFromClock);

// Schedule filter
const filterWrap=document.getElementById('filter-days');
const dayFilters=[['all','همه'],[6,'شنبه'],[0,'یکشنبه'],[1,'دوشنبه'],[2,'سه‌شنبه'],[3,'چهارشنبه'],[4,'پنجشنبه'],[5,'جمعه']];
filterWrap.innerHTML=dayFilters.map(([k,l])=>`<button type="button" class="btn-ghost ${String(state.filterDay)===String(k)?'active':''}" data-fday="${k}">${l}</button>`).join('');
filterWrap.addEventListener('click',e=>{const b=e.target.closest('[data-fday]');if(!b)return;state.filterDay=b.dataset.fday;filterWrap.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));renderSchedule();});
function renderSchedule(){
  const acc=currentAccount();if(!acc)return;
  const list=acc.courses.filter(c=>state.filterDay==='all'||String(c.day)===String(state.filterDay));
  document.getElementById('course-count').textContent=`${acc.courses.length} درس`;
  document.getElementById('schedule-list').innerHTML=list.map(c=>`<div class="item"><div><strong>${c.subject}</strong><small style="color:var(--muted);margin-right:8px;">${DAYS[c.day]??''} — اهمیت ${c.priority}</small></div><button class="btn-ghost btn-danger" type="button" onclick="delCourse(${c.id})">×</button></div>`).join('')||'<div class="jalali-box" style="text-align:center;color:var(--muted);">درسی ثبت نشده است.</div>';
}
window.delCourse=id=>{const a=currentAccount();if(!a)return;a.courses=a.courses.filter(c=>c.id!==id);persistAccounts();renderSchedule();renderAll();};

// Stats
document.querySelectorAll('[data-range]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-range]').forEach(x=>x.classList.remove('active'));b.classList.add('active');state.statsRange=b.dataset.range;renderStats();}));
function renderStats(){
  const acc=currentAccount();if(!acc)return;
  const daysMap={'1d':1,'1m':30,'3m':90,'1y':365},days=daysMap[state.statsRange]||1;
  const cutoff=Date.now()-days*86400000;
  const sessions=(acc.sessionsLog||[]).filter(s=>(s.ts||0)>=cutoff);
  const total=sessions.reduce((sum,s)=>sum+(s.durationSec||0),0);
  const bySub={};sessions.forEach(s=>{bySub[s.subject]=(bySub[s.subject]||0)+(s.durationSec||0);});
  const top=Object.entries(bySub).sort((a,b)=>b[1]-a[1])[0]?.[0]||'—';
  document.getElementById('stats-range-badge').textContent=state.statsRange==='1d'?'۱ روز اخیر':state.statsRange==='1m'?'۱ ماه اخیر':state.statsRange==='3m'?'۳ ماه اخیر':'۱ سال اخیر';
  document.getElementById('stats-total-pill').textContent=fmtSecSmart(total);
  document.getElementById('stats-sessions').textContent=String(sessions.length);
  document.getElementById('stats-avg').textContent=fmtSecSmart(sessions.length?total/sessions.length:0);
  document.getElementById('stats-top').textContent=top;
  const bars=[...Array(7)].map((_,i)=>{const d=new Date(Date.now()-(6-i)*86400000);const k=d.toISOString().slice(0,10);return{label:DAYS[d.getDay()],val:Number(acc.history?.[k]||0)};});
  const maxVal=Math.max(1,...bars.map(b=>b.val));
  document.getElementById('weekly-bars').innerHTML=bars.map(b=>`<div class="bar-col"><div class="bar-fill" style="height:${Math.max(8,(b.val/maxVal)*100)}%"></div><small style="font-size:10px;color:var(--muted);">${b.label}</small></div>`).join('');
}

// Backup
function buildBackupJson(){return JSON.stringify({activeAccountId:state.activeAccountId,accounts:state.accounts},null,2);}
function refreshBackupBox(msg=''){const ta=document.getElementById('backup-text');if(ta)ta.value=buildBackupJson();if(msg)document.getElementById('backup-status').textContent=msg;}
document.getElementById('copy-backup-btn').addEventListener('click',async()=>{const t=buildBackupJson();document.getElementById('backup-text').value=t;try{await navigator.clipboard.writeText(t);}catch(_){}document.getElementById('backup-status').textContent='کپی شد.';});
document.getElementById('restore-backup-btn').addEventListener('click',()=>{try{const p=JSON.parse(document.getElementById('backup-text').value);if(Array.isArray(p.accounts)){state.accounts=p.accounts;state.activeAccountId=p.activeAccountId||p.accounts[0]?.id||'';persistAccounts();renderAll();document.getElementById('backup-status').textContent='بارگذاری شد.';}}catch(_){document.getElementById('backup-status').textContent='نامعتبر است.';}});
document.getElementById('export-btn').addEventListener('click',()=>{const b=new Blob([buildBackupJson()],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='Plan-backup.json';a.click();});

function renderAll(){
  const acc=currentAccount();
  if(!acc){document.getElementById('auth-view').classList.remove('hidden');document.getElementById('app-view').classList.add('hidden');document.getElementById('dock-wrap').classList.add('hidden');return;}
  document.getElementById('auth-view').classList.add('hidden');document.getElementById('app-view').classList.remove('hidden');document.getElementById('dock-wrap').classList.remove('hidden');
  const now=new Date(),j=getJalaliParts(now);
  document.getElementById('welcome-text').textContent=`سلام ${acc.name}!`;
  document.getElementById('today-date').textContent=`${DAYS[now.getDay()]} ${j.jd} ${JALALI_MONTHS[j.jm-1]} ${j.jy}`;
  const todaySec=Number(acc.history[todayKey()]||0),goalSec=(acc.goalHours||4)*3600,pct=Math.min(100,Math.round((todaySec/goalSec)*100));
  document.getElementById('goal-ring').style.strokeDashoffset=String(314.16-(314.16*pct)/100);
  document.getElementById('suggestion-hours').textContent=`${(todaySec/3600).toFixed(1)}h`;
  document.getElementById('goal-pct-label').textContent=`${pct}٪ هدف`;
  document.getElementById('kpi-today').textContent=fmtSecSmart(todaySec);
  document.getElementById('kpi-courses').textContent=String(acc.courses.length);
  document.getElementById('kpi-tasks').textContent=`${acc.tasks.filter(t=>t.done).length}/${acc.tasks.length}`;
  document.getElementById('task-count-pill').textContent=String(acc.tasks.length);
  const xp=Math.floor(todaySec/12)+acc.sessionsLog.length*25;
  document.getElementById('kpi-xp').textContent=String(xp);
  document.getElementById('level-pill').textContent=`⚡ سطح ${Math.max(1,Math.floor(xp/250)+1)}`;
  document.getElementById('streak-pill').textContent=`🔥 ${acc.streak||0} روز`;
  document.getElementById('quote-text').textContent=QUOTES[state.quoteIdx];
  document.getElementById('task-list').innerHTML=acc.tasks.map(t=>`<div class="item ${t.done?'done':''}"><label style="display:flex;gap:8px;flex:1;"><input type="checkbox" ${t.done?'checked':''} onchange="toggleTask(${t.id})" style="width:auto;" /><strong>${t.text}</strong></label><button class="btn-ghost btn-danger" type="button" onclick="delTask(${t.id})">×</button></div>`).join('');
  document.getElementById('quick-note').value=acc.note||'';
  const allSubjects=[...CORE_SUBJECTS,...new Set(acc.courses.map(c=>c.subject))];
  ['focus-subject-select','alarm-subject'].forEach(id=>{const s=document.getElementById(id);if(s)s.innerHTML=allSubjects.map(n=>`<option value="${n}">${n}</option>`).join('');});
  document.getElementById('session-history-count').textContent=`${acc.sessionsLog.length} جلسه`;
  document.getElementById('session-history-list').innerHTML=acc.sessionsLog.map(s=>`<div class="item"><div><strong>${s.subject}</strong><br><small style="color:var(--muted);">${s.weekday} ${s.timeFa} — ${s.note}</small></div><span class="pill active-acc">${fmtSecSmart(s.durationSec)}</span></div>`).join('')||'<div class="jalali-box" style="text-align:center;color:var(--muted);">هنوز جلسه‌ای ثبت نشده است.</div>';
  document.getElementById('alarm-count-pill').textContent=String(acc.alarms.length);
  document.getElementById('alarm-list').innerHTML=acc.alarms.map(a=>`<div class="alarm-card"><div><div class="alarm-time-big">${a.time}</div><strong>${a.subject} — ${a.label||'یادآور'}</strong></div><button class="switch-btn ${a.enabled?'':'off'}" type="button" onclick="toggleAlarm(${a.id})">${a.enabled?'فعال':'خاموش'}</button></div>`).join('');
  document.getElementById('accounts-count-pill').textContent=`${state.accounts.length} حساب`;
  document.getElementById('accounts-list').innerHTML=state.accounts.map(a=>`<div class="item"><strong>${a.name}</strong>${a.id!==acc.id?`<button class="btn" type="button" onclick="switchAccount('${a.id}')">ورود</button>`:'<span class="pill active-acc">فعال</span>'}</div>`).join('');
  document.getElementById('notif-status').textContent=('Notification' in window)?Notification.permission:'پشتیبانی نمی‌شود';
  renderSchedule();renderStats();
}
window.toggleTask=id=>{const a=currentAccount();if(!a)return;a.tasks=a.tasks.map(t=>t.id===id?{...t,done:!t.done}:t);persistAccounts();renderAll();};
window.delTask=id=>{const a=currentAccount();if(!a)return;a.tasks=a.tasks.filter(t=>t.id!==id);persistAccounts();renderAll();};
window.toggleAlarm=id=>{const a=currentAccount();if(!a)return;a.alarms=a.alarms.map(x=>x.id===id?{...x,enabled:!x.enabled}:x);persistAccounts();renderAll();};
window.switchAccount=id=>{state.activeAccountId=id;persistAccounts();renderAll();};
window.startSuggestedFocus=()=>switchTab('view-focus',2);

document.getElementById('add-task-btn').addEventListener('click',()=>{const a=currentAccount(),i=document.getElementById('task-input');if(!a||!i.value.trim())return;a.tasks.unshift({id:Date.now(),text:i.value.trim(),done:false});i.value='';persistAccounts();renderAll();});
document.getElementById('quick-note').addEventListener('input',e=>{const a=currentAccount();if(!a)return;a.note=e.target.value;persistAccounts();});
document.getElementById('add-course-btn').addEventListener('click',()=>{const a=currentAccount(),s=document.getElementById('subject-input');if(!a||!s.value.trim())return;a.courses.push({id:Date.now(),day:Number(document.getElementById('day-select').value),subject:s.value.trim(),priority:Number(document.getElementById('priority-select').value)});s.value='';persistAccounts();renderAll();});
document.getElementById('add-alarm-btn').addEventListener('click',()=>{const a=currentAccount();if(!a)return;const jy=Number(document.getElementById('jalali-year').value),jm=Number(document.getElementById('jalali-month').value),jd=Number(document.getElementById('jalali-day').value);a.alarms.unshift({id:Date.now(),jalaliKey:`${jy}-${String(jm).padStart(2,'0')}-${String(jd).padStart(2,'0')}`,time:document.getElementById('alarm-time').value,enabled:true,subject:document.getElementById('alarm-subject').value,silent:document.getElementById('alarm-silent').checked,label:document.getElementById('alarm-label').value.trim()});persistAccounts();renderAll();});
document.getElementById('test-alarm-btn').addEventListener('click',()=>{const silent=document.getElementById('alarm-silent').checked;if(navigator.vibrate)try{navigator.vibrate([300,150,300]);}catch(_){}if(!silent)try{const c=new(window.AudioContext||window.webkitAudioContext)(),o=c.createOscillator(),g=c.createGain();o.frequency.value=620;g.gain.value=0.1;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+0.6);}catch(_){}if('Notification' in window&&Notification.permission==='granted')new Notification('تست آلارم Plan',{silent});});
document.getElementById('add-account-btn').addEventListener('click',()=>{const n=document.getElementById('new-account-name').value.trim();if(!n)return;const acc=createEmptyAccount('acc_'+Date.now(),n,document.getElementById('new-account-goal').value);state.accounts.unshift(acc);state.activeAccountId=acc.id;persistAccounts();renderAll();});
document.getElementById('login-btn').addEventListener('click',()=>{const n=document.getElementById('user-name-input').value.trim();if(!n)return;const acc=createEmptyAccount('acc_'+Date.now(),n,document.getElementById('goal-hours-input').value);state.accounts.unshift(acc);state.activeAccountId=acc.id;persistAccounts();renderAll();});
document.getElementById('logout-btn').addEventListener('click',()=>{state.activeAccountId='';localStorage.removeItem(K.activeAccountId);renderAll();});
document.getElementById('notif-btn').addEventListener('click',async()=>{if('Notification' in window){await Notification.requestPermission();renderAll();}});
document.getElementById('force-update-btn').addEventListener('click',async()=>{try{if('caches' in window){const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)));}if('serviceWorker' in navigator){const rs=await navigator.serviceWorker.getRegistrations();await Promise.all(rs.map(r=>r.unregister()));}}catch(_){}location.href=location.pathname;});
document.getElementById('clear-missed-list-btn').addEventListener('click',()=>{const a=currentAccount();if(!a)return;a.missedAlarms=[];persistAccounts();renderAll();});
document.getElementById('dismiss-missed-btn').addEventListener('click',()=>document.getElementById('missed-banner').classList.add('hidden'));

// Notebook
(() => {
  const NB_KEY='Plan_notebook_v1',NB_LOCK_KEY='Plan_notebook_lock_v1',MONTHS_FA=JALALI_MONTHS;
  const nbState={notes:[],activeId:null,masterKey:null,filter:'all',recorder:null,stream:null,chunks:[],drawing:false,eraser:false,tempImages:[],tempAudio:''};
  const enc=new TextEncoder(),dec=new TextDecoder();
  const bufToB64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
  const b64ToBuf=b64=>{const bin=atob(b64),out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out.buffer;};
  async function deriveKey(pin,saltB64){const salt=saltB64?new Uint8Array(b64ToBuf(saltB64)):crypto.getRandomValues(new Uint8Array(16));const bk=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveKey']);const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:120000,hash:'SHA-256'},bk,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);return{key,saltB64:bufToB64(salt)};}
  async function encryptText(plain,key){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(plain));return{iv:bufToB64(iv),ct:bufToB64(ct)};}
  async function decryptText(payload,key){const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(b64ToBuf(payload.iv))},key,b64ToBuf(payload.ct));return dec.decode(pt);}
  function loadLockMeta(){try{return JSON.parse(localStorage.getItem(NB_LOCK_KEY)||'null');}catch(err){setLockStatus(`خطا: اطلاعات قفل خراب است (${err?.message||'JSONError'}).`);return null;}}
  function loadNotesRaw(){try{return JSON.parse(localStorage.getItem(NB_KEY)||'[]');}catch(_){return[];}}
  function saveNotesRaw(){localStorage.setItem(NB_KEY,JSON.stringify(nbState.notes));}
  function setStatus(msg){const el=document.getElementById('nb-status');if(el)el.textContent=msg;}
  function setLockStatus(msg){const el=document.getElementById('nb-lock-status');if(el)el.textContent=msg;setStatus(msg);}
  function setEditorMode(open){document.getElementById('nb-grid-view').classList.toggle('hidden',open);document.getElementById('nb-editor-view').classList.toggle('hidden',!open);document.getElementById('nb-back-grid-btn').classList.toggle('hidden',!open);}
  const canvas=document.getElementById('nb-canvas'),ctx=canvas.getContext('2d');ctx.lineCap='round';ctx.lineJoin='round';
  function clearCanvas(){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);}clearCanvas();
  function getCanvasPos(e){const r=canvas.getBoundingClientRect(),src=e.touches?e.touches[0]:e;return{x:((src.clientX-r.left)/r.width)*canvas.width,y:((src.clientY-r.top)/r.height)*canvas.height};}
  canvas.addEventListener('pointerdown',e=>{e.preventDefault();nbState.drawing=true;const p=getCanvasPos(e);ctx.beginPath();ctx.moveTo(p.x,p.y);});
  canvas.addEventListener('pointermove',e=>{if(!nbState.drawing)return;e.preventDefault();const p=getCanvasPos(e);ctx.strokeStyle=nbState.eraser?'#ffffff':document.getElementById('nb-brush-color').value;ctx.lineWidth=Number(document.getElementById('nb-brush-size').value||4);ctx.lineTo(p.x,p.y);ctx.stroke();});
  window.addEventListener('pointerup',()=>{nbState.drawing=false;});
  document.getElementById('nb-eraser-btn').addEventListener('click',e=>{nbState.eraser=!nbState.eraser;e.currentTarget.classList.toggle('active',nbState.eraser);});
  document.getElementById('nb-clear-canvas-btn').addEventListener('click',clearCanvas);
  function renderMediaPreview(){const box=document.getElementById('nb-media-preview');const imgs=nbState.tempImages.map((src,i)=>`<div class="item"><img src="${src}" alt="تصویر" style="max-height:90px;border-radius:10px;" /><button class="btn-ghost btn-danger" type="button" onclick="nbRemoveImg(${i})">حذف عکس</button></div>`).join('');const aud=nbState.tempAudio?`<div class="item"><audio controls src="${nbState.tempAudio}" style="max-width:260px;"></audio><button class="btn-ghost btn-danger" type="button" onclick="nbRemoveAudio()">حذف صدا</button></div>`:'';box.innerHTML=imgs+aud;}
  window.nbRemoveImg=i=>{nbState.tempImages.splice(i,1);renderMediaPreview();};window.nbRemoveAudio=()=>{nbState.tempAudio='';renderMediaPreview();};
  function attachImageFile(inputEl){inputEl.addEventListener('change',e=>{const f=e.target.files?.[0];if(!f)return;const r=new FileReader();r.onload=()=>{nbState.tempImages.push(r.result);renderMediaPreview();setStatus('تصویر اضافه شد.');};r.readAsDataURL(f);e.target.value='';});}
  attachImageFile(document.getElementById('nb-img-gallery'));attachImageFile(document.getElementById('nb-img-camera'));
  document.getElementById('nb-rec-btn').addEventListener('click',async()=>{if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){setStatus('خطا: ضبط صدا نیازمند HTTPS/localhost است.');return;}try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});nbState.stream=stream;nbState.chunks=[];nbState.recorder=new MediaRecorder(stream);nbState.recorder.ondataavailable=ev=>{if(ev.data?.size>0)nbState.chunks.push(ev.data);};nbState.recorder.onstop=()=>{const b=new Blob(nbState.chunks,{type:nbState.recorder?.mimeType||'audio/webm'});const r=new FileReader();r.onload=()=>{nbState.tempAudio=r.result;renderMediaPreview();setStatus('ضبط صدا آماده شد.');};r.readAsDataURL(b);nbState.stream?.getTracks().forEach(t=>t.stop());};nbState.recorder.start();document.getElementById('nb-rec-btn').disabled=true;document.getElementById('nb-stop-btn').disabled=false;setStatus('در حال ضبط صدا...');}catch(err){setStatus(`خطا در میکروفون (${err?.name||'Error'}).`);}});
  document.getElementById('nb-stop-btn').addEventListener('click',()=>{if(nbState.recorder&&nbState.recorder.state!=='inactive')nbState.recorder.stop();document.getElementById('nb-rec-btn').disabled=false;document.getElementById('nb-stop-btn').disabled=true;});
  function monthLabelOf(n){const d=new Date(n.createdAt||Number(n.id)||Date.now());const p=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'numeric'}).formatToParts(d);const m=Number(toAsciiDigits(p.find(x=>x.type==='month')?.value||'1'));const y=toAsciiDigits(p.find(x=>x.type==='year')?.value||'');return`${MONTHS_FA[(m-1+12)%12]} ${y}`;}
  function renderGrid(){const q=(document.getElementById('nb-search').value||'').trim().toLowerCase();const list=nbState.notes.filter(n=>{if(nbState.filter==='locked'&&!n.locked)return false;if(!q)return true;return(n.title||'').toLowerCase().includes(q)||(n.body||'').toLowerCase().includes(q);});const c=document.getElementById('nb-grid-container');if(!list.length){c.innerHTML='<div class="jalali-box" style="text-align:center;color:var(--muted);">هنوز یادداشتی نیست.</div>';return;}const groups=new Map();for(const n of list){const g=monthLabelOf(n);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(n);}c.innerHTML=[...groups.entries()].map(([month,items])=>`<div class="nb-month-title">${month}</div><div class="nb-grid">${items.map(n=>{const hasImg=Array.isArray(n.images)&&n.images.length>0;const thumb=hasImg?`<img class="nb-tile-thumb" src="${n.images[0]}" alt="" />`:'';const preview=n.locked?'🔒 رمزنگاری‌شده':(n.body||'بدون متن');const badges=[n.locked?'<span class="nb-mini-badge">رمزدار</span>':'',hasImg?`<span class="nb-mini-badge">${n.images.length} عکس</span>`:'',n.audio?'<span class="nb-mini-badge">صدا</span>':''].filter(Boolean).join('');return`<div class="nb-tile-wrap"><button type="button" class="nb-tile ${n.id===nbState.activeId?'active':''}" onclick="nbOpenNote('${n.id}')"><div>${thumb}<div class="nb-tile-body">${preview}</div></div><div class="nb-tile-badges">${badges}</div></button><div class="nb-tile-caption"><strong>${n.title||'بدون عنوان'}</strong><small>${n.dateFa||''}</small></div></div>`;}).join('')}</div>`).join('');}
  window.nbOpenNote=async id=>{const n=nbState.notes.find(x=>x.id===id);if(!n)return;nbState.activeId=n.id;document.getElementById('nb-title').value=n.title||'';document.getElementById('nb-item-lock').checked=Boolean(n.locked);if(n.locked&&n.cipher){if(!nbState.masterKey){document.getElementById('nb-workspace').classList.add('hidden');document.getElementById('nb-unlock-box').classList.remove('hidden');setLockStatus('رمز عبور را وارد کن.');return;}try{const p=JSON.parse(await decryptText(n.cipher,nbState.masterKey));document.getElementById('nb-body').value=p.body||'';nbState.tempImages=p.images||[];nbState.tempAudio=p.audio||'';clearCanvas();if(p.drawing){const img=new Image();img.onload=()=>ctx.drawImage(img,0,0);img.src=p.drawing;}}catch(err){setStatus(`خطا در باز کردن یادداشت: ${err?.name||'Error'}`);return;}}else{document.getElementById('nb-body').value=n.body||'';nbState.tempImages=[...(n.images||[])];nbState.tempAudio=n.audio||'';clearCanvas();if(n.drawing){const img=new Image();img.onload=()=>ctx.drawImage(img,0,0);img.src=n.drawing;}}renderMediaPreview();setEditorMode(true);};
  document.getElementById('nb-fab-add').addEventListener('click',()=>{nbState.activeId=null;document.getElementById('nb-title').value='';document.getElementById('nb-body').value='';document.getElementById('nb-item-lock').checked=false;nbState.tempImages=[];nbState.tempAudio='';clearCanvas();renderMediaPreview();setStatus('');setEditorMode(true);});
  document.getElementById('nb-back-grid-btn').addEventListener('click',()=>{setEditorMode(false);renderGrid();});
  document.getElementById('nb-save-btn').addEventListener('click',async()=>{const title=document.getElementById('nb-title').value.trim()||'یادداشت جدید',body=document.getElementById('nb-body').value,locked=document.getElementById('nb-item-lock').checked,drawing=canvas.toDataURL('image/png'),now=new Date(),ex=nbState.notes.find(x=>x.id===nbState.activeId);const item={id:nbState.activeId||String(now.getTime()),createdAt:ex?.createdAt||now.getTime(),title,dateFa:ex?.dateFa||now.toLocaleDateString('fa-IR'),locked};if(locked){if(!window.isSecureContext||!crypto?.subtle){setStatus('خطا: Web Crypto فقط در HTTPS/localhost فعال است.');return;}if(!nbState.masterKey){const pin=prompt('رمز جدید قفل:');if(!pin)return;const d=await deriveKey(pin);nbState.masterKey=d.key;localStorage.setItem(NB_LOCK_KEY,JSON.stringify({saltB64:d.saltB64}));}item.cipher=await encryptText(JSON.stringify({body,images:nbState.tempImages,audio:nbState.tempAudio,drawing}),nbState.masterKey);}else{item.body=body;item.images=[...nbState.tempImages];item.audio=nbState.tempAudio;item.drawing=drawing;}const i=nbState.notes.findIndex(x=>x.id===item.id);if(i>=0)nbState.notes[i]=item;else nbState.notes.unshift(item);nbState.activeId=item.id;saveNotesRaw();setEditorMode(false);renderGrid();});
  document.getElementById('nb-delete-btn').addEventListener('click',()=>{if(!nbState.activeId){setEditorMode(false);return;}nbState.notes=nbState.notes.filter(x=>x.id!==nbState.activeId);nbState.activeId=null;saveNotesRaw();setEditorMode(false);renderGrid();});
  document.getElementById('nb-lock-toggle-btn').addEventListener('click',async()=>{const meta=loadLockMeta();if(!meta){const pin=prompt('رمز دفترچه را تعیین کن:');if(!pin)return;const d=await deriveKey(pin);localStorage.setItem(NB_LOCK_KEY,JSON.stringify({saltB64:d.saltB64}));nbState.masterKey=d.key;setStatus('رمز ثبت شد.');return;}nbState.masterKey=null;setLockStatus('');document.getElementById('nb-workspace').classList.add('hidden');document.getElementById('nb-unlock-box').classList.remove('hidden');});
  async function resetPin(){const c=prompt('رمز تایید:');if(c===null)return;if(String(c).trim()!=='1234'){setLockStatus('خطا: رمز تایید باید 1234 باشد.');return;}const p=prompt('رمز جدید:');if(!p?.trim())return;const d=await deriveKey(p.trim());localStorage.setItem(NB_LOCK_KEY,JSON.stringify({saltB64:d.saltB64}));nbState.masterKey=d.key;document.getElementById('nb-unlock-box').classList.add('hidden');document.getElementById('nb-workspace').classList.remove('hidden');renderGrid();setStatus('رمز جدید ثبت شد.');}
  document.getElementById('nb-reset-pin-btn').addEventListener('click',resetPin);document.getElementById('nb-reset-pin-top-btn').addEventListener('click',resetPin);
  document.getElementById('nb-unlock-btn').addEventListener('click',async()=>{const pin=document.getElementById('nb-unlock-pin').value,meta=loadLockMeta();if(!pin||!meta?.saltB64){setLockStatus('خطا: رمز یا salt موجود نیست.');return;}try{const d=await deriveKey(pin,meta.saltB64);const first=nbState.notes.find(n=>n.locked&&n.cipher);if(first)await decryptText(first.cipher,d.key);nbState.masterKey=d.key;document.getElementById('nb-unlock-pin').value='';setLockStatus('');document.getElementById('nb-unlock-box').classList.add('hidden');document.getElementById('nb-workspace').classList.remove('hidden');renderGrid();if(nbState.activeId)nbOpenNote(nbState.activeId);}catch(e){setLockStatus(`خطا: رمز اشتباه است (${e?.name||'Error'}).`);}});
  document.getElementById('nb-filter-all').addEventListener('click',e=>{nbState.filter='all';e.currentTarget.classList.add('active');document.getElementById('nb-filter-locked').classList.remove('active');renderGrid();});
  document.getElementById('nb-filter-locked').addEventListener('click',e=>{nbState.filter='locked';e.currentTarget.classList.add('active');document.getElementById('nb-filter-all').classList.remove('active');renderGrid();});
  document.getElementById('nb-search').addEventListener('input',renderGrid);
  nbState.notes=loadNotesRaw();setEditorMode(false);renderGrid();
})();

// Controlled PWA Update (Yes / No)
let waitingSW=null,reloading=false;
document.getElementById('update-decline-btn')?.addEventListener('click',()=>document.getElementById('update-banner')?.classList.add('hidden'));
document.getElementById('update-accept-btn')?.addEventListener('click',()=>{document.getElementById('update-banner')?.classList.add('hidden');waitingSW?waitingSW.postMessage({type:'SKIP_WAITING'}):location.reload();});
if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!reloading){reloading=true;location.reload();}});
  navigator.serviceWorker.register('./sw.js').then(reg=>{
    if(reg.waiting){waitingSW=reg.waiting;document.getElementById('update-banner')?.classList.remove('hidden');}
    reg.addEventListener('updatefound',()=>{const nw=reg.installing;nw?.addEventListener('statechange',()=>{if(nw.state==='installed'&&navigator.serviceWorker.controller){waitingSW=reg.waiting||nw;document.getElementById('update-banner')?.classList.remove('hidden');}});});
  }).catch(()=>{});
}

renderAll();
if(readTimerData()?.running)startTimerLoop();
syncTimerFromClock();
