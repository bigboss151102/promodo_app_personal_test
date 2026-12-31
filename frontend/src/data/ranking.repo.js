/* Ranking Leaderboard repository: fetches Week / Month / Year opt-in leaderboard from backend. */
import { api } from '../core/api.js';
import { ymd } from '../lib/date.js';

export async function fetchRanking({ period = 'week', anchorDate = new Date(), limit = 50, weekStart = 1 } = {}) {
  const params = new URLSearchParams({
    period,
    anchor: typeof anchorDate === 'string' ? anchorDate : ymd(anchorDate),
    limit: String(limit),
    week_start: String(weekStart),
  });
  return api(`/ranking?${params.toString()}`);
}
