<script lang="ts">
  // Island contoh: membuktikan integrasi Svelte + hidrasi berjalan.
  // `template` berasal dari kamus i18n server, mis. "diklik {count} kali".
  const { template }: { template: string } = $props();
  let clicks = $state(0);
  const label = $derived(template.replace('{count}', String(clicks)));
</script>

<button type="button" onclick={() => (clicks += 1)} data-testid="hello-island">
  {label}
</button>
