// 0.5 sync-client — what one sync run carries, and the one place a request is made (the token goes only into its Authorization header)
import type { Store } from '../0.2-storage-sync';
import type { SyncOptions } from './sync-client';

export interface Ctx { o: SyncOptions; store: Store; fetch: typeof fetch; bad: boolean; conflict: boolean; tooLarge: boolean; held: boolean; pushed: number; pulled: number }
/** What one record needs: where it lives, how to take a server copy in, how to read the local copy. */
export interface Rec { key: string; path: string; absorb: (v: unknown) => void; local: () => unknown; same: (v: unknown) => boolean }
export type Copy = { updated_at?: string; value?: unknown };
export type Reply = { ok: boolean; status: number; json: (Copy & { current?: Copy | null }) | null };

/** The token appears only in this header. Throws 'offline' or 'rejected'; other failures come back as a status. */
export async function call(c: Ctx, method: string, path: string, body?: unknown, extra: Hdrs = {}): Promise<Reply> {
  let res: Response;
  try {
    res = await c.fetch(c.o.baseUrl + path, { method, headers: { authorization: `Bearer ${c.o.token}`, 'content-type': 'application/json', ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new Error('offline'); }
  if (res.status === 401) throw new Error('rejected');
  return { ok: res.ok, status: res.status, json: (await res.json().catch(() => null)) as Reply['json'] };
}
type Hdrs = { [k: string]: string };

