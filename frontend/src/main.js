/* Khởi động app: tải dữ liệu → gắn HTML của các component → gắn sự kiện → vẽ lần đầu */
import './styles/index.css';
import { on, emit } from './core/bus.js';
import { store } from './core/storage.js';
import { loadSettings, settings } from './data/settings.repo.js';
import { loadEvents } from './data/events.repo.js';
import { loadTasks } from './data/tasks.repo.js';
import { applyLang } from './i18n/i18n.js';
import { initForms } from './ui/form.js';
import { checkReminders } from './services/reminders.js';
import { mountHeader, initHeader, renderToday, tickClock } from './components/header/header.js';
import { mountTabs, initTabs, showTab } from './components/tabs/tabs.js';
import { mountPomodoro, initTimer, setMode } from './components/pomodoro/timer.js';
import { initPomoState } from './components/pomodoro/state.js';
import { mountTasks, initTasks } from './components/pomodoro/tasks.js';
import { mountMusic, initMusic } from './components/pomodoro/music.js';
import { initTheater } from './components/pomodoro/theater.js';
import { mountCountdown, initCountdown, renderHero, renderList } from './components/countdown/countdown.js';
import { mountAddEvent, initAddEvent } from './components/countdown/add-event-modal.js';
import { mountCalendar, initCalendar, renderCal } from './components/calendar/calendar.js';
import { updateNowLine } from './components/calendar/time-grid.js';
import { mountSettings, initSettings, showSetTab } from './components/settings/settings-modal.js';
import { applyTheme, initTheme } from './components/settings/theme.js';
import { applyBg, initWallpaper } from './components/settings/wallpaper.js';
import { initBackup } from './components/settings/backup.js';
import { initShortcuts } from './components/shortcuts/shortcuts.js';

async function start() {
  // 1. Dữ liệu (cài đặt trước, vì tên sự kiện mặc định cần biết ngôn ngữ)
  await loadSettings();
  await Promise.all([loadEvents(), loadTasks()]);

  // 2. HTML: mỗi component gắn template của mình vào <div data-slot="…"> trong index.html
  mountHeader();
  mountTabs();
  mountPomodoro(); // có slot cho Công việc và Video bên trong
  mountTasks();
  mountMusic();
  mountCountdown();
  mountCalendar();
  mountAddEvent();
  mountSettings();

  // 3. Gắn sự kiện
  initForms();
  initPomoState();
  initHeader();
  initTabs();
  initTheater();
  initMusic();
  initTasks();
  initTimer();
  initCountdown();
  initAddEvent();
  initCalendar();
  initSettings();
  initTheme();
  initWallpaper();
  initBackup();
  initShortcuts();
  // Cài đặt ảnh hưởng tới cách hiện sự kiện / nhắc lịch
  on('settings:changed', key => {
    if (key === 'weekStart' || key === 'showLunar' || key === 'showHolidays') emit('events:changed');
    if (key === 'eventRemind') checkReminders();
  });

  // 4. Vẽ lần đầu
  applyTheme();
  applyBg();
  setMode(0);
  applyLang();
  showTab(settings.defaultTab === 'last' ? store.get('tab', 'pomo') : settings.defaultTab);
  showSetTab('timer');
  checkReminders();

  setInterval(() => {
    renderHero();
    tickClock();
  }, 1000);
  setInterval(checkReminders, 20000);
  let lastDay = new Date().getDate();
  setInterval(() => {
    if (new Date().getDate() !== lastDay) {
      lastDay = new Date().getDate();
      renderToday();
      renderCal();
    }
    renderList(); // cập nhật "Còn X giờ Y phút" cho sự kiện hôm nay
    updateNowLine();
  }, 60000);
}
start();
