// 5.1 connector — test stand-in for the `cloudflare:workers` module (vite.config.ts aliases it here)
export class WorkerEntrypoint<Env = unknown> {
  constructor(public ctx: unknown, public env: Env) {}
}
