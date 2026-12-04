import { defineTheme } from '@allweb/core/theme';

// Semua font sudah ada di perangkat (nol unduhan). Judul: serif buku klasik; isi: sans humanis.
const SERIF =
  "'Iowan Old Style', 'Palatino Linotype', Palatino, 'URW Palladio L', P052, 'Book Antiqua', Georgia, serif";
const SANS =
  "'Avenir Next', Avenir, 'Segoe UI Variable Text', 'Segoe UI', 'Noto Sans', system-ui, sans-serif";

/**
 * Samudra: untuk bisnis pesisir, penginapan, wisata. Header + hero + footer berupa "pita"
 * laut dalam (token pita di styles/theme.css), halaman berwarna kabut laut.
 */
export default defineTheme({
  slug: 'samudra',
  name: 'Samudra',
  description:
    'Pita laut dalam dengan tepi ombak dan judul serif besar; cocok untuk usaha pesisir.',
  colors: {
    light: {
      bg: '#f2f6f5',
      surface: '#e1ecea',
      text: '#0d2b31',
      muted: '#3c5a60',
      primary: '#0a5c6b',
      onPrimary: '#ffffff',
      border: '#b6ccc9',
      focus: '#b4530a',
    },
    dark: {
      bg: '#061b20',
      surface: '#0c2f37',
      text: '#e4f1ef',
      muted: '#9dc2bf',
      primary: '#7fd6cb',
      onPrimary: '#052a30',
      border: '#22505b',
      focus: '#f2b35b',
    },
  },
  fonts: { body: SANS, heading: SERIF, mono: 'ui-monospace, Menlo, Consolas, monospace' },
  radius: '1.25rem',
  contentWidth: '70rem',
});
