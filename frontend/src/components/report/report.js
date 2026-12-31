/* Report dialog: Week / Month / Year analytics, floating chart tooltip, task breakdown, session management & UTF-8 BOM CSV export */
import html from './report.html?raw';
import { $, $$, esc, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { store } from '../../core/storage.js';
import { settings } from '../../data/settings.repo.js';
import { allTasks } from '../../data/tasks.repo.js';
import { allSessions, allTaskDoneLog, removeSession } from '../../data/sessions.repo.js';
import { currentUser, updateProfile } from '../../data/auth.repo.js';
import { fetchRanking } from '../../data/ranking.repo.js';
import { pad, ymd, dm, toDate } from '../../lib/date.js';
import { buildReportData, shiftAnchor, sessionsToCsv, sessionDate } from '../../lib/report.js';
import { getDailyGoalProgress, buildFocusHeatmap } from '../../lib/heatmap.js';
import { t, locale } from '../../i18n/i18n.js';
import { WEEKDAYS } from '../../i18n/strings.js';
import { closableModal } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { openSettings } from '../settings/settings-modal.js';
import { openAuthModal } from '../auth/auth-modal.js';

const rep = {
  view: 'overview',
  period: ['week', 'month', 'year'].includes(store.get('repPeriod', 'week')) ? store.get('repPeriod', 'week') : 'week',
  anchor: new Date(),
  modeFilter: 'focus',
  activeKey: null,
};
let rankReqSeq = 0;

const fmtDuration = sec => {
  const totalMin = Math.round((Number(sec) || 0) / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h && m) return `${h}${t('hUnit')} ${m}${t('mUnit')}`;
  if (h) return `${h}${t('hUnit')}`;
  return `${m}${t('mUnit')}`;
};

const fmtAxisMin = mins => {
  if (mins === 0) return '0';
  if (mins >= 60 && mins % 60 === 0) return `${mins / 60}${t('hUnit').trim()}`;
  return `${mins}${t('mUnit').trim()}`;
};

const niceChartMaxMin = maxSec => {
  const rawMin = Math.max(15, Math.ceil(maxSec / 60));
  const steps = [15, 30, 60, 120, 180, 240, 360, 480, 720, 960, 1440];
  return steps.find(m => m >= rawMin) ?? Math.ceil(rawMin / 120) * 120;
};

function periodTitle(data) {
  const en = settings.lang === 'en';
  if (data.period === 'year') return String(data.start.getFullYear());
  if (data.period === 'month') {
    const m = en ? data.start.toLocaleDateString('en-US', { month: 'long' }) : data.start.getMonth() + 1;
    return t('calTitle', { m, y: data.start.getFullYear() });
  }
  const a = data.start;
  const b = data.end;
  if (en) {
    const fmt = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `${fmt(a)} – ${fmt(b)}, ${b.getFullYear()}`;
  }
  return `${a.getDate()}/${a.getMonth() + 1} – ${b.getDate()}/${b.getMonth() + 1}/${b.getFullYear()}`;
}

function bucketLabel(data, b, short = false) {
  if (data.period === 'year') {
    if (settings.lang === 'en') return new Date(b.year, b.month, 1).toLocaleDateString('en-US', { month: short ? 'short' : 'long' });
    return short ? t('repMonthShort', { m: b.month + 1 }) : t('monthName', { m: b.month + 1 });
  }
  if (data.period === 'month') {
    return short ? String(b.day) : dm(b.key);
  }
  const wd = WEEKDAYS[settings.lang][b.dow];
  return short ? wd : `${wd} (${dm(b.key)})`;
}

function renderKpis(data) {
  const cards = [
    { ic: 'clock', lbl: t('repKpiTime'), val: fmtDuration(data.totalFocusSec) },
    { ic: 'check2-circle', lbl: t('repKpiSessions'), val: String(data.sessionCount) },
    { ic: 'fire', lbl: t('repKpiStreak'), val: t('repStreakUnit', { n: data.streak }) },
    { ic: 'list-check', lbl: t('repKpiTasks'), val: String(data.tasksDoneCount) },
  ];
  $('#repKpis').innerHTML = cards
    .map(
      c => `
    <div class="rep-kpi">
      <div class="rep-kpi-lbl"><i class="bi bi-${c.ic} ic" aria-hidden="true"></i> <span>${esc(c.lbl)}</span></div>
      <div class="rep-kpi-val">${esc(c.val)}</div>
    </div>`,
    )
    .join('');
}

function showFloatingTip(data, key) {
  const tip = $('#repTooltip');
  const chart = $('#repChart');
  if (!tip || !chart) return;
  const b = key ? data.buckets.find(x => x.key === key) : null;
  const col = b ? chart.querySelector(`[data-bk="${b.key}"]`) : null;
  if (!b || !col) {
    tip.hidden = true;
    return;
  }

  const lbl = bucketLabel(data, b, false);
  tip.innerHTML = `<div class="rep-tt-lbl">${esc(lbl)}</div><div class="rep-tt-val"><b>${esc(fmtDuration(b.focusSec))}</b> · ${esc(t('repSessionUnit', { n: b.focusCount }))}</div>`;
  tip.hidden = false;

  const chartRect = chart.getBoundingClientRect();
  if (!chartRect.width) return;
  const fillEl = col.querySelector('.rep-bar-fill');
  const trackEl = col.querySelector('.rep-bar-track');
  const trackRect = trackEl.getBoundingClientRect();
  const anchorTop = fillEl ? fillEl.getBoundingClientRect().top : trackRect.bottom - 10;
  const tipW = tip.offsetWidth;
  const tipH = tip.offsetHeight;
  const rawLeft = trackRect.left - chartRect.left + trackRect.width / 2 - tipW / 2;
  const left = Math.max(4, Math.min(chartRect.width - tipW - 4, rawLeft));
  const top = Math.max(0, anchorTop - chartRect.top - tipH - 8);
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

function renderChart(data) {
  const avgKey = data.avgUnit === 'month' ? 'repAvgPerMonth' : 'repAvgPerDay';
  $('#repChartAvg').innerHTML = `${esc(t(avgKey))}: <b>${esc(fmtDuration(data.avgFocusSec))}</b>`;

  const svgW = 680,
    svgH = 216,
    padL = 44,
    padR = 10,
    padT = 14,
    padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxMin = niceChartMaxMin(data.maxFocusSec);
  const n = data.buckets.length;
  const slotW = plotW / n;
  const barW = Math.min(38, Math.max(6, slotW * 0.62));
  const rx = Math.min(6, barW / 2);
  const now = new Date();
  const todayKey = data.period === 'year' ? `${now.getFullYear()}-${pad(now.getMonth() + 1)}` : ymd(now);

  const ticks = [0, 0.5, 1].map(f => {
    const y = (padT + plotH * (1 - f)).toFixed(1);
    const val = Math.round(maxMin * f);
    return `
      <line class="rep-grid-line" x1="${padL}" y1="${y}" x2="${svgW - padR}" y2="${y}" />
      <text class="rep-axis-lbl" x="${padL - 8}" y="${+y + 4}" text-anchor="end">${esc(fmtAxisMin(val))}</text>`;
  });

  const bars = data.buckets.map((b, i) => {
    const x = padL + i * slotW + (slotW - barW) / 2;
    const mins = b.focusSec / 60;
    const barH = b.focusSec > 0 ? Math.max(4, (mins / maxMin) * plotH) : 0;
    const y = padT + plotH - barH;
    const isCur = b.key === todayKey;
    const isAct = b.key === rep.activeKey;
    const showLbl = data.period !== 'month' || b.day === 1 || b.day === n || b.day % 5 === 0;
    const lbl = showLbl ? bucketLabel(data, b, true) : '';
    const tipText = `${bucketLabel(data, b, false)}: ${fmtDuration(b.focusSec)} (${t('repSessionUnit', { n: b.focusCount })})`;

    return `
      <g class="rep-bar-col${isAct ? ' is-active' : ''}" data-bk="${b.key}" tabindex="0" role="button" aria-label="${esc(tipText)}">
        <rect class="rep-bar-track" x="${x.toFixed(1)}" y="${padT}" width="${barW.toFixed(1)}" height="${plotH}" rx="${rx.toFixed(1)}" />
        ${barH > 0 ? `<rect class="rep-bar-fill${isCur ? ' is-today' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="${rx.toFixed(1)}" />` : ''}
        ${lbl ? `<text class="rep-axis-lbl" x="${(x + barW / 2).toFixed(1)}" y="${svgH - 8}" text-anchor="middle">${esc(lbl)}</text>` : ''}
      </g>`;
  });

  $('#repChart').innerHTML = `
    <div class="rep-tooltip" id="repTooltip" hidden></div>
    <svg class="rep-svg" viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="${esc(t('repChartTitle'))}">
      ${ticks.join('')}
      ${bars.join('')}
    </svg>
    ${data.maxFocusSec === 0 ? `<div class="rep-chart-empty">${esc(t('repEmptyChart'))}</div>` : ''}`;

  if (rep.activeKey) showFloatingTip(data, rep.activeKey);
}

function renderTaskBreakdown(data) {
  const el = $('#repTasks');
  if (!data.taskBreakdown.length) {
    el.innerHTML = `<div class="empty">${esc(t('repEmptyTasks'))}</div>`;
    return;
  }
  const topSec = Math.max(1, data.taskBreakdown[0].focusSec);
  el.innerHTML = data.taskBreakdown
    .map(item => {
      const pct = Math.max(6, Math.round((item.focusSec / topSec) * 100));
      const name = item.taskName || t('repNoTask');
      return `
      <div class="rep-task-row">
        <div class="rep-task-top">
          <span class="rep-task-name">${esc(name)}</span>
          <span class="rep-task-meta">${esc(fmtDuration(item.focusSec))} · ${esc(t('repSessionUnit', { n: item.sessionCount }))}</span>
        </div>
        <div class="rep-task-bar"><span style="width:${pct}%"></span></div>
      </div>`;
    })
    .join('');
}

const fmtClock = iso => {
  const d = new Date(iso || '');
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function renderRecentSessions(data) {
  $$('#repModeFilter [data-rm]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rm === rep.modeFilter));
  const list = (rep.modeFilter === 'focus' ? data.periodSessions.filter(s => s.mode === 0) : data.periodSessions).slice(0, 50);
  const el = $('#repSessions');
  if (!list.length) {
    el.innerHTML = `<div class="empty">${esc(t('repEmptySessions'))}</div>`;
    return;
  }
  const loc = locale();
  el.innerHTML = list
    .map(s => {
      const dayStr = sessionDate(s);
      const dayLabel = dayStr ? toDate(dayStr).toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
      const tStart = fmtClock(s.startedAt);
      const tEnd = fmtClock(s.endedAt);
      const range = tStart && tEnd ? `${tStart}–${tEnd}` : tEnd || tStart;
      const name = s.taskName || (s.mode === 0 ? t('repNoTask') : t('mode' + s.mode));
      return `
      <div class="rep-sess-row">
        <div class="rep-sess-main">
          <div class="rep-sess-task">
            <span class="rep-dot m${s.mode}" title="${esc(t('mode' + s.mode))}"></span>
            <span>${esc(name)}</span>
          </div>
          <div class="rep-sess-when">${esc(dayLabel)}${range ? ` · ${esc(range)}` : ''} · ${esc(t('mode' + s.mode))}</div>
        </div>
        <div class="rep-sess-right">
          <div class="rep-sess-dur">${esc(fmtDuration(s.durationSec))}</div>
          <button type="button" class="del rep-sess-del" data-sdel="${esc(s.id)}" title="${esc(t('del'))}"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
        </div>
      </div>`;
    })
    .join('');
}

let currentData = null;
let currentHeatmap = null;

function renderDailyGoalCard() {
  const el = $('#repGoalCard');
  if (!el) return;
  const g = getDailyGoalProgress({ sessions: allSessions(), goalMinutes: settings.dailyGoalMin });
  el.hidden = !g.enabled;
  if (!g.enabled) return;
  const status = g.reached
    ? `<span class="rep-goal-badge"><i class="bi bi-check-circle-fill ic" aria-hidden="true"></i> ${esc(t('dailyGoalReached'))}</span>`
    : `<span class="rep-goal-rem">${esc(t('dailyGoalLeft', { x: fmtDuration(g.remainingMin * 60) }))}</span>`;
  el.classList.toggle('is-reached', g.reached);
  el.innerHTML = `
    <div class="rep-goal-top">
      <div class="rep-goal-title">
        <i class="bi bi-${g.reached ? 'trophy-fill' : 'bullseye'} ic" aria-hidden="true"></i>
        <span>${esc(t('dailyGoalTitle'))}</span>
        ${status}
      </div>
      <div class="rep-goal-right">
        <span class="rep-goal-nums"><b>${esc(fmtDuration(g.focusSec))}</b> / ${esc(fmtDuration(g.goalMin * 60))} · ${g.pct}%</span>
        <button type="button" class="link-btn rep-goal-edit" id="repGoalEditBtn" title="${esc(t('dailyGoalEdit'))}">
          <i class="bi bi-sliders ic" aria-hidden="true"></i>
        </button>
      </div>
    </div>
    <div class="rep-goal-bar" role="progressbar" aria-valuenow="${g.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(t('dailyGoalTitle'))}">
      <span style="width:${g.pct}%"></span>
    </div>`;
}

function showHeatmapTip(cellEl) {
  const tip = $('#repHmTip');
  const wrap = $('#repHeatmapWrap');
  if (!tip || !wrap || !cellEl || !currentHeatmap) {
    if (tip) tip.hidden = true;
    return;
  }
  const dateStr = cellEl.dataset.hmDate;
  const sec = Number(cellEl.dataset.hmSec) || 0;
  const cnt = Number(cellEl.dataset.hmCnt) || 0;
  const dLabel = toDate(dateStr).toLocaleDateString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
  tip.innerHTML = `<div class="rep-tt-lbl">${esc(dLabel)}</div><div class="rep-tt-val"><b>${esc(fmtDuration(sec))}</b> · ${esc(t('repSessionUnit', { n: cnt }))}</div>`;
  tip.hidden = false;

  const wrapRect = wrap.getBoundingClientRect();
  const cellRect = cellEl.getBoundingClientRect();
  if (!wrapRect.width) return;
  const tipW = tip.offsetWidth;
  const tipH = tip.offsetHeight;
  const rawLeft = cellRect.left - wrapRect.left + cellRect.width / 2 - tipW / 2;
  const left = Math.max(4, Math.min(wrapRect.width - tipW - 4, rawLeft));
  const rawTop = cellRect.top - wrapRect.top - tipH - 8;
  const top = rawTop < 0 ? cellRect.bottom - wrapRect.top + 8 : rawTop;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

function renderHeatmap() {
  const box = $('#repHeatmap');
  if (!box) return;
  const hm = buildFocusHeatmap({
    sessions: allSessions(),
    weeks: 53,
    weekStart: settings.weekStart,
    goalMinutes: settings.dailyGoalMin,
  });
  currentHeatmap = hm;

  const metaEl = $('#repHeatmapMeta');
  if (metaEl) {
    const daysText = t('repHmDays', { n: hm.activeDays });
    metaEl.textContent = settings.dailyGoalMin > 0 ? `${daysText} · ${t('repHmGoals', { n: hm.goalReachedDays })}` : daysText;
  }
  const bestEl = $('#repHeatmapBest');
  if (bestEl) {
    if (hm.bestDay) {
      const bestDate = toDate(hm.bestDay.date).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
      bestEl.textContent = t('repHmBest', { d: bestDate, x: fmtDuration(hm.bestDay.focusSec) });
    } else {
      bestEl.textContent = '';
    }
  }

  const cell = 10;
  const gap = 3;
  const step = cell + gap;
  const padL = 28;
  const padT = 18;
  const svgW = padL + hm.weeks.length * step;
  const svgH = padT + 7 * step;
  const wdNames = WEEKDAYS[settings.lang];
  const dayLabels = [0, 2, 4]
    .map(row => {
      const dow = (hm.weekStart + row) % 7;
      const y = padT + row * step + cell - 1;
      return `<text class="rep-hm-lbl" x="0" y="${y}">${esc(wdNames[dow])}</text>`;
    })
    .join('');

  const monthLabels = hm.months
    .map(m => {
      const x = padL + m.col * step;
      const lbl = settings.lang === 'en' ? new Date(m.year, m.month, 1).toLocaleDateString('en-US', { month: 'short' }) : `T${m.month + 1}`;
      return `<text class="rep-hm-lbl" x="${x}" y="11">${esc(lbl)}</text>`;
    })
    .join('');

  const rects = [];
  hm.weeks.forEach((col, c) => {
    const x = padL + c * step;
    col.forEach((d, r) => {
      if (d.isFuture) return;
      const y = padT + r * step;
      const cls = `rep-hm-cell l${d.level}${d.isToday ? ' is-today' : ''}`;
      const aria = `${d.date}: ${fmtDuration(d.focusSec)} (${t('repSessionUnit', { n: d.focusCount })})`;
      rects.push(
        `<rect class="${cls}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" data-hm-date="${d.date}" data-hm-sec="${d.focusSec}" data-hm-cnt="${d.focusCount}" tabindex="0" role="img" aria-label="${esc(aria)}" />`,
      );
    });
  });

  box.innerHTML = `<svg class="rep-hm-svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" role="img" aria-label="${esc(t('repHeatmapTitle'))}">${monthLabels}${dayLabels}${rects.join('')}</svg>`;
  box.scrollLeft = box.scrollWidth;
  const tip = $('#repHmTip');
  if (tip) tip.hidden = true;
}

function renderRankPrivacyCard() {
  const card = $('#rankPrivacyCard');
  if (!card) return;
  const user = currentUser();
  if (!user) {
    card.innerHTML = `
      <div class="rank-priv-guest">
        <div>
          <div class="rank-priv-title"><i class="bi bi-trophy ic" aria-hidden="true"></i> ${esc(t('rankGuestTitle'))}</div>
          <div class="rank-priv-sub">${esc(t('rankGuestSub'))}</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="rankSignInBtn">
          <i class="bi bi-google ic" aria-hidden="true"></i> ${esc(t('authSignInGoogle'))}
        </button>
      </div>`;
    return;
  }
  const alias = user.publicName || '';
  card.innerHTML = `
    <div class="rank-priv-row">
      <div class="rank-priv-copy">
        <div class="rank-priv-title"><i class="bi bi-shield-check ic" aria-hidden="true"></i> ${esc(t('rankOptInTitle'))}</div>
        <div class="rank-priv-sub">${esc(t('rankOptInHint'))}</div>
      </div>
      <label class="switch">
        <input type="checkbox" id="rankOptInSw"${user.rankingOptIn ? ' checked' : ''}>
        <span class="slider"></span>
      </label>
    </div>
    <div class="rank-nick-row">
      <input type="text" id="rankNickInput" maxlength="40" value="${esc(alias)}" placeholder="${esc(t('rankNickPh'))}">
      <button type="button" class="btn btn-primary btn-sm" id="rankSaveNickBtn">${esc(t('rankSaveBtn'))}</button>
    </div>`;
}

function rankAvatarHtml(entry) {
  if (entry.avatarUrl) {
    return `<img class="rank-avatar" src="${esc(entry.avatarUrl)}" alt="" referrerpolicy="no-referrer" loading="lazy">`;
  }
  const init = (entry.publicName || 'F').trim().slice(0, 2).toUpperCase();
  return `<span class="rank-avatar rank-avatar-init">${esc(init)}</span>`;
}

function rankMedalHtml(rank) {
  if (rank === 1) return '<span class="rank-pos top1" title="#1"><i class="bi bi-trophy-fill" aria-hidden="true"></i></span>';
  if (rank === 2) return '<span class="rank-pos top2" title="#2"><i class="bi bi-award-fill" aria-hidden="true"></i></span>';
  if (rank === 3) return '<span class="rank-pos top3" title="#3"><i class="bi bi-award-fill" aria-hidden="true"></i></span>';
  return `<span class="rank-pos">#${rank}</span>`;
}

async function renderRanking() {
  renderRankPrivacyCard();
  const listEl = $('#rankList');
  const myCard = $('#rankMyCard');
  const cntEl = $('#rankCount');
  if (!listEl) return;

  const seq = ++rankReqSeq;
  listEl.innerHTML = `<div class="empty">${esc(t('rankLoading'))}</div>`;
  if (cntEl) cntEl.textContent = '';

  try {
    const data = await fetchRanking({
      period: rep.period,
      anchorDate: rep.anchor,
      limit: 50,
      weekStart: settings.weekStart,
    });
    if (seq !== rankReqSeq) return;

    if (cntEl) cntEl.textContent = t('rankParticipants', { n: data.totalParticipants || 0 });

    if (myCard) {
      if (data.myRank) {
        myCard.hidden = false;
        const r = data.myRank;
        const posLabel = r.optedIn && r.rank ? `#${r.rank}` : r.optedIn ? t('rankUnranked') : t('rankNotOptedIn');
        myCard.innerHTML = `
          <div class="rank-my-left">
            <span class="rank-my-lbl">${esc(t('rankYourPosition'))}</span>
            <strong class="rank-my-pos">${esc(posLabel)}</strong>
          </div>
          <div class="rank-my-right">
            <b>${esc(fmtDuration(r.focusSeconds))}</b>
            <span>· ${esc(t('repSessionUnit', { n: r.focusCount }))}</span>
          </div>`;
      } else {
        myCard.hidden = true;
      }
    }

    if (!data.entries?.length) {
      listEl.innerHTML = `<div class="empty">${esc(t('rankEmpty'))}</div>`;
      return;
    }

    listEl.innerHTML = data.entries
      .map(
        item => `
        <div class="rank-row${item.isMe ? ' is-me' : ''}">
          ${rankMedalHtml(item.rank)}
          ${rankAvatarHtml(item)}
          <div class="rank-name">
            <span>${esc(item.publicName)}</span>
            ${item.isMe ? `<span class="rank-me-tag">${esc(t('rankYouTag'))}</span>` : ''}
          </div>
          <div class="rank-stats">
            <b>${esc(fmtDuration(item.focusSeconds))}</b>
            <span>${esc(t('repSessionUnit', { n: item.focusCount }))}</span>
          </div>
        </div>`,
      )
      .join('');
  } catch {
    if (seq !== rankReqSeq) return;
    if (myCard) myCard.hidden = true;
    listEl.innerHTML = `
      <div class="rank-offline">
        <p>${esc(t('rankOffline'))}</p>
        <button type="button" class="btn btn-ghost btn-sm" id="rankRetryBtn">${esc(t('rankRetry'))}</button>
      </div>`;
  }
}

export function renderReport() {
  if ($('#reportModal')?.hidden) return;
  const data = buildReportData({
    sessions: allSessions(),
    tasks: allTasks(),
    taskDoneLog: allTaskDoneLog(),
    period: rep.period,
    anchorDate: rep.anchor,
    weekStart: settings.weekStart,
  });
  currentData = data;
  $('#repTitle').textContent = periodTitle(data);
  $$('#repPeriods [data-rp]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rp === rep.period));
  $$('#repViews [data-rv]').forEach(b => {
    const on = b.dataset.rv === rep.view;
    b.setAttribute('aria-selected', String(on));
    b.setAttribute('aria-pressed', String(on));
  });

  const isRanking = rep.view === 'ranking';
  const ovWrap = $('#repOverviewWrap');
  const rkWrap = $('#repRankingWrap');
  const expGroup = $('#repExportGroup');
  if (ovWrap) ovWrap.hidden = isRanking;
  if (rkWrap) rkWrap.hidden = !isRanking;
  if (expGroup) expGroup.hidden = isRanking;

  if (isRanking) {
    renderRanking();
    return;
  }

  renderDailyGoalCard();
  renderKpis(data);

  const isEmpty = data.periodSessions.length === 0;
  $('#repEmptyState').hidden = !isEmpty;
  $('#repContent').hidden = isEmpty;
  if (!isEmpty) {
    renderChart(data);
    renderTaskBreakdown(data);
    renderRecentSessions(data);
  }
  renderHeatmap();
}

export function openReport(view = 'overview') {
  rep.view = view === 'ranking' ? 'ranking' : 'overview';
  rep.activeKey = null;
  $('#reportModal').hidden = false;
  renderReport();
  const body = $('.rep-body');
  if (body) body.scrollTop = 0;
}

function exportCsv() {
  const scope = $('#repExportScope').value;
  const list = scope === 'all' ? allSessions() : currentData?.periodSessions || [];
  if (!list.length) return toast(t('repExportEmpty'), 'warn');

  const csv = sessionsToCsv(list, {
    modeLabels: [t('mode0'), t('mode1'), t('mode2')],
    emptyTaskLabel: t('repNoTask'),
  });
  const suffix = scope === 'all' ? `all-${ymd(new Date())}` : `${rep.period}-${currentData.startYmd}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `timer-traker-report-${suffix}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(t('repExported'), true);
}

function setPeriod(p, anchor) {
  rep.period = p;
  if (anchor) rep.anchor = anchor;
  rep.activeKey = null;
  store.set('repPeriod', p);
  renderReport();
}

export const mountReport = () => mount('report', html);
export function initReport() {
  closableModal($('#reportModal'));

  $('#repViews')?.addEventListener('click', e => {
    const b = e.target.closest('[data-rv]');
    if (!b || b.dataset.rv === rep.view) return;
    rep.view = b.dataset.rv;
    renderReport();
  });
  $('#repPeriods').onclick = e => {
    const b = e.target.closest('[data-rp]');
    if (b) setPeriod(b.dataset.rp);
  };
  $('#rankPrivacyCard')?.addEventListener('click', async e => {
    if (e.target.closest('#rankSignInBtn')) {
      $('#reportModal').hidden = true;
      openAuthModal();
      return;
    }
    if (e.target.closest('#rankSaveNickBtn')) {
      const sw = $('#rankOptInSw');
      const inp = $('#rankNickInput');
      try {
        await updateProfile({
          rankingOptIn: !!sw?.checked,
          publicName: inp?.value?.trim() || null,
        });
        toast(t('rankSaved'), true);
        renderRanking();
      } catch {
        toast(t('rankSaveFailed'), 'warn');
      }
    }
  });
  $('#rankPrivacyCard')?.addEventListener('change', async e => {
    if (e.target.id !== 'rankOptInSw') return;
    const inp = $('#rankNickInput');
    try {
      await updateProfile({
        rankingOptIn: e.target.checked,
        ...(inp?.value?.trim() ? { publicName: inp.value.trim() } : {}),
      });
      toast(e.target.checked ? t('rankOptInOn') : t('rankOptInOff'), true);
      renderRanking();
    } catch {
      e.target.checked = !e.target.checked;
      toast(t('rankSaveFailed'), 'warn');
    }
  });
  $('#rankList')?.addEventListener('click', e => {
    if (e.target.closest('#rankRetryBtn')) renderRanking();
  });
  $('#repPrev').onclick = () => {
    rep.anchor = shiftAnchor(rep.period, rep.anchor, -1);
    rep.activeKey = null;
    renderReport();
  };
  $('#repNext').onclick = () => {
    rep.anchor = shiftAnchor(rep.period, rep.anchor, 1);
    rep.activeKey = null;
    renderReport();
  };
  $('#repToday').onclick = () => {
    rep.anchor = new Date();
    rep.activeKey = null;
    renderReport();
  };
  $('#repModeFilter').onclick = e => {
    const b = e.target.closest('[data-rm]');
    if (!b || b.dataset.rm === rep.modeFilter) return;
    rep.modeFilter = b.dataset.rm;
    if (currentData) renderRecentSessions(currentData);
  };
  $('#repSessions').onclick = e => {
    const btn = e.target.closest('[data-sdel]');
    if (!btn) return;
    if (!confirm(t('repDelSessionConfirm'))) return;
    removeSession(btn.dataset.sdel);
    toast(t('repDelSessionDone'), true);
  };
  $('#repExport').onclick = exportCsv;
  $('#repGoalCard')?.addEventListener('click', e => {
    if (e.target.closest('#repGoalEditBtn')) {
      $('#reportModal').hidden = true;
      openSettings('timer');
    }
  });
  const hmBox = $('#repHeatmap');
  if (hmBox) {
    hmBox.addEventListener('mouseover', e => {
      const cellEl = e.target.closest('[data-hm-date]');
      if (cellEl) showHeatmapTip(cellEl);
    });
    hmBox.addEventListener('mouseleave', () => showHeatmapTip(null));
    hmBox.addEventListener('focusin', e => {
      const cellEl = e.target.closest('[data-hm-date]');
      if (cellEl) showHeatmapTip(cellEl);
    });
    hmBox.addEventListener('focusout', e => {
      if (!hmBox.contains(e.relatedTarget)) showHeatmapTip(null);
    });
    hmBox.addEventListener('scroll', () => showHeatmapTip(null), { passive: true });
  }

  const chart = $('#repChart');
  chart.addEventListener('mouseover', e => {
    const col = e.target.closest('[data-bk]');
    if (col && currentData) showFloatingTip(currentData, col.dataset.bk);
  });
  chart.addEventListener('mouseleave', () => {
    if (currentData) showFloatingTip(currentData, rep.activeKey);
  });
  chart.addEventListener('focusin', e => {
    const col = e.target.closest('[data-bk]');
    if (col && currentData) showFloatingTip(currentData, col.dataset.bk);
  });
  chart.addEventListener('focusout', e => {
    if (currentData && !chart.contains(e.relatedTarget)) showFloatingTip(currentData, rep.activeKey);
  });
  chart.onclick = e => {
    const col = e.target.closest('[data-bk]');
    if (!col || !currentData) return;
    const key = col.dataset.bk;
    if (rep.period === 'year') {
      const b = currentData.buckets.find(x => x.key === key);
      if (b) return setPeriod('month', new Date(b.year, b.month, 1));
    }
    rep.activeKey = rep.activeKey === key ? null : key;
    $$('#repChart [data-bk]').forEach(el => el.classList.toggle('is-active', el.dataset.bk === rep.activeKey));
    showFloatingTip(currentData, rep.activeKey);
  };
  chart.onkeydown = e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const col = e.target.closest('[data-bk]');
    if (!col) return;
    e.preventDefault();
    col.click();
  };

  on('sessions:changed', renderReport);
  on('tasks:changed', renderReport);
  on('auth:changed', renderReport);
  on('lang:changed', renderReport);
  on('settings:changed', key => {
    if (key === 'weekStart' || key === 'dailyGoalMin') renderReport();
  });
}
