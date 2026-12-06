<script lang="ts">
  /**
   * Deskripsi produk (rich text) di dalam form biasa: editor Tiptap menulis JSON ke input
   * tersembunyi `description`. Tanpa JavaScript, input ini tidak ada dan server
   * mempertahankan deskripsi lama (ADR 0035).
   */
  import { untrack } from 'svelte';

  import RichTextEditor from '../editor/RichTextEditor.svelte';

  interface Props {
    value: unknown;
  }

  const { value }: Props = $props();
  // Nilai awal saja; selanjutnya diperbarui oleh editor.
  let json = $state(untrack(() => JSON.stringify(value ?? { type: 'doc', content: [] })));
</script>

<span id="product-description-label" class="label">Deskripsi</span>
<RichTextEditor
  id="product-description"
  labelledby="product-description-label"
  {value}
  onchange={(doc) => {
    json = JSON.stringify(doc);
  }}
/>
<input type="hidden" name="description" value={json} />

<style>
  .label {
    font-weight: 600;
  }
</style>
