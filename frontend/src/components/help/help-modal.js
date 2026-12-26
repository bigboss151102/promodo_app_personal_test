/* Help modal: Guide Documentation, searchable FAQ Accordion, and Plan Cost comparison */
import html from './help-modal.html?raw';
import { $, $$, esc, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { settings } from '../../data/settings.repo.js';
import { t } from '../../i18n/i18n.js';
import { closableModal } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { GUIDE_SECTIONS, FAQ_CATEGORIES, FAQ_ITEMS, PLAN_TIERS, filterFaqs } from './help-data.js';
import { startOnboarding } from '../onboarding/onboarding.js';

let activeTab = 'guide';
let faqCat = 'all';
let faqQuery = '';
let billing = 'yearly';

const langKey = () => (settings.lang === 'en' ? 'en' : 'vi');

function renderGuide() {
  const k = langKey();
  const box = $('#helpGuideList');
  if (!box) return;
  box.innerHTML = GUIDE_SECTIONS.map(
    sec => `
      <article class="help-guide-card">
        <div class="help-guide-head">
          <div class="help-guide-ic"><i class="bi bi-${sec.icon} ic" aria-hidden="true"></i></div>
          <div>
            <h3>${esc(sec.title[k])}</h3>
            <p>${esc(sec.summary[k])}</p>
          </div>
        </div>
        <ul class="help-guide-points">
          ${sec.points[k].map(pt => `<li>${esc(pt)}</li>`).join('')}
        </ul>
      </article>`,
  ).join('');
}

function renderFaqCats() {
  const k = langKey();
  const box = $('#helpFaqCats');
  if (!box) return;
  box.innerHTML = FAQ_CATEGORIES.map(
    c => `<button type="button" class="help-cat-chip" data-fcat="${c.id}" aria-pressed="${c.id === faqCat}">${esc(c.label[k])}</button>`,
  ).join('');
}

function renderFaqList() {
  const k = langKey();
  const box = $('#helpFaqList');
  if (!box) return;
  const rows = filterFaqs(FAQ_ITEMS, { category: faqCat, query: faqQuery, lang: k });
  if (!rows.length) {
    box.innerHTML = `<div class="empty">${esc(t('helpFaqEmpty'))}</div>`;
    return;
  }
  box.innerHTML = rows
    .map(
      (item, idx) => `
      <details class="faq-item"${idx === 0 && !faqQuery ? ' open' : ''}>
        <summary>
          <span>${esc(item.q[k])}</span>
          <i class="bi bi-chevron-down faq-chevron" aria-hidden="true"></i>
        </summary>
        <div class="faq-ans">${esc(item.a[k])}</div>
      </details>`,
    )
    .join('');
}

function renderPricing() {
  const k = langKey();
  $$('#helpBilling [data-bill]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bill === billing)));
  const grid = $('#helpPlanGrid');
  if (!grid) return;
  grid.innerHTML = PLAN_TIERS.map(tier => {
    const saveTag = billing === 'yearly' && tier.saveNote ? `<span class="plan-save">${esc(tier.saveNote[k])}</span>` : '';
    const btnCls = tier.featured ? 'btn btn-primary btn-sm plan-cta' : 'btn btn-ghost btn-sm plan-cta';
    return `
      <div class="plan-card${tier.featured ? ' is-featured' : ''}">
        <div class="plan-top">
          <div class="plan-name">${esc(tier.name[k])}</div>
          <span class="plan-badge">${esc(tier.badge[k])}</span>
        </div>
        <p class="plan-desc">${esc(tier.desc[k])}</p>
        <div class="plan-price-row">
          <span class="plan-price">${esc(tier.price[billing][k])}</span>
          <span class="plan-period">${esc(tier.period[billing][k])}</span>
          ${saveTag}
        </div>
        <ul class="plan-features">
          ${tier.features[k].map(f => `<li><i class="bi bi-check2-circle ic" aria-hidden="true"></i><span>${esc(f)}</span></li>`).join('')}
        </ul>
        <button type="button" class="${btnCls}" data-plan-cta="${tier.id}"${tier.active ? ' disabled' : ''}>${esc(tier.cta[k])}</button>
      </div>`;
  }).join('');
}

function renderAllHelp() {
  renderGuide();
  renderFaqCats();
  renderFaqList();
  renderPricing();
}

export function showHelpTab(tab = 'guide') {
  activeTab = ['guide', 'faq', 'pricing'].includes(tab) ? tab : 'guide';
  $$('#helpTabs [data-htab]').forEach(b => {
    const on = b.dataset.htab === activeTab;
    b.setAttribute('aria-selected', String(on));
    b.setAttribute('aria-pressed', String(on));
  });
  $$('#helpBody [data-hpanel]').forEach(p => (p.hidden = p.dataset.hpanel !== activeTab));
  const body = $('#helpBody');
  if (body) body.scrollTop = 0;
}

export function openHelp(tab = 'guide') {
  renderAllHelp();
  showHelpTab(tab);
  const modal = $('#helpModal');
  if (modal) modal.hidden = false;
  if (tab === 'faq') {
    setTimeout(() => $('#helpFaqSearch')?.focus(), 40);
  }
}

export function closeHelp() {
  const modal = $('#helpModal');
  if (modal) modal.hidden = true;
}

export const mountHelp = () => mount('help-modal', html);

export function initHelp() {
  const modal = $('#helpModal');
  if (!modal) return;
  closableModal(modal);

  $('#helpTabs').onclick = e => {
    const b = e.target.closest('[data-htab]');
    if (b) showHelpTab(b.dataset.htab);
  };

  $('#helpFaqCats').onclick = e => {
    const b = e.target.closest('[data-fcat]');
    if (!b) return;
    faqCat = b.dataset.fcat;
    renderFaqCats();
    renderFaqList();
  };

  $('#helpFaqSearch').oninput = e => {
    faqQuery = e.target.value;
    renderFaqList();
  };

  $('#helpBilling').onclick = e => {
    const b = e.target.closest('[data-bill]');
    if (!b) return;
    billing = b.dataset.bill;
    renderPricing();
  };

  $('#helpPlanGrid').onclick = e => {
    const b = e.target.closest('[data-plan-cta]');
    if (!b || b.disabled) return;
    if (b.dataset.planCta === 'pro') toast(t('helpProSoon'));
  };

  $('#helpStartTourBtn').onclick = () => {
    closeHelp();
    startOnboarding(true);
  };

  on('lang:changed', () => {
    if (!$('#helpModal')?.hidden) renderAllHelp();
  });
  showHelpTab('guide');
}
