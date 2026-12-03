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
      data-mode={mode}
      onclick={() => {
        choose(mode);
      }}
    >
      {labels[mode]}
    </button>
  {/each}
</div>

<style>
  .theme-toggle {
    display: inline-flex;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    overflow: hidden;
  }
  button {
    font: inherit;
    font-size: 0.875rem;
    min-height: 2.75rem;
    padding: 0 0.75rem;
    border: 0;
    background: transparent;
    color: var(--color-text);
    cursor: pointer;
  }
  button[aria-pressed='true'] {
    background: var(--color-primary);
    color: var(--color-on-primary);
  }
  button:focus-visible {
    outline: 3px solid var(--color-focus);
    outline-offset: -3px;
  }
</style>
