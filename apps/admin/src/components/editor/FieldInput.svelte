<script lang="ts">
  /**
   * Satu isian formulir blok (rekursif untuk grup & daftar). Data diubah langsung di objek
   * induk (`data[field.key]`), jadi seluruh blok tetap satu objek reaktif.
   */
  import FieldInput from './FieldInput.svelte';
  import type { Data, FieldSpec, MediaOption } from './types';

  interface Props {
    field: FieldSpec;
    data: Data;
    media: MediaOption[];
    /** Prefix id unik untuk <label for>. */
    idPrefix: string;
    onchange: () => void;
  }

  const { field, data = $bindable(), media, idPrefix, onchange }: Props = $props();
  const id = $derived(`${idPrefix}-${field.key}`);
  const images = $derived(media.filter((m) => m.kind === 'image'));
  const videos = $derived(media.filter((m) => m.kind === 'video'));

  const asString = (v: unknown): string =>
    typeof v === 'string' || typeof v === 'number' ? String(v) : '';
  const asData = (v: unknown): Data =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {};
  const asList = (v: unknown): Data[] => (Array.isArray(v) ? (v as Data[]) : []);

  function setText(value: string) {
    // Isian opsional yang dikosongkan dihapus (schema menolak string kosong).
    if (value.trim() === '' && !('required' in field && field.required))
      Reflect.deleteProperty(data, field.key);
    else data[field.key] = value;
    onchange();
  }

  function setSelect(value: string) {
    if (field.kind !== 'select') return;
    const option = field.options.find((o) => String(o.value) === value);
    data[field.key] = option ? option.value : value;
    onchange();
  }

  function setNumber(value: string) {
    const n = Number(value);
    const step = field.kind === 'number' ? (field.step ?? 1) : 1;
    if (value === '' || !Number.isFinite(n)) Reflect.deleteProperty(data, field.key);
    else data[field.key] = step < 1 ? n : Math.trunc(n);
    onchange();
  }

  function setImage(mediaId: string) {
    if (!mediaId) Reflect.deleteProperty(data, field.key);
    else data[field.key] = { ...asData(data[field.key]), mediaId };
    onchange();
  }

  function setVideo(mediaId: string) {
    if (!mediaId) Reflect.deleteProperty(data, field.key);
    else data[field.key] = { mediaId };
    onchange();
  }

  function setCaption(item: Data, caption: string) {
    if (caption.trim()) item['caption'] = caption;
    else Reflect.deleteProperty(item, 'caption');
    onchange();
  }

  function setImageAlt(alt: string) {
    const current = asData(data[field.key]);
    if (!current['mediaId']) return;
    const next: Data = { mediaId: current['mediaId'] };
    if (alt.trim()) next['alt'] = alt;
    data[field.key] = next;
    onchange();
  }

  function ensureGroup(): Data {
    const current = data[field.key];
    if (current && typeof current === 'object' && !Array.isArray(current)) return current as Data;
    const created: Data = {};
    data[field.key] = created;
    return data[field.key] as Data;
  }

  function list(): Data[] {
    if (!Array.isArray(data[field.key])) data[field.key] = [];
    return data[field.key] as Data[];
  }

  function addItem() {
    list().push(field.kind === 'imageList' ? { mediaId: images[0]?.id ?? '' } : {});
    onchange();
  }
  function removeItem(index: number) {
    list().splice(index, 1);
    onchange();
  }
  function moveItem(index: number, delta: number) {
    const items = list();
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const [item] = items.splice(index, 1);
    if (item) items.splice(target, 0, item);
    onchange();
  }
</script>

{#if field.kind === 'text' || field.kind === 'href'}
  <div class="field">
    <label for={id}>
      {field.label}{#if field.required}<span aria-hidden="true">&nbsp;*</span>{/if}
    </label>
    <input
      {id}
      type="text"
      value={asString(data[field.key])}
      maxlength={field.kind === 'text' ? field.max : 2000}
      required={field.required ?? false}
      oninput={(e) => setText(e.currentTarget.value)}
    />
    {#if field.kind === 'href'}
      <small>Contoh: /tentang, #kontak, https://contoh.id, mailto:halo@contoh.id</small>
    {:else if field.hint}
      <small>{field.hint}</small>
    {/if}
  </div>
{:else if field.kind === 'textarea'}
  <div class="field">
    <label for={id}>
      {field.label}{#if field.required}<span aria-hidden="true">&nbsp;*</span>{/if}
    </label>
    <textarea
      {id}
      rows="3"
      maxlength={field.max}
      required={field.required ?? false}
      value={asString(data[field.key])}
      oninput={(e) => setText(e.currentTarget.value)}></textarea>
  </div>
{:else if field.kind === 'number'}
  <div class="field">
    <label for={id}>{field.label}</label>
    <input
      {id}
      type="number"
      min={field.min}
      max={field.max}
      step={field.step ?? 1}
      value={asString(data[field.key])}
      aria-describedby={field.hint ? `${id}-hint` : undefined}
      oninput={(e) => setNumber(e.currentTarget.value)}
    />
    {#if field.hint}<small id={`${id}-hint`} class="muted">{field.hint}</small>{/if}
  </div>
{:else if field.kind === 'select'}
  <div class="field">
    <label for={id}>{field.label}</label>
    <select
      {id}
      value={asString(data[field.key] ?? field.options[0]?.value)}
      onchange={(e) => setSelect(e.currentTarget.value)}
    >
      {#each field.options as option (option.value)}
        <option value={String(option.value)}>{option.label}</option>
      {/each}
    </select>
  </div>
{:else if field.kind === 'image'}
  {@const ref = asData(data[field.key])}
  <div class="field">
    <label for={id}>
      {field.label}{#if field.required}<span aria-hidden="true">&nbsp;*</span>{/if}
    </label>
    <select {id} value={asString(ref['mediaId'])} onchange={(e) => setImage(e.currentTarget.value)}>
      <option value="">{field.required ? '— pilih gambar —' : '— tanpa gambar —'}</option>
      {#each images as m (m.id)}
        <option value={m.id}>{m.label}</option>
      {/each}
    </select>
    {#if ref['mediaId']}
      <label class="sub" for={`${id}-alt`}>
        Teks alternatif (opsional, mengganti bawaan media)
      </label>
      <input
        id={`${id}-alt`}
        type="text"
        maxlength="300"
        value={asString(ref['alt'])}
        oninput={(e) => setImageAlt(e.currentTarget.value)}
      />
    {/if}
  </div>
{:else if field.kind === 'video'}
  {@const ref = asData(data[field.key])}
  <div class="field">
    <label for={id}>
      {field.label}{#if field.required}<span aria-hidden="true">&nbsp;*</span>{/if}
    </label>
    <select {id} value={asString(ref['mediaId'])} onchange={(e) => setVideo(e.currentTarget.value)}>
      <option value="">— pilih video —</option>
      {#each videos as m (m.id)}
        <option value={m.id}>{m.label}</option>
      {/each}
    </select>
    {#if videos.length === 0}
      <small>Belum ada video. Unggah MP4/WebM di menu Media dulu.</small>
    {/if}
  </div>
{:else if field.kind === 'checkbox'}
  <div class="field check">
    <label>
      <input
        type="checkbox"
        checked={data[field.key] !== false}
        onchange={(e) => {
          data[field.key] = e.currentTarget.checked;
          onchange();
        }}
      />
      {field.label}
    </label>
    {#if field.hint}<small>{field.hint}</small>{/if}
  </div>
{:else if field.kind === 'group'}
  {@const group = ensureGroup()}
  <fieldset class="group">
    <legend>{field.label}</legend>
    {#each field.fields as sub (sub.key)}
      <FieldInput field={sub} data={group} {media} idPrefix={id} {onchange} />
    {/each}
  </fieldset>
{:else if field.kind === 'list'}
  {@const items = asList(data[field.key])}
  <fieldset class="group">
    <legend>{field.label}</legend>
    {#each items as item, index (item)}
      <div class="item">
        <div class="item-head">
          <strong>{field.itemLabel} {index + 1}</strong>
          <span class="tools">
            <button
              type="button"
              onclick={() => moveItem(index, -1)}
              disabled={index === 0}
              aria-label={`Naikkan ${field.itemLabel} ${index + 1}`}
            >
              ↑
            </button>
            <button
              type="button"
              onclick={() => moveItem(index, 1)}
              disabled={index === items.length - 1}
              aria-label={`Turunkan ${field.itemLabel} ${index + 1}`}
            >
              ↓
            </button>
            <button
              type="button"
              onclick={() => removeItem(index)}
              disabled={items.length <= field.min}
              aria-label={`Hapus ${field.itemLabel} ${index + 1}`}
            >
              Hapus
            </button>
          </span>
        </div>
        {#each field.fields as sub (sub.key)}
          <FieldInput field={sub} data={item} {media} idPrefix={`${id}-${index}`} {onchange} />
        {/each}
      </div>
    {/each}
    {#if items.length < field.max}
      <button type="button" class="add" onclick={addItem}>
        + Tambah {field.itemLabel.toLowerCase()}
      </button>
    {/if}
  </fieldset>
{:else if field.kind === 'imageList'}
  {@const items = asList(data[field.key])}
  <fieldset class="group">
    <legend>{field.label}</legend>
    {#each items as item, index (item)}
      <div class="item row">
        <label class="sr-only" for={`${id}-${index}`}>Gambar {index + 1}</label>
        <select
          id={`${id}-${index}`}
          value={asString(item['mediaId'])}
          onchange={(e) => {
            item['mediaId'] = e.currentTarget.value;
            onchange();
          }}
        >
          {#each images as m (m.id)}
            <option value={m.id}>{m.label}</option>
          {/each}
        </select>
        {#if field.captions}
          <label class="sr-only" for={`${id}-${index}-caption`}>
            Keterangan gambar {index + 1}
          </label>
          <input
            id={`${id}-${index}-caption`}
            type="text"
            class="caption"
            maxlength="300"
            placeholder="Keterangan (opsional)"
            value={asString(item['caption'])}
            oninput={(e) => setCaption(item, e.currentTarget.value)}
          />
        {/if}
        <span class="tools">
          <button
            type="button"
            onclick={() => moveItem(index, -1)}
            disabled={index === 0}
            aria-label={`Naikkan gambar ${index + 1}`}
          >
            ↑
          </button>
          <button
            type="button"
            onclick={() => moveItem(index, 1)}
            disabled={index === items.length - 1}
            aria-label={`Turunkan gambar ${index + 1}`}
          >
            ↓
          </button>
          <button
            type="button"
            onclick={() => removeItem(index)}
            aria-label={`Hapus gambar ${index + 1}`}
          >
            Hapus
          </button>
        </span>
      </div>
    {/each}
    {#if items.length < field.max && images.length > 0}
      <button type="button" class="add" onclick={addItem}>+ Tambah gambar</button>
    {:else if images.length === 0}
      <small>Belum ada gambar di media situs ini.</small>
    {/if}
  </fieldset>
{/if}
