/**
 * Mode warna manual tanpa flash (ADR 0002). Skrip ini dijalankan inline di <head>
 * SEBELUM paint: membaca cookie `theme` dan memasang `data-theme` di <html>.
 * Isi skrip TIDAK boleh diubah tanpa memperbarui hash-nya (dicek tes; dipakai CSP, ADR 0003).
 */
export const COLOR_MODE_COOKIE = 'theme';
export const COLOR_MODES = ['light', 'dark'] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

export const COLOR_MODE_INIT_SCRIPT =
  "(function(){try{var m=document.cookie.match(/(?:^|; )theme=(light|dark)(?:;|$)/);if(m)document.documentElement.setAttribute('data-theme',m[1])}catch(e){}})()";

/** `'sha256-…'` untuk header CSP `script-src`. */
export const COLOR_MODE_INIT_SCRIPT_HASH = "'sha256-QB7WtnTXTHl6MRhxsB/P+4pw0vDZmF7q9oPvO2dV8ls='";
