# 📚 Manga Reader

Web buat baca koleksi manga pribadi lo. Jalan di PC, bisa dibaca dari HP lewat WiFi rumah.

## Fitur
- Library: semua judul plus cover, bisa dicari
- Daftar chapter plus status baca (lagi dibaca / selesai)
- Reader 2 mode: **scroll** (ala webtoon) dan **per halaman** (kanan→kiri atau kiri→kanan)
- Otomatis inget halaman terakhir yang dibaca
- Bisa baca file `.cbz` / `.zip` atau folder isi gambar

## Cara jalanin (pertama kali)
1. Install **Node.js versi 22 atau lebih baru** dari https://nodejs.org (pilih yang LTS).
2. Buka terminal (Windows: PowerShell) di folder project ini, terus jalanin:
   ```bash
   npm install
   ```
3. (Opsional) Bikin manga contoh buat ngetes:
   ```bash
   npm run dummy
   ```
4. Jalanin servernya:
   ```bash
   npm start
   ```
5. Buka alamat yang muncul di terminal:
   - Di PC: `http://localhost:3000`
   - Di HP (harus satu WiFi sama PC): alamat yang ada tulisan **Dari HP**

Buat berhenti, tekan `Ctrl + C` di terminal.

> Kalau HP nggak bisa buka, biasanya keblok firewall. Di Windows, pas muncul popup firewall, centang **Private network** terus klik Allow.

## Cara naro manga
Taruh di folder `manga/` dengan struktur kayak gini:
```
manga/
  Judul Manga A/
    cover.jpg              ← opsional, kalau nggak ada pakai halaman pertama
    Chapter 1.cbz
    Chapter 2.cbz
  Judul Manga B/
    Chapter 1/
      001.jpg
      002.jpg
```
- Satu folder = satu judul. Isinya file `.cbz`/`.zip` atau folder gambar, masing-masing jadi satu chapter.
- Urutan chapter otomatis (Chapter 2 sebelum Chapter 10).
- Abis nambah manga, cukup refresh halaman, nggak perlu restart server.

Kalau manga lo disimpen di tempat lain (misalnya `D:\Manga`), jalanin pakai:
```powershell
$env:MANGA_DIR="D:\Manga"; npm start
```

## Isi project (buat yang mau ngoprek)
| File | Fungsinya |
|---|---|
| `server.js` | Server utama dan semua alamat API |
| `lib/library.js` | Baca folder manga, buka file CBZ, kirim gambar |
| `lib/progress.js` | Simpan progress baca ke `data/progress.json` |
| `public/` | Tampilan: `index.html` (library), `series.html` (daftar chapter), `reader.html` (reader) |
| `scripts/make-dummy.js` | Generator manga contoh |
