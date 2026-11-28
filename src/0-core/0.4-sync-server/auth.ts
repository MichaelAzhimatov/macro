// 0.4 sync-server — bearer-token check that takes the same time for every wrong token
/** True when the request carries `Authorization: Bearer <token>`. No configured token means nobody gets in. */
export async function authorized(request: Request, token: string | undefined): Promise<boolean> {
  return sameToken(/^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '', token);
}

/** True when `given` equals the configured token; compares SHA-256 hashes so timing reveals nothing. */
export async function sameToken(given: string, token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([sha(given), sha(token)]); // equal-length hashes: no length leak
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/** The slice of Cloudflare's Workers Rate Limiting binding we use. */
export interface RateLimiter { limit(options: { key: string }): Promise<{ success: boolean }> }

/** The slice of Workers KV we use for short-lived counters. */
export interface Kv {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
  delete(key: string): Promise<void>;
}
