// 5.1 connector — stateless MCP over Streamable HTTP: JSON-RPC in a POST, JSON out; no sessions, no streams
import { readBody } from '../../0-core/0.4-sync-server';
import { ToolError, type Ctx } from './context';
import type { Tool } from './tools';

const VERSIONS = ['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26'];
const MAX_BODY = 100_000; // bytes
const MAX_BATCH = 20;
type Rpc = { jsonrpc?: string; id?: string | number | null; method?: unknown; params?: Record<string, unknown> };

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
const fail = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
const text = (value: unknown, isError = false) => ({ content: [{ type: 'text', text: JSON.stringify(value) }], isError });

async function runTool(tool: Tool, args: unknown, c: Ctx) {
  try {
    return text(await tool.run(typeof args === 'object' && args !== null && !Array.isArray(args) ? (args as Record<string, unknown>) : {}, c));
  } catch (e) {
    if (e instanceof ToolError) return text({ error: e.message, ...e.data }, true);
    return text({ error: 'internal error' }, true); // never leak details
  }
}

async function one(msg: Rpc, tools: Tool[], c: Ctx): Promise<unknown> {
  if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return fail(msg.id, -32600, 'invalid request');
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id, result });
  switch (msg.method) {
    case 'initialize': {
      const asked = msg.params?.protocolVersion;
      return ok({ protocolVersion: VERSIONS.includes(asked as string) ? asked : VERSIONS[0], capabilities: { tools: {} },
        serverInfo: { name: 'macro', version: '1' }, instructions: 'Food, training and body log. Log meals with log_meal; read today() before advising.' });
    }
    case 'ping': return ok({});
    case 'tools/list':
      return ok({ tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema,
        annotations: { readOnlyHint: !t.write, destructiveHint: false } })) });
    case 'tools/call': {
      const tool = tools.find((t) => t.name === msg.params?.name);
      return tool ? ok(await runTool(tool, msg.params?.arguments, c)) : fail(msg.id, -32602, 'unknown tool');
    }
    default: return fail(msg.id, -32601, 'method not found');
  }
}

export async function handleMcp(request: Request, tools: Tool[], c: Ctx, origins: string[]): Promise<Response> {
  const origin = request.headers.get('origin');
  if (origin && !origins.includes(origin)) return json({ error: 'origin not allowed' }, 403);
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405, { allow: 'POST' });
  const body = await readBody(request, MAX_BODY);
  if (body === null) return json({ error: 'body too large' }, 413);
  let parsed: unknown;
  try { parsed = JSON.parse(body); } catch { return json(fail(null, -32700, 'parse error'), 400); }
  const batch = Array.isArray(parsed);
  const msgs = (batch ? parsed : [parsed]) as Rpc[];
  if (msgs.length > MAX_BATCH) return json(fail(null, -32600, `at most ${MAX_BATCH} requests per batch`), 400);
  const replies = [];
  for (const m of msgs) {
    const isNotification = typeof m === 'object' && m !== null && !('id' in m) && typeof m.method === 'string';
    const isResponse = typeof m === 'object' && m !== null && !('method' in m) && 'id' in m;
    if (isNotification || isResponse) continue; // nothing to answer
    replies.push(await one(m ?? {}, tools, c));
  }
  if (!replies.length) return new Response(null, { status: 202 });
  return json(batch ? replies : replies[0]);
}
