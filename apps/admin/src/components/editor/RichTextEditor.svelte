<script lang="ts">
  /**
   * Editor teks kaya (Tiptap, BLUEPRINT §3; ADR 0016) untuk isi artikel dan blok `rich_text`.
   * Hanya format yang didukung renderer situs (`@allweb/blocks/rich-text`) yang tersedia:
   * judul 2–4, tebal, miring, coret, tautan, daftar, kutipan, garis (kode lewat pintasan). Hasilnya JSON Tiptap;
   * server tetap memvalidasi ulang (atribut lain dibuang, tautan tidak aman ditolak).
   */
  import { hrefSchema } from '@allweb/blocks';
  import { Editor, type JSONContent } from '@tiptap/core';
  import StarterKit from '@tiptap/starter-kit';
  import { onMount, untrack } from 'svelte';

  interface Props {
    /** id elemen yang bisa diketik (untuk tes & fokus). */
    id: string;
    /** id elemen label. */
    labelledby: string;
    value: unknown;
    onchange: (doc: JSONContent) => void;
  }

  const { id, labelledby, value, onchange }: Props = $props();

  let element = $state<HTMLDivElement>();
  let editor = $state<Editor | null>(null);
  /** Naik setiap transaksi supaya status tombol (aktif/nonaktif) ikut diperbarui. */
  let version = $state(0);

  const EMPTY: JSONContent = { type: 'doc', content: [] };
  const isDoc = (v: unknown): v is JSONContent =>
    typeof v === 'object' && v !== null && (v as { type?: unknown }).type === 'doc';

  onMount(() => {
    if (!element) return;
    const initial = untrack(() => $state.snapshot(value));
    const instance = new Editor({
      element,
      // CSP admin tidak mengizinkan <style> sisipan: gaya editor ada di styles/editor.css.
      injectCSS: false,
      extensions: [
        StarterKit.configure({
          heading: { levels: [2, 3, 4] },
          underline: false,
          link: {
            openOnClick: false,
            autolink: true,
            defaultProtocol: 'https',
            isAllowedUri: (url) => hrefSchema.safeParse(url).success,
          },
        }),
      ],
      content: isDoc(initial) ? initial : EMPTY,
      editorProps: {
        attributes: {
          id,
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-labelledby': labelledby,
          class: 'rte-content',
        },
      },
      onTransaction: () => {
        version++;
      },
      onUpdate: ({ editor: e }) => {
        onchange(e.getJSON());
      },
    });
    editor = instance;
    return () => {
      instance.destroy();
    };
  });

  /** Ganti seluruh isi (draf terjemahan AI, ADR 0030); `onchange` ikut terpanggil. */
  export function setContent(doc: unknown): void {
    if (!editor) return;
    editor.commands.setContent(isDoc(doc) ? doc : EMPTY, { emitUpdate: true });
  }

  /** Tambah paragraf teks polos di akhir dokumen (draf dari asisten AI, ADR 0029). */
  export function appendParagraphs(paragraphs: readonly string[]): void {
    if (!editor || paragraphs.length === 0) return;
    // Tanpa `.focus()` di dalam chain: di HP fokus memicu transaksi seleksi sendiri sehingga
    // chain gagal ("mismatched transaction"). Sisipkan di akhir dokumen lewat posisi.
    editor.commands.insertContentAt(
      editor.state.doc.content.size,
      paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
    );
  }

  const ui = $derived.by(() => {
    if (version < 0 || !editor) return null;
    const e = editor;
    const heading = ([2, 3, 4] as const).find((level) => e.isActive('heading', { level }));
    return {
      style: heading ? `h${String(heading)}` : 'p',
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      strike: e.isActive('strike'),
      link: e.isActive('link'),
      bulletList: e.isActive('bulletList'),
      orderedList: e.isActive('orderedList'),
      blockquote: e.isActive('blockquote'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    };
  });

  /** Tombol toolbar tidak boleh mengambil fokus (format untuk teks berikutnya bisa hilang). */
  const keepFocus = (e: MouseEvent) => {
    e.preventDefault();
  };

  function setStyle(style: string) {
    const chain = editor?.chain().focus();
    if (!chain) return;
    if (style === 'p') chain.setParagraph().run();
    else chain.setHeading({ level: Number(style.slice(1)) as 2 | 3 | 4 }).run();
  }

  function editLink() {
    if (!editor) return;
    const current = (editor.getAttributes('link') as { href?: string }).href ?? '';
    const input = prompt(
      'Alamat tautan (https://…, /halaman, mailto:…). Kosongkan untuk menghapus.',
      current,
    );
    if (input === null) return;
    const href = input.trim();
    if (href === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    if (!hrefSchema.safeParse(href).success) {
      alert(
        'Alamat tautan tidak valid. Contoh: https://contoh.com, /kontak, atau mailto:nama@contoh.com',
      );
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
  }
</script>

<div class="rte">
  <div class="rte-toolbar" role="toolbar" aria-label="Format teks">
    <select
      aria-label="Gaya teks"
      value={ui?.style ?? 'p'}
      disabled={!ui}
      onchange={(e) => setStyle(e.currentTarget.value)}
    >
      <option value="p">Paragraf</option>
      <option value="h2">Judul besar</option>
      <option value="h3">Judul sedang</option>
      <option value="h4">Judul kecil</option>
    </select>
    <button
      type="button"
      onmousedown={keepFocus}
      aria-label="Tebal"
      aria-pressed={ui?.bold ?? false}
      disabled={!ui}
      onclick={() => editor?.chain().focus().toggleBold().run()}
    >
      <b>B</b>
    </button>
    <button
      type="button"
      onmousedown={keepFocus}
      aria-label="Miring"
      aria-pressed={ui?.italic ?? false}
      disabled={!ui}
      onclick={() => editor?.chain().focus().toggleItalic().run()}
    >
      <i>I</i>
    </button>
    <button
      type="button"
      onmousedown={keepFocus}
      aria-label="Coret"
      aria-pressed={ui?.strike ?? false}
      disabled={!ui}
      onclick={() => editor?.chain().focus().toggleStrike().run()}
    >
      <s>S</s>
    </button>
    <button
      type="button"
      onmousedown={keepFocus}
      aria-label="Tautan"
      aria-pressed={ui?.link ?? false}
      disabled={!ui}
      onclick={editLink}
    >
      🔗
    </button>
    <button
      type="button"
      onmousedown={keepFocus}
      aria-label="Daftar berpoin"
      aria-pressed={ui?.bulletList ?? false}
      disabled={!ui}
      onclick={() => editor?.chain().focus().toggleBulletList().run()}
    >
      •
    </button>
    <button
      type="button"
      onmousedown={keepFocus}
      aria-label="Daftar bernomor"
      aria-pressed={ui?.orderedList ?? false}
      disabled={!ui}
      onclick={() => editor?.chain().focus().toggleOrderedList().run()}
    >
      1.
    </button>
    <button
      type="button"
      onmousedown={keepFocus}
      aria-label="Kutipan"
      aria-pressed={ui?.blockquote ?? false}
      disabled={!ui}
      onclick={() => editor?.chain().focus().toggleBlockquote().run()}
    >
      ❝
    </button>
    <button
      type="button"
      onmousedown={keepFocus}
      aria-label="Garis pemisah"
      disabled={!ui}
      onclick={() => editor?.chain().focus().setHorizontalRule().run()}
    >
      ―
    </button>
    <button
      type="button"
      onmousedown={keepFocus}
      aria-label="Batalkan"
      disabled={!ui?.canUndo}
      onclick={() => editor?.chain().focus().undo().run()}
    >
      ↶
    </button>
    <button
      type="button"
      onmousedown={keepFocus}
      aria-label="Ulangi"
      disabled={!ui?.canRedo}
      onclick={() => editor?.chain().focus().redo().run()}
    >
      ↷
    </button>
  </div>
  <div class="rte-body" bind:this={element}></div>
</div>
