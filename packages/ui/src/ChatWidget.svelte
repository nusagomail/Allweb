<script lang="ts">
  // Widget chatbot situs (ADR 0032). Tombol "Tanya kami" di pojok; panel percakapan satu
  // pertanyaan per kirim (tanpa riwayat ke server). Jawaban teks biasa + tautan sumber.
  interface Labels {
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
  interface Props {
    endpoint: string;
    locale: string;
    labels: Labels;
  }
  interface Source {
    title: string;
    path: string;
  }
  interface Entry {
    id: number;
    role: 'user' | 'bot' | 'error';
    text: string;
    sources: Source[];
  }

  const { endpoint, locale, labels }: Props = $props();
  const MAX = 500;

  let open = $state(false);
  let busy = $state(false);
  let question = $state('');
  let entries = $state<Entry[]>([]);
  let nextId = 0;
  let input: HTMLTextAreaElement | undefined = $state();
  let launcher: HTMLButtonElement | undefined = $state();
  let log: HTMLDivElement | undefined = $state();

  /** Hanya path situs ini sendiri (bukan URL luar atau `//host`). */
  const safePath = (p: unknown): p is string =>
    typeof p === 'string' && p.startsWith('/') && !p.startsWith('//');

  function toggle(next: boolean) {
    open = next;
    if (next) queueMicrotask(() => input?.focus());
    else queueMicrotask(() => launcher?.focus());
  }

  function push(role: Entry['role'], text: string, sources: Source[] = []) {
    entries = [...entries, { id: nextId++, role, text, sources }];
    queueMicrotask(() => log?.scrollTo({ top: log.scrollHeight }));
  }

  async function ask(event: SubmitEvent) {
    event.preventDefault();
    const q = question.trim();
    if (q.length < 2 || busy) return;
    push('user', q);
    question = '';
    busy = true;
    try {
      const res = await fetch(endpoint, {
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
        push('error', typeof body.error === 'string' ? body.error : labels.error);
      }
    } catch {
      push('error', labels.error);
    } finally {
      busy = false;
      queueMicrotask(() => input?.focus());
    }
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
</script>

<svelte:window onkeydown={onKey} />

<div class="chat" data-testid="chat-widget">
  {#if open}
    <section class="panel" aria-labelledby="chat-title" data-testid="chat-panel">
      <header>
        <h2 id="chat-title">{labels.title}</h2>
        <button
          type="button"
          class="icon"
          aria-label={labels.close}
          title={labels.close}
          onclick={() => {
            toggle(false);
          }}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
            <path d="M6 6l12 12M18 6L6 18"></path>
          </svg>
        </button>
      </header>
      <div class="log" role="log" aria-live="polite" bind:this={log} data-testid="chat-log">
        <p class="intro">{labels.intro}</p>
        {#each entries as entry (entry.id)}
          <div class="msg {entry.role}">
            <span class="who">{entry.role === 'user' ? labels.you : labels.bot}</span>
            <p>{entry.text}</p>
            {#if entry.sources.length > 0}
              <div class="sources">
                <span>{labels.sources}:</span>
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
          <p class="thinking" data-testid="chat-thinking">{labels.thinking}</p>
        {/if}
      </div>
      <form onsubmit={ask}>
        <label for="chat-question" class="visually-hidden">{labels.label}</label>
        <textarea
          id="chat-question"
          rows="2"
          maxlength={MAX}
          placeholder={labels.placeholder}
          bind:value={question}
          bind:this={input}
          onkeydown={onInputKey}></textarea>
        <button type="submit" class="send" disabled={busy || question.trim().length < 2}>
          {labels.send}
        </button>
      </form>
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
    <span>{labels.open}</span>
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
  button:focus-visible,
  textarea:focus-visible,
  a:focus-visible {
    outline: 3px solid var(--color-focus);
    outline-offset: 2px;
  }
  .panel {
    display: flex;
    flex-direction: column;
    width: min(24rem, calc(100vw - 2rem));
    max-height: min(32rem, calc(100dvh - 6rem));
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
    overflow-y: auto;
    padding: 0.75rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .intro,
  .thinking {
    margin: 0;
    color: var(--color-muted);
    font-size: 0.875rem;
  }
  .msg {
    max-width: 90%;
    padding: 0.5rem 0.75rem;
    border-radius: 10px;
    background: var(--color-surface);
  }
  .msg.user {
    align-self: flex-end;
    background: var(--color-text);
    color: var(--color-bg);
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
  form {
    display: flex;
    gap: 0.5rem;
    align-items: flex-end;
    padding: 0.75rem;
    border-block-start: 1px solid var(--color-border);
  }
  textarea {
    flex: 1;
    min-width: 0;
    resize: none;
    padding: 0.5rem 0.6rem;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-bg);
    color: var(--color-text);
    font: inherit;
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
