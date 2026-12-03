# 0003: CSP berbasis hash, bukan nonce

- **Status:** Diterima (pemilik, 2026-12-03). Memperjelas BLUEPRINT §11 ("nonce untuk inline script jika perlu").
- **Konteks:** Nonce harus unik di setiap response, sedangkan HTML yang dilayani dari edge cache selalu identik, sehingga nonce di halaman cache tidak lagi rahasia.
- **Keputusan:** Script/style inline diizinkan lewat **hash SHA-256** di header CSP. Jumlah inline script dibuat seminimal mungkin (misalnya skrip dark mode). Script lain dimuat sebagai file dari origin sendiri.
- **Konsekuensi:** Setiap perubahan isi inline script mengubah hash-nya. Hash dihitung otomatis saat build/render dan dicek oleh tes.
