// 6.14 sync-settings — the server URL and key, kept on this phone only (outside macro.v1.*, so never synced or exported)
import type { Backend } from '../../0-core/0.2-storage-sync';

const URL_KEY = 'macro.sync.url', KEY_KEY = 'macro.sync.key';
export interface SyncConfig { url: string; key: string }

/** https only, except http for localhost (development). Trailing slashes are dropped. */
export function cleanUrl(raw: string): { url: string } | { error: string } {
  const url = raw.trim().replace(/\/+$/, '');
  if (/^https:\/\/[^\s/]+/.test(url) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(url)) return { url };
  return { error: 'The server URL must start with https:// (http:// only for localhost).' };
}

export function loadConfig(b: Backend): SyncConfig | null {
  const url = b.getItem(URL_KEY), key = b.getItem(KEY_KEY);
  return url && key ? { url, key } : null;
}

export function saveConfig(b: Backend, url: string, key: string): void {
  b.setItem(URL_KEY, url);
  b.setItem(KEY_KEY, key);
}

/** Never more than the last 4 characters: "••••1234". */
export const maskKey = (key: string) => (key ? `••••${key.length >= 8 ? key.slice(-4) : ''}` : '');
