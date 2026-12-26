/* Wallpaper: preset images (Unsplash) or an uploaded image, background dimming and panel transparency */
import { $, esc } from '../../core/dom.js';
import { on, emit } from '../../core/bus.js';
import { store } from '../../core/storage.js';
import { settings, saveSettings } from '../../data/settings.repo.js';
import { t } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';

const BG_PRESETS = [
  // Unsplash images (free)
  // Night & aurora
  { key: 'bgAurora', id: '1483347756197-71ef80e95f73' },
  { key: 'bgArctic', id: '1531366936337-7c912a4589a7' },
  { key: 'bgPeaks', id: '1519681393784-d120267933ba' },
  { key: 'bgNightLake', id: '1502481851512-e9e2529bfbf9' },
  { key: 'bgSail', id: '1534447677768-be436bb09401' },
  { key: 'bgPurple', id: '1419242902214-272b3f66ee7a' },
  { key: 'bgLoneTree', id: '1494500764479-0c8f2919a3d8' },
  { key: 'bgIceland', id: '1511300636408-a63a89df3482' },
  // Space
  { key: 'bgNebula', id: '1462331940025-496dfbfc7564' },
  { key: 'bgOrion', id: '1504333638930-c8787321eee0' },
  { key: 'bgAndromeda', id: '1543722530-d2c3201371e7' },
  { key: 'bgGalaxy', id: '1502134249126-9f3755a50d78' },
  { key: 'bgMilky', id: '1464802686167-b939a6910659' },
  { key: 'bgEarthNight', id: '1451187580459-43490279c0fa' },
  { key: 'bgOrbit', id: '1446776811953-b23d57bd21aa' },
  // Landscape
  { key: 'bgFogForest', id: '1418065460487-3e41a6c84dc5' },
  { key: 'bgCloudPeak', id: '1505765050516-f72dcac9c60e' },
  { key: 'bgLake', id: '1501785888041-af3ef285b470' },
];
const bgUrl = (p, w) => `https://images.unsplash.com/photo-${p.id}?auto=format&fit=crop&w=${w}&q=${w > 800 ? 80 : 60}`;
const ICON_NONE = '<i class="bi bi-slash-circle ic" aria-hidden="true"></i>';
let bgGridDirty = true;

export function applyBg() {
  const p = BG_PRESETS.find(x => x.key === settings.wallpaper);
  const w = Math.min(2560, Math.ceil((screen.width * (devicePixelRatio || 1)) / 640) * 640); // image just sharp enough for the screen
  const src = settings.wallpaper === 'upload' ? store.get('bgImage', null) : p ? bgUrl(p, w) : null;
  document.body.classList.toggle('has-bg', !!src);
  $('#bgLayer').style.backgroundImage = src ? `url("${src}")` : 'none';
  applyBgVars();
  renderBgGrid();
  emit('theme:changed');
}
export function applyBgVars() {
  const st = document.documentElement.style;
  st.setProperty('--bg-dim', settings.bgDim / 100);
  st.setProperty('--glass', 100 - settings.panelClear + '%');
}
function renderBgGrid(force = false) {
  if (!force && $('#setModal')?.hidden) {
    bgGridDirty = true;
    return;
  }
  bgGridDirty = false;
  const mine = store.get('bgImage', null),
    opt = (key, label, style, inner = '') =>
      `<button class="bg-opt ${settings.wallpaper === key ? 'on' : ''}" data-bg="${key}" title="${esc(label)}"><span class="bv" style="${style}">${inner}</span>${esc(label)}</button>`;
  $('#bgGrid').innerHTML =
    opt('none', t('bgNone'), '', ICON_NONE) +
    BG_PRESETS.map(p => opt(p.key, t(p.key), `background-image:url('${bgUrl(p, 320)}')`)).join('') +
    (mine ? opt('upload', t('bgMine'), `background-image:url('${mine}')`) : '');
  $('#bgAdjust').hidden = settings.wallpaper === 'none';
}
// Uploaded images are downscaled (long side up to 2400px, JPEG) to fit in browser storage
async function setBgFile(file) {
  if (!file?.type.startsWith('image/')) return toast(t('bgBadFile'), 'warn');
  const src = URL.createObjectURL(file);
  let img;
  try {
    img = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = no;
      i.src = src;
    });
  } catch {
    URL.revokeObjectURL(src);
    return toast(t('bgBadFile'), 'warn');
  }
  URL.revokeObjectURL(src);
  for (const [max, q] of [
    [2400, 0.85],
    [1600, 0.8],
    [1200, 0.75],
  ]) {
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)),
      c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    try {
      localStorage.setItem('bgImage', JSON.stringify(c.toDataURL('image/jpeg', q)));
    } catch {
      continue;
    }
    settings.wallpaper = 'upload';
    saveSettings();
    applyBg();
    return toast(t('bgSaved'), true);
  }
  toast(t('bgTooBig'), 'warn');
}

export function initWallpaper() {
  $('#bgGrid').onclick = e => {
    const b = e.target.closest('[data-bg]');
    if (!b) return;
    settings.wallpaper = b.dataset.bg;
    saveSettings();
    applyBg();
  };
  $('#bgUpload').onclick = () => $('#bgFile').click();
  $('#bgFile').onchange = e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) setBgFile(f);
  };
  on('settings:input', key => {
    if (key === 'bgDim' || key === 'panelClear') applyBgVars();
  });
  on('settings:filled', () => {
    if (bgGridDirty) renderBgGrid(true);
  });
  on('lang:changed', () => renderBgGrid());
}
