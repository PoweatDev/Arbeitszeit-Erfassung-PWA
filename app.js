/* =====================================================================
   Stechzeit PWA – Local-First Zeiterfassung (Industriezeit)
   100 % lokal im Browser (localStorage), null Tracking, GitHub Pages ready
   ===================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'stechzeit_pwa_v1';
  const RING_CIRCUMFERENCE = 2 * Math.PI * 100; // matches r="100" in index.html
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
  const CSV_HEADER = 'Datum;Kommen;Gehen;Pause (Std);Netto (Industriezeit);Saldo (Industriezeit)';

  const DEFAULT_SETTINGS = {
    targetHours: 7.0,
    pauseHours: 1.0,
    autoPauseThresholdHours: 6.0,
    backupReminderEnabled: true
  };

  const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const WEEKDAYS_MON_FIRST = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const MONTHS_SHORT = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];

  const ICONS = {
    play: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>',
    stop: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="3"/></svg>',
    check: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    edit: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    trash: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    clock: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>'
  };

  /* -------------------- STATE -------------------- */
  let state = loadState();
  let currentTab = 'today';
  let historyFilter = 'all';
  let punchMode = getActiveEntry() ? 'out' : 'in'; // manual switch: 'in' (KOMMEN) | 'out' (GEHEN)
  let editingEntryId = null;
  let modalPauseMode = 'auto'; // 'auto' | 'on' | 'off'
  let pendingImportData = null;
  let confirmCallback = null;
  let backupBannerDismissed = false;
  let deferredInstallPrompt = null;
  let tickTimer = null;
  let lastChartSignature = '';

  /* -------------------- DOM REFERENCES -------------------- */
  const el = {
    ambientGlow: document.getElementById('ambientGlow'),
    headerDate: document.getElementById('headerDate'),
    headerExportBtn: document.getElementById('headerExportBtn'),

    backupBanner: document.getElementById('backupBanner'),
    backupBannerTitle: document.getElementById('backupBannerTitle'),
    backupBannerSubtitle: document.getElementById('backupBannerSubtitle'),
    backupBannerSaveBtn: document.getElementById('backupBannerSaveBtn'),
    backupBannerDismissBtn: document.getElementById('backupBannerDismissBtn'),

    views: {
      today: document.getElementById('viewToday'),
      history: document.getElementById('viewHistory'),
      backup: document.getElementById('viewBackup')
    },
    navItems: document.querySelectorAll('.nav-item'),
    navBackupBadge: document.getElementById('navBackupBadge'),

    heroCard: document.getElementById('heroCard'),
    statusText: document.getElementById('statusText'),
    heroClock: document.getElementById('heroClock'),
    heroDecimal: document.getElementById('heroDecimal'),
    heroSub: document.getElementById('heroSub'),
    punchModeSlider: document.getElementById('punchModeSlider'),
    punchModeThumb: document.getElementById('punchModeThumb'),
    punchModeNote: document.getElementById('punchModeNote'),
    progressRingFill: document.getElementById('progressRingFill'),
    smartPunchBtn: document.getElementById('smartPunchBtn'),
    smartBtnRipple: document.getElementById('smartBtnRipple'),
    smartBtnIcon: document.getElementById('smartBtnIcon'),
    smartBtnLabel: document.getElementById('smartBtnLabel'),
    smartBtnHint: document.getElementById('smartBtnHint'),
    progressLabelLeft: document.getElementById('progressLabelLeft'),
    progressLabelRight: document.getElementById('progressLabelRight'),
    heroProgressBar: document.getElementById('heroProgressBar'),
    heroProgressFill: document.getElementById('heroProgressFill'),
    infoLeftLabel: document.getElementById('infoLeftLabel'),
    infoLeftValue: document.getElementById('infoLeftValue'),
    infoLeftMeta: document.getElementById('infoLeftMeta'),
    infoRightLabel: document.getElementById('infoRightLabel'),
    infoRightValue: document.getElementById('infoRightValue'),
    infoRightMeta: document.getElementById('infoRightMeta'),
    activePauseRow: document.getElementById('activePauseRow'),
    activePauseTitle: document.getElementById('activePauseTitle'),
    activePauseHint: document.getElementById('activePauseHint'),
    activePauseToggle: document.getElementById('activePauseToggle'),

    kpiTodayValue: document.getElementById('kpiTodayValue'),
    kpiTodayMeta: document.getElementById('kpiTodayMeta'),
    kpiWeekValue: document.getElementById('kpiWeekValue'),
    kpiWeekMeta: document.getElementById('kpiWeekMeta'),
    kpiMonthValue: document.getElementById('kpiMonthValue'),
    kpiMonthMeta: document.getElementById('kpiMonthMeta'),
    kpiSaldoValue: document.getElementById('kpiSaldoValue'),
    kpiSaldoMeta: document.getElementById('kpiSaldoMeta'),
    weekChart: document.getElementById('weekChart'),
    chartTargetLabel: document.getElementById('chartTargetLabel'),
    weekChartSubtitle: document.getElementById('weekChartSubtitle'),

    filterPills: document.querySelectorAll('.filter-pill'),
    addEntryBtn: document.getElementById('addEntryBtn'),
    historyDays: document.getElementById('historyDays'),
    historyNetTotal: document.getElementById('historyNetTotal'),
    historySaldoTotal: document.getElementById('historySaldoTotal'),
    historyList: document.getElementById('historyList'),
    historyExportBtn: document.getElementById('historyExportBtn'),

    backupStatusText: document.getElementById('backupStatusText'),
    backupStatusBadge: document.getElementById('backupStatusBadge'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),
    importBtn: document.getElementById('importBtn'),
    importFileInput: document.getElementById('importFileInput'),
    settingTarget: document.getElementById('settingTarget'),
    settingPause: document.getElementById('settingPause'),
    settingThreshold: document.getElementById('settingThreshold'),
    settingReminder: document.getElementById('settingReminder'),
    resetSettingsBtn: document.getElementById('resetSettingsBtn'),
    installCard: document.getElementById('installCard'),
    installAppBtn: document.getElementById('installAppBtn'),
    installSubtitle: document.getElementById('installSubtitle'),
    installHintText: document.getElementById('installHintText'),
    storageInfoText: document.getElementById('storageInfoText'),
    clearAllBtn: document.getElementById('clearAllBtn'),

    entryModal: document.getElementById('entryModal'),
    entryModalTitle: document.getElementById('entryModalTitle'),
    entryModalCloseBtn: document.getElementById('entryModalCloseBtn'),
    entryForm: document.getElementById('entryForm'),
    entryDate: document.getElementById('entryDate'),
    entryStart: document.getElementById('entryStart'),
    entryEnd: document.getElementById('entryEnd'),
    pauseModeLabel: document.getElementById('pauseModeLabel'),
    pauseModeBtns: document.querySelectorAll('[data-pause-mode]'),
    entryNote: document.getElementById('entryNote'),
    prevGross: document.getElementById('prevGross'),
    prevPause: document.getElementById('prevPause'),
    prevNet: document.getElementById('prevNet'),
    prevSaldo: document.getElementById('prevSaldo'),
    entryFormError: document.getElementById('entryFormError'),
    entryCancelBtn: document.getElementById('entryCancelBtn'),
    entryDeleteWrap: document.getElementById('entryDeleteWrap'),
    entryDeleteBtn: document.getElementById('entryDeleteBtn'),

    importModal: document.getElementById('importModal'),
    importModalCloseBtn: document.getElementById('importModalCloseBtn'),
    importModalSummary: document.getElementById('importModalSummary'),
    importMergeBtn: document.getElementById('importMergeBtn'),
    importReplaceBtn: document.getElementById('importReplaceBtn'),
    importCancelBtn: document.getElementById('importCancelBtn'),

    confirmModal: document.getElementById('confirmModal'),
    confirmModalTitle: document.getElementById('confirmModalTitle'),
    confirmModalText: document.getElementById('confirmModalText'),
    confirmCancelBtn: document.getElementById('confirmCancelBtn'),
    confirmOkBtn: document.getElementById('confirmOkBtn'),

    toastRegion: document.getElementById('toastRegion')
  };

  /* -------------------- STORAGE & STATE HELPERS -------------------- */
  function createEmptyState() {
    return {
      version: 1,
      entries: [],
      settings: { ...DEFAULT_SETTINGS },
      meta: {
        lastBackupAt: null,
        createdAt: new Date().toISOString()
      }
    };
  }

  function sanitizeSettings(raw) {
    const num = (val, fallback, min, max) => {
      const n = Number(val);
      return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : fallback;
    };
    return {
      targetHours: num(raw?.targetHours, DEFAULT_SETTINGS.targetHours, 0.25, 16),
      pauseHours: num(raw?.pauseHours, DEFAULT_SETTINGS.pauseHours, 0, 4),
      autoPauseThresholdHours: num(raw?.autoPauseThresholdHours, DEFAULT_SETTINGS.autoPauseThresholdHours, 0, 12),
      backupReminderEnabled: typeof raw?.backupReminderEnabled === 'boolean'
        ? raw.backupReminderEnabled
        : DEFAULT_SETTINGS.backupReminderEnabled
    };
  }

  function isValidDateStr(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  }

  function isValidTimeStr(s) {
    return typeof s === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(s);
  }

  function sanitizeEntry(raw) {
    if (!raw || !isValidDateStr(raw.date) || !isValidTimeStr(raw.start)) return null;
    const end = raw.end && isValidTimeStr(raw.end) ? raw.end : null;
    const pauseOverride = raw.pauseOverride === true
      ? true
      : raw.pauseOverride === false
        ? false
        : null;
    const startTs = typeof raw.startTs === 'number' && Number.isFinite(raw.startTs) ? raw.startTs : null;
    return {
      id: typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : generateId(),
      date: raw.date,
      start: raw.start,
      end,
      startTs: end ? null : startTs,
      pauseOverride,
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 80) : ''
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyState();
      const parsed = JSON.parse(raw);
      const entries = Array.isArray(parsed.entries)
        ? parsed.entries.map(sanitizeEntry).filter(Boolean)
        : [];
      return {
        version: 1,
        entries,
        settings: sanitizeSettings(parsed.settings),
        meta: {
          lastBackupAt: typeof parsed?.meta?.lastBackupAt === 'string' ? parsed.meta.lastBackupAt : null,
          createdAt: typeof parsed?.meta?.createdAt === 'string' ? parsed.meta.createdAt : new Date().toISOString()
        }
      };
    } catch {
      return createEmptyState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('Speicher voll – bitte zuerst ein Backup exportieren.', 'error');
    }
  }

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  /* -------------------- DATE & TIME MATH -------------------- */
  function pad2(n) {
    return String(Math.floor(Math.abs(n))).padStart(2, '0');
  }

  function toDateStr(d = new Date()) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function toTimeStr(d = new Date()) {
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function parseDateLocal(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function timeToMinutes(timeStr) {
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + m;
  }

  function minutesToTimeStr(totalMinutes) {
    const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
    return `${pad2(Math.floor(wrapped / 60))}:${pad2(wrapped % 60)}`;
  }

  function formatDurationHMS(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${pad2(h)}:${pad2(m)}:${pad2(sec)}`;
  }

  function round2(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  function formatGermanDecimal(hours, showSign = false) {
    const rounded = round2(hours);
    // Avoid "-0,00"
    const normalized = Math.abs(rounded) < 0.005 ? 0 : rounded;
    const sign = showSign
      ? normalized > 0
        ? '+'
        : normalized < 0
          ? '-'
          : '±'
      : normalized < 0
        ? '-'
        : '';
    return `${sign}${Math.abs(normalized).toFixed(2).replace('.', ',')}`;
  }

  function formatGermanCsvDecimal(hours) {
    const rounded = round2(hours);
    const normalized = Math.abs(rounded) < 0.005 ? 0 : rounded;
    return normalized.toFixed(2).replace('.', ',');
  }

  function formatDateGerman(dateStr, includeWeekday = false) {
    const d = parseDateLocal(dateStr);
    const base = `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
    return includeWeekday ? `${WEEKDAYS_SHORT[d.getDay()]}, ${base}` : base;
  }

  function formatHeaderDate(d = new Date()) {
    return `${WEEKDAYS_SHORT[d.getDay()]}, ${d.getDate()}. ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
  }

  function getMondayOfWeek(d = new Date()) {
    const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = copy.getDay(); // 0=So .. 6=Sa
    const diff = day === 0 ? -6 : 1 - day;
    copy.setDate(copy.getDate() + diff);
    return copy;
  }

  function getEntryStartDateTime(entry) {
    if (entry.startTs && Number.isFinite(entry.startTs)) {
      return new Date(entry.startTs);
    }
    const [y, m, d] = entry.date.split('-').map(Number);
    const [hh, mm] = entry.start.split(':').map(Number);
    return new Date(y, m - 1, d, hh, mm, 0, 0);
  }

  /* -------------------- INDUSTRY TIME CALCULATION -------------------- */
  function getSettingsMinutes(settings = state.settings) {
    return {
      targetMin: Math.round(settings.targetHours * 60),
      pauseMin: Math.round(settings.pauseHours * 60),
      thresholdMin: Math.round(settings.autoPauseThresholdHours * 60)
    };
  }

  function computePauseMinutes(grossMinutes, pauseOverride, settings = state.settings) {
    const safeGross = Math.max(0, grossMinutes);
    const { pauseMin, thresholdMin } = getSettingsMinutes(settings);
    if (pauseMin === 0) return 0;
    if (pauseOverride === false) return 0;
    if (pauseOverride === true) return Math.min(safeGross, pauseMin);
    // Auto mode: deduct fixed pause once gross exceeds threshold (default > 6,00 Std.)
    return safeGross > thresholdMin ? Math.min(safeGross, pauseMin) : 0;
  }

  function calculateEntry(entry, settings = state.settings, now = new Date()) {
    const isRunning = !entry.end;
    let grossMinutes = 0;
    let elapsedSeconds = 0;

    if (isRunning) {
      const startDt = getEntryStartDateTime(entry);
      const diffMs = Math.max(0, now.getTime() - startDt.getTime());
      elapsedSeconds = Math.floor(diffMs / 1000);
      grossMinutes = diffMs / 60000;
    } else {
      grossMinutes = Math.max(0, timeToMinutes(entry.end) - timeToMinutes(entry.start));
      elapsedSeconds = Math.round(grossMinutes * 60);
    }

    const pauseMinutes = computePauseMinutes(grossMinutes, entry.pauseOverride, settings);
    const netMinutes = Math.max(0, grossMinutes - pauseMinutes);
    const { pauseMin: configPauseMin, thresholdMin } = getSettingsMinutes(settings);
    const autoTriggered = entry.pauseOverride === null && grossMinutes > thresholdMin && configPauseMin > 0;

    return {
      isRunning,
      elapsedSeconds,
      grossMinutes,
      pauseMinutes,
      netMinutes,
      grossHours: grossMinutes / 60,
      pauseHours: pauseMinutes / 60,
      netHours: netMinutes / 60,
      autoTriggered
    };
  }

  function getActiveEntry() {
    // Latest entry without end time
    for (let i = state.entries.length - 1; i >= 0; i--) {
      if (!state.entries[i].end) return state.entries[i];
    }
    return null;
  }

  function sortEntriesDesc(entries) {
    return [...entries].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      if (a.start !== b.start) return b.start.localeCompare(a.start);
      return (b.end || '99:99').localeCompare(a.end || '99:99');
    });
  }

  function sortEntriesAsc(entries) {
    return [...entries].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (a.start !== b.start) return a.start.localeCompare(b.start);
      return (a.end || '99:99').localeCompare(b.end || '99:99');
    });
  }

  function buildDailyAggregates(entries = state.entries, settings = state.settings) {
    const { targetMin } = getSettingsMinutes(settings);
    const byDate = new Map();

    for (const entry of entries) {
      if (!entry.end) continue; // Only completed entries count toward final Saldo
      const calc = calculateEntry(entry, settings);
      if (!byDate.has(entry.date)) {
        byDate.set(entry.date, { date: entry.date, netMin: 0, pauseMin: 0, grossMin: 0, entries: [] });
      }
      const bucket = byDate.get(entry.date);
      bucket.netMin += calc.netMinutes;
      bucket.pauseMin += calc.pauseMinutes;
      bucket.grossMin += calc.grossMinutes;
      bucket.entries.push(entry);
    }

    for (const bucket of byDate.values()) {
      bucket.saldoMin = bucket.netMin - targetMin;
      bucket.netHours = bucket.netMin / 60;
      bucket.saldoHours = bucket.saldoMin / 60;
    }

    return byDate;
  }

  /* -------------------- BACKUP STATUS -------------------- */
  function getBackupStatus() {
    if (!state.entries.length) {
      return { overdue: false, label: 'Noch keine Daten', badge: 'Leer', badgeClass: '' };
    }
    const now = Date.now();
    if (state.meta.lastBackupAt) {
      const lastMs = new Date(state.meta.lastBackupAt).getTime();
      if (Number.isFinite(lastMs)) {
        const ageMs = now - lastMs;
        const ageDays = Math.floor(ageMs / (24 * 60 * 60 * 1000));
        const overdue = state.settings.backupReminderEnabled && ageMs > SEVEN_DAYS_MS;
        const label = ageDays <= 0
          ? 'Letztes Backup: heute'
          : ageDays === 1
            ? 'Letztes Backup: gestern'
            : `Letztes Backup: vor ${ageDays} Tagen`;
        return {
          overdue,
          days: ageDays,
          label,
          badge: overdue ? 'Überfällig' : 'Aktuell',
          badgeClass: overdue ? 'is-warn' : 'is-ok'
        };
      }
    }

    // No backup yet: check age of oldest entry
    const sorted = sortEntriesAsc(state.entries);
    const oldestDate = parseDateLocal(sorted[0].date).getTime();
    const ageMs = now - oldestDate;
    const overdue = state.settings.backupReminderEnabled && ageMs > SEVEN_DAYS_MS;
    return {
      overdue,
      days: null,
      label: overdue ? 'Noch kein Backup (> 7 Tage Daten)' : 'Noch kein Backup erstellt',
      badge: overdue ? 'Empfohlen' : 'Offen',
      badgeClass: overdue ? 'is-warn' : ''
    };
  }

  /* -------------------- UI HELPERS -------------------- */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'default') {
    const toast = document.createElement('div');
    toast.className = `toast ${type !== 'default' ? `toast--${type}` : ''}`;
    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    dot.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.textContent = message;
    toast.append(dot, text);
    el.toastRegion.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), 240);
    }, 2800);
  }

  function triggerHaptic(pattern = 18) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {
      // ignore if blocked
    }
  }

  function animatePunchButton() {
    el.smartPunchBtn.classList.remove('is-pulsing', 'is-bouncing');
    void el.smartPunchBtn.offsetWidth; // restart animation cleanly
    el.smartPunchBtn.classList.add('is-pulsing', 'is-bouncing');
  }

  function setProgressRing(ratio) {
    const clamped = Math.max(0, Math.min(1, ratio));
    const offset = RING_CIRCUMFERENCE * (1 - clamped);
    el.progressRingFill.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
    el.progressRingFill.style.strokeDashoffset = `${offset}`;
  }

  function setSignedClass(node, value) {
    node.classList.remove('is-positive', 'is-negative');
    const r = round2(value);
    if (r > 0) node.classList.add('is-positive');
    else if (r < 0) node.classList.add('is-negative');
  }

  function getPauseModeFromOverride(override) {
    if (override === true) return 'on';
    if (override === false) return 'off';
    return 'auto';
  }

  function getOverrideFromPauseMode(mode) {
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    return null;
  }

  /* -------------------- RENDERING -------------------- */
  function renderAll() {
    const now = new Date();
    el.headerDate.textContent = formatHeaderDate(now);
    renderBackupStatus();
    renderToday(now);
    renderHistory();
    renderSettingsPanel();
  }

  function renderBackupStatus() {
    const status = getBackupStatus();
    el.backupStatusText.textContent = status.label;
    el.backupStatusBadge.textContent = status.badge;
    el.backupStatusBadge.className = `status-badge ${status.badgeClass}`.trim();
    el.navBackupBadge.classList.toggle('hidden', !status.overdue);

    if (status.overdue && !backupBannerDismissed) {
      el.backupBannerTitle.textContent = status.days !== null
        ? `Backup vor ${status.days} Tagen`
        : 'Backup empfohlen';
      el.backupBannerSubtitle.textContent = 'Sichere deine lokalen Zeiten (JSON/CSV).';
      el.backupBanner.classList.remove('hidden');
    } else {
      el.backupBanner.classList.add('hidden');
    }

    const bytes = new Blob([JSON.stringify(state)]).size;
    const kb = (bytes / 1024).toFixed(1).replace('.', ',');
    const count = state.entries.length;
    el.storageInfoText.textContent = `${count} ${count === 1 ? 'Eintrag' : 'Einträge'} · ${kb} KB lokal im Browser (localStorage)`;
  }

  function renderToday(now = new Date()) {
    const todayStr = toDateStr(now);
    const active = getActiveEntry();
    const { targetMin, pauseMin: configPauseMin, thresholdMin } = getSettingsMinutes();
    const targetHours = state.settings.targetHours;
    const pauseHours = state.settings.pauseHours;

    // Completed entries for today
    const todayCompleted = state.entries.filter((e) => e.date === todayStr && e.end);
    let todayCompletedNetMin = 0;
    let todayCompletedPauseMin = 0;
    for (const e of todayCompleted) {
      const c = calculateEntry(e);
      todayCompletedNetMin += c.netMinutes;
      todayCompletedPauseMin += c.pauseMinutes;
    }

    if (active) {
      const calc = calculateEntry(active, state.settings, now);
      const isCrossDay = active.date !== todayStr;
      const totalNetTodayMin = (active.date === todayStr ? todayCompletedNetMin : 0) + calc.netMinutes;
      const totalNetHours = totalNetTodayMin / 60;
      const remainingWorkMin = Math.max(0, targetMin - totalNetTodayMin);
      const goalReached = totalNetTodayMin >= targetMin;

      // Determine whether pause will apply once Soll is reached
      const pauseWillApply = active.pauseOverride === true
        ? configPauseMin > 0
        : active.pauseOverride === false
          ? false
          : (configPauseMin > 0 && (todayCompletedNetMin > 0
            ? (targetMin - todayCompletedNetMin) > thresholdMin
            : targetMin > thresholdMin));

      const pauseStillNeededMin = (pauseWillApply && calc.pauseMinutes === 0) ? configPauseMin : 0;
      const remainingClockMin = remainingWorkMin + pauseStillNeededMin;
      const projectedEndDate = new Date(now.getTime() + remainingClockMin * 60000);
      const startDt = getEntryStartDateTime(active);
      const plannedPauseTotalMin = active.pauseOverride === false
        ? 0
        : (calc.pauseMinutes > 0 || pauseWillApply ? configPauseMin : 0);
      const targetReachDt = new Date(
        startDt.getTime() + (Math.max(0, targetMin - (active.date === todayStr ? todayCompletedNetMin : 0)) + plannedPauseTotalMin) * 60000
      );

      // Hero Card state classes
      el.heroCard.classList.add('is-running');
      el.heroCard.classList.toggle('is-goal-reached', goalReached);
      el.ambientGlow.classList.toggle('is-active', !goalReached);
      el.ambientGlow.classList.toggle('is-done', goalReached);

      el.statusText.textContent = isCrossDay
        ? `Läuft seit ${formatDateGerman(active.date)} · ${active.start}`
        : `Eingestempelt seit ${active.start} Uhr`;

      el.heroClock.textContent = formatDurationHMS(calc.elapsedSeconds);
      el.heroDecimal.innerHTML = `${formatGermanDecimal(calc.netHours)} <span>Std. Netto</span>`;

      if (calc.pauseMinutes > 0) {
        const reason = active.pauseOverride === true ? 'manuell' : 'automatisch';
        el.heroSub.textContent = `Brutto ${formatGermanDecimal(calc.grossHours)} Std. · Pause ${formatGermanDecimal(calc.pauseHours)} Std. (${reason})`;
      } else if (pauseWillApply) {
        el.heroSub.textContent = `Pause ${formatGermanDecimal(pauseHours)} Std. wird ab ${formatGermanDecimal(state.settings.autoPauseThresholdHours)} Std. abgezogen`;
      } else {
        el.heroSub.textContent = `Keine Pause eingeplant · Brutto = Netto`;
      }

      // Progress
      const ratio = targetMin > 0 ? totalNetTodayMin / targetMin : 1;
      setProgressRing(ratio);
      el.heroProgressFill.style.width = `${Math.min(100, Math.max(0, ratio * 100)).toFixed(1)}%`;
      el.heroProgressBar.setAttribute('aria-valuenow', String(Math.round(Math.min(100, ratio * 100))));
      el.progressLabelLeft.textContent = goalReached ? 'Tagesziel erfüllt' : 'Tagesfortschritt (Netto)';
      el.progressLabelRight.textContent = `${formatGermanDecimal(totalNetHours)} / ${formatGermanDecimal(targetHours)} Std.`;

      // Info grid (Forecast & Remaining)
      if (goalReached) {
        const overtimeHours = (totalNetTodayMin - targetMin) / 60;
        el.infoLeftLabel.textContent = 'Soll erreicht um';
        el.infoLeftValue.textContent = `${toTimeStr(targetReachDt)} Uhr`;
        el.infoLeftValue.classList.remove('is-positive');
        el.infoLeftMeta.textContent = plannedPauseTotalMin > 0
          ? `inkl. ${formatGermanDecimal(plannedPauseTotalMin / 60)} Std. Pause`
          : 'ohne Pause';

        el.infoRightLabel.textContent = 'Überstunden heute';
        el.infoRightValue.textContent = `${formatGermanDecimal(overtimeHours, true)} Std.`;
        el.infoRightValue.classList.add('is-positive');
        el.infoRightMeta.textContent = `Netto: ${formatGermanDecimal(totalNetHours)} Std.`;
      } else {
        el.infoLeftLabel.textContent = 'Feierabend-Prognose';
        el.infoLeftValue.textContent = `${toTimeStr(projectedEndDate)} Uhr`;
        el.infoLeftValue.classList.remove('is-positive');
        el.infoLeftMeta.textContent = pauseWillApply
          ? `inkl. ${formatGermanDecimal(pauseHours)} Std. Pause`
          : 'ohne Pause';

        el.infoRightLabel.textContent = 'Noch bis Soll';
        el.infoRightValue.textContent = `${formatGermanDecimal(remainingWorkMin / 60)} Std.`;
        el.infoRightValue.classList.remove('is-positive');
        el.infoRightMeta.textContent = remainingClockMin > remainingWorkMin
          ? `noch ${formatGermanDecimal(remainingClockMin / 60)} Std. bis Ende`
          : `Soll: ${formatGermanDecimal(targetHours)} Std.`;
      }

      // Active Pause Toggle
      el.activePauseRow.classList.remove('hidden');
      const pauseEffective = active.pauseOverride === true || (active.pauseOverride === null && pauseWillApply);
      el.activePauseToggle.checked = pauseEffective;
      el.activePauseTitle.textContent = `Pause (${formatGermanDecimal(pauseHours)} Std.) einrechnen`;
      el.activePauseHint.textContent = active.pauseOverride === null
        ? `Auto-Modus (ab ${formatGermanDecimal(state.settings.autoPauseThresholdHours)} Std.)`
        : active.pauseOverride === true
          ? 'Manuell aktiviert'
          : 'Manuell deaktiviert';
    } else {
      // Idle state
      const totalNetHours = todayCompletedNetMin / 60;
      const goalReached = todayCompleted.length > 0 && todayCompletedNetMin >= targetMin;

      el.heroCard.classList.remove('is-running');
      el.heroCard.classList.toggle('is-goal-reached', goalReached);
      el.ambientGlow.classList.remove('is-active');
      el.ambientGlow.classList.toggle('is-done', goalReached);
      el.activePauseRow.classList.add('hidden');

      if (todayCompleted.length > 0) {
        const last = todayCompleted[todayCompleted.length - 1];
        const first = todayCompleted[0];
        const saldoHours = (todayCompletedNetMin - targetMin) / 60;
        el.statusText.textContent = goalReached
          ? `Feierabend · ${first.start} – ${last.end} Uhr`
          : `Heute erfasst: ${first.start} – ${last.end} Uhr`;

        el.heroClock.textContent = `${formatGermanDecimal(totalNetHours)} Std.`;
        el.heroDecimal.innerHTML = `${formatGermanDecimal(saldoHours, true)} <span>Std. Tagessaldo</span>`;
        el.heroSub.textContent = `Pause heute: ${formatGermanDecimal(todayCompletedPauseMin / 60)} Std. · ${todayCompleted.length} ${todayCompleted.length === 1 ? 'Eintrag' : 'Einträge'}`;

        const ratio = targetMin > 0 ? todayCompletedNetMin / targetMin : 1;
        setProgressRing(ratio);
        el.heroProgressFill.style.width = `${Math.min(100, Math.max(0, ratio * 100)).toFixed(1)}%`;
        el.heroProgressBar.setAttribute('aria-valuenow', String(Math.round(Math.min(100, ratio * 100))));
        el.progressLabelLeft.textContent = goalReached ? 'Tagesziel erfüllt' : 'Tagesfortschritt';
        el.progressLabelRight.textContent = `${formatGermanDecimal(totalNetHours)} / ${formatGermanDecimal(targetHours)} Std.`;

        el.infoLeftLabel.textContent = 'Uhrzeit heute';
        el.infoLeftValue.textContent = `${first.start} – ${last.end}`;
        el.infoLeftValue.classList.remove('is-positive');
        el.infoLeftMeta.textContent = `Pause: ${formatGermanDecimal(todayCompletedPauseMin / 60)} Std.`;

        el.infoRightLabel.textContent = saldoHours >= 0 ? 'Tages-Plus' : 'Noch offen';
        el.infoRightValue.textContent = saldoHours >= 0
          ? `${formatGermanDecimal(saldoHours, true)} Std.`
          : `${formatGermanDecimal(Math.abs(saldoHours))} Std.`;
        el.infoRightValue.classList.toggle('is-positive', saldoHours >= 0);
        el.infoRightMeta.textContent = `Soll: ${formatGermanDecimal(targetHours)} Std.`;
      } else {
        // Fresh day, ready to clock in
        el.statusText.textContent = 'Bereit zum Einstempeln';
        el.heroClock.textContent = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
        el.heroDecimal.innerHTML = `0,00 <span>Std. heute</span>`;
        el.heroSub.textContent = `Soll ${formatGermanDecimal(targetHours)} Std. · Pause ${formatGermanDecimal(pauseHours)} Std.`;

        setProgressRing(0);
        el.heroProgressFill.style.width = '0%';
        el.heroProgressBar.setAttribute('aria-valuenow', '0');
        el.progressLabelLeft.textContent = 'Tagesfortschritt';
        el.progressLabelRight.textContent = `0,00 / ${formatGermanDecimal(targetHours)} Std.`;

        const pauseIfStartNow = targetMin > thresholdMin ? configPauseMin : 0;
        const projMin = now.getHours() * 60 + now.getMinutes() + targetMin + pauseIfStartNow;
        el.infoLeftLabel.textContent = 'Ende bei Start jetzt';
        el.infoLeftValue.textContent = `${minutesToTimeStr(projMin)} Uhr`;
        el.infoLeftValue.classList.remove('is-positive');
        el.infoLeftMeta.textContent = pauseIfStartNow > 0
          ? `inkl. ${formatGermanDecimal(pauseHours)} Std. Pause`
          : 'ohne Pause';

        el.infoRightLabel.textContent = 'Soll heute';
        el.infoRightValue.textContent = `${formatGermanDecimal(targetHours)} Std.`;
        el.infoRightValue.classList.remove('is-positive');
        el.infoRightMeta.textContent = `Auto-Pause ab ${formatGermanDecimal(state.settings.autoPauseThresholdHours)} Std.`;
      }
    }

    renderPunchModeUI(active, todayCompleted.length);
    renderKPIsAndChart(now, active, todayCompletedNetMin);
  }

  function renderPunchModeUI(active, todayCompletedCount) {
    const isOut = punchMode === 'out';
    el.heroCard.classList.toggle('is-mode-out', isOut);
    if (el.punchModeSlider) {
      el.punchModeSlider.classList.toggle('is-out', isOut);
      el.punchModeSlider.setAttribute('aria-checked', String(isOut));
      if (!el.punchModeSlider.classList.contains('is-dragging') && el.punchModeThumb) {
        el.punchModeThumb.style.transform = '';
      }
    }

    if (isOut) {
      el.smartBtnIcon.innerHTML = ICONS.stop;
      el.smartBtnLabel.textContent = 'GEHEN';
      el.smartBtnHint.textContent = active ? 'Tippen zum Beenden' : 'Gehen-Zeit erfassen';
    } else {
      el.smartBtnIcon.innerHTML = ICONS.play;
      el.smartBtnLabel.textContent = 'KOMMEN';
      el.smartBtnHint.textContent = active
        ? 'Neue Schicht starten'
        : todayCompletedCount > 0
          ? 'Weitere Schicht starten'
          : 'Tippen zum Starten';
    }

    if (active && !isOut) {
      el.punchModeNote.textContent = `Hinweis: Schicht seit ${active.start} Uhr läuft noch.`;
      el.punchModeNote.classList.remove('hidden');
    } else if (!active && isOut) {
      el.punchModeNote.textContent = 'Nicht eingestempelt – Kommen-Zeit wird beim Tippen ergänzt.';
      el.punchModeNote.classList.remove('hidden');
    } else {
      el.punchModeNote.textContent = '';
      el.punchModeNote.classList.add('hidden');
    }
  }

  function setPunchMode(mode, withHaptic = false) {
    if (mode !== 'in' && mode !== 'out') return;
    if (punchMode !== mode && withHaptic) triggerHaptic(12);
    punchMode = mode;
    if (el.punchModeThumb) el.punchModeThumb.style.transform = '';
    renderPunchModeUI(
      getActiveEntry(),
      state.entries.filter((e) => e.date === toDateStr(new Date()) && e.end).length
    );
  }

  function bindModeSlider() {
    const slider = el.punchModeSlider;
    const thumb = el.punchModeThumb;
    if (!slider || !thumb) return;

    let dragging = false;
    let moved = false;
    let startX = 0;
    let startOffsetPx = 0;
    let currentOffsetPx = 0;
    let maxOffsetPx = 0;

    const getTrackMax = () => {
      const track = slider.querySelector('.mode-slider__track');
      return track ? track.getBoundingClientRect().width / 2 : 120;
    };

    slider.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      maxOffsetPx = getTrackMax();
      startOffsetPx = punchMode === 'out' ? maxOffsetPx : 0;
      currentOffsetPx = startOffsetPx;
      slider.classList.add('is-dragging');
      if (slider.setPointerCapture) {
        try { slider.setPointerCapture(e.pointerId); } catch {}
      }
    });

    slider.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 5) moved = true;
      currentOffsetPx = Math.max(0, Math.min(maxOffsetPx, startOffsetPx + dx));
      thumb.style.transform = `translateX(${currentOffsetPx}px)`;
      // Live preview highlight while dragging across center
      slider.classList.toggle('is-out', currentOffsetPx >= maxOffsetPx / 2);
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      slider.classList.remove('is-dragging');
      thumb.style.transform = '';

      if (moved) {
        const nextMode = currentOffsetPx >= maxOffsetPx / 2 ? 'out' : 'in';
        setPunchMode(nextMode, true);
      } else {
        // Simple tap: if user tapped left/right half explicitly, jump to that side; otherwise toggle
        const rect = slider.getBoundingClientRect();
        if (rect && rect.width > 0 && typeof e.clientX === 'number') {
          const tappedRight = e.clientX >= rect.left + rect.width / 2;
          setPunchMode(tappedRight ? 'out' : 'in', true);
        } else {
          setPunchMode(punchMode === 'in' ? 'out' : 'in', true);
        }
      }
    };

    slider.addEventListener('pointerup', endDrag);
    slider.addEventListener('pointercancel', endDrag);

    // Keyboard accessibility (Space / Enter / ArrowLeft / ArrowRight)
    slider.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPunchMode('in', true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPunchMode('out', true);
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setPunchMode(punchMode === 'in' ? 'out' : 'in', true);
      }
    });
  }

  function renderKPIsAndChart(now, active, todayCompletedNetMin) {
    const todayStr = toDateStr(now);
    const currentMonthKey = todayStr.slice(0, 7);
    const aggregates = buildDailyAggregates();
    const { targetMin } = getSettingsMinutes();

    // Live today total (for KPI card "Heute")
    const liveActiveMin = active && active.date === todayStr
      ? calculateEntry(active, state.settings, now).netMinutes
      : 0;
    const todayTotalHours = (todayCompletedNetMin + liveActiveMin) / 60;
    el.kpiTodayValue.textContent = `${formatGermanDecimal(todayTotalHours)} Std.`;
    if (active && active.date === todayStr) {
      el.kpiTodayMeta.textContent = 'Läuft aktuell';
    } else if (aggregates.has(todayStr)) {
      el.kpiTodayMeta.textContent = `Saldo ${formatGermanDecimal(aggregates.get(todayStr).saldoHours, true)} Std.`;
    } else {
      el.kpiTodayMeta.textContent = `Soll ${formatGermanDecimal(state.settings.targetHours)} Std.`;
    }

    // Current week (Mo–So)
    const monday = getMondayOfWeek(now);
    let weekNetMin = 0;
    let weekDays = 0;
    const weekData = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const dStr = toDateStr(d);
      const bucket = aggregates.get(dStr);
      const completedMin = bucket ? bucket.netMin : 0;
      const isToday = dStr === todayStr;
      const runningMin = active && active.date === dStr
        ? calculateEntry(active, state.settings, now).netMinutes
        : 0;
      const totalMin = completedMin + runningMin;
      if (bucket) weekDays++;
      weekNetMin += totalMin;
      weekData.push({
        label: WEEKDAYS_MON_FIRST[i],
        hours: totalMin / 60,
        isToday,
        isLive: runningMin > 0,
        isDone: totalMin >= targetMin && totalMin > 0
      });
    }
    el.kpiWeekValue.textContent = `${formatGermanDecimal(weekNetMin / 60)} Std.`;
    el.kpiWeekMeta.textContent = `${weekDays} ${weekDays === 1 ? 'Tag' : 'Tage'} abgeschlossen`;

    // Current month
    let monthNetMin = 0;
    let monthDays = 0;
    for (const bucket of aggregates.values()) {
      if (bucket.date.startsWith(currentMonthKey)) {
        monthNetMin += bucket.netMin;
        monthDays++;
      }
    }
    const monthIncludeLive = active && active.date.startsWith(currentMonthKey) ? liveActiveMin : 0;
    el.kpiMonthValue.textContent = `${formatGermanDecimal((monthNetMin + monthIncludeLive) / 60)} Std.`;
    el.kpiMonthMeta.textContent = `${monthDays} ${monthDays === 1 ? 'Tag' : 'Tage'} abgeschlossen`;

    // Total Flextime Saldo (completed days only so starting at 08:00 doesn't show -7,00)
    let totalSaldoMin = 0;
    let totalDays = 0;
    for (const bucket of aggregates.values()) {
      totalSaldoMin += bucket.saldoMin;
      totalDays++;
    }
    const totalSaldoHours = totalSaldoMin / 60;
    el.kpiSaldoValue.textContent = `${formatGermanDecimal(totalSaldoHours, true)} Std.`;
    setSignedClass(el.kpiSaldoValue, totalSaldoHours);
    el.kpiSaldoMeta.textContent = totalDays === 0
      ? 'Noch keine Tage fertig'
      : `${totalDays} ${totalDays === 1 ? 'Tag' : 'Tage'} saldiert`;

    // Weekly mini bar chart (only rewrite DOM when values change to avoid resetting bar pulse)
    const targetHours = state.settings.targetHours;
    const maxScaleHours = Math.max(targetHours * 1.25, ...weekData.map((w) => w.hours), 8);
    const targetLineBottomPx = Math.round((targetHours / maxScaleHours) * 88);
    const chartSig = `${targetHours}|${weekData.map((w) => `${w.label}:${formatGermanDecimal(w.hours)}:${w.isDone}:${w.isLive}:${w.isToday}`).join(',')}`;

    el.chartTargetLabel.textContent = formatGermanDecimal(targetHours);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    el.weekChartSubtitle.textContent = `${pad2(monday.getDate())}.${pad2(monday.getMonth() + 1)}. – ${pad2(sunday.getDate())}.${pad2(sunday.getMonth() + 1)}.`;

    if (chartSig !== lastChartSignature) {
      lastChartSignature = chartSig;
      const barsHtml = weekData.map((d) => {
        const pct = Math.min(100, (d.hours / maxScaleHours) * 100);
        const cls = [
          'chart-bar',
          d.isDone ? 'is-done' : '',
          d.isLive && !d.isDone ? 'is-live' : ''
        ].filter(Boolean).join(' ');
        return `
          <div class="chart-col ${d.isToday ? 'is-today' : ''}">
            <span class="chart-val tabular">${d.hours > 0 ? formatGermanDecimal(d.hours) : '–'}</span>
            <div class="chart-track">
              <div class="${cls}" style="height: ${pct.toFixed(1)}%"></div>
            </div>
            <span class="chart-day">${d.label}</span>
          </div>
        `;
      }).join('');

      el.weekChart.innerHTML = `
        <div class="week-chart__target-line" style="bottom: ${18 + targetLineBottomPx}px" aria-hidden="true"></div>
        ${barsHtml}
      `;
    }
  }

  function getFilteredEntries() {
    const now = new Date();
    const thisMonthKey = toDateStr(now).slice(0, 7);
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthKey = `${prevMonthDate.getFullYear()}-${pad2(prevMonthDate.getMonth() + 1)}`;

    return sortEntriesDesc(state.entries).filter((entry) => {
      if (historyFilter === 'month') return entry.date.startsWith(thisMonthKey);
      if (historyFilter === 'prevMonth') return entry.date.startsWith(prevMonthKey);
      return true;
    });
  }

  function renderHistory() {
    const filtered = getFilteredEntries();
    const aggregates = buildDailyAggregates();

    // Determine which completed entry per date displays the daily saldo badge (newest for that date)
    const firstCompletedIdByDate = new Map();
    for (const entry of filtered) {
      if (entry.end && !firstCompletedIdByDate.has(entry.date)) {
        firstCompletedIdByDate.set(entry.date, entry.id);
      }
    }

    // Period totals (completed days inside filter)
    const seenDates = new Set();
    let periodNetMin = 0;
    let periodSaldoMin = 0;
    for (const entry of filtered) {
      if (!entry.end) continue;
      const calc = calculateEntry(entry);
      periodNetMin += calc.netMinutes;
      if (!seenDates.has(entry.date)) {
        seenDates.add(entry.date);
        const bucket = aggregates.get(entry.date);
        if (bucket) periodSaldoMin += bucket.saldoMin;
      }
    }

    el.historyDays.textContent = String(seenDates.size);
    el.historyNetTotal.textContent = `${formatGermanDecimal(periodNetMin / 60)} Std.`;
    el.historySaldoTotal.textContent = `${formatGermanDecimal(periodSaldoMin / 60, true)} Std.`;
    setSignedClass(el.historySaldoTotal, periodSaldoMin / 60);

    if (filtered.length === 0) {
      el.historyList.innerHTML = `
        <div class="glass-card empty-state">
          <div class="empty-state-icon">${ICONS.clock}</div>
          <h3>Noch keine Einträge</h3>
          <p>${historyFilter === 'all' ? 'Starte auf „Heute“ mit KOMMEN oder trage einen vergangenen Tag manuell nach.' : 'Für diesen Zeitraum liegen keine Einträge vor.'}</p>
        </div>
      `;
      return;
    }

    const pauseHoursLabel = formatGermanDecimal(state.settings.pauseHours);
    void pauseHoursLabel;

    el.historyList.innerHTML = filtered.map((entry) => {
      const calc = calculateEntry(entry);
      const bucket = aggregates.get(entry.date);
      const isMultiDayEntry = bucket && bucket.entries.length > 1;
      const isSaldoOwner = entry.end && firstCompletedIdByDate.get(entry.date) === entry.id;

      let rightSubHtml = '';
      if (!entry.end) {
        rightSubHtml = `<span class="saldo-pill">läuft</span>`;
      } else if (isSaldoOwner && bucket) {
        const sVal = bucket.saldoHours;
        const sClass = round2(sVal) > 0 ? 'is-positive' : round2(sVal) < 0 ? 'is-negative' : '';
        const prefix = isMultiDayEntry ? 'Tag ' : '';
        rightSubHtml = `<span class="saldo-pill tabular ${sClass}">${prefix}${formatGermanDecimal(sVal, true)}</span>`;
      } else {
        rightSubHtml = `<span class="saldo-pill">Teilbuchung</span>`;
      }

      const pauseChecked = entry.pauseOverride === true
        ? true
        : entry.pauseOverride === false
          ? false
          : calc.pauseMinutes > 0;
      const pauseTag = entry.pauseOverride === null ? 'auto' : 'manuell';

      return `
        <article class="glass-card entry-card ${calc.isRunning ? 'is-running' : ''}" data-entry-id="${escapeHtml(entry.id)}">
          <div class="entry-top">
            <div class="entry-date-group">
              <div class="entry-date-row">
                <span class="entry-date tabular">${formatDateGerman(entry.date, true)}</span>
                ${calc.isRunning ? '<span class="entry-badge">Aktiv</span>' : ''}
              </div>
              <div class="entry-times tabular">
                <span>${escapeHtml(entry.start)} – ${entry.end ? escapeHtml(entry.end) : 'läuft'}</span>
                <span>·</span>
                <span>Brutto ${formatGermanDecimal(calc.grossHours)}</span>
              </div>
              ${entry.note ? `<div class="entry-note">${escapeHtml(entry.note)}</div>` : ''}
            </div>
            <div class="entry-metrics">
              <strong class="entry-net tabular">${formatGermanDecimal(calc.netHours)} Std.</strong>
              ${rightSubHtml}
            </div>
          </div>
          <div class="entry-bottom">
            <label class="pause-check">
              <input type="checkbox" data-action="toggle-pause" data-id="${escapeHtml(entry.id)}" ${pauseChecked ? 'checked' : ''}>
              <span class="pause-check__box">${ICONS.check}</span>
              <span class="tabular">Pause ${pauseChecked ? formatGermanDecimal(calc.pauseHours || state.settings.pauseHours) : '0,00'} Std.</span>
              <span class="pause-check__tag">${pauseTag}</span>
            </label>
            <div class="entry-actions">
              <button type="button" class="mini-icon-btn" data-action="edit" data-id="${escapeHtml(entry.id)}" title="Bearbeiten" aria-label="Eintrag bearbeiten">
                ${ICONS.edit}
              </button>
              <button type="button" class="mini-icon-btn mini-icon-btn--danger" data-action="delete" data-id="${escapeHtml(entry.id)}" title="Löschen" aria-label="Eintrag löschen">
                ${ICONS.trash}
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderSettingsPanel() {
    el.settingTarget.value = String(state.settings.targetHours);
    el.settingPause.value = String(state.settings.pauseHours);
    el.settingThreshold.value = String(state.settings.autoPauseThresholdHours);
    el.settingReminder.checked = state.settings.backupReminderEnabled;
    el.pauseModeLabel.textContent = `Pause (Standard: ${formatGermanDecimal(state.settings.pauseHours)} Std.)`;

    // Hide install card cleanly if already running as standalone PWA
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isStandalone) {
      el.installSubtitle.textContent = 'Bereits als App installiert';
      el.installAppBtn.classList.add('hidden');
      el.installHintText.textContent = 'Du nutzt Stechzeit bereits im App-Modus (offline-fähig).';
    }
  }

  /* -------------------- NAVIGATION -------------------- */
  function switchTab(tab) {
    if (!el.views[tab]) return;
    currentTab = tab;
    for (const [key, view] of Object.entries(el.views)) {
      view.classList.toggle('view--active', key === tab);
    }
    el.navItems.forEach((btn) => {
      const isActive = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', isActive);
      if (isActive) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    if (tab === 'history') renderHistory();
    if (tab === 'backup') {
      renderBackupStatus();
      renderSettingsPanel();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* -------------------- PUNCH ACTION -------------------- */
  function startNewEntry(now = new Date()) {
    const entry = {
      id: generateId(),
      date: toDateStr(now),
      start: toTimeStr(now),
      end: null,
      startTs: now.getTime(),
      pauseOverride: null,
      note: ''
    };
    state.entries.push(entry);
    punchMode = 'out';
    saveState();
    renderAll();
    showToast(`Eingestempelt um ${entry.start} Uhr`, 'success');
  }

  function finishActiveEntry(active, now = new Date(), silent = false) {
    const todayStr = toDateStr(now);
    let endTime = toTimeStr(now);
    let crossDayHint = false;

    if (active.date !== todayStr) {
      endTime = '23:59';
      crossDayHint = true;
    } else if (timeToMinutes(endTime) < timeToMinutes(active.start)) {
      endTime = active.start;
    }

    active.end = endTime;
    active.startTs = null;
    punchMode = 'in';
    saveState();
    const calc = calculateEntry(active);
    if (!silent) {
      renderAll();
      if (crossDayHint) {
        showToast('Schicht beendet (23:59) – bitte Zeit in Historie prüfen.', 'default');
      } else {
        showToast(`Ausgestempelt · ${formatGermanDecimal(calc.netHours)} Std. Netto`, 'success');
      }
    }
    return calc;
  }

  function handleSmartPunch() {
    const active = getActiveEntry();
    const now = new Date();
    animatePunchButton();
    triggerHaptic(22);

    if (punchMode === 'in') {
      if (active) {
        openConfirmModal(
          'Schicht läuft bereits',
          `Es läuft noch eine Schicht seit ${active.start} Uhr (${formatDateGerman(active.date)}). Möchtest du diese jetzt beenden und eine neue starten?`,
          'Beenden & neu starten',
          () => {
            const stamp = new Date();
            finishActiveEntry(active, stamp, true);
            startNewEntry(stamp);
          }
        );
        return;
      }
      startNewEntry(now);
    } else {
      // Manual GEHEN mode
      if (!active) {
        openEntryModal(null, {
          date: toDateStr(now),
          start: '',
          end: toTimeStr(now),
          title: 'Gehen erfassen',
          focusField: 'start'
        });
        showToast('Bitte noch deine Kommen-Zeit ergänzen.');
        return;
      }
      finishActiveEntry(active, now);
    }
  }

  /* -------------------- ENTRY MODAL -------------------- */
  function openEntryModal(entry = null, preset = null) {
    editingEntryId = entry ? entry.id : null;
    el.entryFormError.classList.add('hidden');
    el.entryFormError.textContent = '';

    if (entry) {
      el.entryModalTitle.textContent = 'Eintrag bearbeiten';
      el.entryDate.value = entry.date;
      el.entryStart.value = entry.start;
      el.entryEnd.value = entry.end || '';
      el.entryNote.value = entry.note || '';
      setModalPauseMode(getPauseModeFromOverride(entry.pauseOverride));
      el.entryDeleteWrap.classList.remove('hidden');
    } else {
      el.entryModalTitle.textContent = preset?.title || 'Eintrag nachtragen';
      el.entryDate.value = preset?.date ?? toDateStr(new Date());
      el.entryStart.value = preset?.start ?? '08:00';
      el.entryEnd.value = preset?.end ?? '16:00';
      el.entryNote.value = '';
      setModalPauseMode('auto');
      el.entryDeleteWrap.classList.add('hidden');
    }

    updateEntryPreview();
    el.entryModal.classList.remove('hidden');
    const targetInput = preset?.focusField === 'start' ? el.entryStart : el.entryDate;
    setTimeout(() => targetInput.focus(), 60);
  }

  function closeEntryModal() {
    el.entryModal.classList.add('hidden');
    editingEntryId = null;
  }

  function setModalPauseMode(mode) {
    modalPauseMode = mode;
    el.pauseModeBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.pauseMode === mode);
    });
    updateEntryPreview();
  }

  function updateEntryPreview() {
    const start = el.entryStart.value;
    const end = el.entryEnd.value;
    if (!isValidTimeStr(start) || !isValidTimeStr(end)) {
      el.prevGross.textContent = '–';
      el.prevPause.textContent = '–';
      el.prevNet.textContent = '–';
      el.prevSaldo.textContent = '–';
      el.prevSaldo.classList.remove('is-positive', 'is-negative');
      return;
    }

    const grossMin = timeToMinutes(end) - timeToMinutes(start);
    if (grossMin < 0) {
      el.prevGross.textContent = '–';
      el.prevPause.textContent = '–';
      el.prevNet.textContent = '–';
      el.prevSaldo.textContent = '–';
      return;
    }

    const pauseMin = computePauseMinutes(grossMin, getOverrideFromPauseMode(modalPauseMode));
    const netMin = Math.max(0, grossMin - pauseMin);
    const { targetMin } = getSettingsMinutes();
    const saldoHours = (netMin - targetMin) / 60;

    el.prevGross.textContent = `${formatGermanDecimal(grossMin / 60)} Std.`;
    el.prevPause.textContent = `${formatGermanDecimal(pauseMin / 60)} Std.`;
    el.prevNet.textContent = `${formatGermanDecimal(netMin / 60)} Std.`;
    el.prevSaldo.textContent = `${formatGermanDecimal(saldoHours, true)} Std.`;
    setSignedClass(el.prevSaldo, saldoHours);
  }

  function handleEntryFormSubmit(e) {
    e.preventDefault();
    const date = el.entryDate.value;
    const start = el.entryStart.value;
    const end = el.entryEnd.value || null;
    const note = el.entryNote.value.trim().slice(0, 80);
    const pauseOverride = getOverrideFromPauseMode(modalPauseMode);

    if (!isValidDateStr(date)) {
      return showFormError('Bitte ein gültiges Datum wählen.');
    }
    if (!isValidTimeStr(start)) {
      return showFormError('Bitte eine gültige Kommen-Zeit (HH:MM) eingeben.');
    }

    const existing = editingEntryId ? state.entries.find((item) => item.id === editingEntryId) : null;

    // Allow blank end time only if editing a currently running entry
    if (!end && (!existing || existing.end)) {
      return showFormError('Bitte eine Gehen-Zeit (HH:MM) eingeben.');
    }
    if (end) {
      if (!isValidTimeStr(end)) {
        return showFormError('Bitte eine gültige Gehen-Zeit (HH:MM) eingeben.');
      }
      if (timeToMinutes(end) < timeToMinutes(start)) {
        return showFormError('Die Gehen-Zeit darf nicht vor der Kommen-Zeit liegen.');
      }
    }

    if (existing) {
      const startChanged = existing.start !== start || existing.date !== date;
      existing.date = date;
      existing.start = start;
      existing.end = end;
      existing.pauseOverride = pauseOverride;
      existing.note = note;
      if (end) {
        existing.startTs = null;
      } else if (startChanged) {
        existing.startTs = null; // recompute live clock from edited date+time
      }
      showToast('Eintrag aktualisiert', 'success');
    } else {
      state.entries.push({
        id: generateId(),
        date,
        start,
        end,
        startTs: null,
        pauseOverride,
        note
      });
      showToast('Eintrag gespeichert', 'success');
    }

    saveState();
    closeEntryModal();
    renderAll();
  }

  function showFormError(msg) {
    el.entryFormError.textContent = msg;
    el.entryFormError.classList.remove('hidden');
  }

  /* -------------------- CONFIRM MODAL -------------------- */
  function openConfirmModal(title, text, okLabel, onConfirm) {
    el.confirmModalTitle.textContent = title;
    el.confirmModalText.textContent = text;
    el.confirmOkBtn.textContent = okLabel;
    confirmCallback = onConfirm;
    el.confirmModal.classList.remove('hidden');
  }

  function closeConfirmModal() {
    el.confirmModal.classList.add('hidden');
    confirmCallback = null;
  }

  function requestDeleteEntry(id) {
    const entry = state.entries.find((e) => e.id === id);
    if (!entry) return;
    openConfirmModal(
      'Eintrag löschen?',
      `Möchtest du den Eintrag vom ${formatDateGerman(entry.date, true)} (${entry.start}${entry.end ? ' – ' + entry.end : ''}) wirklich löschen?`,
      'Löschen',
      () => {
        state.entries = state.entries.filter((e) => e.id !== id);
        punchMode = getActiveEntry() ? 'out' : 'in';
        saveState();
        closeEntryModal();
        renderAll();
        showToast('Eintrag gelöscht');
      }
    );
  }

  /* -------------------- CSV & JSON EXPORT / IMPORT -------------------- */
  function buildCsvContent(entries = state.entries, settings = state.settings) {
    const sorted = sortEntriesAsc(entries);
    const { targetMin } = getSettingsMinutes(settings);

    // Group completed entries by date so multi-entry days assign Saldo cleanly on the final entry
    const byDate = new Map();
    for (const entry of sorted) {
      if (!entry.end) continue;
      if (!byDate.has(entry.date)) byDate.set(entry.date, []);
      byDate.get(entry.date).push(entry);
    }

    const lastCompletedIdByDate = new Map();
    const daySaldoHoursByDate = new Map();
    for (const [date, list] of byDate.entries()) {
      const last = list[list.length - 1];
      lastCompletedIdByDate.set(date, last.id);
      const sumNetMin = list.reduce((acc, e) => acc + calculateEntry(e, settings).netMinutes, 0);
      daySaldoHoursByDate.set(date, (sumNetMin - targetMin) / 60);
    }

    const lines = [CSV_HEADER];
    for (const entry of sorted) {
      const dateCol = formatDateGerman(entry.date);
      if (!entry.end) {
        lines.push(`${dateCol};${entry.start};;;;`);
        continue;
      }
      const calc = calculateEntry(entry, settings);
      const pauseCol = formatGermanCsvDecimal(calc.pauseHours);
      const netCol = formatGermanCsvDecimal(calc.netHours);
      const saldoCol = lastCompletedIdByDate.get(entry.date) === entry.id
        ? formatGermanCsvDecimal(daySaldoHoursByDate.get(entry.date))
        : '';
      lines.push(`${dateCol};${entry.start};${entry.end};${pauseCol};${netCol};${saldoCol}`);
    }

    // UTF-8 BOM + CRLF for seamless Excel opening
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCsv() {
    if (state.entries.length === 0) {
      showToast('Keine Einträge zum Exportieren vorhanden.', 'error');
      return;
    }
    const csv = buildCsvContent();
    const filename = `arbeitszeiten_${toDateStr(new Date())}.csv`;
    downloadBlob(csv, filename, 'text/csv;charset=utf-8;');
    state.meta.lastBackupAt = new Date().toISOString();
    backupBannerDismissed = false;
    saveState();
    renderBackupStatus();
    showToast(`CSV exportiert (${filename})`, 'success');
  }

  function exportJsonBackup() {
    const payload = {
      app: 'Stechzeit PWA',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      entries: state.entries
    };
    const filename = `stechzeit_backup_${toDateStr(new Date())}.json`;
    downloadBlob(JSON.stringify(payload, null, 2), filename, 'application/json;charset=utf-8;');
    state.meta.lastBackupAt = new Date().toISOString();
    backupBannerDismissed = false;
    saveState();
    renderBackupStatus();
    showToast(`Backup gespeichert (${filename})`, 'success');
  }

  function parseGermanNumber(str) {
    if (typeof str !== 'string') return NaN;
    const cleaned = str.trim().replace(/\s+/g, '').replace(',', '.');
    return cleaned === '' ? NaN : Number(cleaned);
  }

  function parseFlexibleDate(str) {
    const s = (str || '').trim();
    const deMatch = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (deMatch) {
      const dd = pad2(Number(deMatch[1]));
      const mm = pad2(Number(deMatch[2]));
      const yyyy = deMatch[3];
      return `${yyyy}-${mm}-${dd}`;
    }
    if (isValidDateStr(s)) return s;
    return null;
  }

  function parseFlexibleTime(str) {
    const s = (str || '').trim();
    const m = s.match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
    return `${pad2(hh)}:${pad2(mm)}`;
  }

  function parseCsvImport(text) {
    const cleanText = text.replace(/^\uFEFF/, '');
    const lines = cleanText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) throw new Error('Die CSV-Datei ist leer.');

    const delimiter = lines[0].includes(';') ? ';' : ',';
    const firstLower = lines[0].toLowerCase();
    const hasHeader = firstLower.includes('datum') || firstLower.includes('kommen');
    const dataLines = hasHeader ? lines.slice(1) : lines;

    const entries = [];
    for (const line of dataLines) {
      const cols = line.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
      const date = parseFlexibleDate(cols[0]);
      const start = parseFlexibleTime(cols[1]);
      if (!date || !start) continue;
      const end = cols[2] ? parseFlexibleTime(cols[2]) : null;
      const pauseVal = cols[3] !== undefined ? parseGermanNumber(cols[3]) : NaN;

      let pauseOverride = null;
      if (end && Number.isFinite(pauseVal)) {
        const grossMin = Math.max(0, timeToMinutes(end) - timeToMinutes(start));
        const thresholdMin = Math.round(state.settings.autoPauseThresholdHours * 60);
        if (pauseVal > 0 && grossMin <= thresholdMin) pauseOverride = true;
        else if (pauseVal === 0 && grossMin > thresholdMin) pauseOverride = false;
      }

      entries.push({
        id: generateId(),
        date,
        start,
        end,
        startTs: null,
        pauseOverride,
        note: ''
      });
    }

    if (entries.length === 0) {
      throw new Error('Keine gültigen Einträge in der CSV-Datei gefunden.');
    }
    return { entries, settings: null, source: 'CSV' };
  }

  function parseJsonImport(text) {
    const parsed = JSON.parse(text.replace(/^\uFEFF/, ''));
    const rawEntries = Array.isArray(parsed) ? parsed : parsed.entries;
    if (!Array.isArray(rawEntries)) {
      throw new Error('Ungültiges JSON-Backup-Format.');
    }
    const entries = rawEntries.map(sanitizeEntry).filter(Boolean);
    if (entries.length === 0) {
      throw new Error('Keine gültigen Einträge in der JSON-Datei gefunden.');
    }
    const settings = parsed && !Array.isArray(parsed) && parsed.settings
      ? sanitizeSettings(parsed.settings)
      : null;
    return { entries, settings, source: 'JSON' };
  }

  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const isJson = file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('{') || text.trim().startsWith('[');
        const result = isJson ? parseJsonImport(text) : parseCsvImport(text);
        pendingImportData = result;

        el.importModalSummary.textContent =
          `${result.source}-Datei erkannt mit ${result.entries.length} ${result.entries.length === 1 ? 'Eintrag' : 'Einträgen'}${result.settings ? ' inkl. Einstellungen' : ''}. Wie möchtest du importieren?`;
        el.importModal.classList.remove('hidden');
      } catch (err) {
        showToast(err.message || 'Import fehlgeschlagen.', 'error');
      } finally {
        el.importFileInput.value = '';
      }
    };
    reader.onerror = () => {
      showToast('Datei konnte nicht gelesen werden.', 'error');
      el.importFileInput.value = '';
    };
    reader.readAsText(file, 'utf-8');
  }

  function applyImport(mode) {
    if (!pendingImportData) return;
    const { entries, settings } = pendingImportData;

    if (mode === 'replace') {
      state.entries = entries;
      if (settings) state.settings = settings;
      showToast(`${entries.length} Einträge wiederhergestellt`, 'success');
    } else {
      // Merge: skip exact date+start+end duplicates
      const existingKeys = new Set(state.entries.map((e) => `${e.date}|${e.start}|${e.end || ''}`));
      let added = 0;
      for (const item of entries) {
        const key = `${item.date}|${item.start}|${item.end || ''}`;
        if (!existingKeys.has(key)) {
          state.entries.push(item);
          existingKeys.add(key);
          added++;
        }
      }
      if (settings && state.entries.length === added) {
        state.settings = settings;
      }
      showToast(`${added} neue ${added === 1 ? 'Buchung' : 'Buchungen'} importiert`, 'success');
    }

    pendingImportData = null;
    punchMode = getActiveEntry() ? 'out' : 'in';
    el.importModal.classList.add('hidden');
    saveState();
    renderAll();
  }

  /* -------------------- EVENT BINDINGS -------------------- */
  function bindEvents() {
    bindModeSlider();
    el.smartPunchBtn.addEventListener('click', handleSmartPunch);
    el.headerExportBtn.addEventListener('click', exportCsv);
    el.historyExportBtn.addEventListener('click', exportCsv);
    el.exportCsvBtn.addEventListener('click', exportCsv);
    el.exportJsonBtn.addEventListener('click', exportJsonBackup);

    // Backup banner
    el.backupBannerSaveBtn.addEventListener('click', () => {
      switchTab('backup');
    });
    el.backupBannerDismissBtn.addEventListener('click', () => {
      backupBannerDismissed = true;
      el.backupBanner.classList.add('hidden');
    });

    // Bottom Nav
    el.navItems.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Active Pause Toggle on Hero Card
    el.activePauseToggle.addEventListener('change', (e) => {
      const active = getActiveEntry();
      if (!active) return;
      active.pauseOverride = e.target.checked;
      saveState();
      renderAll();
      showToast(e.target.checked
        ? `Pause (${formatGermanDecimal(state.settings.pauseHours)} Std.) eingeplant`
        : 'Pause für heute deaktiviert');
    });

    // History Filters
    el.filterPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        historyFilter = pill.dataset.filter;
        el.filterPills.forEach((p) => {
          const active = p === pill;
          p.classList.toggle('is-active', active);
          p.setAttribute('aria-selected', String(active));
        });
        renderHistory();
      });
    });

    el.addEntryBtn.addEventListener('click', () => openEntryModal(null));

    // History delegated actions
    el.historyList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const { action, id } = btn.dataset;
      if (action === 'edit') {
        const entry = state.entries.find((item) => item.id === id);
        if (entry) openEntryModal(entry);
      } else if (action === 'delete') {
        requestDeleteEntry(id);
      }
    });

    el.historyList.addEventListener('change', (e) => {
      const input = e.target.closest('input[data-action="toggle-pause"]');
      if (!input) return;
      const entry = state.entries.find((item) => item.id === input.dataset.id);
      if (!entry) return;
      entry.pauseOverride = input.checked;
      saveState();
      renderAll();
      showToast(input.checked ? 'Pause abgezogen' : 'Pause entfernt');
    });

    // Entry Modal
    el.entryModalCloseBtn.addEventListener('click', closeEntryModal);
    el.entryCancelBtn.addEventListener('click', closeEntryModal);
    el.entryModal.addEventListener('click', (e) => {
      if (e.target === el.entryModal) closeEntryModal();
    });
    el.entryForm.addEventListener('submit', handleEntryFormSubmit);
    el.entryStart.addEventListener('input', updateEntryPreview);
    el.entryEnd.addEventListener('input', updateEntryPreview);
    el.pauseModeBtns.forEach((btn) => {
      btn.addEventListener('click', () => setModalPauseMode(btn.dataset.pauseMode));
    });
    el.entryDeleteBtn.addEventListener('click', () => {
      if (editingEntryId) requestDeleteEntry(editingEntryId);
    });

    // Import
    el.importBtn.addEventListener('click', () => el.importFileInput.click());
    el.importFileInput.addEventListener('change', (e) => {
      handleImportFile(e.target.files?.[0]);
    });
    el.importModalCloseBtn.addEventListener('click', () => {
      pendingImportData = null;
      el.importModal.classList.add('hidden');
    });
    el.importCancelBtn.addEventListener('click', () => {
      pendingImportData = null;
      el.importModal.classList.add('hidden');
    });
    el.importModal.addEventListener('click', (e) => {
      if (e.target === el.importModal) {
        pendingImportData = null;
        el.importModal.classList.add('hidden');
      }
    });
    el.importMergeBtn.addEventListener('click', () => applyImport('merge'));
    el.importReplaceBtn.addEventListener('click', () => applyImport('replace'));

    // Confirm Modal
    el.confirmCancelBtn.addEventListener('click', closeConfirmModal);
    el.confirmModal.addEventListener('click', (e) => {
      if (e.target === el.confirmModal) closeConfirmModal();
    });
    el.confirmOkBtn.addEventListener('click', () => {
      const cb = confirmCallback;
      closeConfirmModal();
      if (cb) cb();
    });

    // Settings
    const saveSettingsFromInputs = () => {
      state.settings = sanitizeSettings({
        targetHours: el.settingTarget.value.replace(',', '.'),
        pauseHours: el.settingPause.value.replace(',', '.'),
        autoPauseThresholdHours: el.settingThreshold.value.replace(',', '.'),
        backupReminderEnabled: el.settingReminder.checked
      });
      saveState();
      renderAll();
    };
    el.settingTarget.addEventListener('change', saveSettingsFromInputs);
    el.settingPause.addEventListener('change', saveSettingsFromInputs);
    el.settingThreshold.addEventListener('change', saveSettingsFromInputs);
    el.settingReminder.addEventListener('change', saveSettingsFromInputs);
    el.resetSettingsBtn.addEventListener('click', () => {
      state.settings = { ...DEFAULT_SETTINGS };
      saveState();
      renderAll();
      showToast('Standardwerte wiederhergestellt (7,00 / 1,00 / 6,00)');
    });

    // Clear all data
    el.clearAllBtn.addEventListener('click', () => {
      if (state.entries.length === 0) {
        showToast('Es sind keine Daten zum Löschen vorhanden.');
        return;
      }
      openConfirmModal(
        'Alle Daten löschen?',
        'Alle gespeicherten Stechzeiten werden dauerhaft aus diesem Browser entfernt. Erstelle vorher ggf. ein Backup.',
        'Alles löschen',
        () => {
          state = createEmptyState();
          punchMode = 'in';
          backupBannerDismissed = false;
          saveState();
          renderAll();
          showToast('Alle lokalen Daten gelöscht');
        }
      );
    });

    // ESC closes open modals
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!el.confirmModal.classList.contains('hidden')) closeConfirmModal();
      else if (!el.importModal.classList.contains('hidden')) {
        pendingImportData = null;
        el.importModal.classList.add('hidden');
      } else if (!el.entryModal.classList.contains('hidden')) closeEntryModal();
    });

    // Visibility resume sync (mobile lockscreen / app switching)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) renderToday(new Date());
    });

    // PWA Install Prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      el.installAppBtn.classList.remove('hidden');
      el.installSubtitle.textContent = 'Direkt installierbar auf diesem Gerät';
    });

    el.installAppBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      el.installAppBtn.classList.add('hidden');
      if (outcome === 'accepted') {
        showToast('Stechzeit wird installiert …', 'success');
      }
    });

    window.addEventListener('appinstalled', () => {
      el.installAppBtn.classList.add('hidden');
      el.installSubtitle.textContent = 'Bereits als App installiert';
      showToast('App erfolgreich installiert', 'success');
    });
  }

  /* -------------------- LIVE TICKER & SERVICE WORKER -------------------- */
  function startTicker() {
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(() => {
      if (currentTab === 'today') {
        renderToday(new Date());
      }
    }, 1000);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const isSecure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!isSecure) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js').catch(() => {
        // Silent fallback if SW registration is unavailable
      });
    });
  }

  /* -------------------- INIT -------------------- */
  function init() {
    bindEvents();
    renderAll();
    startTicker();
    registerServiceWorker();
  }

  init();
})();
