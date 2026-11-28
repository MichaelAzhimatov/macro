// 6.14 sync-settings — the server URL and key, kept on this phone only (outside macro.v1.*, so never synced or exported)
import type { Backend } from '../../0-core/0.2-storage-sync';

const URL_KEY = 'macro.sync.url', KEY_KEY = 'macro.sync.key';
export interface SyncConfig { url: string; key: string }

const BAD_URL = 'The server URL must start with https:// (http:// only for localhost).';
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

/** https, or http for localhost only; no credentials, no whitespace. Kept as origin + path, without a trailing slash (query and fragment dropped). */
export function cleanUrl(raw: string): { url: string } | { error: string } {
  const text = raw.trim();
  if (/\s/.test(text)) return { error: BAD_URL };
  let u: URL;
  try { u = new URL(text); } catch { return { error: BAD_URL }; }
  const okScheme = u.protocol === 'https:' || (u.protocol === 'http:' && LOCAL.has(u.hostname));
  if (!okScheme || !u.hostname || u.username || u.password) return { error: BAD_URL };
  return { url: `${u.origin}${u.pathname}`.replace(/\/+$/, '') };
}

/** What Save stores. A blank key keeps the saved one only for the same server origin; a new origin needs its own key. */
export function planSave(saved: SyncConfig | null, urlInput: string, keyInput: string): { config: SyncConfig } | { error: string } {
  const u = cleanUrl(urlInput);
  if ('error' in u) return u;
  const origin = (url: string) => { try { return new URL(url).origin; } catch { return null; } };   // a stored URL that no longer parses is a different server
  const sameServer = saved !== null && origin(saved.url) !== null && origin(saved.url) === origin(u.url);
  const key = keyInput.trim() || (sameServer ? saved!.key : '');
  if (!key) return { error: saved && !sameServer ? 'Enter the key for the new server.' : 'Enter the sync key.' };
  return { config: { url: u.url, key } };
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
