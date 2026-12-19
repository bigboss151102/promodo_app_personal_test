import { describe, it, expect } from 'vitest';
import { GUIDE_SECTIONS, FAQ_CATEGORIES, FAQ_ITEMS, PLAN_TIERS, normalizeSearch, filterFaqs } from '../src/components/help/help-data.js';

describe('Help content & FAQ search', () => {
  it('provides complete bilingual vi/en copy across Guide, FAQ, and Plan Cost', () => {
    for (const sec of GUIDE_SECTIONS) {
      expect(sec.title.vi.length).toBeGreaterThan(0);
      expect(sec.title.en.length).toBeGreaterThan(0);
      expect(sec.points.vi.length).toBeGreaterThan(0);
      expect(sec.points.en.length).toBeGreaterThan(0);
    }
    for (const cat of FAQ_CATEGORIES) {
      expect(cat.label.vi.length).toBeGreaterThan(0);
      expect(cat.label.en.length).toBeGreaterThan(0);
    }
    for (const item of FAQ_ITEMS) {
      expect(item.q.vi.length).toBeGreaterThan(0);
      expect(item.q.en.length).toBeGreaterThan(0);
      expect(item.a.vi.length).toBeGreaterThan(0);
      expect(item.a.en.length).toBeGreaterThan(0);
    }
    for (const tier of PLAN_TIERS) {
      expect(tier.features.vi.length).toBeGreaterThan(0);
      expect(tier.features.en.length).toBeGreaterThan(0);
    }
  });

  it('normalizes Vietnamese diacritics for accent-insensitive search', () => {
    expect(normalizeSearch('Âm lịch & Đường đi')).toBe('am lich & duong di');
  });

  it('filters FAQs by category and accent-insensitive Vietnamese query', () => {
    const byCat = filterFaqs(FAQ_ITEMS, { category: 'video', lang: 'vi' });
    expect(byCat.length).toBeGreaterThan(0);
    expect(byCat.every(x => x.cat === 'video')).toBe(true);

    const byQuery = filterFaqs(FAQ_ITEMS, { query: 'am lich', lang: 'vi' });
    expect(byQuery.some(x => x.id === 'lunar-holidays')).toBe(true);

    const byEn = filterFaqs(FAQ_ITEMS, { query: 'BOM', lang: 'en' });
    expect(byEn.some(x => x.id === 'csv-excel')).toBe(true);
  });
});
