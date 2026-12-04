// Đọc link YouTube: video (watch, youtu.be, embed, shorts, live) hoặc playlist
export const parseYT = raw => {
  const url = (raw || '').trim();
  if (!url) return null;
  if (/^[\w-]{11}$/.test(url)) return { videoId: url };
  try {
    const u = new URL(url),
      list = u.searchParams.get('list');
    let id = u.searchParams.get('v');
    if (!id && u.hostname.endsWith('youtu.be')) id = u.pathname.split('/')[1];
    if (!id) {
      const m = u.pathname.match(/\/(embed|live|shorts|v)\/([\w-]{11})/);
      if (m) id = m[2];
    }
    if (id && /^[\w-]{11}$/.test(id)) return { videoId: id };
    if (list) return { list };
  } catch {
    /* không phải URL */
  }
  return null;
};
// Số giây → "m:ss" hoặc "h:mm:ss"
export const fmtDur = s => {
  const p = n => String(n).padStart(2, '0'),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
};
