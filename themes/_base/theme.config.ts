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
      surface: '#f4f4f5',
      text: '#18181b',
      muted: '#52525b',
      primary: '#18181b',
      onPrimary: '#fafafa',
      border: '#e4e4e7',
      focus: '#2563eb',
    },
    dark: {
      bg: '#101114',
      surface: '#1b1c20',
      text: '#f4f4f5',
      muted: '#a1a1aa',
      primary: '#f4f4f5',
      onPrimary: '#18181b',
      border: '#2c2d33',
      focus: '#60a5fa',
    },
  },
  fonts: {
    body: SANS,
    heading: SANS,
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
  },
  radius: '0.75rem',
  contentWidth: '72rem',
});
