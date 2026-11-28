// 0.4 sync-server — bearer-token check that takes the same time for every wrong token
/** True when the request carries `Authorization: Bearer <token>`. No configured token means nobody gets in. */
export async function authorized(request: Request, token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const given = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
  const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([sha(given), sha(token)]); // equal-length hashes: no length leak
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}
