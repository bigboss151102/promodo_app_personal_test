/* Appearance: Light / Dark / Custom (preset themes or picked colors) & Pomodoro mode colors */
import { $, $$ } from '../../core/dom.js';
import { on, emit } from '../../core/bus.js';
import { settings, saveSettings } from '../../data/settings.repo.js';
import { t } from '../../i18n/i18n.js';
import { fillSettings } from './settings-modal.js';

const PRESETS = [
  { key: 'prAppleBlue', bg: '#f5f5f7', accent: '#0071e3' },
  { key: 'prWarmCream', bg: '#fbf7f2', accent: '#e0604e' },
  { key: 'pr0', bg: '#eef7f2', accent: '#2e9d6a' },
  { key: 'pr1', bg: '#eef4fb', accent: '#2f7fd1' },
  { key: 'pr2', bg: '#f4f0fb', accent: '#8b5cf6' },
  { key: 'pr3', bg: '#fdf0f3', accent: '#e0567c' },
  { key: 'pr4', bg: '#0f1726', accent: '#60a5fa' },
  { key: 'pr5', bg: '#1c1512', accent: '#e0a86b' },
];
const hexRgb = h => {
  h = h.replace('#', '');
  if (h.length === 3) h = [...h].map(c => c + c).join('');
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
};
const rgbHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, pct) => {
  const A = hexRgb(a),
    B = hexRgb(b);
  return rgbHex(A.map((v, i) => v + ((B[i] - v) * pct) / 100));
};
const luminance = h => {
  const [r, g, b] = hexRgb(h).map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const THEME_VARS = ['--bg', '--card', '--soft', '--line', '--input', '--text', '--muted', '--accent', '--on-accent', '--accent-soft'];
const POMO_COLOR_VARS = { focus: '--c-focus', short: '--c-short', long: '--c-long' };
const POMO_COLOR_FALLBACKS = { focus: '--accent', short: '--c-short', long: '--c-long' };

const toHex = c => {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  const m = c.match(/\d+/g);
  return m ? rgbHex(m.slice(0, 3).map(Number)) : '#000000';
};

// Custom theme: derive the remaining colors from the background + accent colors
export function applyTheme() {
  const root = document.documentElement,
    st = root.style;
  THEME_VARS.forEach(v => st.removeProperty(v));
  Object.values(POMO_COLOR_VARS).forEach(v => st.removeProperty(v));
  let base = settings.theme === 'dark' ? 'dark' : 'light',
    bgColor = base === 'dark' ? '#171615' : '#faf9f5';
  if (settings.theme === 'custom') {
    const { bg, accent } = settings.custom;
    base = luminance(bg) < 0.18 ? 'dark' : 'light';
    const dark = base === 'dark',
      text = dark ? '#f3f1ec' : '#1f1e1d';
    st.setProperty('--bg', bg);
    st.setProperty('--card', dark ? mix(bg, '#ffffff', 7) : mix(bg, '#ffffff', 78));
    st.setProperty('--soft', mix(bg, text, dark ? 11 : 5));
    st.setProperty('--line', mix(bg, text, dark ? 17 : 10));
    st.setProperty('--input', dark ? mix(bg, '#ffffff', 10) : '#ffffff');
    st.setProperty('--text', text);
    st.setProperty('--muted', mix(text, bg, 42));
    st.setProperty('--accent', accent);
    st.setProperty('--on-accent', luminance(accent) > 0.4 ? '#1d1d1f' : '#ffffff');
    st.setProperty('--accent-soft', `color-mix(in srgb, ${accent} ${dark ? 16 : 12}%, transparent)`);
    bgColor = bg;
  }
  root.dataset.base = base;
  root.dataset.theme = settings.theme;
  Object.entries(POMO_COLOR_VARS).forEach(([k, v]) => {
    if (settings.pomoColors?.[k]) st.setProperty(v, settings.pomoColors[k]);
  });
  $('meta[name=theme-color]').content = bgColor;
  renderThemeSettings();
  emit('theme:changed');
}
function renderThemeSettings() {
  $('#customBox').hidden = settings.theme !== 'custom';
  const c = settings.custom;
  $('#presets').innerHTML = PRESETS.map(
    (p, i) => `
      <button class="preset ${p.bg === c.bg && p.accent === c.accent ? 'on' : ''}" data-preset="${i}">
        <span class="pv" style="background:${p.bg}"><i style="background:${p.accent}"></i></span>${t(p.key)}
      </button>`,
  ).join('');
  $('#cAccent').value = c.accent;
  $('#cBg').value = c.bg;
  const cs = getComputedStyle(document.documentElement),
    pc = settings.pomoColors || {};
  $$('[data-pomo-color]').forEach(el => {
    const k = el.dataset.pomoColor;
    el.value = toHex(pc[k] || cs.getPropertyValue(POMO_COLOR_FALLBACKS[k]).trim());
  });
  $('#pomoColorsReset').hidden = !Object.values(pc).some(Boolean);
}

export function initTheme() {
  $('#presets').onclick = e => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    const { bg, accent } = PRESETS[b.dataset.preset];
    settings.custom = { bg, accent };
    settings.theme = 'custom';
    saveSettings();
    applyTheme();
    fillSettings();
  };
  $('#cAccent').oninput = e => {
    settings.custom.accent = e.target.value;
    settings.theme = 'custom';
    saveSettings();
    applyTheme();
  };
  $('#cBg').oninput = e => {
    settings.custom.bg = e.target.value;
    settings.theme = 'custom';
    saveSettings();
    applyTheme();
  };
  $$('[data-pomo-color]').forEach(el => {
    el.oninput = e => {
      settings.pomoColors[el.dataset.pomoColor] = e.target.value;
      saveSettings();
      applyTheme();
    };
  });
  $('#pomoColorsReset').onclick = () => {
    settings.pomoColors = { focus: '', short: '', long: '' };
    saveSettings();
    applyTheme();
  };
  on('settings:changed', key => {
    if (key === 'theme') applyTheme();
  });
  on('settings:filled', renderThemeSettings);
  on('lang:changed', renderThemeSettings);
}
