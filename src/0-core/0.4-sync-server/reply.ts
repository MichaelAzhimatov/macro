// 0.4 sync-server — the one JSON response shape: never cached, errors carry only a short message
export const reply = (body: unknown, status: number, h: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
