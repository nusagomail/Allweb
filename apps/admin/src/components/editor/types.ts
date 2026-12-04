import type { BlockFormSpec, BlockType, FieldSpec } from '@allweb/blocks';

export type { BlockFormSpec, BlockType, FieldSpec };

/** Objek data yang sedang diedit (isi blok, item daftar, grup). */
export type Data = Record<string, unknown>;

export interface MediaOption {
  id: string;
  label: string;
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
