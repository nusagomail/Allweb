import { defineTheme } from '@allweb/core/theme';

// Font sistem saja (nol unduhan). Judul & isi: grotesk modern; aksen: monospace editor kode.
const SANS =
  "'SF Pro Text', 'Segoe UI Variable Text', 'Segoe UI', Roboto, 'Helvetica Neue', 'Noto Sans', system-ui, sans-serif";
const DISPLAY =
  "'SF Pro Display', 'Segoe UI Variable Display', 'Segoe UI', Roboto, 'Helvetica Neue', system-ui, sans-serif";
const MONO =
  "'SF Mono', 'JetBrains Mono', 'Cascadia Code', Menlo, Consolas, ui-monospace, monospace";

/**
 * Kode: untuk jasa pembuatan website & aplikasi. Halaman kertas biru-dingin, aksen kobalt,
 * hero berupa jendela editor kode yang menampilkan "kode" situs itu sendiri.
 */
export default defineTheme({
  slug: 'kode',
  name: 'Kode',
  description:
    'Jendela editor kode dan tipografi teknis berwarna kobalt; cocok untuk jasa pembuatan website.',
  colors: {
    light: {
      bg: '#f5f7fc',
      surface: '#e9eef8',
      text: '#0d1530',
      muted: '#48526e',
      primary: '#1d4ed8',
      onPrimary: '#ffffff',
      border: '#c9d2e6',
      focus: '#c2410c',
    },
    dark: {
      bg: '#0a0f1f',
      surface: '#121a31',
      text: '#e5eaf7',
      muted: '#a2acc9',
      primary: '#8fb0ff',
      onPrimary: '#0a0f1f',
      border: '#26314f',
      focus: '#fdba74',
    },
  },
  fonts: { body: SANS, heading: DISPLAY, mono: MONO },
  radius: '0.625rem',
  contentWidth: '72rem',
});
