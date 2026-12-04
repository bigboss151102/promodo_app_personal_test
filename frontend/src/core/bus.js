/* Event bus so components can notify each other without importing each other.
   Events in use:
   - 'events:changed'            event list (or how it is displayed) changed → Countdown & Calendar re-render
   - 'tasks:changed'             task list changed
   - 'lang:changed'              language changed → every component re-renders its text
   - 'settings:changed' (key, …) a setting just changed
   - 'settings:input'   (key)    a slider in Settings is being dragged
   - 'settings:filled'           the Settings dialog just refilled its values
   - 'tab:changed'      (name)   switched main tab */
const handlers = {};
export const on = (event, fn) => {
  (handlers[event] ||= []).push(fn);
};
export const emit = (event, ...args) => {
  (handlers[event] || []).forEach(fn => fn(...args));
};
