import { defineTheme } from '@allweb/core/theme';

// Font sistem: nol unduhan font, tampil instan (BLUEPRINT §4: tanpa library/aset berat).
const SANS =
  "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif";

export default defineTheme({
  slug: '_base',
  name: 'Dasar',
  description: 'Tema acuan yang bersih dan netral; fallback untuk semua tema.',
  colors: {
    light: {
      bg: '#ffffff',
      surface: '#f4f5f7',
      text: '#15171a',
      muted: '#4f5661',
      primary: '#1d4ed8',
      onPrimary: '#ffffff',
      border: '#d5d9df',
      focus: '#1d4ed8',
    },
    dark: {
      bg: '#0f1115',
      surface: '#1a1d23',
      text: '#eceef1',
      muted: '#a4acb8',
      primary: '#8ab4ff',
      onPrimary: '#0b1220',
      border: '#2f343d',
      focus: '#8ab4ff',
    },
  },
  fonts: {
    body: SANS,
    heading: SANS,
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
  },
  radius: '0.5rem',
  contentWidth: '72rem',
});
