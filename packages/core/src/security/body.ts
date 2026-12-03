/**
 * Baca body request dengan batas ukuran yang benar-benar ditegakkan (ADR 0012).
 * `Content-Length` bisa tidak ada (chunked) atau bohong, jadi byte dihitung saat dibaca.
 * Hasil `null` = terlalu besar; pembacaan dihentikan begitu batas terlampaui.
 */
export async function readBodyLimited(
  request: Request,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = request.headers.get('content-length');
  if (declared !== null && Number(declared) > maxBytes) return null;
  if (!request.body) return new Uint8Array(0);

  const reader = (request.body as ReadableStream<Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** Form dari body yang sudah dibatasi. `null` = terlalu besar atau bukan form yang valid. */
export async function readFormLimited(
  request: Request,
  maxBytes: number,
): Promise<FormData | null> {
  const type = request.headers.get('content-type') ?? '';
  if (!/^(application\/x-www-form-urlencoded|multipart\/form-data)/i.test(type)) return null;
  const body = await readBodyLimited(request, maxBytes);
  if (!body) return null;
  try {
    return await new Response(body, { headers: { 'content-type': type } }).formData();
  } catch {
    return null;
  }
}
