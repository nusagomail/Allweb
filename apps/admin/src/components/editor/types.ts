import type { BlockFormSpec, BlockType, FieldSpec } from '@allweb/blocks';

export type { BlockFormSpec, BlockType, FieldSpec };

/** Objek data yang sedang diedit (isi blok, item daftar, grup). */
export type Data = Record<string, unknown>;

export interface MediaOption {
  id: string;
  label: string;
  /** Gambar untuk isian gambar, video untuk isian video (ADR 0024). */
  kind: 'image' | 'video';
}

export interface EditorBlock {
  id: string;
  type: BlockType;
  v: number;
  data: Data;
}

export interface Issue {
  path: string;
  message: string;
}

/** Isi bahasa lain yang bisa dijadikan sumber terjemahan AI (ADR 0030). */
export interface TranslateSource<T> {
  locale: string;
  label: string;
  value: T;
}
