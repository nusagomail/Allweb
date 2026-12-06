import { defineTheme } from '@allweb/core/theme';

// Font sistem saja. Judul: grotesk industri (Franklin Gothic/Bahnschrift bila ada); angka ukur
// memakai mono seperti label pada gambar teknik.
const INDUSTRIAL =
  "'Franklin Gothic Medium', 'Bahnschrift', 'Arial Nova', 'Helvetica Neue', 'Noto Sans', system-ui, sans-serif";
const SANS = "'Segoe UI', Roboto, 'Helvetica Neue', 'Noto Sans', system-ui, sans-serif";

/**
 * Baja: untuk usaha teknik & fabrikasi (tangki, konstruksi baja). Abu pelat baja dengan aksen
 * hijau patina; hero berupa gambar teknik tangki di atas kertas milimeter.
 */
export default defineTheme({
  slug: 'baja',
  name: 'Baja',
  description:
    'Gambar teknik di kertas milimeter, pelat baja berpaku keling, aksen hijau patina; cocok untuk usaha teknik & fabrikasi.',
  colors: {
    light: {
      bg: '#eef0ef',
      surface: '#e1e5e4',
      text: '#16191b',
      muted: '#485156',
      primary: '#0b6457',
      onPrimary: '#ffffff',
      border: '#bfc7c6',
      focus: '#b45309',
    },
    dark: {
      bg: '#121516',
      surface: '#1b2123',
      text: '#e8ecec',
      muted: '#a6b0b3',
      primary: '#5fd0bc',
      onPrimary: '#0f1415',
      border: '#2d3639',
      focus: '#fbbf24',
    },
  },
  fonts: { body: SANS, heading: INDUSTRIAL, mono: 'ui-monospace, Menlo, Consolas, monospace' },
  radius: '0.125rem',
  contentWidth: '72rem',
});
