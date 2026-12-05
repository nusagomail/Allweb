<script lang="ts">
  // Percakapan live chat di admin (ADR 0033): WebSocket ke Durable Object percakapan lewat
  // `/sites/<slug>/chat/<id>/socket` (JWT Access dicek Worker admin). Pesan baru dari pengunjung
  // langsung tampil; tab tersembunyi → angka di judul tab + notifikasi browser (bila diizinkan).
  type Sender = 'visitor' | 'agent' | 'bot' | 'system';
  interface Message {
    id: string;
    sender: Sender;
    body: string;
    at: number;
  }
  interface Props {
    socket: string;
    visitor: string;
    status: 'open' | 'closed';
    initial: Message[];
  }
  const { socket: socketPath, visitor, status: initialStatus, initial }: Props = $props();
  const MAX = 1000;

  let messages = $state<Message[]>([]);
  let status = $state<'open' | 'closed'>('open');
  let connection = $state<'connecting' | 'open' | 'reconnecting' | 'offline'>('connecting');
  let visitors = $state(0);
  let draft = $state('');
  let error = $state('');
  let unseen = $state(0);
  let log: HTMLDivElement | undefined = $state();
  let ws: WebSocket | null = null;
  let retries = 0;
  let stopped = false;
  const baseTitle = typeof document === 'undefined' ? '' : document.title;

  const time = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
  const LABEL: Record<Sender, string> = {
    visitor: '',
    agent: 'Admin',
    bot: 'Chatbot',
    system: 'Sistem',
  };
  const ERRORS: Record<string, string> = {
    rate: 'Terlalu cepat. Tunggu sebentar lalu kirim lagi.',
    closed: 'Percakapan sudah ditutup. Buka kembali untuk membalas.',
    full: 'Percakapan sudah mencapai batas 500 pesan.',
    invalid: 'Pesan tidak valid (1–1000 karakter).',
    failed: 'Pesan gagal disimpan. Coba lagi.',
  };

  function scrollDown() {
    queueMicrotask(() => log?.scrollTo({ top: log.scrollHeight }));
  }

  function markRead() {
    if (ws?.readyState === WebSocket.OPEN && !document.hidden) ws.send('{"t":"read"}');
    unseen = 0;
    document.title = baseTitle;
  }

  function connect() {
    const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${scheme}//${location.host}${socketPath}`, ['allweb-chat.v1']);
    ws = socket;
    let ping: ReturnType<typeof setInterval> | undefined;
    socket.onopen = () => {
      retries = 0;
      connection = 'open';
      ping = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) socket.send('{"t":"ping"}');
      }, 30_000);
    };
    socket.onmessage = (event) => {
      onServer(event.data);
    };
    socket.onclose = () => {
      clearInterval(ping);
      if (ws !== socket || stopped) return;
      ws = null;
      if (retries >= 6) {
        connection = 'offline';
        return;
      }
      retries += 1;
      connection = 'reconnecting';
      setTimeout(connect, Math.min(30_000, 1_000 * 2 ** (retries - 1)));
    };
  }

  function toMessage(v: unknown): Message | null {
    const m = v as Record<string, unknown> | null;
    const sender = m?.['sender'];
    if (
      !m ||
      typeof m['id'] !== 'string' ||
      typeof m['body'] !== 'string' ||
      typeof m['at'] !== 'number' ||
      (sender !== 'visitor' && sender !== 'agent' && sender !== 'bot' && sender !== 'system')
    ) {
      return null;
    }
    return { id: m['id'], sender, body: m['body'], at: m['at'] };
  }

  function onServer(data: unknown) {
    if (typeof data !== 'string') return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(data) as Record<string, unknown>;
    } catch {
      return;
    }
    switch (msg['t']) {
      case 'history':
        messages = (Array.isArray(msg['messages']) ? msg['messages'] : []).flatMap(
          (m) => toMessage(m) ?? [],
        );
        status = msg['status'] === 'closed' ? 'closed' : 'open';
        visitors = typeof msg['visitors'] === 'number' ? msg['visitors'] : 0;
        scrollDown();
        break;
      case 'msg': {
        const m = toMessage(msg['m']);
        if (!m || messages.some((x) => x.id === m.id)) return;
        messages = [...messages, m];
        scrollDown();
        if (m.sender === 'visitor') {
          if (document.hidden) {
            unseen += 1;
            document.title = `(${String(unseen)}) ${baseTitle}`;
            if ('Notification' in window && Notification.permission === 'granted') {
              new Notification(`Pesan baru dari ${visitor}`, { body: m.body.slice(0, 120) });
            }
          } else markRead();
        }
        break;
      }
      case 'presence':
        visitors = typeof msg['visitors'] === 'number' ? msg['visitors'] : 0;
        break;
      case 'status':
        status = msg['status'] === 'closed' ? 'closed' : 'open';
        break;
      case 'error':
        error = ERRORS[String(msg['code'])] ?? ERRORS['failed'] ?? '';
        break;
    }
  }

  function send(event: SubmitEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (body === '' || ws?.readyState !== WebSocket.OPEN) return;
    error = '';
    ws.send(JSON.stringify({ t: 'send', body }));
    draft = '';
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      (event.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
    }
  }

  $effect(() => {
    messages = initial;
    status = initialStatus;
    scrollDown();
    connect();
    const onVisible = () => {
      if (!document.hidden) markRead();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisible);
      ws?.close();
    };
  });
</script>

<section class="card chat" aria-labelledby="chat-log-title">
  <div class="head">
    <h2 id="chat-log-title">Percakapan</h2>
    <p class="muted" data-testid="agent-status">
      {connection === 'connecting'
        ? 'Menyambungkan…'
        : connection === 'reconnecting'
          ? 'Koneksi terputus, menyambungkan ulang…'
          : connection === 'offline'
            ? 'Tidak tersambung. Muat ulang halaman.'
            : visitors > 0
              ? 'Pengunjung sedang online'
              : 'Pengunjung tidak sedang membuka situs'}
    </p>
  </div>
  <div class="log" role="log" aria-live="polite" bind:this={log} data-testid="agent-log">
    {#each messages as m (m.id)}
      <div class="msg {m.sender}">
        <span class="who">
          {m.sender === 'visitor' ? visitor : LABEL[m.sender]} · {time.format(m.at)}
        </span>
        <p>{m.body}</p>
      </div>
    {/each}
  </div>
  {#if error}
    <p class="error" role="alert">{error}</p>
  {/if}
  {#if status === 'closed'}
    <p class="muted">Percakapan ditutup. Buka kembali untuk membalas.</p>
  {:else}
    <form onsubmit={send}>
      <label for="agent-reply">Balasan</label>
      <div class="compose">
        <textarea
          id="agent-reply"
          rows="3"
          maxlength={MAX}
          placeholder="Tulis balasan… (Enter kirim, Shift+Enter baris baru)"
          bind:value={draft}
          onkeydown={onKey}></textarea>
        <button
          type="submit"
          class="primary"
          disabled={connection !== 'open' || draft.trim() === ''}
        >
          Kirim
        </button>
      </div>
    </form>
  {/if}
</section>

<style>
  .chat {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.25rem 1rem;
  }
  .head h2,
  .head p {
    margin: 0;
  }
  .log {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    max-height: min(60vh, 36rem);
    min-height: 12rem;
    overflow-y: auto;
    padding: 0.5rem;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--bg);
  }
  .msg {
    max-width: 85%;
    padding: 0.5rem 0.75rem;
    border-radius: 10px;
    background: var(--surface);
    border: 1px solid var(--border);
  }
  .msg.agent {
    align-self: flex-end;
    background: var(--soft);
  }
  .msg.bot {
    opacity: 0.85;
    font-style: italic;
  }
  .msg p {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .who {
    display: block;
    font-size: 0.8rem;
    color: var(--muted);
  }
  .error {
    margin: 0;
    color: var(--danger);
  }
  form label {
    font-weight: 600;
  }
  .compose {
    display: flex;
    gap: 0.5rem;
    align-items: flex-end;
    margin-top: 0.25rem;
  }
  textarea {
    flex: 1;
    min-width: 0;
    resize: vertical;
  }
</style>
