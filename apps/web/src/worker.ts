/**
 * Entry Worker situs publik. Semua request diteruskan ke Astro, kecuali sambungan WebSocket live
 * chat (respons 101 tidak boleh diubah middleware). Juga mengekspor Durable Object `ChatRoom`
 * (ADR 0033).
 */
import { handle } from '@astrojs/cloudflare/handler';

import { handleVisitorSocket, VISITOR_SOCKET_PATH } from './lib/visitor-socket';

export { ChatRoom } from './chat-room';

export default {
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname === VISITOR_SOCKET_PATH) {
      return handleVisitorSocket(request, env);
    }
    return handle(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
