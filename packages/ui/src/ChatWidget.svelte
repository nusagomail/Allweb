<script lang="ts">
  // Widget chat situs. Dua mode dalam satu panel:
  // - Chatbot (ADR 0032): satu pertanyaan per kirim, jawaban teks + tautan sumber.
  // - Live chat (ADR 0033): percakapan realtime dengan admin lewat WebSocket. Bisa dimulai
  //   langsung, atau dialihkan dari chatbot ("Bicara dengan admin", riwayat chatbot ikut).
  // Percakapan live disimpan di localStorage (ID + token) supaya berlanjut di halaman lain.
  interface BotLabels {
    open: string;
    title: string;
    close: string;
    intro: string;
    label: string;
    placeholder: string;
    send: string;
    thinking: string;
    sources: string;
    you: string;
    bot: string;
    error: string;
  }
  interface LiveLabels {
    open: string;
    close: string;
    title: string;
    handoff: string;
    back: string;
    intro: string;
    name: string;
    email: string;
    message: string;
    start: string;
    label: string;
    placeholder: string;
    send: string;
    you: string;
    agent: string;
    bot: string;
    online: string;
    away: string;
    connecting: string;
    reconnecting: string;
    offline: string;
    closed: string;
    restart: string;
    whatsapp: string;
    error: string;
    rate: string;
    full: string;
    unread: string;
  }
  interface Props {
    locale: string;
    /** Chatbot; `null` = tidak tersedia. */
    bot: { endpoint: string; labels: BotLabels } | null;
    /** Live chat; `null` = tidak tersedia. */
    live: {
      endpoint: string;
      socket: string;
      whatsapp: string | null;
      labels: LiveLabels;
    } | null;
  }
  interface Source {
    title: string;
    path: string;
  }
  interface BotEntry {
    id: number;
    role: 'user' | 'bot' | 'error';
    text: string;
    sources: Source[];
  }
  type Sender = 'visitor' | 'agent' | 'bot' | 'system';
  interface LiveMessage {
    id: string;
    sender: Sender;
    body: string;
  }
  type LiveState = 'form' | 'connecting' | 'open' | 'reconnecting' | 'offline' | 'closed';
  interface Stored {
    id: string;
    token: string;
  }

  const { locale, bot, live }: Props = $props();
  const BOT_MAX = 500;
  const LIVE_MAX = 1000;
  const STORE_KEY = 'allweb.livechat';
  const PROTOCOL = 'allweb-chat.v1';

  let open = $state(false);
  // Mode awal: chatbot bila ada (props tidak berubah selama halaman hidup).
  let mode = $state<'bot' | 'live'>('bot');
  let launcher: HTMLButtonElement | undefined = $state();
  let log: HTMLDivElement | undefined = $state();
  let input: HTMLTextAreaElement | undefined = $state();

  // ---- Chatbot ----
  let busy = $state(false);
  let question = $state('');
  let entries = $state<BotEntry[]>([]);
  let nextId = 0;

  // ---- Live chat ----
  let liveState = $state<LiveState>('form');
  let messages = $state<LiveMessage[]>([]);
  let agents = $state(0);
  let draft = $state('');
  let liveError = $state('');
  let starting = $state(false);
  let unread = $state(0);
  let visitorName = $state('');
  let visitorEmail = $state('');
  let socket: WebSocket | null = null;
  let retries = 0;
  let everOpened = false;
  let pingTimer: ReturnType<typeof setInterval> | undefined;
  /** Percakapan aktif di halaman ini (cadangan bila localStorage tidak bisa dipakai). */
  let memory: Stored | null = null;

  const title = $derived(mode === 'bot' && bot ? bot.labels.title : (live?.labels.title ?? ''));
  const launcherLabel = $derived(bot ? bot.labels.open : (live?.labels.open ?? ''));
  const closeLabel = $derived(bot?.labels.close ?? live?.labels.close ?? '');

  /** Hanya path situs ini sendiri (bukan URL luar atau `//host`). */
  const safePath = (p: unknown): p is string =>
    typeof p === 'string' && p.startsWith('/') && !p.startsWith('//');

  function scrollDown() {
    queueMicrotask(() => log?.scrollTo({ top: log.scrollHeight }));
  }

  function toggle(next: boolean) {
    open = next;
    if (next) {
      unread = 0;
      if (mode === 'live') resume();
      queueMicrotask(() => input?.focus());
    } else queueMicrotask(() => launcher?.focus());
  }

  // ---- Chatbot ----
  function push(role: BotEntry['role'], text: string, sources: Source[] = []) {
    entries = [...entries, { id: nextId++, role, text, sources }];
    scrollDown();
  }

  async function ask(event: SubmitEvent) {
    event.preventDefault();
    if (!bot) return;
    const q = question.trim();
    if (q.length < 2 || busy) return;
    push('user', q);
    question = '';
    busy = true;
    try {
      const res = await fetch(bot.endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: q, locale }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        answer?: unknown;
        sources?: unknown;
        error?: unknown;
      };
      if (res.ok && typeof body.answer === 'string') {
        const sources = Array.isArray(body.sources)
          ? (body.sources as { title?: unknown; path?: unknown }[]).flatMap((s) =>
              safePath(s.path) && typeof s.title === 'string'
                ? [{ title: s.title, path: s.path }]
                : [],
            )
          : [];
        push('bot', body.answer, sources);
      } else {
        push('error', typeof body.error === 'string' ? body.error : bot.labels.error);
      }
    } catch {
      push('error', bot.labels.error);
    } finally {
      busy = false;
      queueMicrotask(() => input?.focus());
    }
  }

  // ---- Live chat ----
  function readStored(): Stored | null {
    if (memory) return memory;
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as unknown;
      if (
        raw &&
        typeof raw === 'object' &&
        typeof (raw as Stored).id === 'string' &&
        typeof (raw as Stored).token === 'string'
      ) {
        return raw as Stored;
      }
    } catch {
      // localStorage tidak tersedia
    }
    return null;
  }

  function forget() {
    memory = null;
    try {
      localStorage.removeItem(STORE_KEY);
    } catch {
      // abaikan
    }
  }

  function switchMode(next: 'bot' | 'live') {
    mode = next;
    if (next === 'live') resume();
    queueMicrotask(() => input?.focus());
  }

  /** Lanjutkan percakapan tersimpan (bila ada dan belum tersambung). */
  function resume() {
    if (socket || liveState === 'closed' || liveState === 'offline') return;
    if (readStored()) connect();
  }

  function connect() {
    const stored = readStored();
    if (!live || !stored) {
      liveState = 'form';
      return;
    }
    liveState = retries > 0 ? 'reconnecting' : 'connecting';
    const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${scheme}//${location.host}${live.socket}?c=${encodeURIComponent(stored.id)}`;
    let opened = false;
    const ws = new WebSocket(url, [PROTOCOL, `token.${stored.token}`]);
    socket = ws;
    ws.onopen = () => {
      opened = true;
      everOpened = true;
      retries = 0;
      clearInterval(pingTimer);
      // Menjaga koneksi tetap hidup; dijawab runtime tanpa membangunkan Durable Object.
      pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send('{"t":"ping"}');
      }, 30_000);
    };
    ws.onmessage = (event) => {
      onServer(event.data);
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      clearInterval(pingTimer);
      if (liveState === 'closed') return;
      // Belum pernah tersambung sama sekali (2x): percakapan sudah tidak ada → mulai baru.
      if (!opened && !everOpened && retries >= 1) {
        forget();
        retries = 0;
        messages = [];
        liveState = 'form';
        return;
      }
      if (retries >= 6) {
        liveState = 'offline';
        return;
      }
      retries += 1;
      liveState = 'reconnecting';
      setTimeout(connect, Math.min(30_000, 1_000 * 2 ** (retries - 1)));
    };
  }

  function onServer(data: unknown) {
    if (!live || typeof data !== 'string') return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(data) as Record<string, unknown>;
    } catch {
      return;
    }
    const isSender = (v: unknown): v is Sender =>
      v === 'visitor' || v === 'agent' || v === 'bot' || v === 'system';
    const toMessage = (v: unknown): LiveMessage | null => {
      const m = v as Record<string, unknown> | null;
      return m &&
        typeof m['id'] === 'string' &&
        typeof m['body'] === 'string' &&
        isSender(m['sender'])
        ? { id: m['id'], sender: m['sender'], body: m['body'] }
        : null;
    };
    switch (msg['t']) {
      case 'history': {
        const list = Array.isArray(msg['messages']) ? msg['messages'] : [];
        messages = list.flatMap((m) => toMessage(m) ?? []);
        agents = typeof msg['agents'] === 'number' ? msg['agents'] : 0;
        liveState = msg['status'] === 'closed' ? 'closed' : 'open';
        scrollDown();
        break;
      }
      case 'msg': {
        const m = toMessage(msg['m']);
        if (!m || messages.some((x) => x.id === m.id)) return;
        messages = [...messages, m];
        if (m.sender !== 'visitor' && (!open || mode !== 'live')) unread += 1;
        scrollDown();
        break;
      }
      case 'presence':
        agents = typeof msg['agents'] === 'number' ? msg['agents'] : 0;
        break;
      case 'status':
        liveState = msg['status'] === 'closed' ? 'closed' : 'open';
        break;
      case 'error': {
        const code = msg['code'];
        liveError =
          code === 'rate'
            ? live.labels.rate
            : code === 'full'
              ? live.labels.full
              : code === 'closed'
                ? live.labels.closed
                : live.labels.error;
        if (code === 'closed') liveState = 'closed';
        break;
      }
    }
  }

  /** Riwayat chatbot yang dibawa ke admin (pertanyaan & jawaban saja). */
  function transcript() {
    return entries
      .filter((e) => e.role !== 'error')
      .slice(-6)
      .map((e) => ({ role: e.role === 'user' ? 'user' : 'bot', text: e.text }));
  }

  async function start(event: SubmitEvent) {
    event.preventDefault();
    if (!live || starting) return;
    const message = draft.trim();
    if (message === '') return;
    starting = true;
    liveError = '';
    try {
      const res = await fetch(live.endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          locale,
          message,
          name: visitorName.trim() || undefined,
          email: visitorEmail.trim() || undefined,
          page: location.pathname,
          transcript: transcript(),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        id?: unknown;
        token?: unknown;
        error?: unknown;
      };
      if (res.ok && typeof body.id === 'string' && typeof body.token === 'string') {
        memory = { id: body.id, token: body.token };
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify(memory));
        } catch {
          // tanpa localStorage percakapan tetap jalan di halaman ini (memori)
        }
        draft = '';
        retries = 0;
        everOpened = false;
        connect();
      } else {
        liveError = typeof body.error === 'string' ? body.error : live.labels.error;
      }
    } catch {
      liveError = live.labels.error;
    } finally {
      starting = false;
      queueMicrotask(() => input?.focus());
    }
  }

  function sendLive(event: SubmitEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (body === '' || !socket || socket.readyState !== WebSocket.OPEN) return;
    liveError = '';
    socket.send(JSON.stringify({ t: 'send', body }));
    draft = '';
  }

  function restart() {
    socket?.close();
    socket = null;
    forget();
    messages = [];
    liveError = '';
    retries = 0;
    everOpened = false;
    liveState = 'form';
    queueMicrotask(() => input?.focus());
  }

  function senderLabel(sender: Sender): string {
    if (!live) return '';
    return sender === 'visitor'
      ? live.labels.you
      : sender === 'agent'
        ? live.labels.agent
        : sender === 'bot'
          ? live.labels.bot
          : '';
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape' && open) toggle(false);
  }

  function onInputKey(event: KeyboardEvent) {
    // Enter = kirim, Shift+Enter = baris baru.
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      (event.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
    }
  }

  // Percakapan tersimpan: langsung buka mode live saat panel dibuka, dan tersambung di latar
  // supaya balasan admin terlihat (lencana) walau panel tertutup.
  $effect(() => {
    if (!bot) mode = 'live';
    if (live && readStored()) {
      mode = 'live';
      connect();
    }
    return () => {
      clearInterval(pingTimer);
      socket?.close();
    };
  });
</script>

<svelte:window onkeydown={onKey} />

<div class="chat" data-testid="chat-widget">
  {#if open}
    <section class="panel" aria-labelledby="chat-title" data-testid="chat-panel">
      <header>
        <h2 id="chat-title">{title}</h2>
        <button
          type="button"
          class="icon"
          aria-label={closeLabel}
          title={closeLabel}
          onclick={() => {
            toggle(false);
          }}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
            <path d="M6 6l12 12M18 6L6 18"></path>
          </svg>
        </button>
      </header>

      {#if mode === 'bot' && bot}
        <div class="log" role="log" aria-live="polite" bind:this={log} data-testid="chat-log">
          <p class="intro">{bot.labels.intro}</p>
          {#each entries as entry (entry.id)}
            <div class="msg {entry.role}">
              <span class="who">{entry.role === 'user' ? bot.labels.you : bot.labels.bot}</span>
              <p>{entry.text}</p>
              {#if entry.sources.length > 0}
                <div class="sources">
                  <span>{bot.labels.sources}:</span>
                  <ul>
                    {#each entry.sources as source (source.path)}
                      <li><a href={source.path}>{source.title}</a></li>
                    {/each}
                  </ul>
                </div>
              {/if}
            </div>
          {/each}
          {#if busy}
            <p class="thinking" data-testid="chat-thinking">{bot.labels.thinking}</p>
          {/if}
        </div>
        {#if live}
          <div class="switch">
            <button
              type="button"
              class="link"
              data-testid="chat-handoff"
              onclick={() => {
                switchMode('live');
              }}
            >
              {live.labels.handoff}
            </button>
          </div>
        {/if}
        <form onsubmit={ask}>
          <label for="chat-question" class="visually-hidden">{bot.labels.label}</label>
          <textarea
            id="chat-question"
            rows="2"
            maxlength={BOT_MAX}
            placeholder={bot.labels.placeholder}
            bind:value={question}
            bind:this={input}
            onkeydown={onInputKey}></textarea>
          <button type="submit" class="send" disabled={busy || question.trim().length < 2}>
            {bot.labels.send}
          </button>
        </form>
      {:else if live}
        <div class="log" role="log" aria-live="polite" bind:this={log} data-testid="live-log">
          {#if liveState === 'form'}
            <p class="intro">{live.labels.intro}</p>
          {:else}
            <p class="status" data-testid="live-status">
              {liveState === 'connecting'
                ? live.labels.connecting
                : liveState === 'reconnecting'
                  ? live.labels.reconnecting
                  : liveState === 'offline'
                    ? live.labels.offline
                    : liveState === 'closed'
                      ? live.labels.closed
                      : agents > 0
                        ? live.labels.online
                        : live.labels.away}
            </p>
          {/if}
          {#each messages as m (m.id)}
            <div class="msg {m.sender === 'visitor' ? 'user' : m.sender}">
              {#if senderLabel(m.sender)}<span class="who">{senderLabel(m.sender)}</span>{/if}
              <p>{m.body}</p>
            </div>
          {/each}
          {#if liveError}
            <p class="msg error" role="alert">{liveError}</p>
          {/if}
        </div>

        {#if bot || live.whatsapp}
          <div class="switch">
            {#if bot}
              <button
                type="button"
                class="link"
                onclick={() => {
                  switchMode('bot');
                }}
              >
                {live.labels.back}
              </button>
            {/if}
            {#if live.whatsapp}
              <a class="link" href={live.whatsapp} target="_blank" rel="noopener noreferrer">
                {live.labels.whatsapp}
              </a>
            {/if}
          </div>
        {/if}

        {#if liveState === 'form'}
          <form class="start" onsubmit={start} data-testid="live-start">
            <div class="row">
              <label>
                <span>{live.labels.name}</span>
                <input type="text" maxlength="80" autocomplete="name" bind:value={visitorName} />
              </label>
              <label>
                <span>{live.labels.email}</span>
                <input
                  type="email"
                  maxlength="254"
                  autocomplete="email"
                  bind:value={visitorEmail}
                />
              </label>
            </div>
            <label for="live-first" class="visually-hidden">{live.labels.message}</label>
            <div class="compose">
              <textarea
                id="live-first"
                rows="2"
                maxlength={LIVE_MAX}
                placeholder={live.labels.placeholder}
                bind:value={draft}
                bind:this={input}
                onkeydown={onInputKey}></textarea>
              <button type="submit" class="send" disabled={starting || draft.trim() === ''}>
                {live.labels.start}
              </button>
            </div>
          </form>
        {:else if liveState === 'closed'}
          <div class="actions">
            <button type="button" class="send" onclick={restart}>{live.labels.restart}</button>
          </div>
        {:else}
          <form onsubmit={sendLive}>
            <label for="live-message" class="visually-hidden">{live.labels.label}</label>
            <textarea
              id="live-message"
              rows="2"
              maxlength={LIVE_MAX}
              placeholder={live.labels.placeholder}
              bind:value={draft}
              bind:this={input}
              onkeydown={onInputKey}></textarea>
            <button
              type="submit"
              class="send"
              disabled={liveState !== 'open' || draft.trim() === ''}
            >
              {live.labels.send}
            </button>
          </form>
        {/if}
      {/if}
    </section>
  {/if}
  <button
    type="button"
    class="launcher"
    aria-expanded={open}
    bind:this={launcher}
    onclick={() => {
      toggle(!open);
    }}
  >
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path d="M4 5h16v11H9l-5 4z"></path>
      <path d="M8 9.5h8M8 12.5h5"></path>
    </svg>
    <span>{launcherLabel}</span>
    {#if unread > 0 && live}
      <span class="badge" data-testid="live-unread">
        {unread}<span class="visually-hidden">
          : {live.labels.unread.replace('{count}', String(unread))}
        </span>
      </span>
    {/if}
  </button>
</div>

<style>
  .chat {
    position: fixed;
    inset-inline-end: 1rem;
    inset-block-end: 1rem;
    z-index: 50;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.75rem;
    font-family: var(--font-body);
  }
  svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .launcher {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.75rem;
    padding: 0.5rem 1.1rem 0.5rem 0.9rem;
    border: 0;
    border-radius: 999px;
    background: var(--color-primary);
    color: var(--color-on-primary);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 6px 20px rgb(0 0 0 / 0.18);
  }
  .launcher[aria-expanded='true'] {
    box-shadow: none;
  }
  .badge {
    min-width: 1.4rem;
    padding: 0 0.35rem;
    border-radius: 999px;
    background: var(--color-bg);
    color: var(--color-text);
    font-size: 0.8rem;
    line-height: 1.4rem;
    text-align: center;
  }
  button:focus-visible,
  textarea:focus-visible,
  input:focus-visible,
  a:focus-visible {
    outline: 3px solid var(--color-focus);
    outline-offset: 2px;
  }
  .panel {
    display: flex;
    flex-direction: column;
    width: min(24rem, calc(100vw - 2rem));
    max-height: min(34rem, calc(100dvh - 6rem));
    border: 1px solid var(--color-border);
    border-radius: var(--radius, 12px);
    background: var(--color-bg);
    color: var(--color-text);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.2);
    overflow: hidden;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.75rem 0.75rem 0.75rem 1rem;
    border-block-end: 1px solid var(--color-border);
  }
  h2 {
    margin: 0;
    font-size: 1rem;
    font-family: var(--font-heading);
  }
  .icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.5rem;
    height: 2.5rem;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--color-muted);
    cursor: pointer;
  }
  .icon:hover {
    background: var(--color-surface);
    color: var(--color-text);
  }
  .log {
    flex: 1;
    min-height: 6rem;
    overflow-y: auto;
    padding: 0.75rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .intro,
  .thinking,
  .status {
    margin: 0;
    color: var(--color-muted);
    font-size: 0.875rem;
  }
  .msg {
    max-width: 90%;
    margin: 0;
    padding: 0.5rem 0.75rem;
    border-radius: 10px;
    background: var(--color-surface);
  }
  .msg.user {
    align-self: flex-end;
    background: var(--color-text);
    color: var(--color-bg);
  }
  .msg.bot {
    opacity: 0.85;
  }
  .msg.system {
    align-self: center;
    background: transparent;
    color: var(--color-muted);
    font-size: 0.875rem;
  }
  .msg.error {
    border: 1px solid var(--color-border);
    background: transparent;
  }
  .msg p {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .who {
    display: block;
    font-size: 0.75rem;
    opacity: 0.75;
  }
  .sources {
    margin-block-start: 0.4rem;
    font-size: 0.875rem;
  }
  .sources ul {
    margin: 0.15rem 0 0;
    padding-inline-start: 1.1rem;
  }
  .sources a {
    color: inherit;
  }
  .switch {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.25rem 1rem;
    padding: 0.4rem 1rem;
    border-block-start: 1px solid var(--color-border);
  }
  .link {
    display: inline-flex;
    align-items: center;
    min-height: 2.25rem;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-link, var(--color-primary));
    font: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }
  form,
  .actions {
    display: flex;
    gap: 0.5rem;
    align-items: flex-end;
    padding: 0.75rem;
    border-block-start: 1px solid var(--color-border);
  }
  form.start {
    flex-direction: column;
    align-items: stretch;
  }
  .row {
    display: grid;
    gap: 0.5rem;
  }
  .row label {
    display: grid;
    gap: 0.2rem;
    font-size: 0.8rem;
    color: var(--color-muted);
  }
  .compose {
    display: flex;
    gap: 0.5rem;
    align-items: flex-end;
  }
  textarea,
  input {
    flex: 1;
    min-width: 0;
    padding: 0.5rem 0.6rem;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-bg);
    color: var(--color-text);
    font: inherit;
  }
  input {
    min-height: 2.5rem;
  }
  textarea {
    resize: none;
  }
  .send {
    min-height: 2.75rem;
    padding: 0 1rem;
    border: 0;
    border-radius: 8px;
    background: var(--color-primary);
    color: var(--color-on-primary);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .send:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @media (max-width: 30rem) {
    .chat {
      inset-inline: 0.75rem;
      inset-block-end: 0.75rem;
    }
    .panel {
      width: 100%;
    }
  }
  @media print {
    .chat {
      display: none;
    }
  }
</style>
