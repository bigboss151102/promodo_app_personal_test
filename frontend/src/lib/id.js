// IDs for new records. Uses UUIDs so they don't collide when later syncing across devices via the backend.
// Old records keep numeric IDs (Date.now()), so always compare IDs with sameId().
export const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
export const sameId = (a, b) => a != null && b != null && String(a) === String(b);
export const nowISO = () => new Date().toISOString();
