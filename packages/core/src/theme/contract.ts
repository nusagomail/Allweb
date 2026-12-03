/**
 * Kontrak tema (BLUEPRINT §4). Setiap tema mengekspor `theme.config.ts` berisi
 * `defineTheme({...})`. Token diubah menjadi CSS custom properties (`--color-bg`, dst.).
 */

/** Warna dalam format hex #rrggbb (dicek kontrasnya oleh tes). */
export type HexColor = `#${string}`;

export interface ColorTokens {
  /** Latar halaman. */
  bg: HexColor;
  /** Latar kartu/panel. */
  surface: HexColor;
  /** Teks utama. */
  text: HexColor;
  /** Teks sekunder (keterangan, tanggal). */
  muted: HexColor;
  /** Warna aksen (tombol, tautan). */
  primary: HexColor;
  /** Teks di atas `primary`. */
  onPrimary: HexColor;
  /** Garis tepi. */
  border: HexColor;
  /** Cincin fokus keyboard. */
  focus: HexColor;
}

export interface ThemeConfig {
  /** Slug unik tema; sama dengan `sites.theme_slug`. */
  slug: string;
  name: string;
  description: string;
  colors: { light: ColorTokens; dark: ColorTokens };
  fonts: {
    /** Font stack. Utamakan font sistem; font web wajib self-host & subset. */
    body: string;
    heading: string;
    mono: string;
  };
  /** Sudut elemen, mis. '0.5rem'. */
  radius: string;
  /** Lebar maksimum konten, mis. '72rem'. */
  contentWidth: string;
}

export function defineTheme<const T extends ThemeConfig>(config: T): T {
  return config;
}

export const COLOR_TOKEN_NAMES = [
  'bg',
  'surface',
  'text',
  'muted',
  'primary',
  'onPrimary',
  'border',
  'focus',
] as const satisfies readonly (keyof ColorTokens)[];
