/**
 * Percakapan & pesan live chat (ADR 0033). Semua query lewat `SiteScope` (`forSite`), jadi
 * percakapan situs lain tidak pernah terbaca/terubah walau ID-nya diketahui.
 * Inbox gabungan semua situs ada di `@allweb/db` (`listChatInbox`, query platform).
 */
import {
  chatConversations,
  chatMessages,
  newId,
  type ChatConversation,
  type ChatMessage,
  type ChatOrigin,
  type ChatSender,
  type ChatStatus,
  type SiteScope,
} from '@allweb/db';
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';

import { LIVE_CHAT_LIMITS, type StartChatInput } from './schema';
import { hashToken, sameHash } from './token';

export const PREVIEW_LENGTH = 140;
const preview = (body: string): string => {
  const flat = body.replace(/\s+/g, ' ').trim();
  return flat.length > PREVIEW_LENGTH ? `${flat.slice(0, PREVIEW_LENGTH - 1)}…` : flat;
};

/** Belum dibaca admin: terbuka & ada pesan pengunjung setelah terakhir dibaca. */
export function isUnread(
  c: Pick<ChatConversation, 'status' | 'visitorLastAt' | 'agentReadAt'>,
): boolean {
  if (c.status !== 'open' || !c.visitorLastAt) return false;
  return c.visitorLastAt.getTime() > (c.agentReadAt?.getTime() ?? 0);
}

/**
 * Mulai percakapan: simpan percakapan, riwayat chatbot (bila dialihkan), lalu pesan pertama
 * pengunjung. `tokenHash` = hash token yang dikirim ke browser pengunjung.
 */
export async function startConversation(
  scope: SiteScope,
  input: StartChatInput,
  tokenHash: string,
  now = new Date(),
): Promise<ChatConversation> {
  const transcript = (input.transcript ?? []).slice(-LIVE_CHAT_LIMITS.transcriptEntries);
  const origin: ChatOrigin = transcript.length > 0 ? 'bot' : 'widget';
  const id = newId();
  // Urutan waktu: riwayat chatbot sedikit sebelum pesan pertama (selisih 1 ms per entri).
  const base = now.getTime() - transcript.length;
  const messages = [
    ...transcript.map((e, i) => ({
      id: newId(),
      conversationId: id,
      sender: e.role === 'user' ? ('visitor' as const) : ('bot' as const),
      body: e.text,
      createdAt: new Date(base + i),
    })),
    {
      id: newId(),
      conversationId: id,
      sender: 'visitor' as ChatSender,
      body: input.message,
      createdAt: now,
    },
  ];
  const [conversation] = await scope.insert(chatConversations, {
    id,
    status: 'open',
    visitorName: input.name === undefined || input.name === '' ? null : input.name,
    visitorEmail: input.email ?? null,
    locale: input.locale,
    pagePath: input.page,
    origin,
    tokenHash,
    messageCount: messages.length,
    lastMessageAt: now,
    lastPreview: preview(input.message),
    lastSender: 'visitor',
    visitorLastAt: now,
    createdAt: now,
    updatedAt: now,
  });
  await scope.insert(chatMessages, messages);
  if (!conversation) throw new Error('Percakapan gagal disimpan');
  return conversation;
}

export async function getConversation(
  scope: SiteScope,
  id: string,
): Promise<ChatConversation | null> {
  return scope.findFirst(chatConversations, eq(chatConversations.id, id));
}

/** Percakapan milik pengunjung pemegang `token` (dibandingkan lewat hash). */
export async function findVisitorConversation(
  scope: SiteScope,
  id: string,
  token: string,
): Promise<ChatConversation | null> {
  const conversation = await getConversation(scope, id);
  if (!conversation) return null;
  return sameHash(conversation.tokenHash, await hashToken(token)) ? conversation : null;
}

/** Pesan terakhir (maks `limit`), urut dari yang terlama. */
export async function listMessages(
  scope: SiteScope,
  conversationId: string,
  limit: number = LIVE_CHAT_LIMITS.history,
): Promise<ChatMessage[]> {
  const rows = await scope.findMany(chatMessages, eq(chatMessages.conversationId, conversationId), {
    orderBy: [desc(chatMessages.createdAt), desc(sql`rowid`)],
    limit,
  });
  return rows.reverse();
}

export type AppendResult =
  { ok: true; message: ChatMessage } | { ok: false; reason: 'not_found' | 'closed' | 'full' };

/** Tambah pesan & perbarui ringkasan percakapan (untuk inbox). */
export async function appendMessage(
  scope: SiteScope,
  conversationId: string,
  input: { sender: ChatSender; body: string; agent?: string },
  now = new Date(),
): Promise<AppendResult> {
  const conversation = await getConversation(scope, conversationId);
  if (!conversation) return { ok: false, reason: 'not_found' };
  if (conversation.status !== 'open') return { ok: false, reason: 'closed' };
  if (conversation.messageCount >= LIVE_CHAT_LIMITS.messagesPerConversation) {
    return { ok: false, reason: 'full' };
  }
  const [message] = await scope.insert(chatMessages, {
    id: newId(),
    conversationId,
    sender: input.sender,
    body: input.body,
    agent: input.sender === 'agent' ? (input.agent ?? null) : null,
    createdAt: now,
  });
  if (!message) return { ok: false, reason: 'not_found' };
  await scope.update(
    chatConversations,
    {
      messageCount: sql`${chatConversations.messageCount} + 1` as unknown as number,
      lastMessageAt: now,
      lastPreview: preview(input.body),
      lastSender: input.sender,
      ...(input.sender === 'visitor' ? { visitorLastAt: now } : {}),
      // Admin yang membalas otomatis sudah membaca semua pesan sebelumnya.
      ...(input.sender === 'agent' ? { agentReadAt: now } : {}),
    },
    eq(chatConversations.id, conversationId),
  );
  return { ok: true, message };
}

export async function markAgentRead(scope: SiteScope, id: string, now = new Date()): Promise<void> {
  await scope.update(chatConversations, { agentReadAt: now }, eq(chatConversations.id, id));
}

/** Tutup / buka kembali. `true` bila percakapan ada di situs ini. */
export async function setConversationStatus(
  scope: SiteScope,
  id: string,
  status: ChatStatus,
): Promise<boolean> {
  const rows = await scope.update(chatConversations, { status }, eq(chatConversations.id, id));
  return rows.length > 0;
}

export async function deleteConversation(scope: SiteScope, id: string): Promise<boolean> {
  const rows = await scope.delete(chatConversations, eq(chatConversations.id, id));
  return rows.length > 0;
}

export async function listSiteConversations(
  scope: SiteScope,
  status: ChatStatus,
  limit = 200,
): Promise<ChatConversation[]> {
  return scope.findMany(chatConversations, eq(chatConversations.status, status), {
    orderBy: [desc(chatConversations.lastMessageAt), desc(sql`rowid`)],
    limit,
  });
}

/** Jumlah percakapan per status + yang belum dibaca. */
export async function countSiteConversations(
  scope: SiteScope,
): Promise<{ open: number; closed: number; unread: number }> {
  const [open, closed, unread] = await Promise.all([
    scope.count(chatConversations, eq(chatConversations.status, 'open')),
    scope.count(chatConversations, eq(chatConversations.status, 'closed')),
    scope.count(
      chatConversations,
      and(
        eq(chatConversations.status, 'open'),
        isNotNull(chatConversations.visitorLastAt),
        sql`${chatConversations.visitorLastAt} > coalesce(${chatConversations.agentReadAt}, 0)`,
      ),
    ),
  ]);
  return { open, closed, unread };
}
