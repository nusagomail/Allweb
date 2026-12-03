<script lang="ts">
  // Island contoh: membuktikan integrasi Svelte + hidrasi berjalan di admin.
  let clicks = $state(0);
</script>

<button type="button" onclick={() => (clicks += 1)} data-testid="hello-island">
  Islands aktif: diklik {clicks} kali
</button>
