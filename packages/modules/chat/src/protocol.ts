/**
 * Protokol WebSocket live chat (ADR 0033). Pesan JSON kecil; semua frame dari klien divalidasi.
 *
 * Klien → server: `send` (kirim pesan), `read` (admin: tandai dibaca), `ping`.
 * Server → klien: `history`, `msg`, `presence` (jumlah admin online), `status`, `error`, `pong`.
 */
import type { ChatMessage, ChatSender, ChatStatus } from '@allweb/db';
import { z } from 'zod';

import { LIVE_CHAT_LIMITS, messageText } from './schema';

export type ChatRole = 'visitor' | 'agent';

const clientMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('send'), body: messageText }),
  z.object({ t: z.literal('read') }),
  z.object({ t: z.literal('ping') }),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

/** Frame mentah → pesan klien; `null` bila terlalu besar, bukan JSON, atau tidak sah. */
export function parseClientMessage(raw: string | ArrayBuffer): ClientMessage | null {
  if (typeof raw !== 'string') return null;
  if (raw.length > LIVE_CHAT_LIMITS.frameBytes) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = clientMessageSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/** Pesan seperti yang dilihat klien. Email admin tidak pernah dikirim. */
export interface WireMessage {
  id: string;
  sender: ChatSender;
  body: string;
  at: number;
}
export type ErrorCode = 'invalid' | 'rate' | 'closed' | 'full' | 'failed' | 'forbidden';
export type ServerMessage =
  | {
      t: 'history';
      status: ChatStatus;
      agents: number;
      visitors: number;
      messages: WireMessage[];
    }
  | { t: 'msg'; m: WireMessage }
  | { t: 'presence'; agents: number; visitors: number }
  | { t: 'status'; status: ChatStatus }
  | { t: 'error'; code: ErrorCode }
  | { t: 'pong' };

export const toWire = (
  m: Pick<ChatMessage, 'id' | 'sender' | 'body' | 'createdAt'>,
): WireMessage => ({
  id: m.id,
  sender: m.sender,
  body: m.body,
  at: m.createdAt.getTime(),
});

/** Batas pesan per koneksi per menit. */
export const SEND_LIMITS: Record<ChatRole, number> = { visitor: 20, agent: 60 };
export const RATE_WINDOW_MS = 60_000;

export interface RateState {
  start: number;
  n: number;
}

/** Jendela tetap per menit. Mengembalikan state baru dan apakah pesan boleh dikirim. */
export function takeRate(
  state: RateState | undefined,
  limit: number,
  now: number,
): { ok: boolean; state: RateState } {
  const current = state && now - state.start < RATE_WINDOW_MS ? state : { start: now, n: 0 };
  if (current.n >= limit) return { ok: false, state: current };
  return { ok: true, state: { start: current.start, n: current.n + 1 } };
}

/**
 * Header internal dari Worker pemanggil (situs / admin) ke Durable Object `ChatRoom`.
 * Objek tidak bisa dihubungi dari internet, hanya lewat binding setelah pemanggil memeriksa
 * token pengunjung atau JWT Access admin.
 */
export const ROOM_HEADER = {
  role: 'x-chat-role',
  site: 'x-chat-site',
  conversation: 'x-chat-conversation',
  agent: 'x-chat-agent',
} as const;
