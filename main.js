let isStoppingTimer = false;

function switchTab(id, idx) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const target = document.getElementById(id) || document.getElementById('view-home');
  target.classList.add('active');

  const items = [...document.querySelectorAll('.dock-item')];
  const btn = items.find(b => b.dataset.target === target.id) || items[idx] || items[0];
  const i = btn ? Number(btn.dataset.index) : 0;
  items.forEach(b => b.classList.remove('active'));
  btn?.classList.add('active');

  const ind = document.getElementById('dock-indicator');
  if (ind) ind.style.transform = `translateX(-${i * 100}%)`;

  if (target.id === 'view-focus') {
    try { syncTimerFromClock(); } catch (_) {}
  }
  if (target.id === 'view-settings') refreshBackupBox();
  if (target.id === 'view-stats') renderStats();
}

function setTimerMode(mode) {
  state.mode = ['stopwatch', 'pomodoro', 'deep'].includes(mode) ? mode : 'stopwatch';
  ['stopwatch', 'pomodoro', 'deep'].forEach(m => {
    document.getElementById('mode-' + m)?.classList.toggle('active', m === state.mode);
  });
  if (!state.running) {
    state.seconds = state.mode === 'pomodoro' ? 1500 : state.mode === 'deep' ? 3600 : 0;
    const disp = document.getElementById('timer-display');
    const sub = document.getElementById('timer-bg-status');
    if (disp) disp.textContent = fmtClock(state.seconds);
    if (sub) sub.textContent = state.mode === 'stopwatch' ? 'کرنومتر آماده' : state.mode === 'pomodoro' ? 'پومودورو ۲۵ دقیقه' : 'بلوک ۶۰ دقیقه';
  }
}

function syncTimerFromClock() {
  const disp = document.getElementById('timer-display');
  const sub = document.getElementById('timer-bg-status');
  if (!disp) return;

  const saved = readSavedTimer();
  if (!saved || !saved.running) {
    state.running = false;
    disp.textContent = fmtClock(state.seconds);
    return;
  }

  const now = Date.now();
  const mode = ['stopwatch', 'pomodoro', 'deep'].includes(saved.mode) ? saved.mode : 'stopwatch';
  state.mode = mode;
  state.running = true;

  if (mode === 'stopwatch') {
    const startTs = Number(saved.startedAtTs);
    if (!Number.isFinite(startTs) || startTs <= 0) {
      writeSavedTimer(null);
      state.running = false;
      disp.textContent = '00:00:00';
      return;
    }
    state.runElapsed = Math.max(0, Math.floor((now - startTs) / 1000));
    disp.textContent = fmtClock(state.runElapsed);
    if (sub) sub.textContent = 'در حال ثبت زمان...';
  } else {
    const total = Number(saved.totalPlanned) || (mode === 'pomodoro' ? 1500 : 3600);
    const endTs = Number(saved.targetEndTs);
    if (!Number.isFinite(endTs) || endTs <= 0) {
      writeSavedTimer(null);
      state.running = false;
      disp.textContent = fmtClock(total);
      return;
    }
    const rem = Math.max(0, Math.ceil((endTs - now) / 1000));
    state.runElapsed = Math.max(0, total - rem);
    disp.textContent = fmtClock(rem);
    if (sub) sub.textContent = 'در حال شمارش معکوس...';
    if (rem <= 0 && !isStoppingTimer) {
      isStoppingTimer = true;
      try { stopTimer(true); } finally { isStoppingTimer = false; }
    }
  }
}

function stopTimer(save = false) {
  const saved = readSavedTimer();
  if (saved && saved.running) {
    const now = Date.now();
    const mode = saved.mode || 'stopwatch';
    const total = Number(saved.totalPlanned) || (mode === 'pomodoro' ? 1500 : 3600);
    if (mode === 'stopwatch') {
      const startTs = Number(saved.startedAtTs) || now;
      state.runElapsed = Math.max(0, Math.floor((now - startTs) / 1000));
    } else {
      const endTs = Number(saved.targetEndTs) || now;
      const rem = Math.max(0, Math.ceil((endTs - now) / 1000));
      state.runElapsed = Math.max(0, total - rem);
    }
  }

  clearInterval(state.interval);
  state.interval = null;
  state.running = false;
  writeSavedTimer(null);

  if (save) {
    const acc = currentAccount();
    if (acc && state.runElapsed > 0) {
      const k = todayKey();
      const subj = document.getElementById('focus-subject-select')?.value || CORE_SUBJECTS[0];
      const note = document.getElementById('session-note-input')?.value.trim() || 'بدون یادداشت';
      acc.sessionsLog.unshift({
        id: Date.now(),
        ts: Date.now(),
        subject: subj,
        durationSec: state.runElapsed,
        weekday: DAYS[new Date().getDay()],
        timeFa: new Date().toLocaleTimeString('fa-IR'),
        note
      });
      acc.history[k] = Number(acc.history[k] || 0) + state.runElapsed;
      persistAccounts();
      const noteInput = document.getElementById('session-note-input');
      if (noteInput) noteInput.value = '';
      renderAll();
    }
  }

  state.runElapsed = 0;
  setTimerMode(state.mode);
}

document.getElementById('mode-stopwatch').addEventListener('click', () => setTimerMode('stopwatch'));
document.getElementById('mode-pomodoro').addEventListener('click', () => setTimerMode('pomodoro'));
document.getElementById('mode-deep').addEventListener('click', () => setTimerMode('deep'));

document.getElementById('timer-start').addEventListener('click', () => {
  const acc = currentAccount();
  if (!acc || state.running) return;
  const now = Date.now();
  const planned = state.mode === 'pomodoro' ? 1500 : state.mode === 'deep' ? 3600 : 0;
  writeSavedTimer({
    running: true,
    mode: state.mode,
    startedAtTs: now,
    totalPlanned: planned,
    targetEndTs: planned ? now + planned * 1000 : 0
  });
  state.running = true;
  syncTimerFromClock();
  startTimerLoop();
});
document.getElementById('timer-pause').addEventListener('click', () => stopTimer(true));
document.getElementById('timer-reset').addEventListener('click', () => stopTimer(false));
