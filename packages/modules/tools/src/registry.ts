/**
 * Daftar alat interaktif (BLUEPRINT §"Alat interaktif"). Setiap alat = konfigurasi Zod
 * (diatur dari admin lewat blok `tool`) + komponen island Svelte. Menambah alat: tambahkan
 * schema di sini, form di `@allweb/blocks` (fields.ts), dan komponen di tema `_base`.
 */
import { z } from 'zod';

import { loanConfigIssues, loanConfigShape } from './loan';

export const TOOLS = [
  {
    key: 'loan_calculator',
    name: 'Kalkulator cicilan',
    description: 'Perkiraan cicilan bulanan dari jumlah pinjaman, bunga, dan jangka waktu.',
  },
] as const;
export type ToolKey = (typeof TOOLS)[number]['key'];

/** Isian bersama setiap alat: judul bagian & pengantar (teks polos). */
const common = {
  title: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\r\n]*$/, 'Tidak boleh berisi baris baru')
    .optional(),
  intro: z.string().trim().min(1).max(500).optional(),
};

/** Data blok `tool`: union per jenis alat (seperti blok `embed`). */
export const toolDataSchema = z
  .discriminatedUnion('tool', [
    z.strictObject({ tool: z.literal('loan_calculator'), ...common, ...loanConfigShape }),
  ])
  .superRefine((data, ctx) => {
    for (const issue of loanConfigIssues(data))
      ctx.addIssue({ code: 'custom', path: [issue.path], message: issue.message });
  });
export type ToolData = z.output<typeof toolDataSchema>;
