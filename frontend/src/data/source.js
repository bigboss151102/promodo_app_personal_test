/* Hybrid data source: Guest users run 100% locally via localStorage (offline-first);
   authenticated users automatically switch to httpAdapter so every account stays isolated. */
import { localAdapter } from './adapters/local.js';
import { httpAdapter } from './adapters/http.js';

let mode = import.meta.env?.VITE_DATA_SOURCE === 'http' ? 'http' : 'local';

export const getDataSourceMode = () => mode;
export function setDataSourceMode(nextMode) {
  mode = nextMode === 'http' ? 'http' : 'local';
}

const activeAdapter = () => (mode === 'http' ? httpAdapter : localAdapter);

export const source = {
  read: (key, fallback) => activeAdapter().read(key, fallback),
  write: (key, value) => activeAdapter().write(key, value),
  remove: key => activeAdapter().remove(key),
};

// Background write: the UI updates immediately; save errors (network, etc.) are only logged to the console
export const persist = (key, value) => source.write(key, value).catch(err => console.error(`Failed to save "${key}"`, err));
