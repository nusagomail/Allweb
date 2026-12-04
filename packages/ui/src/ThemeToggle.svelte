<script lang="ts">
  // Pilihan mode warna: Sistem / Terang / Gelap (ADR 0002).
  // Server selalu merender "Sistem"; setelah hidrasi, status dibaca dari <html data-theme>
  // yang sudah dipasang skrip init di <head> (jadi tidak ada flash).
  type Mode = 'system' | 'light' | 'dark';
  interface Props {
    label: string;
    labels: Record<Mode, string>;
  }
  const { label, labels }: Props = $props();
  const modes: Mode[] = ['system', 'light', 'dark'];
  const ONE_YEAR = 60 * 60 * 24 * 365;

  let current = $state<Mode>('system');

  $effect(() => {
    const attr = document.documentElement.getAttribute('data-theme');
    current = attr === 'light' || attr === 'dark' ? attr : 'system';
  });

  function choose(mode: Mode) {
    current = mode;
    const root = document.documentElement;
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    if (mode === 'system') {
      root.removeAttribute('data-theme');
      document.cookie = `theme=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
    } else {
      root.setAttribute('data-theme', mode);
      document.cookie = `theme=${mode}; Path=/; Max-Age=${String(ONE_YEAR)}; SameSite=Lax${secure}`;
    }
  }
</script>

<div class="theme-toggle" role="group" aria-label={label} data-testid="theme-toggle">
  {#each modes as mode (mode)}
    <button
      type="button"
      aria-pressed={current === mode}
      aria-label={labels[mode]}
      title={labels[mode]}
      data-mode={mode}
      onclick={() => {
        choose(mode);
      }}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
        {#if mode === 'system'}
          <rect x="3" y="4" width="18" height="12" rx="2"></rect>
          <path d="M8 20h8M12 16v4"></path>
        {:else if mode === 'light'}
          <circle cx="12" cy="12" r="4"></circle>
          <path
            d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
          ></path>
        {:else}
          <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"></path>
        {/if}
      </svg>
    </button>
  {/each}
</div>

<style>
  /* Kapsul tiga ikon (Sistem / Terang / Gelap); nama tiap tombol tetap teks lewat aria-label. */
  .theme-toggle {
    display: inline-flex;
    padding: 0.1875rem;
    border: 1px solid var(--color-border);
    border-radius: 999px;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.375rem;
    height: 2.375rem;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--color-muted);
    cursor: pointer;
    transition:
      background-color 150ms ease,
      color 150ms ease;
  }
  button:hover {
    color: var(--color-text);
    background: var(--color-surface);
  }
  button[aria-pressed='true'] {
    background: var(--color-text);
    color: var(--color-bg);
  }
  button:focus-visible {
    outline: 3px solid var(--color-focus);
    outline-offset: 1px;
  }
  svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  @media (prefers-reduced-motion: reduce) {
    button {
      transition: none;
    }
  }
</style>
