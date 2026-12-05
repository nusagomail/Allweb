<script lang="ts">
  /**
   * Editor artikel (island admin, ADR 0016): judul, ringkasan, isi (Tiptap), FAQ, dan SEO
   * untuk satu bahasa. Simpan = kirim JSON ke server (divalidasi Zod). Terbitkan sekarang
   * atau jadwalkan lewat form biasa; tombolnya disembunyikan selama ada perubahan yang belum
   * disimpan, supaya yang diterbitkan selalu sama dengan yang terlihat.
   */
  import type { JSONContent } from '@tiptap/core';
  import { untrack } from 'svelte';

  import { mapDocText } from '@allweb/blocks';

  import { AI_FILLED, callAssist, docToText, mapText, TRANSLATED, translateWith } from './assist';
  import RichTextEditor from './RichTextEditor.svelte';
  import type { Issue, TranslateSource } from './types';

  interface FaqItem {
    question: string;
    answer: string;
  }

  interface PostFields {
    title: string;
    excerpt: string;
    seoTitle: string;
    seoDescription: string;
    content: unknown;
    faq: FaqItem[];
  }

  interface Props {
    saveUrl: string;
    previewUrl: string;
    /** URL form aksi (terbit, jadwal, batalkan jadwal). */
    actionUrl: string;
    locale: string;
    localeLabel: string;
    initial: PostFields;
    /** Ada draf tersimpan yang belum terbit (di bahasa mana pun). */
    canPublish: boolean;
    /** `live` = sudah tayang; `scheduled` = terjadwal; `draft` = belum terbit. */
    publication: 'draft' | 'live' | 'scheduled';
    /** Nilai awal `datetime-local` (WIB) dan batas minimumnya. */
    scheduleValue: string;
    scheduleMin: string;
    /** Endpoint asisten AI; `null` = AI mati untuk situs ini (tombol disembunyikan). */
    assistUrl?: string | null;
    /** Isi bahasa lain untuk terjemahan AI (kosong = tidak ditawarkan). */
    translateSources?: TranslateSource<PostFields>[];
  }

  const {
    saveUrl,
    previewUrl,
    actionUrl,
    locale,
    localeLabel,
    initial,
    canPublish,
    publication,
    scheduleValue,
    scheduleMin,
    assistUrl = null,
    translateSources = [],
  }: Props = $props();

  // Salinan lokal diambil SEKALI dari props; halaman dimuat ulang setelah aksi server.
  const start = untrack(() => ({ ...$state.snapshot(initial), canPublish }));
  let title = $state(start.title);
  let excerpt = $state(start.excerpt);
  let seoTitle = $state(start.seoTitle);
  let seoDescription = $state(start.seoDescription);
  let content = $state<unknown>(start.content);
  const faq = $state<FaqItem[]>(start.faq);
  let dirty = $state(false);
  let saving = $state(false);
  let status = $state<{ kind: 'ok' | 'error'; text: string } | null>(null);
  let issues = $state<Issue[]>([]);
  let publishable = $state(start.canPublish);
  /** Tugas AI yang sedang berjalan (satu per satu). */
  let aiBusy = $state<'summarize' | 'seo' | 'draft' | 'translate' | null>(null);
  let translateFrom = $state(untrack(() => translateSources[0]?.locale ?? ''));
  let notes = $state('');
  let rte = $state<ReturnType<typeof RichTextEditor>>();

  const touch = () => {
    dirty = true;
    status = null;
  };

  $effect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  });

  function addFaq() {
    faq.push({ question: '', answer: '' });
    touch();
    queueMicrotask(() => document.getElementById(`faq-q-${String(faq.length - 1)}`)?.focus());
  }

  function moveFaq(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= faq.length) return;
    const [item] = faq.splice(index, 1);
    if (item) faq.splice(target, 0, item);
    touch();
  }

  function removeFaq(index: number) {
    if (!confirm('Hapus pertanyaan ini?')) return;
    faq.splice(index, 1);
    touch();
  }

  const issuesAt = (prefix: string) =>
    issues.filter((i) => i.path === prefix || i.path.startsWith(`${prefix}.`));
  const FIELD_LABELS: Record<string, string> = {
    title: 'Judul',
    excerpt: 'Ringkasan',
    content: 'Isi',
    seoTitle: 'Judul SEO',
    seoDescription: 'Deskripsi SEO',
    faq: 'FAQ',
  };
  const describe = (path: string) => {
    const [head, index, field] = path.split('.');
    if (head === 'faq' && index !== undefined) {
      const part = field === 'question' ? 'pertanyaan' : field === 'answer' ? 'jawaban' : '';
      return `FAQ ${String(Number(index) + 1)} ${part}`.trim();
    }
    return FIELD_LABELS[head ?? ''] ?? path;
  };

  async function assist(task: 'summarize' | 'seo' | 'draft') {
    if (!assistUrl || aiBusy) return;
    aiBusy = task;
    status = null;
    try {
      if (task === 'draft') {
        const r = await callAssist(assistUrl, { task, locale, title, notes });
        if (!r.ok) return void (status = { kind: 'error', text: r.error });
        rte?.appendParagraphs(r.result.paragraphs);
      } else {
        const text = `${excerpt}\n${docToText(content)}`;
        const r = await callAssist(assistUrl, { task, locale, title, text });
        if (!r.ok) return void (status = { kind: 'error', text: r.error });
        if (r.result.task === 'summarize') excerpt = r.result.excerpt;
        else {
          seoTitle = r.result.seoTitle;
          seoDescription = r.result.seoDescription;
        }
      }
      touch();
      status = { kind: 'ok', text: AI_FILLED };
    } finally {
      aiBusy = null;
    }
  }

  async function translate() {
    const src = translateSources.find((t) => t.locale === translateFrom);
    if (!assistUrl || aiBusy || !src) return;
    const hasContent = title.trim() !== '' || excerpt.trim() !== '' || docToText(content) !== '';
    if (
      hasContent &&
      !confirm(`Isi bahasa ${localeLabel} akan diganti dengan terjemahan AI. Lanjutkan?`)
    ) {
      return;
    }
    aiBusy = 'translate';
    status = null;
    const v = src.value;
    const r = await translateWith(assistUrl, src.locale, locale, (fn) => ({
      title: mapText(fn, v.title),
      excerpt: mapText(fn, v.excerpt),
      seoTitle: mapText(fn, v.seoTitle),
      seoDescription: mapText(fn, v.seoDescription),
      content: mapDocText(v.content, fn),
      faq: v.faq.map((q) => ({ question: mapText(fn, q.question), answer: mapText(fn, q.answer) })),
    }));
    aiBusy = null;
    if (!r.ok) {
      status = { kind: 'error', text: r.error };
      return;
    }
    title = r.result.title;
    excerpt = r.result.excerpt;
    seoTitle = r.result.seoTitle;
    seoDescription = r.result.seoDescription;
    content = r.result.content;
    rte?.setContent(r.result.content);
    faq.splice(0, faq.length, ...r.result.faq);
    touch();
    status = { kind: 'ok', text: TRANSLATED(src.label) };
  }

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
          excerpt,
          seoTitle,
          seoDescription,
          content: $state.snapshot(content),
          faq: $state.snapshot(faq),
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
        Buat draf {localeLabel} dari bahasa lain. Isi {localeLabel} yang sekarang akan diganti; periksa
        setiap bagian sebelum menyimpan dan menerbitkan.
      </p>
      <div class="field">
        <label for="translate-from">Terjemahkan dari</label>
        <select id="translate-from" bind:value={translateFrom}>
          {#each translateSources as src (src.locale)}
            <option value={src.locale}>{src.label}</option>
          {/each}
        </select>
      </div>
      <button type="button" class="ai" onclick={translate} disabled={!!aiBusy}>
        {aiBusy === 'translate' ? 'AI sedang menerjemahkan…' : 'Buat draf terjemahan'}
      </button>
    </section>
  {/if}
  <section class="card" aria-labelledby="post-fields">
    <h2 id="post-fields">Isi artikel ({localeLabel})</h2>
    <div class="field">
      <label for="post-title">Judul artikel <span aria-hidden="true">*</span></label>
      <input
        id="post-title"
        type="text"
        maxlength="200"
        required
        bind:value={title}
        oninput={touch}
      />
    </div>
    <div class="field">
      <label for="post-excerpt">Ringkasan</label>
      <textarea id="post-excerpt" rows="3" maxlength="500" bind:value={excerpt} oninput={touch}
      ></textarea>
      <small>Tampil di daftar artikel dan sebagai ringkasan untuk mesin pencari & AI.</small>
      {#if assistUrl}
        <button type="button" class="ai" onclick={() => assist('summarize')} disabled={!!aiBusy}>
          {aiBusy === 'summarize' ? 'AI sedang meringkas…' : 'Ringkas dengan AI'}
        </button>
      {/if}
    </div>
    <div class="field">
      <span class="label" id="post-content-label">Isi</span>
      <RichTextEditor
        bind:this={rte}
        id="post-content"
        labelledby="post-content-label"
        value={start.content}
        onchange={(doc: JSONContent) => {
          content = doc;
          touch();
        }}
      />
    </div>
    {#if assistUrl}
      <details class="ai-draft">
        <summary>Bantu tulis dengan AI</summary>
        <div class="field">
          <label for="ai-notes">Poin-poin yang ingin dibahas</label>
          <textarea
            id="ai-notes"
            rows="3"
            maxlength="2000"
            bind:value={notes}
            placeholder="Mis. roti tanpa pengawet, dipanggang tiap pagi, pesan antar di Bandung"
          ></textarea>
          <small>
            AI menulis draf beberapa paragraf di akhir isi. Selalu baca dan perbaiki dulu.
          </small>
        </div>
        <button type="button" class="ai" onclick={() => assist('draft')} disabled={!!aiBusy}>
          {aiBusy === 'draft' ? 'AI sedang menulis…' : 'Buat draf paragraf'}
        </button>
      </details>
    {/if}
  </section>

  <section class="card" aria-labelledby="faq-title">
    <h2 id="faq-title">Tanya jawab (opsional)</h2>
    <p class="muted">Tampil di akhir artikel dan dibaca mesin pencari (FAQ).</p>
    {#each faq as item, index (index)}
      <fieldset class="group">
        <legend>Pertanyaan {index + 1}</legend>
        <div class="field">
          <label class="sub" for={`faq-q-${String(index)}`}>Pertanyaan</label>
          <input
            id={`faq-q-${String(index)}`}
            type="text"
            maxlength="300"
            bind:value={item.question}
            oninput={touch}
          />
        </div>
        <div class="field">
          <label class="sub" for={`faq-a-${String(index)}`}>Jawaban</label>
          <textarea
            id={`faq-a-${String(index)}`}
            rows="3"
            maxlength="3000"
            bind:value={item.answer}
            oninput={touch}></textarea>
        </div>
        <span class="tools">
          <button
            type="button"
            onclick={() => moveFaq(index, -1)}
            disabled={index === 0}
            aria-label={`Naikkan pertanyaan ${String(index + 1)}`}
          >
            ↑
          </button>
          <button
            type="button"
            onclick={() => moveFaq(index, 1)}
            disabled={index === faq.length - 1}
            aria-label={`Turunkan pertanyaan ${String(index + 1)}`}
          >
            ↓
          </button>
          <button
            type="button"
            onclick={() => removeFaq(index)}
            aria-label={`Hapus pertanyaan ${String(index + 1)}`}
          >
            Hapus
          </button>
        </span>
      </fieldset>
    {/each}
    <button type="button" onclick={addFaq} disabled={faq.length >= 30}>+ Tambah pertanyaan</button>
  </section>

  <details class="card seo">
    <summary>SEO (opsional)</summary>
    <div class="field">
      <label for="seo-title">Judul untuk mesin pencari</label>
      <input id="seo-title" type="text" maxlength="120" bind:value={seoTitle} oninput={touch} />
      <small>Kosongkan untuk memakai judul artikel.</small>
    </div>
    <div class="field">
      <label for="seo-description">Deskripsi untuk mesin pencari</label>
      <textarea
        id="seo-description"
        rows="2"
        maxlength="300"
        bind:value={seoDescription}
        oninput={touch}></textarea>
      <small>Kosongkan untuk memakai ringkasan.</small>
    </div>
    {#if assistUrl}
      <button type="button" class="ai" onclick={() => assist('seo')} disabled={!!aiBusy}>
        {aiBusy === 'seo' ? 'AI sedang menyusun…' : 'Sarankan SEO dengan AI'}
      </button>
    {/if}
  </details>

  {#if issues.length > 0}
    <ul class="error-list card" role="alert">
      {#each issues as issue (issue.path + issue.message)}
        <li>{issue.path ? `${describe(issue.path)}: ` : ''}{issue.message}</li>
      {/each}
    </ul>
  {/if}
  {#if issuesAt('content').length > 0}
    <p class="error">Isi artikel berisi format yang tidak didukung atau tautan tidak valid.</p>
  {/if}

  <div class="actions" role="group" aria-label="Simpan dan terbitkan">
    <button type="button" class="primary" onclick={save} disabled={saving}>
      {saving ? 'Menyimpan…' : 'Simpan draf'}
    </button>
    {#if dirty}
      <span class="muted">Ada perubahan yang belum disimpan.</span>
    {:else}
      <a class="button" href={previewUrl} target="_blank" rel="noopener">Pratinjau</a>
      {#if publication === 'live'}
        <form method="post" action={actionUrl}>
          <input type="hidden" name="action" value="publish" />
          <input type="hidden" name="mode" value="now" />
          <button type="submit" disabled={!publishable}>Terbitkan perubahan</button>
        </form>
      {:else}
        <form method="post" action={actionUrl}>
          <input type="hidden" name="action" value="publish" />
          <input type="hidden" name="mode" value="now" />
          <button type="submit">Terbitkan sekarang</button>
        </form>
      {/if}
    {/if}
  </div>

  {#if !dirty && publication !== 'live'}
    <form method="post" action={actionUrl} class="card publish">
      <input type="hidden" name="action" value="publish" />
      <input type="hidden" name="mode" value="schedule" />
      <label for="schedule-at">
        {publication === 'scheduled' ? 'Jadwal terbit (WIB)' : 'Atau jadwalkan terbit (WIB)'}
      </label>
      <input
        id="schedule-at"
        name="at"
        type="datetime-local"
        required
        min={scheduleMin}
        value={scheduleValue}
      />
      <button type="submit">{publication === 'scheduled' ? 'Simpan jadwal' : 'Jadwalkan'}</button>
    </form>
    {#if publication === 'scheduled'}
      <form method="post" action={actionUrl} class="publish">
        <input type="hidden" name="action" value="unschedule" />
        <button type="submit">Batalkan jadwal</button>
        <small class="muted">Artikel kembali menjadi draf; isinya tetap tersimpan.</small>
      </form>
    {/if}
  {/if}
  <p class="status" role="status" class:error={status?.kind === 'error'}>{status?.text ?? ''}</p>
</div>
