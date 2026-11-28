// 0.4 sync-server — reading a request body with a hard byte cap, shared by every door
export const MAX_BODY = 1_000_000; // bytes: the most any stored value or request may hold

/** The body as text, or null when it is over `max` bytes (checked up front and while streaming). */
export async function readBody(request: Request, max = MAX_BODY): Promise<string | null> {
  if (Number(request.headers.get('content-length') ?? 0) > max) return null;
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  return new TextDecoder().decode(await new Blob(chunks as BlobPart[]).arrayBuffer());
}
