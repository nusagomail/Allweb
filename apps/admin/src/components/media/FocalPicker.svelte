<script lang="ts">
  import { onMount, untrack } from 'svelte';

  /**
   * Titik fokus gambar (persen). Tanpa JavaScript: dua kolom angka biasa (ikut terkirim
   * bersama form). Dengan JavaScript: klik/ketuk gambar untuk memindah titik.
   */
  interface Props {
    src: string;
    x: number;
    y: number;
  }
  const { src, x: x0, y: y0 }: Props = $props();
  // Nilai awal saja; setelah itu titik diubah pengguna.
  let x = $state(untrack(() => x0));
  let y = $state(untrack(() => y0));
  // Titik hanya digambar setelah hidrasi: atribut style dari SSR diblokir CSP (ADR 0012),
  // sedangkan gaya yang dipasang lewat DOM diizinkan.
  let mounted = $state(false);
  onMount(() => {
    mounted = true;
  });

  const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

  function pick(e: MouseEvent) {
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    x = clamp(((e.clientX - r.left) / r.width) * 100);
    y = clamp(((e.clientY - r.top) / r.height) * 100);
  }
</script>

<fieldset class="focal" data-testid="focal-picker">
  <legend>Titik fokus</legend>
  <p class="muted">
    Bagian gambar yang tetap terlihat saat gambar dipotong (mis. di HP). Klik pada gambar, atau isi
    angka 0–100.
  </p>
  <button type="button" class="stage" onclick={pick} aria-label="Pilih titik fokus pada gambar">
    <img {src} alt="" />
    {#if mounted}
      <span class="dot" style:left={`${String(x)}%`} style:top={`${String(y)}%`} aria-hidden="true"
      ></span>
    {/if}
  </button>
  <div class="nums">
    <label>
      <span>Kiri–kanan (%)</span>
      <input type="number" name="focalX" min="0" max="100" step="1" bind:value={x} required />
    </label>
    <label>
      <span>Atas–bawah (%)</span>
      <input type="number" name="focalY" min="0" max="100" step="1" bind:value={y} required />
    </label>
  </div>
</fieldset>

<style>
  .focal {
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 0.75rem 1rem 1rem;
    display: grid;
    gap: 0.6rem;
    min-width: 0;
  }
  p {
    margin: 0;
  }
  .stage {
    position: relative;
    display: block;
    width: fit-content;
    max-width: 100%;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 8px;
    overflow: hidden;
    background: repeating-conic-gradient(var(--bg) 0% 25%, var(--surface) 0% 50%) 50% / 16px 16px;
    cursor: crosshair;
  }
  .stage img {
    display: block;
    max-width: 100%;
    max-height: 22rem;
    height: auto;
  }
  .dot {
    position: absolute;
    width: 1.25rem;
    height: 1.25rem;
    margin: -0.625rem 0 0 -0.625rem;
    border-radius: 50%;
    border: 3px solid #fff;
    box-shadow:
      0 0 0 2px #000,
      0 2px 6px rgb(0 0 0 / 0.5);
    pointer-events: none;
  }
  .nums {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }
  label {
    display: grid;
    gap: 0.2rem;
  }
  input {
    width: 8rem;
  }
</style>
