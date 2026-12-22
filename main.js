const STORE = { db: 'Plan_db_v1', timer: 'Plan_timer_v1', notes: 'Plan_notes_v1', lock: 'Plan_lock_v1', theme: 'Plan_theme_v1' };
const $ = id => document.getElementById(id);
const today = () => new Date().toISOString().slice(0, 10);
const fmt = s => { s = Math.max(0, Math.floor(s)); return [Math.floor(s/3600), Math.floor((s%3600)/60), s%60].map(n => String(n).padStart(2,'0')).join(':'); };
const loadJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const saveJSON = (k, v) => localStorage.setItem(k, JSON.stringify(v));

let db = loadJSON(STORE.db, { name: 'سید علی حسینی', tasks: [], note: '', history: {}, sessions: [] });
let notes = loadJSON(STORE.notes, []);
let masterKey = null, activeNoteId = null, tempImgs = [], tempAudio = '', recorder = null, recStream = null, chunks = [], drawing = false;

const persistDB = () => saveJSON(STORE.db, db);
const persistNotes = () => saveJSON(STORE.notes, notes);

const applyTheme = t => { document.body.dataset.theme = t; localStorage.setItem(STORE.theme, t); $('theme-btn').textContent = t === 'dark' ? 'لایت' : 'دارک'; };
applyTheme(localStorage.getItem(STORE.theme) || 'light');
$('theme-btn').onclick = () => applyTheme(document.body.dataset.theme === 'dark' ? 'light' : 'dark');

function goTab(id, idx) {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === id));
  document.querySelectorAll('.dock-btn').forEach(b => b.classList.toggle('active', Number(b.dataset.i) === idx));
  if (id === 'view-focus') syncTimer();
  if (id === 'view-settings') $('backup-box').value = JSON.stringify({ db, notes }, null, 2);
}
window.goTab = goTab;
document.querySelectorAll('.dock-btn').forEach(b => b.onclick = () => goTab(b.dataset.t, Number(b.dataset.i)));

const readTimer = () => loadJSON(STORE.timer, null);
const elapsedSec = () => { const t = readTimer(); return t ? Number(t.base||0) + (t.running && t.at ? Math.max(0, Math.floor((Date.now()-t.at)/1000)) : 0) : 0; };
function syncTimer() { const t = readTimer(), sec = elapsedSec(); $('timer-display').textContent = fmt(sec); $('timer-meta').textContent = t?.running ? 'در حال اجرا (پس‌زمینه فعال)' : 'متوقف / آماده'; }
setInterval(() => { if (readTimer()?.running) syncTimer(); }, 500);

$('t-start').onclick = () => { const cur = readTimer(); saveJSON(STORE.timer, { running: true, base: elapsedSec(), at: Date.now(), subject: $('focus-subject').value }); if (!cur?.running) $('timer-status').textContent = 'کرنومتر شروع شد.'; syncTimer(); };
$('t-pause').onclick = () => { const sec = elapsedSec(); saveJSON(STORE.timer, { running: false, base: sec, at: 0, subject: $('focus-subject').value }); $('timer-status').textContent = `متوقف شد (${fmt(sec)} محفوظ است).`; syncTimer(); };
$('t-save').onclick = () => {
  const sec = elapsedSec();
  if (sec <= 0) { $('timer-status').textContent = 'خطا: زمانی برای ثبت نیست.'; return; }
  const subj = $('focus-subject').value;
  db.sessions.unshift({ id: Date.now(), subj, sec, note: $('session-note').value.trim() || 'بدون یادداشت', time: new Date().toLocaleTimeString('fa-IR') });
  db.history[today()] = (db.history[today()] || 0) + sec;
  persistDB(); localStorage.removeItem(STORE.timer); $('session-note').value = '';
  $('timer-status').textContent = `ثبت شد: ${fmt(sec)}`; syncTimer(); renderHome();
};
$('t-reset').onclick = () => { localStorage.removeItem(STORE.timer); $('timer-status').textContent = 'ریست شد.'; syncTimer(); };

async function notifyExitTimer() {
  const t = readTimer();
  if (!t?.running || !('Notification' in window)) return;
  if (Notification.permission === 'default') await Notification.requestPermission().catch(() => {});
  if (Notification.permission !== 'granted') return;
  const opts = { body: `${t.subject||'مطالعه'} — زمان تا الان: ${fmt(elapsedSec())}`, tag: 'plan-timer', renotify: true, silent: true, icon: './darkplan.jpg' };
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => null);
  if (reg?.showNotification) return reg.showNotification('کرنومتر Plan', opts);
  new Notification('کرنومتر Plan', opts);
}
document.addEventListener('visibilitychange', () => {
  const t = readTimer();
  if (document.hidden && t?.running) { saveJSON(STORE.timer, { ...t, base: elapsedSec(), at: Date.now() }); notifyExitTimer(); }
  else syncTimer();
});

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(c));
async function deriveKey(pin, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const bk = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, bk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { key, saltB64: b64(salt) };
}
const aesEnc = async (txt, key) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(txt))) }; };
const aesDec = async (p, key) => dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p.iv) }, key, unb64(p.ct)));

const ctx = $('nb-canvas').getContext('2d');
const clearCanvas = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 420, 160); };
clearCanvas();
$('nb-canvas').onpointerdown = e => { drawing = true; const r = e.target.getBoundingClientRect(); ctx.beginPath(); ctx.moveTo((e.clientX-r.left)*420/r.width, (e.clientY-r.top)*160/r.height); };
$('nb-canvas').onpointermove = e => { if (!drawing) return; const r = e.target.getBoundingClientRect(); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = '#1c2433'; ctx.lineTo((e.clientX-r.left)*420/r.width, (e.clientY-r.top)*160/r.height); ctx.stroke(); };
window.addEventListener('pointerup', () => { drawing = false; });

const readImg = ev => { const f = ev.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => { tempImgs.push(r.result); renderMedia(); }; r.readAsDataURL(f); ev.target.value = ''; };
$('nb-gallery').onchange = readImg; $('nb-camera').onchange = readImg;
function renderMedia() {
  $('nb-media').innerHTML = tempImgs.map((s,i) => `<div class="item"><img src="${s}" style="height:64px;border-radius:8px" /><button class="ghost danger" onclick="delImg(${i})">حذف</button></div>`).join('')
    + (tempAudio ? `<div class="item"><audio controls src="${tempAudio}"></audio><button class="ghost danger" onclick="delAud()">حذف</button></div>` : '');
}
window.delImg = i => { tempImgs.splice(i,1); renderMedia(); };
window.delAud = () => { tempAudio = ''; renderMedia(); };

$('nb-rec').onclick = async () => {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { $('nb-status').textContent = 'خطا: ضبط صدا پشتیبانی نمی‌شود.'; return; }
  try {
    recStream = await navigator.mediaDevices.getUserMedia({ audio: true }); chunks = []; recorder = new MediaRecorder(recStream);
    recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
    recorder.onstop = () => { const r = new FileReader(); r.onload = () => { tempAudio = r.result; renderMedia(); }; r.readAsDataURL(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })); recStream.getTracks().forEach(t => t.stop()); };
    recorder.start(); $('nb-rec').disabled = true; $('nb-stop').disabled = false; $('nb-status').textContent = 'در حال ضبط...';
  } catch (err) { $('nb-status').textContent = `خطای میکروفون: ${err.name}`; }
};
$('nb-stop').onclick = () => { recorder?.state !== 'inactive' && recorder?.stop(); $('nb-rec').disabled = false; $('nb-stop').disabled = true; };

function renderNotes() {
  const q = ($('nb-search').value || '').trim().toLowerCase();
  const list = notes.filter(n => !q || (n.title + ' ' + (n.body || '')).toLowerCase().includes(q));
  $('nb-grid').innerHTML = list.map(n => `<button class="nb-card" onclick="openNote('${n.id}')"><strong>${n.title||'بدون عنوان'}</strong><small class="muted">${n.locked?'قفل‌شده':(n.body||'').slice(0,60)}</small></button>`).join('') || '<div class="muted">یادداشتی نیست.</div>';
}
window.openNote = async id => {
  const n = notes.find(x => x.id === id); if (!n) return;
  activeNoteId = n.id; $('nb-title').value = n.title; $('nb-item-lock').checked = !!n.locked;
  if (n.locked && n.cipher) {
    if (!masterKey) { $('nb-unlock-box').classList.remove('hidden'); $('nb-lock-status').textContent = 'رمز را وارد کن.'; return; }
    try { const p = JSON.parse(await aesDec(n.cipher, masterKey)); $('nb-body').value = p.body||''; tempImgs = p.imgs||[]; tempAudio = p.audio||''; clearCanvas(); if (p.draw) { const img = new Image(); img.onload = () => ctx.drawImage(img,0,0); img.src = p.draw; } }
    catch (e) { $('nb-status').textContent = `خطای رمزگشایی: ${e.name}`; return; }
  } else { $('nb-body').value = n.body||''; tempImgs = [...(n.imgs||[])]; tempAudio = n.audio||''; clearCanvas(); }
  renderMedia(); $('nb-grid-view').classList.add('hidden'); $('nb-editor-view').classList.remove('hidden'); $('nb-back-btn').classList.remove('hidden');
};
$('nb-new-btn').onclick = () => { activeNoteId = null; $('nb-title').value = $('nb-body').value = ''; $('nb-item-lock').checked = false; tempImgs = []; tempAudio = ''; clearCanvas(); renderMedia(); $('nb-grid-view').classList.add('hidden'); $('nb-editor-view').classList.remove('hidden'); $('nb-back-btn').classList.remove('hidden'); };
$('nb-back-btn').onclick = () => { $('nb-editor-view').classList.add('hidden'); $('nb-back-btn').classList.add('hidden'); $('nb-grid-view').classList.remove('hidden'); renderNotes(); };

$('nb-save').onclick = async () => {
  const item = { id: activeNoteId || String(Date.now()), title: $('nb-title').value.trim() || 'یادداشت', locked: $('nb-item-lock').checked };
  const payload = { body: $('nb-body').value, imgs: tempImgs, audio: tempAudio, draw: $('nb-canvas').toDataURL('image/png') };
  if (item.locked) {
    if (!crypto?.subtle) { $('nb-status').textContent = 'خطا: Web Crypto فقط در HTTPS/localhost فعال است.'; return; }
    if (!masterKey) { const pin = prompt('رمز جدید قفل:'); if (!pin) return; const d = await deriveKey(pin); masterKey = d.key; saveJSON(STORE.lock, { salt: d.saltB64 }); }
    item.cipher = await aesEnc(JSON.stringify(payload), masterKey);
  } else Object.assign(item, payload);
  const i = notes.findIndex(x => x.id === item.id);
  if (i >= 0) notes[i] = item; else notes.unshift(item);
  persistNotes(); $('nb-back-btn').click();
};
$('nb-delete').onclick = () => { notes = notes.filter(x => x.id !== activeNoteId); persistNotes(); $('nb-back-btn').click(); };

$('nb-lock-btn').onclick = async () => {
  const meta = loadJSON(STORE.lock, null);
  if (!meta) { const pin = prompt('رمز دفترچه را تعیین کن:'); if (!pin) return; const d = await deriveKey(pin); masterKey = d.key; saveJSON(STORE.lock, { salt: d.saltB64 }); $('nb-status').textContent = 'رمز ثبت شد.'; return; }
  masterKey = null; $('nb-unlock-box').classList.remove('hidden');
};
$('nb-unlock-btn').onclick = async () => {
  const meta = loadJSON(STORE.lock, null), pin = $('nb-pin-input').value;
  if (!meta?.salt || !pin) { $('nb-lock-status').textContent = 'خطا: رمز یا salt موجود نیست.'; return; }
  try { const d = await deriveKey(pin, meta.salt); const first = notes.find(n => n.locked && n.cipher); if (first) await aesDec(first.cipher, d.key); masterKey = d.key; $('nb-pin-input').value = ''; $('nb-unlock-box').classList.add('hidden'); if (activeNoteId) openNote(activeNoteId); }
  catch (e) { $('nb-lock-status').textContent = `خطا: رمز اشتباه است (${e.name}).`; }
};
$('nb-reset-pin').onclick = async () => {
  if (prompt('رمز تایید:')?.trim() !== '1234') { $('nb-lock-status').textContent = 'خطا: رمز تایید باید 1234 باشد.'; return; }
  const pin = prompt('رمز جدید:'); if (!pin?.trim()) return;
  const d = await deriveKey(pin.trim()); masterKey = d.key; saveJSON(STORE.lock, { salt: d.saltB64 });
  $('nb-unlock-box').classList.add('hidden'); $('nb-status').textContent = 'رمز جدید ثبت شد.';
};
$('nb-search').oninput = renderNotes;

function renderHome() {
  $('welcome-text').textContent = `سلام ${db.name}`;
  $('today-date').textContent = new Date().toLocaleDateString('fa-IR');
  $('kpi-today').textContent = fmt(db.history[today()] || 0);
  $('task-count').textContent = `${db.tasks.filter(t=>t.done).length}/${db.tasks.length}`;
  $('quick-note').value = db.note || '';
  $('task-list').innerHTML = db.tasks.map(t => `<div class="item"><label class="row"><input type="checkbox" class="w-auto" ${t.done?'checked':''} onchange="toggleTask(${t.id})" /><span class="${t.done?'done':''}">${t.text}</span></label><button class="ghost danger" onclick="delTask(${t.id})">×</button></div>`).join('');
  $('session-list').innerHTML = db.sessions.map(s => `<div class="item"><div><strong>${s.subj}</strong><div class="muted">${s.time} — ${s.note}</div></div><span class="pill">${fmt(s.sec)}</span></div>`).join('');
}
window.toggleTask = id => { db.tasks = db.tasks.map(t => t.id===id ? {...t, done:!t.done} : t); persistDB(); renderHome(); };
window.delTask = id => { db.tasks = db.tasks.filter(t => t.id!==id); persistDB(); renderHome(); };
$('add-task-btn').onclick = () => { const v = $('task-input').value.trim(); if (!v) return; db.tasks.unshift({ id: Date.now(), text: v, done: false }); $('task-input').value = ''; persistDB(); renderHome(); };
$('quick-note').oninput = e => { db.note = e.target.value; persistDB(); };
$('acc-name').value = db.name;
$('save-acc-btn').onclick = () => { db.name = $('acc-name').value.trim() || db.name; persistDB(); renderHome(); };
$('notif-perm-btn').onclick = () => Notification?.requestPermission?.();
$('export-btn').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ db, notes }, null, 2)], { type: 'application/json' })); a.download = 'plan-backup.json'; a.click(); };

let waitingSW = null, reloading = false;
$('update-no').onclick = () => $('update-banner').classList.add('hidden');
$('update-yes').onclick = () => { $('update-banner').classList.add('hidden'); waitingSW ? waitingSW.postMessage({ type: 'SKIP_WAITING' }) : location.reload(); };
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register('./sw.js').then(reg => {
    if (reg.waiting) { waitingSW = reg.waiting; $('update-banner').classList.remove('hidden'); }
    reg.addEventListener('updatefound', () => { const nw = reg.installing; nw?.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) { waitingSW = reg.waiting || nw; $('update-banner').classList.remove('hidden'); } }); });
  }).catch(() => {});
}

renderHome(); renderNotes(); syncTimer();
