<div align="center">

# MuseLihat

**Ruang kerja multi-akun yang rapi untuk asisten AI, dengan layar terbagi, kartu konteks, siaran prompt, dan pusat skill bersama.**

</div>

---

## Fitur Utama

- **Ruang Kerja Multi-Akun**: Kelola banyak akun Muse AI maupun asisten AI web lainnya dalam sesi terpisah yang terisolasi.
- **Layar Terbagi (Split View)**: Bandingkan dua akun secara berdampingan lengkap dengan pengatur rasio layar.
- **Siaran Prompt (Broadcast)**: Kirim satu prompt ke beberapa akun sekaligus untuk membandingkan jawaban.
- **Estafet Konteks (Handoff)**: Pindahkan ringkasan percakapan dari satu akun ke akun lain tanpa kehilangan alur.
- **Kartu Konteks Bersama**: Simpan profil, gaya penulisan, dan konteks proyek untuk disuntikkan ke akun mana saja.
- **Pusat Skill & MCP**: Tambah skill kustom (`SKILL.md` atau teks instruksi), lalu pasang ke **semua akun Muse sekaligus** atau **hanya satu akun tertentu**.
- **Bahasa Indonesia**: Seluruh antarmuka aplikasi hadir dalam Bahasa Indonesia.
- **Pengaturan Repositori GitHub Mandiri**: Hubungkan repositori GitHub milik Anda sendiri (`pemilik/repo`) langsung melalui menu **Pengaturan**.

## Menjalankan Aplikasi

```bash
npm install
npm run dev
```

Untuk build versi web:

```bash
npm run build
```

Untuk membangun aplikasi desktop (Electron):

```bash
npm run dist       # Windows
npm run dist:mac   # macOS
```
