<script lang="ts">
  // Pemberitahuan chat baru di halaman daftar chat (ADR 0033): cek jumlah belum dibaca tiap
  // 15 detik; bila bertambah, tampilkan pemberitahuan + angka di judul tab, dan notifikasi
  // browser bila pemilik mengizinkan.
  interface Props {
    endpoint: string;
    initial: number;
  }
  const { endpoint, initial }: Props = $props();

  let count = $state(0);
  let fresh = $state(false);
  let permission = $state<NotificationPermission | 'unsupported'>('unsupported');
  const baseTitle = typeof document === 'undefined' ? '' : document.title;

  async function check() {
    try {
      const res = await fetch(endpoint, { headers: { accept: 'application/json' } });
      if (!res.ok) return;
      const body = (await res.json()) as { total?: unknown };
      const total = typeof body.total === 'number' ? body.total : 0;
      if (total > count) {
        fresh = true;
        if (permission === 'granted' && document.hidden) {
          new Notification('Chat baru', { body: `${String(total)} percakapan menunggu balasan.` });
        }
      }
      count = total;
      document.title = total > 0 ? `(${String(total)}) ${baseTitle}` : baseTitle;
    } catch {
      // jaringan putus; coba lagi di putaran berikutnya
    }
  }

  async function enable() {
    permission = await Notification.requestPermission();
  }

  $effect(() => {
    count = initial;
    permission = 'Notification' in window ? Notification.permission : 'unsupported';
    const timer = setInterval(() => void check(), 15_000);
    return () => {
      clearInterval(timer);
    };
  });
</script>

<div class="notifier">
  {#if fresh}
    <p class="notice" role="status" data-testid="chat-fresh">
      Ada chat baru. <a href={location.pathname + location.search}>Muat ulang daftar</a>
    </p>
  {/if}
  {#if permission === 'default'}
    <button type="button" onclick={() => void enable()}>Aktifkan notifikasi browser</button>
  {/if}
</div>

<style>
  .notifier {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  .notice {
    margin: 0;
    background: var(--soft);
    border-radius: 8px;
    padding: 0.75rem 1rem;
  }
</style>
