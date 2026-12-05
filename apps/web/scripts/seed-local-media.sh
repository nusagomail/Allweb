#!/bin/sh
# Unggah gambar demo ke R2 LOKAL (Miniflare) untuk Situs Demo A. Tidak menyentuh Cloudflare.
set -e
SITE=00000000-0000-4000-8000-00000000000a
for f in ../../packages/db/seed/media/*.svg; do
  wrangler r2 object put "allweb-media-production/$SITE/demo/$(basename "$f")" \
    --local --persist-to ../../.wrangler/state --file "$f" --content-type image/svg+xml >/dev/null
done
wrangler r2 object put "allweb-media-production/$SITE/demo/video.mp4" \
  --local --persist-to ../../.wrangler/state --file ../../packages/db/seed/media/video.mp4 \
  --content-type video/mp4 >/dev/null
echo "Media demo lokal diunggah."
