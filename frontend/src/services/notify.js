/* Browser notifications */
import { settings } from '../data/settings.repo.js';

const ICON =
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%23e0604e' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'><circle cx='8' cy='9' r='5.5'/><path d='M6.5 2h3M8 2v1.5M8 6.5V9l2 1'/></svg>";
export const hasNotify = () => 'Notification' in window;
// Only shown when the user is in another tab/app (force = always show, used by the test button)
export function notify(title, body, force) {
  if (!settings.notify || !hasNotify() || Notification.permission !== 'granted') return;
  if (!force && document.visibilityState === 'visible' && document.hasFocus()) return;
  try {
    const n = new Notification(title, { body, tag: 'pomodoro', icon: ICON });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    /* some mobile browsers don't allow constructing a Notification directly */
  }
}
