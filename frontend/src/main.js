/* App startup: load data → mount component HTML → bind event handlers → first render */
import './styles/index.css';
import { on, emit } from './core/bus.js';
import { store } from './core/storage.js';
import { loadSettings, settings } from './data/settings.repo.js';
import { loadEvents } from './data/events.repo.js';
import { loadTasks } from './data/tasks.repo.js';
import { loadSessions } from './data/sessions.repo.js';
import { initAuth } from './data/auth.repo.js';
import { applyLang } from './i18n/i18n.js';
import { initForms } from './ui/form.js';
import { checkReminders } from './services/reminders.js';
import { initPwa } from './services/pwa.js';
import { mountHeader, initHeader, renderToday, tickClock } from './components/header/header.js';
import { mountTabs, initTabs, showTab } from './components/tabs/tabs.js';
import { mountPomodoro, initTimer, restoreTimerOnStart, renderDailyGoalPill } from './components/pomodoro/timer.js';
import { initPomoState } from './components/pomodoro/state.js';
import { mountTasks, initTasks, renderDeadlineStrip } from './components/pomodoro/tasks.js';
import { mountMusic, initMusic } from './components/pomodoro/music.js';
import { initAmbient } from './components/pomodoro/ambient-ui.js';
import { initTheater } from './components/pomodoro/theater.js';
import { initPip } from './components/pomodoro/pip.js';
import { mountCountdown, initCountdown, renderHero, renderList } from './components/countdown/countdown.js';
import { mountAddEvent, initAddEvent } from './components/countdown/add-event-modal.js';
import { mountCalendar, initCalendar, renderCal } from './components/calendar/calendar.js';
import { mountReport, initReport, renderReport } from './components/report/report.js';
import { mountFooter, initFooter } from './components/footer/footer.js';
import { mountHelp, initHelp } from './components/help/help-modal.js';
import { mountLegal, initLegal } from './components/legal/legal-modal.js';
import { mountAuth, initAuthUi } from './components/auth/auth-modal.js';
import { mountOnboarding, initOnboarding } from './components/onboarding/onboarding.js';
import { updateNowLine } from './components/calendar/time-grid.js';
import { mountSettings, initSettings, showSetTab, fillSettings } from './components/settings/settings-modal.js';
import { applyTheme, initTheme } from './components/settings/theme.js';
import { applyBg, initWallpaper } from './components/settings/wallpaper.js';
import { initBackup } from './components/settings/backup.js';
import { initShortcuts } from './components/shortcuts/shortcuts.js';

async function start() {
  // 0. Restore signed-in session (via HttpOnly refresh cookie) before hydrating repos
  await initAuth();

  // 1. Data (settings first, since default event names depend on the language)
  await loadSettings();
  await Promise.all([loadEvents(), loadTasks(), loadSessions()]);

  // 2. HTML: each component mounts its template into a <div data-slot="…"> in index.html
  mountHeader();
  mountTabs();
  mountPomodoro(); // contains the slots for Tasks and Video
  mountTasks();
  mountMusic();
  mountCountdown();
  mountCalendar();
  mountFooter();
  mountReport();
  mountAddEvent();
  mountSettings();
  mountHelp();
  mountLegal();
  mountAuth();
  mountOnboarding();

  // 3. Bind event handlers
  initForms();
  initPomoState();
  initHeader();
  initTabs();
  initTheater();
  initMusic();
  initAmbient();
  initTasks();
  initTimer();
  initPip();
  initCountdown();
  initAddEvent();
  initCalendar();
  initReport();
  initSettings();
  initTheme();
  initWallpaper();
  initBackup();
  initFooter();
  initHelp();
  initLegal();
  initAuthUi();
  initShortcuts();
  initPwa();

  // Reload all repos cleanly when switching between Guest (localStorage) and Cloud (httpAdapter)
  on('auth:reload-data', async () => {
    await loadSettings();
    await Promise.all([loadEvents(), loadTasks(), loadSessions()]);
    applyTheme();
    applyBg();
    applyLang();
    fillSettings();
    emit('events:changed');
    emit('tasks:changed');
    emit('sessions:changed');
    renderReport();
    renderDailyGoalPill();
  });
  // Settings that affect how events are shown / reminders
  on('settings:changed', key => {
    if (key === 'weekStart' || key === 'showLunar' || key === 'showHolidays') emit('events:changed');
    if (key === 'eventRemind') checkReminders();
  });

  // 4. First render
  applyTheme();
  applyBg();
  restoreTimerOnStart();
  applyLang();
  showTab(settings.defaultTab === 'last' ? store.get('tab', 'pomo') : settings.defaultTab);
  showSetTab('timer');
  checkReminders();
  initOnboarding();

  setInterval(() => {
    if (document.hidden) return;
    renderHero();
    tickClock();
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    tickClock(true);
    renderHero();
    updateNowLine();
  });
  setInterval(checkReminders, 20000);
  let lastDay = new Date().getDate();
  setInterval(() => {
    if (new Date().getDate() !== lastDay) {
      lastDay = new Date().getDate();
      renderToday();
      renderCal();
      renderReport();
      renderDailyGoalPill();
    }
    renderList(); // refresh the "X hours Y minutes left" text for today's events (deferred if tab hidden)
    renderDeadlineStrip();
    updateNowLine();
  }, 60000);
}
start();
