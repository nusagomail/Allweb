/**
 * Penyedia AI (ADR 0028). Kode lain hanya mengenal `AiProvider`; Workers AI dipanggil lewat
 * binding `AI` dan SELALU lewat AI Gateway (log, rate limit, batas biaya). Penyedia palsu
 * dipakai tes lokal/CI karena binding AI selalu memakai layanan remote (berbayar).
 */

/** Model teks default: cepat, multibahasa, murah ($0,06/$0,40 per juta token masuk/keluar). */
export const DEFAULT_TEXT_MODEL = '@cf/zai-org/glm-4.7-flash';

/** Batas keras per permintaan supaya biaya per panggilan kecil dan bisa diperkirakan. */
export const MAX_PROMPT_CHARS = 4000;
export const MAX_OUTPUT_TOKENS = 512;

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiRequest {
  messages: AiMessage[];
  /** Maksimal token jawaban (dipotong ke `MAX_OUTPUT_TOKENS`). */
  maxTokens?: number;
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
    inputs: { messages: AiMessage[]; max_tokens: number },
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

export function workersAiProvider(
  binding: AiBinding,
  gatewayId: string,
  model: string = DEFAULT_TEXT_MODEL,
): AiProvider {
  return {
    name: 'workers-ai',
    async generate(request, meta) {
      const output = await binding.run(
        model,
        {
          messages: request.messages,
          max_tokens: Math.min(request.maxTokens ?? MAX_OUTPUT_TOKENS, MAX_OUTPUT_TOKENS),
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
      return Promise.resolve({
        text: `[AI tes:${meta.feature}] ${last?.content ?? ''}`.trim(),
        model: 'fake',
      });
    },
  };
}
