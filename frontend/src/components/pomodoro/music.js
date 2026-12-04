/* Video & nhạc YouTube cho từng chế độ: trình phát, ô dán link, menu ⚙ */
import html from './music.html?raw';
import { $, esc, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { store } from '../../core/storage.js';
import { settings, saveSettings } from '../../data/settings.repo.js';
import { parseYT, fmtDur } from '../../lib/youtube.js';
import { t } from '../../i18n/i18n.js';
import { toast } from '../../ui/toast.js';
import { clearErrors, fieldError } from '../../ui/form.js';
import { pomo, isRunning } from './state.js';
import { fitPlayer } from './theater.js';
import { openSettings } from '../settings/settings-modal.js';

let yt = null,
  ytReady = false,
  loadedUrl = null,
  loadedMode = null,
  lastMsg = { key: 'ytLoading' };
// true khi video chỉ mới được "nạp sẵn" (cue) và chưa phát lần nào. Lúc này không được gọi playVideo(),
// vì lệnh nạp còn đang xử lý: trình phát sẽ phát tiếp video CŨ (lỗi chuyển sang giờ nghỉ mà không có nhạc).
let cueOnly = false;
// Vị trí đang xem của từng chế độ, để quay lại Tập trung thì xem tiếp đúng chỗ (bài giảng dài)
const ytPos = store.get('ytPos', {});

const playerMsg = (key, vars) => {
  lastMsg = { key, vars, m: pomo.modeIdx };
  renderPlayerMsg();
};
// Dòng trạng thái dưới video; lỗi thì kèm icon cảnh báo
function renderPlayerMsg() {
  const msg = esc(t(lastMsg.key, { ...lastMsg.vars, mode: t('mode' + (lastMsg.m ?? pomo.modeIdx)) }));
  const err = /^yt(Err|BadLink|LoadFail)/.test(lastMsg.key);
  $('#playerMsg').innerHTML = (err ? '<i class="bi bi-exclamation-triangle-fill ic" style="color:var(--p3)" aria-hidden="true"></i> ' : '') + msg;
}
function savePos() {
  if (!ytReady || loadedMode == null || cueOnly || !parseYT(loadedUrl) || !yt.getCurrentTime) return;
  const st = yt.getPlayerState();
  if (st === YT.PlayerState.UNSTARTED || st === YT.PlayerState.CUED) return; // chưa phát lại: giữ vị trí cũ
  ytPos[loadedMode] = {
    url: loadedUrl,
    t: st === YT.PlayerState.ENDED ? 0 : Math.floor(yt.getCurrentTime() || 0),
    i: Math.max(0, yt.getPlaylistIndex?.() ?? 0),
  };
  store.set('ytPos', ytPos);
}
// Nạp video của chế độ đang chọn; play = phát luôn, không thì chỉ nạp sẵn
export function musicLoad(play) {
  if (!ytReady) return;
  savePos();
  const mode = pomo.modeIdx,
    url = settings.music[mode],
    src = parseYT(url);
  loadedUrl = url;
  loadedMode = mode;
  cueOnly = !play;
  if (!src) {
    yt.stopVideo();
    playerMsg(url ? 'ytBadLink' : 'ytNone');
    return;
  }
  const pos = ytPos[mode]?.url === url ? ytPos[mode] : null,
    startSeconds = pos?.t || 0;
  playerMsg(startSeconds >= 5 ? 'ytResume' : 'ytFor', { x: fmtDur(startSeconds) });
  const how = play ? 'load' : 'cue';
  if (src.videoId) yt[how + 'VideoById']({ videoId: src.videoId, startSeconds });
  else yt[how + 'Playlist']({ listType: 'playlist', list: src.list, index: pos?.i || 0, startSeconds });
}
export function musicPlay() {
  if (!ytReady) return;
  if (loadedMode !== pomo.modeIdx || loadedUrl !== settings.music[pomo.modeIdx] || cueOnly) musicLoad(true);
  else yt.playVideo();
}
export function musicPause() {
  if (ytReady) yt.pauseVideo();
}
export function setMusicVolume() {
  if (ytReady) {
    yt.setVolume(settings.musicVol);
    if (settings.musicVol > 0) yt.unMute();
  }
}

const YT_ERRORS = {
  2: 'ytErr2',
  5: 'ytErr5',
  100: 'ytErr100',
  101: 'ytErr150',
  150: 'ytErr150',
  153: location.protocol === 'file:' ? 'ytErr153file' : 'ytErr153',
};
function loadYouTubeApi() {
  window.onYouTubeIframeAPIReady = () => {
    yt = new YT.Player('ytPlayer', {
      width: '100%',
      height: '100%',
      playerVars: { playsinline: 1, rel: 0 },
      events: {
        onReady: () => {
          ytReady = true;
          yt.setVolume(settings.musicVol);
          musicLoad(isRunning() && settings.musicAuto);
        },
        onStateChange: e => {
          if (e.data === YT.PlayerState.PLAYING) cueOnly = false; // kể cả khi người dùng tự bấm phát trên YouTube
          // Hết bài mà phiên vẫn đang chạy → phát lại từ đầu
          if (e.data === YT.PlayerState.ENDED && isRunning() && settings.musicAuto) {
            if (parseYT(loadedUrl)?.list) yt.playVideoAt(0);
            else {
              yt.seekTo(0);
              yt.playVideo();
            }
          }
        },
        onError: e => playerMsg(YT_ERRORS[e.data] || 'ytErrN', { n: e.data }),
      },
    });
  };
  const script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  script.onerror = () => playerMsg('ytLoadFail');
  document.head.append(script);
}

// Danh sách link của 3 chế độ trong Cài đặt → Âm thanh
export function renderMusicLinks() {
  $('#musicLinks').innerHTML = [0, 1, 2]
    .map(
      i => `
      <div class="link-row ${i === pomo.modeIdx ? 'cur' : ''}">
        <span class="ln" title="${esc(t('mode' + i))}">${esc(t('mode' + i))}</span>
        <input type="url" data-music="${i}" value="${esc(settings.music[i] || '')}" placeholder="${t('pasteYT')}" class="${settings.music[i] && !parseYT(settings.music[i]) ? 'bad' : ''}">
      </div>`,
    )
    .join('');
}
// Ô dán link ngay trên trình phát, gắn với chế độ đang chọn
// Đã có link thì ẩn ô nhập, đổi qua menu ⚙ → "Đổi video khác"; chưa có link thì luôn hiện ô nhập
let ytEditing = false;
export function renderYTForm() {
  const mode = t('mode' + pomo.modeIdx),
    has = !!settings.music[pomo.modeIdx];
  $('#ytMode').textContent = mode;
  $('#ytUrl').value = settings.music[pomo.modeIdx] || '';
  $('#ytUrl').placeholder = t('ytPh', { mode });
  clearErrors($('#ytForm'));
  $('#ytForm').hidden = has && !ytEditing;
  $('#ytEditBtn').hidden = $('#ytCancel').hidden = !has;
  $('#ytForm').classList.toggle('can-cancel', has);
  $('#pmHead').textContent = t('pmHead', { mode });
  fitPlayer();
}
function editYT(on) {
  ytEditing = on;
  renderYTForm();
  if (on) {
    $('#ytUrl').focus();
    $('#ytUrl').select();
  }
}
// Đổi chế độ: cập nhật danh sách link, đóng ô đang sửa
export function onModeChange() {
  renderMusicLinks();
  ytEditing = false;
  renderYTForm();
}
function setMusic(i, url) {
  const mode = t('mode' + i);
  settings.music[i] = url;
  saveSettings();
  if (i === pomo.modeIdx) {
    renderYTForm();
    musicLoad(isRunning() && settings.musicAuto);
  }
  toast(url ? t('musicSaved', { mode }) : t('musicCleared', { mode }), !!url);
}

// Menu ⚙: Đổi video khác · Cài đặt âm thanh
export const isMusicMenuOpen = () => !$('#musicMenu').hidden;
export function musicMenu(open) {
  $('#musicMenu').hidden = !open;
  $('#musicMenuBtn').setAttribute('aria-expanded', open);
}

export const mountMusic = () => mount('music', html);
export function initMusic() {
  $('#musicMenuBtn').onclick = () => musicMenu($('#musicMenu').hidden);
  document.addEventListener('pointerdown', e => {
    if (isMusicMenuOpen() && !e.target.closest('.menu-wrap')) musicMenu(false);
  });
  $('#soundBtn').onclick = () => {
    musicMenu(false);
    openSettings('sound');
  };
  $('#ytEditBtn').onclick = () => {
    musicMenu(false);
    editYT(true);
  };
  $('#ytCancel').onclick = () => editYT(false);
  $('#ytUrl').addEventListener('keydown', e => {
    if (e.key === 'Escape' && settings.music[pomo.modeIdx]) {
      e.stopPropagation();
      editYT(false);
    }
  });
  $('#musicLinks').onchange = e => {
    const inp = e.target.closest('[data-music]');
    if (!inp) return;
    const url = inp.value.trim(),
      ok = !url || parseYT(url);
    inp.classList.toggle('bad', !ok);
    if (!ok) return toast(t('ytBadLink'), 'warn');
    setMusic(+inp.dataset.music, url);
  };
  $('#ytForm').onsubmit = e => {
    e.preventDefault();
    const inp = $('#ytUrl'),
      url = inp.value.trim();
    if (!url && !settings.music[pomo.modeIdx]) return fieldError(inp, 'errYTEmpty');
    if (url && !parseYT(url)) return fieldError(inp, 'errYT');
    ytEditing = false;
    if (url !== settings.music[pomo.modeIdx]) setMusic(pomo.modeIdx, url);
    else renderYTForm();
    inp.blur();
  };
  // Dán link là lưu luôn, không cần bấm Lưu
  $('#ytUrl').addEventListener('paste', () =>
    setTimeout(() => {
      if (parseYT($('#ytUrl').value)) $('#ytForm').requestSubmit();
    }),
  );

  setInterval(() => {
    if (ytReady && yt.getPlayerState?.() === YT.PlayerState.PLAYING) savePos();
  }, 5000);
  addEventListener('pagehide', savePos);

  on('lang:changed', () => {
    renderPlayerMsg();
    renderMusicLinks();
    renderYTForm();
  });
  on('settings:filled', renderMusicLinks);
  on('settings:changed', key => {
    if (key === 'musicAuto' && settings.musicAuto && isRunning()) musicPlay();
  });
  on('settings:input', key => {
    if (key === 'musicVol') setMusicVolume();
  });
  loadYouTubeApi();
}
