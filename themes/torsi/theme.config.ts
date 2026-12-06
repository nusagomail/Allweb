import { defineTheme } from '@allweb/core/theme';

// Font sistem saja. Judul: grotesk sempit (DIN/Bahnschrift bila ada) bergaya papan nama bengkel.
const CONDENSED =
  "'Bahnschrift', 'DIN Alternate', 'DIN Condensed', 'Roboto Condensed', 'Arial Narrow', 'Helvetica Neue', system-ui, sans-serif";
const SANS = "'Segoe UI', Roboto, 'Helvetica Neue', 'Noto Sans', system-ui, sans-serif";

/**
 * Torsi: untuk usaha otomotif (aksesori, bengkel, cover mobil). Halaman abu beton, aksen oranye
 * balap; hero berupa pita aspal selebar layar dengan garis kecepatan dan jejak tapak ban.
 */
export default defineTheme({
  slug: 'torsi',
  name: 'Torsi',
  description:
    'Pita aspal dengan garis kecepatan oranye dan judul miring tebal; cocok untuk usaha otomotif.',
  colors: {
    light: {
      bg: '#f3f3f1',
      surface: '#e7e7e4',
      text: '#141619',
      muted: '#4a4f57',
      primary: '#a83608',
      onPrimary: '#ffffff',
      border: '#c9cac6',
      focus: '#1d4ed8',
    },
    dark: {
      bg: '#101113',
      surface: '#1b1d21',
      text: '#f2f2ef',
      muted: '#aab0b8',
      primary: '#ff8a4c',
      onPrimary: '#101113',
      border: '#30343a',
      focus: '#ffd166',
    },
  },
  fonts: { body: SANS, heading: CONDENSED, mono: 'ui-monospace, Menlo, Consolas, monospace' },
  radius: '0.25rem',
  contentWidth: '74rem',
});
