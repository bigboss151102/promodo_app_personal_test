/* Picks where data is stored. Components never call the storage directly but go through the *.repo.js files,
   so once the backend exists only VITE_DATA_SOURCE needs to change, not the components. */
import { localAdapter } from './adapters/local.js';
import { httpAdapter } from './adapters/http.js';

export const source = import.meta.env.VITE_DATA_SOURCE === 'http' ? httpAdapter : localAdapter;

// Background write: the UI updates immediately; save errors (network, etc.) are only logged to the console
export const persist = (key, value) => source.write(key, value).catch(err => console.error(`Failed to save "${key}"`, err));
