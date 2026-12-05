<script lang="ts">
  /**
   * Editor halaman (island admin, ADR 0015): judul & SEO, lalu daftar blok yang bisa
   * ditambah, diurutkan, diedit, dan dihapus. Simpan = kirim JSON ke server, yang
   * memvalidasi setiap blok dengan schema Zod (`parseBlock`). Tidak ada yang tampil di situs
   * publik sebelum "Terbitkan".
   */
  import {
    BLOCK_FORMS,
    BLOCK_STARTERS,
    BLOCK_TYPES,
    BLOCK_VERSIONS,
    mapBlockText,
  } from '@allweb/blocks';

  import { untrack } from 'svelte';

  import {
    AI_FILLED,
    blocksToText,
    callAssist,
    mapText,
    TRANSLATED,
    translateWith,
  } from './assist';
  import FieldInput from './FieldInput.svelte';
  import RichTextEditor from './RichTextEditor.svelte';
  import type { BlockType, Data, EditorBlock, Issue, MediaOption, TranslateSource } from './types';

  interface PageFields {
    title: string;
    seoTitle: string;
    seoDescription: string;
    blocks: EditorBlock[];
  }

  interface Props {
    saveUrl: string;
    previewUrl: string;
    publishAction: string;
    locale: string;
    localeLabel: string;
    initial: PageFields;
    media: MediaOption[];
    /** Ada perubahan tersimpan yang belum terbit (di bahasa mana pun). */
    canPublish: boolean;
    /** Pesan per tipe blok, mis. modul yang belum dinyalakan. */
    notices?: Partial<Record<BlockType, string>>;
    /** Endpoint asisten AI; `null` = AI mati untuk situs ini. */
    assistUrl?: string | null;
    /** Isi bahasa lain untuk terjemahan AI (kosong = tidak ditawarkan). */
    translateSources?: TranslateSource<PageFields>[];
  }

  const {
    saveUrl,
    previewUrl,
    publishAction,
    locale,
    localeLabel,
    initial,
    media,
    canPublish,
    notices = {},
    assistUrl = null,
    translateSources = [],
  }: Props = $props();

  // Salinan lokal yang bisa diedit, diambil SEKALI dari props (sengaja tidak reaktif:
  // halaman dimuat ulang setelah terbit/buang draf).
  const start = untrack(() => ({ ...$state.snapshot(initial), canPublish }));
  let title = $state(start.title);
  let seoTitle = $state(start.seoTitle);
  let seoDescription = $state(start.seoDescription);
  const blocks = $state<EditorBlock[]>(start.blocks);
  let dirty = $state(false);
  let saving = $state(false);
  let status = $state<{ kind: 'ok' | 'error'; text: string } | null>(null);
  let issues = $state<Issue[]>([]);
  let newType = $state<BlockType>('hero');
  const collapsed = $state<Record<string, boolean>>({});
  let publishable = $state(start.canPublish);

  const touch = () => {
    dirty = true;
    status = null;
  };

  let aiBusy = $state(false);
  let translating = $state(false);
  let translateFrom = $state(untrack(() => translateSources[0]?.locale ?? ''));
  /** Naik setelah terjemahan supaya editor teks kaya di setiap blok dibuat ulang. */
  let generation = $state(0);

  async function translate() {
    const src = translateSources.find((t) => t.locale === translateFrom);
    if (!assistUrl || aiBusy || translating || !src) return;
    if (
      (title.trim() !== '' || blocks.length > 0) &&
      !confirm(`Isi bahasa ${localeLabel} akan diganti dengan terjemahan AI. Lanjutkan?`)
    ) {
      return;
    }
    translating = true;
    status = null;
    const v = src.value;
    const r = await translateWith(assistUrl, src.locale, locale, (fn) => ({
      title: mapText(fn, v.title),
      seoTitle: mapText(fn, v.seoTitle),
      seoDescription: mapText(fn, v.seoDescription),
      blocks: v.blocks.map((b) => ({ ...b, data: mapBlockText(b.type, b.data, fn) })),
    }));
    translating = false;
    if (!r.ok) {
      status = { kind: 'error', text: r.error };
      return;
    }
    title = r.result.title;
    seoTitle = r.result.seoTitle;
    seoDescription = r.result.seoDescription;
    blocks.splice(0, blocks.length, ...r.result.blocks);
    generation++;
    touch();
    status = { kind: 'ok', text: TRANSLATED(src.label) };
  }
  async function suggestSeo() {
    if (!assistUrl || aiBusy) return;
    aiBusy = true;
    status = null;
    const r = await callAssist(assistUrl, {
      task: 'seo',
      locale,
      title,
      text: blocksToText($state.snapshot(blocks)),
    });
    aiBusy = false;
    if (!r.ok) {
      status = { kind: 'error', text: r.error };
      return;
    }
    seoTitle = r.result.seoTitle;
    seoDescription = r.result.seoDescription;
    touch();
    status = { kind: 'ok', text: AI_FILLED };
  }

  $effect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  });

  function newId(type: string): string {
    const base = type.replace(/_/g, '-');
    let n = 1;
    while (blocks.some((b) => b.id === `${base}-${String(n)}`)) n++;
    return `${base}-${String(n)}`;
  }

  function addBlock() {
    const id = newId(newType);
    blocks.push({
      id,
      type: newType,
      v: BLOCK_VERSIONS[newType],
      data: structuredClone(BLOCK_STARTERS[newType]),
    });
    touch();
    // Fokus ke blok baru supaya pengguna langsung mengisi.
    queueMicrotask(() => document.getElementById(`block-${id}`)?.focus());
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const [block] = blocks.splice(index, 1);
    if (block) blocks.splice(target, 0, block);
    touch();
  }

  function remove(index: number) {
    const block = blocks[index];
    if (!block) return;
    if (!confirm(`Hapus blok "${BLOCK_FORMS[block.type].label}"?`)) return;
    blocks.splice(index, 1);
    touch();
  }

  function setVariant(block: EditorBlock, value: string) {
    // Ganti varian (sumber embed / jenis alat): isian khusus varian lama dibuang.
    const spec = BLOCK_FORMS[block.type].variants;
    const option = spec?.options.find((o) => o.value === value);
    if (!spec || !option) return;
    const next: Data = { ...structuredClone(option.starter), [spec.key]: value };
    for (const key of [...spec.keep, ...BLOCK_FORMS[block.type].fields.map((f) => f.key)]) {
      if (key in block.data) next[key] = block.data[key];
    }
    block.data = next;
    touch();
  }

  const issuesFor = (index: number) =>
    issues.filter(
      (i) => i.path === `blocks.${String(index)}` || i.path.startsWith(`blocks.${String(index)}.`),
    );
  const pageIssues = $derived(issues.filter((i) => !i.path.startsWith('blocks.')));

  async function save() {
    saving = true;
    status = null;
    try {
      const res = await fetch(saveUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          locale,
          title,
          seoTitle,
          seoDescription,
          blocks: $state.snapshot(blocks),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { issues?: Issue[]; savedAt?: string };
      if (res.ok) {
        issues = [];
        dirty = false;
        publishable = true;
        const time = new Date(body.savedAt ?? Date.now()).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        });
        status = {
          kind: 'ok',
          text: `Draf tersimpan (${time}). Belum tampil di situs sampai diterbitkan.`,
        };
      } else {
        issues = body.issues ?? [
          { path: '', message: `Gagal menyimpan (kode ${String(res.status)})` },
        ];
        status = { kind: 'error', text: 'Belum tersimpan: periksa isian yang ditandai.' };
      }
    } catch {
      status = { kind: 'error', text: 'Gagal menyimpan: periksa koneksi internet lalu coba lagi.' };
    } finally {
      saving = false;
    }
  }
</script>

<div class="editor">
  {#if assistUrl && translateSources.length > 0}
    <section class="card translate" aria-labelledby="translate-title">
      <h2 id="translate-title">Terjemahan AI</h2>
      <p class="muted">
        Buat draf {localeLabel} dari bahasa lain: teks diterjemahkan, susunan blok, gambar, dan tautan
        disalin. Isi {localeLabel} yang sekarang akan diganti; periksa setiap blok sebelum menyimpan dan
        menerbitkan.
      </p>
      <div class="field">
        <label for="translate-from">Terjemahkan dari</label>
        <select id="translate-from" bind:value={translateFrom}>
          {#each translateSources as src (src.locale)}
            <option value={src.locale}>{src.label}</option>
          {/each}
        </select>
      </div>
      <button type="button" class="ai" onclick={translate} disabled={translating || aiBusy}>
        {translating ? 'AI sedang menerjemahkan…' : 'Buat draf terjemahan'}
      </button>
    </section>
  {/if}
  <section class="card" aria-labelledby="page-fields">
    <h2 id="page-fields">Isi halaman ({localeLabel})</h2>
    <div class="field">
      <label for="page-title">Judul halaman <span aria-hidden="true">*</span></label>
      <input
        id="page-title"
        type="text"
        maxlength="200"
        required
        bind:value={title}
        oninput={touch}
      />
    </div>
    <details class="seo">
      <summary>SEO (opsional)</summary>
      <div class="field">
        <label for="seo-title">Judul untuk mesin pencari</label>
        <input id="seo-title" type="text" maxlength="120" bind:value={seoTitle} oninput={touch} />
        <small>Kosongkan untuk memakai judul halaman.</small>
      </div>
      <div class="field">
        <label for="seo-description">Deskripsi untuk mesin pencari</label>
        <textarea
          id="seo-description"
          rows="2"
          maxlength="300"
          bind:value={seoDescription}
          oninput={touch}></textarea>
      </div>
      {#if assistUrl}
        <button type="button" class="ai" onclick={suggestSeo} disabled={aiBusy}>
          {aiBusy ? 'AI sedang menyusun…' : 'Sarankan SEO dengan AI'}
        </button>
      {/if}
    </details>
    {#each pageIssues as issue (issue.path + issue.message)}
      <p class="error">{issue.path ? `${issue.path}: ` : ''}{issue.message}</p>
    {/each}
  </section>

  <h2 class="blocks-title">Blok ({blocks.length})</h2>
  {#if blocks.length === 0}
    <p class="muted">Belum ada blok. Tambahkan blok pertama di bawah.</p>
  {/if}

  {#key generation}
    <ol class="blocks">
      {#each blocks as block, index (block.id)}
        {@const form = BLOCK_FORMS[block.type]}
        {@const blockIssues = issuesFor(index)}
        <li
          class="card block"
          class:has-error={blockIssues.length > 0}
          data-block-type={block.type}
        >
          <div class="block-head">
            <button
              type="button"
              class="toggle"
              id={`block-${block.id}`}
              aria-expanded={!collapsed[block.id]}
              onclick={() => (collapsed[block.id] = !collapsed[block.id])}
            >
              <span class="num">{index + 1}</span>
              <strong>{form.label}</strong>
              <span class="muted id">#{block.id}</span>
            </button>
            <span class="tools">
              <button
                type="button"
                onclick={() => move(index, -1)}
                disabled={index === 0}
                aria-label={`Naikkan blok ${index + 1}`}
              >
                ↑
              </button>
              <button
                type="button"
                onclick={() => move(index, 1)}
                disabled={index === blocks.length - 1}
                aria-label={`Turunkan blok ${index + 1}`}
              >
                ↓
              </button>
              <button
                type="button"
                onclick={() => remove(index)}
                aria-label={`Hapus blok ${index + 1}`}
              >
                Hapus
              </button>
            </span>
          </div>

          {#if blockIssues.length > 0}
            <ul class="error-list">
              {#each blockIssues as issue (issue.path + issue.message)}
                <li>
                  {issue.path.replace(`blocks.${String(index)}`, '').replace(/^\./, '') || 'blok'}: {issue.message}
                </li>
              {/each}
            </ul>
          {/if}

          {#if !collapsed[block.id]}
            <div class="block-body">
              {#if form.variants}
                {@const variant =
                  form.variants.options.find(
                    (o) => o.value === block.data[form.variants?.key ?? ''],
                  ) ?? form.variants.options[0]}
                <div class="field">
                  <label for={`b${block.id}-provider`}>{form.variants.label}</label>
                  <select
                    id={`b${block.id}-provider`}
                    value={variant?.value}
                    onchange={(e) => setVariant(block, e.currentTarget.value)}
                  >
                    {#each form.variants.options as option (option.value)}
                      <option value={option.value}>{option.label}</option>
                    {/each}
                  </select>
                </div>
              {/if}
              {#each form.fields as field (field.key)}
                {#if field.kind === 'richtext'}
                  <div class="field">
                    <span class="label" id={`b${block.id}-text-label`}>{field.label}</span>
                    <RichTextEditor
                      id={`b${block.id}-text`}
                      labelledby={`b${block.id}-text-label`}
                      value={block.data[field.key]}
                      onchange={(doc) => {
                        block.data[field.key] = doc;
                        touch();
                      }}
                    />
                  </div>
                {:else}
                  <FieldInput
                    {field}
                    bind:data={block.data}
                    {media}
                    idPrefix={`b${block.id}`}
                    onchange={touch}
                  />
                {/if}
              {/each}
              {#if form.variants}
                {@const variant =
                  form.variants.options.find(
                    (o) => o.value === block.data[form.variants?.key ?? ''],
                  ) ?? form.variants.options[0]}
                {#each variant?.fields ?? [] as field (field.key)}
                  <FieldInput
                    {field}
                    bind:data={block.data}
                    {media}
                    idPrefix={`b${block.id}`}
                    onchange={touch}
                  />
                {/each}
              {/if}
              {#if notices[block.type]}
                <p class="notice" role="note">{notices[block.type]}</p>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
  {/key}

  <div class="card add-block">
    <label for="new-block-type">Tambah blok</label>
    <select id="new-block-type" bind:value={newType}>
      {#each BLOCK_TYPES as type (type)}
        <option value={type}>{BLOCK_FORMS[type].label}</option>
      {/each}
    </select>
    <button type="button" onclick={addBlock}>+ Tambah</button>
    <small class="muted">{BLOCK_FORMS[newType].description}</small>
  </div>

  <div class="actions" role="group" aria-label="Simpan dan terbitkan">
    <button type="button" class="primary" onclick={save} disabled={saving}>
      {saving ? 'Menyimpan…' : 'Simpan draf'}
    </button>
    {#if dirty}
      <span class="muted">Ada perubahan yang belum disimpan.</span>
    {:else}
      <a class="button" href={previewUrl} target="_blank" rel="noopener">Pratinjau</a>
      <form method="post" action={publishAction}>
        <input type="hidden" name="action" value="publish" />
        <button type="submit" disabled={!publishable}>Terbitkan</button>
      </form>
    {/if}
  </div>
  <p class="status" role="status" class:error={status?.kind === 'error'}>{status?.text ?? ''}</p>
</div>
