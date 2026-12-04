---
name: seo-geo-check
description: Checklist SEO & GEO (optimasi untuk mesin pencari dan AI search) per halaman atau per situs Allweb — title/description, canonical, hreflang, Open Graph, JSON-LD, sitemap, robots, llms.txt, noindex di non-production, Lighthouse SEO. Pakai skill ini saat situs baru siap tayang, saat menambah jenis halaman/template baru, saat mengubah URL/redirect/domain, atau saat pemilik bertanya "kenapa tidak muncul di Google/ChatGPT".
---

# Cek SEO & GEO

Acuan: BLUEPRINT §9–10; ADR 0006 (URL bahasa), 0008 (URL blog/media), 0010 (robots & OG),
0011 (GEO & llms.txt), 0013 (cache). Logika ada di `packages/core/src/seo/` dan `geo/`; tema
hanya merender (`SeoHead.astro`).

## Per halaman (cek HTML yang dirender)

- [ ] `<title>` unik & deskriptif; `meta description` terisi (dari SEO halaman/artikel atau
      pengaturan situs).
- [ ] `<link rel="canonical">` **absolut**, memakai domain utama situs, path sesuai bahasa.
- [ ] `hreflang` untuk setiap bahasa yang benar-benar punya versi halaman ini + `x-default`.
- [ ] `<html lang>` sesuai bahasa halaman.
- [ ] Open Graph & Twitter: title, description, `og:image` (otomatis dari `/og/...` bila kosong),
      `og:locale`.
- [ ] Satu `<h1>`; urutan heading masuk akal.
- [ ] JSON-LD valid: Organization/WebSite (situs), Article + BreadcrumbList (artikel), FAQPage
      (blok faq). Cek di HTML: `script[type="application/ld+json"]`.
- [ ] Gambar punya `alt` (kosong hanya untuk dekoratif), ukuran `width`/`height`.

## Per situs

- [ ] `/robots.txt`, `/sitemap.xml` (+ `/sitemap-<locale>.xml`), `/llms.txt` merespons 200 dan
      hanya berisi URL situs itu (domain utama).
- [ ] **Hanya production + situs `active` yang boleh diindeks** (`apps/web/src/lib/seo.ts`).
      Staging/preview/draf → `noindex` + robots menolak. Jangan "memperbaiki" ini di staging.
- [ ] Redirect lama → baru (admin: **Redirect**) setelah URL berubah; tidak ada rantai/loop.
- [ ] Pengaturan SEO situs (admin → Pengaturan): deskripsi per bahasa, data organisasi (nama
      resmi, alamat, telepon, email) — dipakai JSON-LD & `llms.txt`.
- [ ] Kebijakan bot AI production (BLUEPRINT §16 no. 5) sudah diputuskan pemilik.
- [ ] Lighthouse SEO & agentic-browsing ≥ 90: `pnpm --filter @allweb/web lighthouse`
      (tambahkan URL bila template baru).

## Cara memeriksa cepat

- Otomatis: `apps/web/e2e/seo.spec.ts` & `geo.spec.ts` — tambahkan kasus untuk template baru.
- Manual (lokal): `curl -s -H 'host: <hostname>:4329' http://localhost:4329/<path>` lalu cari
  `canonical`, `hreflang`, `ld+json`.
- Laporkan ke pemilik dalam bahasa sederhana: apa yang sudah benar, apa yang perlu mereka isi
  (mis. deskripsi situs), dan apa yang menunggu keputusan mereka.
