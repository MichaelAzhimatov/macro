/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  // the OAuth library imports a Workers-only module; tests use a stand-in
  resolve: { alias: { 'cloudflare:workers': new URL('./src/5-coach/5.1-connector/fixtures/cloudflare-workers.ts', import.meta.url).pathname } },
  test: { include: ['src/**/*.test.ts', 'tests/**/*.test.ts'], server: { deps: { inline: ['@cloudflare/workers-oauth-provider'] } } },
});
