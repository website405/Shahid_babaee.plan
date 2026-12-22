(() => {
  const STORAGE_KEY = 'Plan_focus_v1';
  const DURATIONS = { stopwatch: 0, pomodoro: 25 * 60, deep: 60 * 60 };

  const elDisplay = document.getElementById('timer-display');
  const elStatus = document.getElementById('timer-bg-status');
  const elSubject = document.getElementById('focus-subject-select');
  const elNote = document.getElementById('session-note-input');
  const elHistory = document.getElementById('session-history-list');
  const elHistoryCount = document.getElementById('session-history-count');

  const modeBtns = {
    stopwatch: document.getElementById('mode-stopwatch'),
    pomodoro: document.getElementById('mode-pomodoro'),
    deep: document.getElementById('mode-deep')
  };

  let focusState = {
    mode: 'stopwatch',
    running: false,
    startedAt: 0,
    targetEnd: 0,
    elapsed: 0
  };
  let tickId = null;
  let saving = false;

  const pad = n => String(Math.max(0, Math.floor(n))).padStart(2, '0');
  const formatHMS = sec => {
    const s = Math.max(0, Math.floor(sec));
    return `${pad(s / 3600)}:${pad((s % 3600) / 60)}:${pad(s % 60)}`;
  };

  function loadFocusState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        focusState = {
          mode: raw.mode in DURATIONS ? raw.mode : 'stopwatch',
          running: Boolean(raw.running),
          startedAt: Number(raw.startedAt) || 0,
          targetEnd: Number(raw.targetEnd) || 0,
          elapsed: Number(raw.elapsed) || 0
        };
      }
    } catch (_) {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  function saveFocusState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(focusState));
    } catch (_) {}
  }

  function paintModes() {
    Object.entries(modeBtns).forEach(([k, btn]) => {
      btn?.classList.toggle('active', k === focusState.mode);
    });
  }

  function currentSeconds() {
    if (!focusState.running) {
      return focusState.mode === 'stopwatch' ? focusState.elapsed : DURATIONS[focusState.mode];
    }
    const now = Date.now();
    if (focusState.mode === 'stopwatch') {
      return Math.max(0, Math.floor((now - focusState.startedAt) / 1000));
    }
    return Math.max(0, Math.ceil((focusState.targetEnd - now) / 1000));
  }

  function elapsedForSave() {
    if (focusState.mode === 'stopwatch') {
      return focusState.running
        ? Math.max(0, Math.floor((Date.now() - focusState.startedAt) / 1000))
        : focusState.elapsed;
    }
    const total = DURATIONS[focusState.mode];
    const rem = focusState.running
      ? Math.max(0, Math.ceil((focusState.targetEnd - Date.now()) / 1000))
      : total;
    return Math.max(0, total - rem);
  }

  function renderTimer() {
    paintModes();
    if (elDisplay) elDisplay.textContent = formatHMS(currentSeconds());
    if (elStatus) {
      elStatus.textContent = focusState.running
        ? (focusState.mode === 'stopwatch' ? 'در حال ثبت زمان...' : 'در حال شمارش معکوس...')
        : 'آماده';
    }
  }

  function renderHistory() {
    const acc = typeof currentAccount === 'function' ? currentAccount() : null;
    const logs = Array.isArray(acc?.sessionsLog) ? acc.sessionsLog : [];
    if (elHistoryCount) elHistoryCount.textContent = `${logs.length} جلسه`;
    if (!elHistory) return;
    elHistory.innerHTML = logs.length
      ? logs.slice(0, 25).map(s => {
          const mins = Math.floor((Number(s.durationSec) || 0) / 60);
          const secs = (Number(s.durationSec) || 0) % 60;
          const dur = mins ? `${mins} دقیقه و ${secs} ثانیه` : `${secs} ثانیه`;
          return `<div class="item"><div><strong>${esc(s.subject || 'درس')}</strong> <small style="color:var(--muted);">(${dur} • ${esc(s.timeFa || '')})</small><br><small>${esc(s.note || '')}</small></div></div>`;
        }).join('')
      : '<div class="item"><small style="color:var(--muted);">هنوز جلسه‌ای ثبت نشده است.</small></div>';
  }

  function stopLoop() {
    clearInterval(tickId);
    tickId = null;
  }

  function startLoop() {
    stopLoop();
    tickId = setInterval(() => {
      renderTimer();
      if (focusState.running && focusState.mode !== 'stopwatch' && Date.now() >= focusState.targetEnd) {
        finishAndSave(true);
      }
    }, 500);
  }

  function setMode(mode) {
    if (focusState.running || !(mode in DURATIONS)) return;
    focusState.mode = mode;
    focusState.elapsed = 0;
    saveFocusState();
    renderTimer();
  }

  function startSession() {
    const acc = typeof currentAccount === 'function' ? currentAccount() : null;
    if (!acc || focusState.running) return;
    const now = Date.now();
    focusState.running = true;
    focusState.startedAt = now - focusState.elapsed * 1000;
    focusState.targetEnd = focusState.mode === 'stopwatch' ? 0 : now + DURATIONS[focusState.mode] * 1000;
    saveFocusState();
    renderTimer();
    startLoop();
  }

  function finishAndSave(shouldSave) {
    if (saving) return;
    saving = true;
    try {
      const sec = shouldSave ? elapsedForSave() : 0;
      focusState.running = false;
      focusState.startedAt = 0;
      focusState.targetEnd = 0;
      focusState.elapsed = 0;
      saveFocusState();
      stopLoop();

      if (shouldSave && sec > 0) {
        const acc = typeof currentAccount === 'function' ? currentAccount() : null;
        if (acc) {
          const key = todayKey();
          acc.sessionsLog = Array.isArray(acc.sessionsLog) ? acc.sessionsLog : [];
          acc.history = acc.history && typeof acc.history === 'object' ? acc.history : {};
          acc.sessionsLog.unshift({
            id: Date.now(),
            ts: Date.now(),
            subject: elSubject?.value || CORE_SUBJECTS[0],
            durationSec: sec,
            weekday: DAYS[new Date().getDay()],
            timeFa: new Date().toLocaleTimeString('fa-IR'),
            note: (elNote?.value || '').trim() || 'بدون یادداشت'
          });
          acc.history[key] = Number(acc.history[key] || 0) + sec;
          persistAccounts();
          if (elNote) elNote.value = '';
          renderAll();
        }
      }
      renderTimer();
      renderHistory();
    } finally {
      saving = false;
    }
  }

  modeBtns.stopwatch?.addEventListener('click', () => setMode('stopwatch'));
  modeBtns.pomodoro?.addEventListener('click', () => setMode('pomodoro'));
  modeBtns.deep?.addEventListener('click', () => setMode('deep'));
  document.getElementById('timer-start')?.addEventListener('click', startSession);
  document.getElementById('timer-pause')?.addEventListener('click', () => finishAndSave(true));
  document.getElementById('timer-reset')?.addEventListener('click', () => finishAndSave(false));

  window.FocusStudio = {
    onEnter() {
      loadFocusState();
      if (focusState.running) startLoop();
      renderTimer();
      renderHistory();
    },
    renderHistory
  };

  loadFocusState();
  if (focusState.running) startLoop();
  renderTimer();
  renderHistory();
})();
