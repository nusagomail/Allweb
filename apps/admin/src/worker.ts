/**
 * Entry Worker admin. Semua request diteruskan ke Astro (middleware memverifikasi Access),
 * kecuali WebSocket live chat admin yang diperiksa sendiri lalu diteruskan ke Durable Object
 * (respons 101 tidak boleh diubah middleware). ADR 0033.
 */
import { handle } from '@astrojs/cloudflare/handler';

import { handleAgentSocket, isAgentSocketPath } from './lib/live-chat';

export default {
  async fetch(request, env, ctx) {
    if (isAgentSocketPath(new URL(request.url).pathname)) return handleAgentSocket(request, env);
    return handle(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
