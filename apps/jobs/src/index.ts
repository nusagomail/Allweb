/**
 * Worker latar belakang Allweb (BLUEPRINT §5 `apps/jobs`): konsumen Queue index konten untuk
 * chatbot (ADR 0031) dan job terjadwal penutupan pesanan kedaluwarsa (ADR 0038).
 * Tidak melayani HTTP.
 */
import { createDb, getSiteById, toSiteId } from '@allweb/db';
import { workersAiEmbedder, type VectorStore } from '@allweb/module-ai';

import { processIndexMessage } from './consumer';
import { expireAllOverdueOrders } from './orders';
import { contentSource } from './source';

export default {
  fetch(): Response {
    return new Response('Not found', { status: 404 });
  },

  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    const result = await expireAllOverdueOrders(
      createDb(env.DB),
      new Date(controller.scheduledTime),
    );
    console.log(JSON.stringify({ msg: 'pesanan kedaluwarsa', cron: controller.cron, ...result }));
  },

  async queue(batch: MessageBatch, env: Env): Promise<void> {
    const gatewayId = env.AI_GATEWAY_ID.trim();
    if (!env.AI || !env.VECTORIZE || !env.INDEX_QUEUE || gatewayId === '') {
      // Lingkungan tanpa AI (mis. production sebelum disetujui): buang pesan, jangan diulang.
      console.warn(
        JSON.stringify({ msg: 'index: AI/Vectorize belum aktif', count: batch.messages.length }),
      );
      batch.ackAll();
      return;
    }
    const db = createDb(env.DB);
    const queue = env.INDEX_QUEUE;
    const embedder = workersAiEmbedder(env.AI, gatewayId);
    const store = env.VECTORIZE as unknown as VectorStore;

    for (const message of batch.messages) {
      try {
        const now = new Date();
        const result = await processIndexMessage(message.body, {
          getSite: (id) => getSiteById(db, toSiteId(id)),
          content: (site, job) => contentSource(db, site, job, now),
          embedder,
          store,
          requeue: async (job, delaySeconds) => {
            await queue.send(job, { delaySeconds });
          },
          now,
        });
        console.log(JSON.stringify({ msg: 'index', id: message.id, ...result }));
        message.ack();
      } catch (error) {
        // Galat sementara (mis. batas permintaan gateway): coba lagi nanti.
        console.error(
          JSON.stringify({
            msg: 'index gagal',
            id: message.id,
            attempts: message.attempts,
            error: error instanceof Error ? error.message : 'unknown',
          }),
        );
        message.retry({ delaySeconds: 60 * Math.min(message.attempts, 5) });
      }
    }
  },
} satisfies ExportedHandler<Env>;
