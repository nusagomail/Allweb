import { describe, expect, it } from 'vitest';

import { formatLocalDateTime, parseLocalDateTime } from '../src';

const WIB = 7 * 60;

describe('waktu lokal (jadwal terbit, WIB)', () => {
  it('datetime-local WIB → UTC dan kembali', () => {
    const date = parseLocalDateTime('2026-12-10T09:30', WIB);
    expect(date?.toISOString()).toBe('2026-12-10T02:30:00.000Z');
    expect(date && formatLocalDateTime(date, WIB)).toBe('2026-12-10T09:30');
    expect(parseLocalDateTime('2027-01-01T03:00', WIB)?.toISOString()).toBe(
      '2026-12-31T20:00:00.000Z',
    );
  });

  it('format salah atau tanggal mustahil → null', () => {
    for (const value of ['', '2026-12-10', '2026-02-31T10:00', '2026-12-10T24:00', 'besok']) {
      expect(parseLocalDateTime(value, WIB), value).toBeNull();
    }
  });
});
