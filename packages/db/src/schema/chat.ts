/**
 * Live chat (WORKPLAN Fase 4 tugas 1, ADR 0033). Percakapan pengunjung ↔ admin; pesan realtime
 * lewat Durable Object `ChatRoom`, tapi D1 tetap sumber kebenaran (inbox admin, riwayat).
 * Seperti tabel konten lain: semua ber-`site_id`, pesan merujuk percakapan lewat FK komposit
 * `(id, site_id)` sehingga pesan tidak bisa menempel ke percakapan situs lain.
 * Tidak menyimpan IP. Token pengunjung hanya disimpan sebagai hash SHA-256.
 */
import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

import { createdAt, updatedAt } from './columns';
import { LOCALES } from './content';
import { localeCheck, siteId } from './helpers';

export const CHAT_STATUSES = ['open', 'closed'] as const;
export type ChatStatus = (typeof CHAT_STATUSES)[number];
/** `bot` = jawaban chatbot sebelum dialihkan ke admin; `system` = catatan otomatis. */
export const CHAT_SENDERS = ['visitor', 'agent', 'bot', 'system'] as const;
export type ChatSender = (typeof CHAT_SENDERS)[number];
export const CHAT_ORIGINS = ['widget', 'bot'] as const;
export type ChatOrigin = (typeof CHAT_ORIGINS)[number];

export const chatConversations = sqliteTable(
  'chat_conversations',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    status: text('status', { enum: CHAT_STATUSES }).notNull().default('open'),
    /** Nama & email opsional dari pengunjung (untuk dibalas lewat email bila admin offline). */
    visitorName: text('visitor_name'),
    visitorEmail: text('visitor_email'),
    locale: text('locale', { enum: LOCALES }).notNull(),
    /** Path halaman tempat percakapan dimulai. */
    pagePath: text('page_path').notNull().default('/'),
    /** `bot` = dialihkan dari chatbot (riwayat chatbot ikut tersimpan). */
    origin: text('origin', { enum: CHAT_ORIGINS }).notNull().default('widget'),
    /** SHA-256 (hex) token pengunjung. Token aslinya hanya ada di browser pengunjung. */
    tokenHash: text('token_hash').notNull(),
    messageCount: integer('message_count').notNull().default(0),
    lastMessageAt: integer('last_message_at', { mode: 'timestamp_ms' }).notNull(),
    /** Potongan pesan terakhir untuk daftar inbox (maks 140 karakter). */
    lastPreview: text('last_preview').notNull().default(''),
    lastSender: text('last_sender', { enum: CHAT_SENDERS }).notNull().default('visitor'),
    /** Pesan pengunjung terakhir; > `agent_read_at` = belum dibaca admin. */
    visitorLastAt: integer('visitor_last_at', { mode: 'timestamp_ms' }),
    agentReadAt: integer('agent_read_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('chat_conversations_id_site').on(t.id, t.siteId),
    index('chat_conversations_site_status_idx').on(t.siteId, t.status, t.lastMessageAt),
    check('chat_conversations_status', sql`${t.status} IN ('open', 'closed')`),
    check('chat_conversations_origin', sql`${t.origin} IN ('widget', 'bot')`),
    check(
      'chat_conversations_last_sender',
      sql`${t.lastSender} IN ('visitor', 'agent', 'bot', 'system')`,
    ),
    localeCheck('chat_conversations_locale', t.locale),
  ],
);

export const chatMessages = sqliteTable(
  'chat_messages',
  {
    id: text('id').primaryKey(),
    siteId: siteId(),
    conversationId: text('conversation_id').notNull(),
    sender: text('sender', { enum: CHAT_SENDERS }).notNull(),
    body: text('body').notNull(),
    /** Email admin pengirim (hanya untuk catatan internal; tidak dikirim ke pengunjung). */
    agent: text('agent'),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.conversationId, t.siteId],
      foreignColumns: [chatConversations.id, chatConversations.siteId],
    }).onDelete('cascade'),
    index('chat_messages_site_conversation_idx').on(t.siteId, t.conversationId, t.createdAt),
    check('chat_messages_sender', sql`${t.sender} IN ('visitor', 'agent', 'bot', 'system')`),
  ],
);

export type ChatConversation = typeof chatConversations.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;
