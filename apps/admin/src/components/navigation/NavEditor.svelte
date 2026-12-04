<script lang="ts">
  /**
   * Editor satu menu (header atau footer) untuk satu bahasa (ADR 0017).
   * Daftar diubah di browser; "Simpan" mengirim form biasa berisi JSON yang divalidasi
   * ulang di server (Zod). Maksimal 2 tingkat dan 20 item per tingkat.
   */
  import { untrack } from 'svelte';

  interface Item {
    label: string;
    href: string;
    children: Item[];
  }
  interface Props {
    location: 'header' | 'footer';
    title: string;
    locale: string;
    initial: { label: string; href: string; children?: { label: string; href: string }[] }[];
    /** id <datalist> berisi alamat halaman yang ada. */
    suggestions: string;
  }

  const { location, title, locale, initial, suggestions }: Props = $props();
  const MAX = 20;

  const items = $state<Item[]>(
    untrack(() =>
      initial.map((i) => ({
        label: i.label,
        href: i.href,
        children: (i.children ?? []).map((c) => ({ label: c.label, href: c.href, children: [] })),
      })),
    ),
  );
  let dirty = $state(false);
  const touch = () => {
    dirty = true;
  };

  $effect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  });

  const serialized = $derived(
    JSON.stringify(
      items.map((i) =>
        i.children.length > 0
          ? {
              label: i.label,
              href: i.href,
              children: i.children.map((c) => ({ label: c.label, href: c.href })),
            }
          : { label: i.label, href: i.href },
      ),
    ),
  );

  const fieldId = (path: number[], field: string) =>
    `nav-${location}-${path.map(String).join('-')}-${field}`;

  function add(list: Item[], path: number[]) {
    list.push({ label: '', href: '', children: [] });
    touch();
    const id = fieldId([...path, list.length - 1], 'label');
    queueMicrotask(() => document.getElementById(id)?.focus());
  }
  function move(list: Item[], index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const [item] = list.splice(index, 1);
    if (item) list.splice(target, 0, item);
    touch();
  }
  function remove(list: Item[], index: number, label: string) {
    if (!confirm(`Hapus “${label || 'item tanpa nama'}” dari menu?`)) return;
    list.splice(index, 1);
    touch();
  }
</script>

{#snippet row(list: Item[], item: Item, index: number, path: number[], level: 1 | 2)}
  {@const name = item.label || `item ${String(index + 1)}`}
  <fieldset class="item" class:child={level === 2}>
    <legend>{level === 1 ? `Item ${String(index + 1)}` : `Sub-item ${String(index + 1)}`}</legend>
    <div class="fields">
      <label for={fieldId(path, 'label')}>
        <span>Teks menu</span>
        <input
          id={fieldId(path, 'label')}
          type="text"
          maxlength="80"
          required
          bind:value={item.label}
          oninput={touch}
        />
      </label>
      <label for={fieldId(path, 'href')}>
        <span>Alamat tujuan</span>
        <input
          id={fieldId(path, 'href')}
          type="text"
          maxlength="2000"
          required
          list={suggestions}
          placeholder="/tentang atau https://…"
          bind:value={item.href}
          oninput={touch}
        />
      </label>
    </div>
    <div class="tools">
      <button
        type="button"
        onclick={() => move(list, index, -1)}
        disabled={index === 0}
        aria-label={`Naikkan ${name}`}
      >
        ↑
      </button>
      <button
        type="button"
        onclick={() => move(list, index, 1)}
        disabled={index === list.length - 1}
        aria-label={`Turunkan ${name}`}
      >
        ↓
      </button>
      <button
        type="button"
        onclick={() => remove(list, index, item.label)}
        aria-label={`Hapus ${name}`}
      >
        Hapus
      </button>
      {#if level === 1}
        <button
          type="button"
          onclick={() => add(item.children, path)}
          disabled={item.children.length >= MAX}
          aria-label={`Tambah sub-menu di ${name}`}
        >
          + Sub-menu
        </button>
      {/if}
    </div>
    {#if level === 1 && item.children.length > 0}
      <div class="children">
        {#each item.children as child, ci (ci)}
          {@render row(item.children, child, ci, [...path, ci], 2)}
        {/each}
      </div>
    {/if}
  </fieldset>
{/snippet}

<form method="post" class="card nav-editor" aria-labelledby={`nav-${location}-title`}>
  <h2 id={`nav-${location}-title`}>{title}</h2>
  <input type="hidden" name="action" value="save" />
  <input type="hidden" name="locale" value={locale} />
  <input type="hidden" name="location" value={location} />
  <input type="hidden" name="items" value={serialized} />
  {#if items.length === 0}
    <p class="muted">Menu ini masih kosong.</p>
  {/if}
  {#each items as item, index (index)}
    {@render row(items, item, index, [index], 1)}
  {/each}
  <div class="actions">
    <button type="button" onclick={() => add(items, [])} disabled={items.length >= MAX}>
      + Tambah item
    </button>
    <button
      type="submit"
      class="primary"
      onclick={() => {
        dirty = false;
      }}
    >
      Simpan {title.toLowerCase()}
    </button>
    {#if dirty}<span class="muted">Ada perubahan yang belum disimpan.</span>{/if}
  </div>
</form>

<style>
  .nav-editor {
    display: grid;
    gap: 0.75rem;
  }
  .nav-editor h2 {
    margin: 0;
  }
  .item {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.75rem;
    margin: 0;
    min-width: 0;
    display: grid;
    gap: 0.5rem;
  }
  .item.child {
    background: var(--soft);
  }
  .fields {
    display: grid;
    gap: 0.5rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
  }
  .fields label {
    display: grid;
    gap: 0.2rem;
    min-width: 0;
  }
  .fields input {
    width: 100%;
  }
  .tools,
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .children {
    display: grid;
    gap: 0.5rem;
    padding-left: 0.75rem;
    border-left: 3px solid var(--border);
  }
</style>
