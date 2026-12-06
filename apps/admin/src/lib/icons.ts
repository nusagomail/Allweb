/**
 * Ikon garis 24×24 untuk menu admin (digambar sendiri, tanpa library). Setiap ikon = daftar
 * path SVG dengan stroke `currentColor`, jadi warnanya mengikuti teks.
 */
export const ICONS = {
  home: ['M4 11.5 12 5l8 6.5', 'M6 10v9h12v-9', 'M10 19v-5h4v5'],
  file: ['M7 3.5h7l4 4V20.5H7z', 'M14 3.5v4h4', 'M10 12h5', 'M10 15.5h5'],
  pen: ['M4.5 19.5l1-4L15 6l3 3-9.5 9.5z', 'M13 8l3 3'],
  image: ['M4 5h16v14H4z', 'M4 16l4.5-4.5 4 4 2.5-2.5L20 18', 'M15.5 9.5h.01'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h10'],
  bag: ['M5 8h14l-1 12H6z', 'M9 8V6.5a3 3 0 0 1 6 0V8'],
  inbox: ['M4 13l2.5-8h11L20 13v6H4z', 'M4 13h4.5l1 2h5l1-2H20'],
  chat: ['M5 5h14v10H10l-4 4v-4H5z', 'M9 10h.01', 'M12 10h.01', 'M15 10h.01'],
  globe: [
    'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 1 0 0-17',
    'M3.5 12h17',
    'M12 3.5c2.5 2.6 2.5 14.4 0 17',
    'M12 3.5c-2.5 2.6-2.5 14.4 0 17',
  ],
  redirect: ['M4 17V12a4 4 0 0 1 4-4h11', 'M15.5 4.5 19 8l-3.5 3.5'],
  spark: [
    'M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z',
    'M18.5 16v4',
    'M16.5 18h4',
  ],
  gear: [
    'M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
    'M12 3v2.5',
    'M12 18.5V21',
    'M3 12h2.5',
    'M18.5 12H21',
    'M5.6 5.6l1.8 1.8',
    'M16.6 16.6l1.8 1.8',
    'M5.6 18.4l1.8-1.8',
    'M16.6 7.4l1.8-1.8',
  ],
  clock: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 1 0 0-17', 'M12 7.5V12l3 2'],
  grid: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v6H4V6h6'],
  sun: [
    'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8',
    'M12 2.5v2',
    'M12 19.5v2',
    'M2.5 12h2',
    'M19.5 12h2',
    'M5.3 5.3l1.4 1.4',
    'M17.3 17.3l1.4 1.4',
    'M5.3 18.7l1.4-1.4',
    'M17.3 6.7l1.4-1.4',
  ],
  moon: ['M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z'],
  monitor: ['M3.5 5h17v11h-17z', 'M9 20h6', 'M12 16v4'],
  chevron: ['M7 10l5 5 5-5'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  plus: ['M12 5v14', 'M5 12h14'],
} as const satisfies Record<string, readonly string[]>;

export type IconName = keyof typeof ICONS;
