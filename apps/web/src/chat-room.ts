/**
 * Durable Object `ChatRoom`: satu objek per percakapan live chat (ADR 0033).
 *
 * - Hanya bisa dihubungi lewat binding `CHAT_ROOM` dari Worker situs (pengunjung, setelah token
 *   dicek) atau Worker admin (setelah JWT Access dicek). Peran & percakapan dikirim lewat header
 *   internal; objek terikat ke satu (situs, percakapan) pada pemanggilan pertama.
 * - WebSocket Hibernation API: objek tidak memakan biaya durasi saat semua koneksi diam.
 * - D1 tetap sumber kebenaran: setiap pesan disimpan dulu, baru disiarkan ke semua koneksi.
 */
import { createDb, forSite, siteIdSchema, type SiteId } from '@allweb/db';
import {
  appendMessage,
  CHAT_PROTOCOL,
  getConversation,
  listMessages,
  markAgentRead,
  parseClientMessage,
  ROOM_HEADER,
  SEND_LIMITS,
  takeRate,
  toWire,
  type ChatRole,
  type RateState,
  type ServerMessage,
} from '@allweb/module-chat';
import { DurableObject } from 'cloudflare:workers';
import { z } from 'zod';

interface Room {
  siteId: SiteId;
  conversationId: string;
}
interface Attachment {
  role: ChatRole;
  agent?: string;
  rate?: RateState;
}

const roomSchema = z.object({ siteId: siteIdSchema, conversationId: z.uuid() });
const statusSchema = z.object({ status: z.enum(['open', 'closed']) });

const text = (status: number, body: string): Response =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

export class ChatRoom extends DurableObject<Env> {
  private room: Room | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Ping penjaga koneksi dijawab runtime tanpa membangunkan objek (tanpa biaya durasi).
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  override async fetch(request: Request): Promise<Response> {
    const parsed = roomSchema.safeParse({
      siteId: request.headers.get(ROOM_HEADER.site),
      conversationId: request.headers.get(ROOM_HEADER.conversation),
    });
    if (!parsed.success) return text(400, 'Bad request');
    const room = await this.bind(parsed.data);
    if (!room) return text(409, 'Conflict');

    const { pathname } = new URL(request.url);
    if (pathname === '/connect') {
      const role = request.headers.get(ROOM_HEADER.role);
      if (role !== 'visitor' && role !== 'agent') return text(400, 'Bad request');
      const agent = role === 'agent' ? (request.headers.get(ROOM_HEADER.agent) ?? '') : undefined;
      return this.join(request, room, role, agent);
    }
    if (pathname === '/status' && request.method === 'POST') {
      const body = statusSchema.safeParse(await request.json().catch(() => null));
      if (!body.success) return text(400, 'Bad request');
      this.broadcast({ t: 'status', status: body.data.status });
      return text(200, 'ok');
    }
    return text(404, 'Not found');
  }

  /** Objek terikat ke percakapan pertama yang memakainya; permintaan untuk percakapan lain ditolak. */
  private async bind(wanted: Room): Promise<Room | null> {
    this.room ??= (await this.ctx.storage.get<Room>('room')) ?? null;
    if (!this.room) {
      await this.ctx.storage.put('room', wanted);
      this.room = wanted;
    }
    return this.room.siteId === wanted.siteId && this.room.conversationId === wanted.conversationId
      ? this.room
      : null;
  }

  private async loadRoom(): Promise<Room | null> {
    this.room ??= (await this.ctx.storage.get<Room>('room')) ?? null;
    return this.room;
  }

  private scope(room: Room) {
    return forSite(createDb(this.env.DB), room.siteId);
  }

  private async join(
    request: Request,
    room: Room,
    role: ChatRole,
    agent: string | undefined,
  ): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      return text(426, 'Upgrade required');
    }
    const scope = this.scope(room);
    const conversation = await getConversation(scope, room.conversationId);
    if (!conversation) return text(404, 'Not found');

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, [role]);
    const attachment: Attachment = agent === undefined ? { role } : { role, agent };
    server.serializeAttachment(attachment);

    if (role === 'agent') await markAgentRead(scope, room.conversationId);
    const messages = await listMessages(scope, room.conversationId);
    const presence = this.presence();
    this.send(server, {
      t: 'history',
      status: conversation.status,
      ...presence,
      messages: messages.map(toWire),
    });
    // Kabari pihak lain: admin melihat pengunjung online, pengunjung melihat admin online.
    this.broadcast({ t: 'presence', ...presence });

    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { 'sec-websocket-protocol': CHAT_PROTOCOL },
    });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const attachment = ws.deserializeAttachment() as Attachment | null;
    const room = await this.loadRoom();
    if (!attachment || !room) {
      ws.close(1011, 'room');
      return;
    }
    const message = parseClientMessage(raw);
    if (!message) {
      this.send(ws, { t: 'error', code: 'invalid' });
      return;
    }
    if (message.t === 'ping') {
      this.send(ws, { t: 'pong' });
      return;
    }
    const scope = this.scope(room);
    if (message.t === 'read') {
      if (attachment.role === 'agent') await markAgentRead(scope, room.conversationId);
      return;
    }

    const rate = takeRate(attachment.rate, SEND_LIMITS[attachment.role], Date.now());
    ws.serializeAttachment({ ...attachment, rate: rate.state });
    if (!rate.ok) {
      this.send(ws, { t: 'error', code: 'rate' });
      return;
    }
    try {
      const result = await appendMessage(scope, room.conversationId, {
        sender: attachment.role,
        body: message.body,
        ...(attachment.agent ? { agent: attachment.agent } : {}),
      });
      if (!result.ok) {
        this.send(ws, { t: 'error', code: result.reason === 'full' ? 'full' : 'closed' });
        return;
      }
      this.broadcast({ t: 'msg', m: toWire(result.message) });
    } catch (error) {
      console.error(JSON.stringify({ msg: 'live-chat append failed', error: String(error) }));
      this.send(ws, { t: 'error', code: 'failed' });
    }
  }

  override webSocketClose(ws: WebSocket, code: number): void {
    this.left(ws);
    // Balas penutupan (kode 1005/1006 tidak boleh dikirim ulang).
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {
      // sudah tertutup
    }
  }

  override webSocketError(ws: WebSocket): void {
    this.left(ws);
  }

  /** Seseorang keluar → kabari yang masih tersambung. */
  private left(ws: WebSocket): void {
    this.broadcast({ t: 'presence', ...this.presence(ws) });
  }

  /** Jumlah koneksi admin & pengunjung (tanpa koneksi yang sedang ditutup). */
  private presence(leaving?: WebSocket): { agents: number; visitors: number } {
    const count = (tag: ChatRole) =>
      this.ctx.getWebSockets(tag).filter((s) => s !== leaving).length;
    return { agents: count('agent'), visitors: count('visitor') };
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // koneksi sudah putus; dibersihkan oleh runtime
    }
  }

  private broadcast(message: ServerMessage): void {
    const data = JSON.stringify(message);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(data);
      } catch {
        // abaikan koneksi yang putus
      }
    }
  }
}
