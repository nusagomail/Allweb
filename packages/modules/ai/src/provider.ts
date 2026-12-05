/**
 * Penyedia AI (ADR 0028). Kode lain hanya mengenal `AiProvider`; Workers AI dipanggil lewat
 * binding `AI` dan SELALU lewat AI Gateway (log, rate limit, batas biaya). Penyedia palsu
 * dipakai tes lokal/CI karena binding AI selalu memakai layanan remote (berbayar).
 */

/** Model teks default: cepat, multibahasa, murah ($0,06/$0,40 per juta token masuk/keluar). */
export const DEFAULT_TEXT_MODEL = '@cf/zai-org/glm-4.7-flash';
/** Model yang bisa membaca gambar (alt otomatis): multibahasa, $0,10/$0,30 per juta token. */
export const DEFAULT_VISION_MODEL = '@cf/google/gemma-4-26b-a4b-it';

/** Batas keras per permintaan supaya biaya per panggilan kecil dan bisa diperkirakan. */
export const MAX_PROMPT_CHARS = 12_000;
export const MAX_OUTPUT_TOKENS = 2048;
/** Gambar yang dikirim ke AI (pakai versi WebP kecil dari media library). */
export const MAX_IMAGE_BYTES = 1_500_000;
export const AI_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AiImageType = (typeof AI_IMAGE_TYPES)[number];

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiImage {
  mimeType: AiImageType;
  data: Uint8Array;
}

/** Minta jawaban JSON sesuai schema (JSON Schema sederhana: objek berisi teks). */
export interface AiJsonFormat {
  name: string;
  schema: { type: 'object'; properties: Record<string, { type: 'string' }>; required: string[] };
}

export interface AiRequest {
  messages: AiMessage[];
  /** Maksimal token jawaban (dipotong ke `MAX_OUTPUT_TOKENS`). */
  maxTokens?: number | undefined;
  /** Gambar untuk pesan pengguna terakhir → model penglihatan. */
  image?: AiImage | undefined;
  json?: AiJsonFormat | undefined;
}

/** Label yang ikut ke log AI Gateway (siapa & fitur apa yang memakai). */
export interface AiCallMeta {
  siteId: string;
  feature: string;
}

export interface AiResult {
  text: string;
  model: string;
}

export interface AiProvider {
  readonly name: 'workers-ai' | 'fake';
  generate(request: AiRequest, meta: AiCallMeta): Promise<AiResult>;
}

/**
 * Bentuk minimal binding Workers AI yang dipakai di sini (sengaja sempit supaya paket ini
 * tidak bergantung pada tipe runtime Cloudflare dan mudah dites).
 */
export interface AiBinding {
  run(
    model: string,
    inputs: {
      messages: unknown[];
      max_tokens: number;
      chat_template_kwargs: { enable_thinking: boolean };
      response_format?: unknown;
    },
    options: {
      gateway: {
        id: string;
        metadata: Record<string, string>;
        skipCache?: boolean;
      };
    },
  ): Promise<unknown>;
}

/** Ambil teks jawaban dari bentuk respons Workers AI (lama `response` / gaya OpenAI). */
export function extractText(output: unknown): string | null {
  if (typeof output !== 'object' || output === null) return null;
  const o = output as { response?: unknown; choices?: unknown };
  if (typeof o.response === 'string') return o.response;
  if (Array.isArray(o.choices)) {
    const first: unknown = o.choices[0];
    if (typeof first === 'object' && first !== null) {
      const msg = (first as { message?: unknown }).message;
      if (typeof msg === 'object' && msg !== null) {
        const content = (msg as { content?: unknown }).content;
        if (typeof content === 'string') return content;
      }
    }
  }
  return null;
}

/** Base64 tanpa Buffer (jalan di Workers & Node). */
export function toBase64(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) {
    binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Pesan untuk API: gambar ditempel ke pesan pengguna terakhir (format image_url data URI). */
export function toApiMessages(request: AiRequest): unknown[] {
  const { image } = request;
  if (!image) return request.messages;
  const lastUser = request.messages.findLastIndex((m) => m.role === 'user');
  return request.messages.map((m, i) =>
    i === lastUser
      ? {
          role: 'user',
          content: [
            { type: 'text', text: m.content },
            {
              type: 'image_url',
              image_url: { url: `data:${image.mimeType};base64,${toBase64(image.data)}` },
            },
          ],
        }
      : m,
  );
}

export function workersAiProvider(
  binding: AiBinding,
  gatewayId: string,
  models: { text: string; vision: string } = {
    text: DEFAULT_TEXT_MODEL,
    vision: DEFAULT_VISION_MODEL,
  },
): AiProvider {
  return {
    name: 'workers-ai',
    async generate(request, meta) {
      const model = request.image ? models.vision : models.text;
      const output = await binding.run(
        model,
        {
          messages: toApiMessages(request),
          max_tokens: Math.min(request.maxTokens ?? MAX_OUTPUT_TOKENS, MAX_OUTPUT_TOKENS),
          // Model ini "berpikir" dulu secara default: boros token & bisa menghabiskan batas
          // jawaban. Tugas kita singkat, jadi dimatikan.
          chat_template_kwargs: { enable_thinking: false },
          ...(request.json
            ? {
                response_format: {
                  type: 'json_schema',
                  json_schema: {
                    name: request.json.name,
                    schema: request.json.schema,
                    strict: true,
                  },
                },
              }
            : {}),
        },
        { gateway: { id: gatewayId, metadata: { siteId: meta.siteId, feature: meta.feature } } },
      );
      const text = extractText(output);
      if (text === null) throw new Error('Jawaban AI tidak dikenali');
      return { text: text.trim(), model };
    },
  };
}

/** Penyedia palsu yang deterministik untuk tes (tidak memanggil jaringan, tanpa biaya). */
export function fakeAiProvider(): AiProvider {
  return {
    name: 'fake',
    generate(request, meta) {
      const last = request.messages.findLast((m) => m.role === 'user');
      const echo = (last?.content ?? '').replace(/\s+/g, ' ').slice(0, 60);
      const tag = `[AI tes:${meta.feature}${request.image ? ':gambar' : ''}]`;
      if (request.json) {
        const keys = Object.keys(request.json.schema.properties);
        const obj = Object.fromEntries(keys.map((k) => [k, `${tag} ${k}`]));
        return Promise.resolve({ text: JSON.stringify(obj), model: 'fake' });
      }
      return Promise.resolve({ text: `${tag} ${echo}`.trim(), model: 'fake' });
    },
  };
}
