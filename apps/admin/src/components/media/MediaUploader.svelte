<script lang="ts">
  import { untrack } from 'svelte';

  /**
   * Unggah media (ADR 0023). Sebelum mengirim, browser membuat versi WebP
   * (lebar 480/960/1600, hanya yang lebih kecil dari asli) supaya situs cepat di HP.
   * Gratis: tanpa layanan pengolah gambar. Server tetap memeriksa ulang semua file.
   * Video MP4/WebM (ADR 0024) dikirim mentah ke endpoint terpisah dengan progres persen.
   */
  interface Props {
    uploadUrl: string;
    folder: string;
    folders: string[];
  }
  const { uploadUrl, folder: initialFolder, folders }: Props = $props();

  const WIDTHS = [480, 960, 1600];
  const RESIZABLE = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
  const MAX_BYTES = 15 * 1024 * 1024;
  const VIDEO_TYPES = ['video/mp4', 'video/webm'];
  const MAX_VIDEO_BYTES = 90 * 1024 * 1024;

  type Status = 'waiting' | 'processing' | 'uploading' | 'done' | 'error';
  interface Item {
    name: string;
    status: Status;
    message: string;
  }

  let folder = $state(untrack(() => initialFolder));
  let items = $state<Item[]>([]);
  let busy = $state(false);
  let input: HTMLInputElement | undefined = $state();

  const LABEL: Record<Status, string> = {
    waiting: 'Menunggu',
    processing: 'Membuat versi ukuran…',
    uploading: 'Mengunggah…',
    done: 'Selesai',
    error: 'Gagal',
  };

  async function webpVariants(
    file: File,
  ): Promise<{ blobs: Blob[]; width: number; height: number }> {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    const blobs: Blob[] = [];
    try {
      for (const w of WIDTHS) {
        if (w >= width) break;
        const h = Math.round((height * w) / width);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) break;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, 0, 0, w, h);
        const blob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob(resolve, 'image/webp', 0.82);
        });
        // Browser tanpa encoder WebP mengembalikan PNG: lewati versi ukuran.
        if (blob?.type !== 'image/webp') return { blobs: [], width, height };
        blobs.push(blob);
      }
    } finally {
      bitmap.close();
    }
    return { blobs, width, height };
  }

  /** Ukuran SVG dari atribut width/height atau viewBox (untuk rasio di halaman). */
  async function svgSize(file: File): Promise<{ width?: number; height?: number }> {
    const text = (await file.slice(0, 4096).text()).replace(/\s+/g, ' ');
    const tag = /<svg[^>]*>/i.exec(text)?.[0] ?? '';
    const num = (name: string) =>
      Number(new RegExp(`\\b${name}="([\\d.]+)(px)?"`, 'i').exec(tag)?.[1]);
    let w = num('width');
    let h = num('height');
    if (!(w > 0 && h > 0)) {
      const vb = /viewBox="[\d.-]+[ ,]+[\d.-]+[ ,]+([\d.]+)[ ,]+([\d.]+)"/i.exec(tag);
      w = Number(vb?.[1]);
      h = Number(vb?.[2]);
    }
    return w > 0 && h > 0 ? { width: Math.round(w), height: Math.round(h) } : {};
  }

  /** Lebar & tinggi video dari metadata (tanpa memutar). */
  function videoSize(file: File): Promise<{ width?: number; height?: number }> {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement('video');
      const done = (size: { width?: number; height?: number }) => {
        URL.revokeObjectURL(url);
        resolve(size);
      };
      video.preload = 'metadata';
      video.muted = true;
      video.onloadedmetadata = () => {
        done(video.videoWidth > 0 ? { width: video.videoWidth, height: video.videoHeight } : {});
      };
      video.onerror = () => {
        done({});
      };
      video.src = url;
    });
  }

  function errorMessage(status: number, text: string): string {
    try {
      const data = JSON.parse(text) as { issues?: { message: string }[] };
      if (data.issues?.[0]) return data.issues[0].message;
    } catch {
      // bukan JSON
    }
    return `Gagal (kode ${String(status)})`;
  }

  async function uploadVideo(file: File, item: Item) {
    if (file.size > MAX_VIDEO_BYTES) {
      throw new Error('Video lebih dari 90 MB. Perkecil dulu atau pakai YouTube/Vimeo.');
    }
    item.status = 'processing';
    const size = await videoSize(file);
    const parts = [
      ['name', file.name],
      ['folder', folder.trim()],
      ...(size.width && size.height
        ? [
            ['width', String(size.width)],
            ['height', String(size.height)],
          ]
        : []),
    ];
    const query = parts.map(([k = '', v = '']) => `${k}=${encodeURIComponent(v)}`).join('&');
    item.status = 'uploading';
    // XHR (bukan fetch) supaya progres unggah video besar terlihat.
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${uploadUrl}/video?${query}`);
      xhr.setRequestHeader('content-type', file.type);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) item.message = `${String(Math.round((e.loaded / e.total) * 100))}%`;
      };
      xhr.onload = () => {
        item.message = '';
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(errorMessage(xhr.status, xhr.responseText)));
      };
      xhr.onerror = () => {
        reject(new Error('Koneksi terputus'));
      };
      xhr.send(file);
    });
  }

  async function uploadOne(file: File, item: Item) {
    if (VIDEO_TYPES.includes(file.type)) {
      await uploadVideo(file, item);
      return;
    }
    if (file.size > MAX_BYTES) throw new Error('File lebih dari 15 MB');
    const body = new FormData();
    body.set('file', file);
    body.set('folder', folder.trim());
    item.status = 'processing';
    if (RESIZABLE.includes(file.type)) {
      try {
        const { blobs, width, height } = await webpVariants(file);
        body.set('width', String(width));
        body.set('height', String(height));
        blobs.forEach((b, i) => {
          body.append('variant', b, `v${String(i)}.webp`);
        });
      } catch {
        // Browser tidak bisa membaca gambar ini: unggah asli saja, server tetap memeriksa.
      }
    } else if (file.type === 'image/svg+xml') {
      const size = await svgSize(file);
      if (size.width && size.height) {
        body.set('width', String(size.width));
        body.set('height', String(size.height));
      }
    }
    item.status = 'uploading';
    const res = await fetch(uploadUrl, { method: 'POST', body });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { issues?: { message: string }[] };
      throw new Error(data.issues?.[0]?.message ?? `Gagal (kode ${String(res.status)})`);
    }
  }

  async function start() {
    const files = Array.from(input?.files ?? []);
    if (files.length === 0) return;
    busy = true;
    items = files.map((f) => ({ name: f.name, status: 'waiting', message: '' }));
    let failed = 0;
    for (const [i, file] of files.entries()) {
      const item = items[i];
      if (!item) continue;
      try {
        await uploadOne(file, item);
        item.status = 'done';
      } catch (err) {
        failed += 1;
        item.status = 'error';
        item.message = err instanceof Error ? err.message : 'Gagal';
      }
    }
    busy = false;
    if (failed === 0) {
      const f = folder.trim().toLowerCase();
      const query = f ? `done=uploaded&folder=${encodeURIComponent(f)}` : 'done=uploaded';
      location.assign(`${location.pathname}?${query}`);
    }
  }
</script>

<form
  class="uploader card"
  data-testid="media-uploader"
  onsubmit={(e) => {
    e.preventDefault();
    void start();
  }}
>
  <h2>Unggah gambar atau video</h2>
  <p class="muted">
    Gambar (JPG, PNG, WebP, AVIF, GIF, SVG) maks 15 MB, versi kecil untuk HP dibuat otomatis. Video
    MP4 atau WebM maks 90 MB.
  </p>
  <div class="row">
    <label class="file">
      <span>File</span>
      <input
        bind:this={input}
        type="file"
        name="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/svg+xml,video/mp4,video/webm"
        multiple
        required
        disabled={busy}
      />
    </label>
    <label>
      <span>Folder (opsional)</span>
      <input
        name="folder"
        bind:value={folder}
        list="media-folders"
        placeholder="mis. produk"
        maxlength="120"
        disabled={busy}
      />
      <datalist id="media-folders">
        {#each folders as f (f)}
          <option value={f}></option>
        {/each}
      </datalist>
    </label>
  </div>
  <button type="submit" disabled={busy}>{busy ? 'Mengunggah…' : 'Unggah'}</button>

  {#if items.length > 0}
    <ul class="progress" aria-live="polite" data-testid="upload-progress">
      {#each items as item, i (i)}
        <li data-status={item.status}>
          <span class="name">{item.name}</span>
          <span class="state">{LABEL[item.status]}{item.message ? `: ${item.message}` : ''}</span>
        </li>
      {/each}
    </ul>
  {/if}
</form>

<style>
  .uploader {
    display: grid;
    gap: 0.6rem;
    margin-bottom: 1.5rem;
  }
  h2 {
    margin: 0;
  }
  p {
    margin: 0;
  }
  .row {
    display: grid;
    gap: 0.75rem;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  }
  label {
    display: grid;
    gap: 0.2rem;
  }
  input[type='file'] {
    min-height: 44px;
  }
  button {
    justify-self: start;
  }
  .progress {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.25rem;
  }
  .progress li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.5rem;
    overflow-wrap: anywhere;
  }
  [data-status='done'] .state {
    color: var(--ok);
  }
  [data-status='error'] .state {
    color: var(--danger);
  }
</style>
