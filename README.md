# INDEX

*“Don’t you think that’s a wonderful story?”*

Arsip manga pribadi bergaya Modern Gothic × Grimoire.

Aplikasi baca manga pribadi yang **jalan langsung di HP**. Nggak butuh PC atau server, dan bisa dibaca **offline**.
Bisa di Android maupun iPhone.

## Fitur
- Import manga dari memori HP: file **CBZ/ZIP** (1 file = 1 chapter) atau **kumpulan gambar** (dipilih barengan = 1 chapter)
- Judul manga ditebak otomatis dari nama file (misal `One Piece - Chapter 12.cbz` → judul **One Piece**, chapter **Chapter 12**)
- Library plus cover otomatis, daftar chapter plus status baca (lagi dibaca / selesai)
- Reader 2 mode: **scroll** (ala webtoon) dan **per halaman** (kanan→kiri atau kiri→kanan)
- Otomatis inget halaman terakhir yang dibaca
- Bisa di-install ke home screen kayak aplikasi biasa, dan tetep jalan tanpa internet
- Hapus chapter/judul, ganti judul, lihat memori yang kepake
- Tombol **"Try with sample manga"** buat nyobain tanpa file apa pun
- Panel **Continue Reading**, bookmark (pita merah), pencarian, dan urutan library (terakhir dibaca, baru ditambah, A–Z, bookmark dulu)

## Penting diketahui
- Manga lo disimpen **di browser HP** itu sendiri. Nggak di-upload ke mana pun, dan nggak bisa dilihat orang lain.
- Kalau lo **hapus data browser / data situs**, manga di aplikasi ikut kehapus. File asli di memori HP tetep aman, tinggal import ulang.
- Data di Chrome sama di aplikasi yang udah di-install itu satu tempat. Tapi data di browser lain (misal Firefox) beda sendiri.
- Di iPhone wajib pakai **Safari**, terus *Add to Home Screen*. Kalau cuma dibuka lewat tab Safari biasa, iOS bisa ngehapus datanya kalau lama nggak dibuka.

## Cara online-in (sekali doang)
Aplikasinya di-hosting gratis pakai **GitHub Pages**:
1. Buka repo ini di GitHub → **Settings** → **Pages**
2. Di *Build and deployment*: Source = **Deploy from a branch**, Branch = **main**, folder **/ (root)**, terus **Save**
3. Tunggu 1–2 menit, alamatnya bakal muncul di halaman itu, bentuknya `https://<username>.github.io/the-index/`

> GitHub Pages gratis cuma buat repo **public**. Repo ini isinya cuma kode aplikasi, nggak ada manga atau data pribadi,
> jadi aman dijadiin public (Settings → General → Danger Zone → Change visibility).

## Cara pakai di HP
1. Buka alamat GitHub Pages tadi di **Chrome** (Android) atau **Safari** (iPhone)
2. Install ke home screen:
   - Android: tekan tombol **⬇ Install** di aplikasi, atau menu ⋮ → *Add to Home screen / Install app*
   - iPhone: tombol **Share** → *Add to Home Screen*
3. Buka dari ikon di home screen → **+ Tambah** → pilih file CBZ/ZIP atau gambar → **Import**
4. Baca! 🎉

## Buat yang mau ngoprek
Nggak butuh install apa-apa buat **makai**. Node.js cuma dibutuhin kalau mau ngetes di komputer:
```bash
npm run dev      # jalanin di http://localhost:8080
npm run dummy    # bikin file CBZ contoh di folder test-files/
npm run icons    # bikin ulang ikon aplikasi
```

| File | Fungsinya |
|---|---|
| `index.html`, `js/library.js` | Halaman library |
| `series.html`, `js/series.js` | Halaman daftar chapter, plus edit/hapus |
| `reader.html`, `js/reader.js` | Reader (mode scroll dan per halaman) |
| `js/import.js` | Import file dari HP, plus manga contoh |
| `js/ornaments.js` | Ornamen & ikon SVG (mata, sayap, pita, segel, sulur, bingkai segi enam) |
| `fonts/` | Font Cinzel Decorative, Cinzel, Cormorant Garamond (lisensi OFL, file lisensinya ada di folder ini) |
| `js/zip.js` | Pembaca file CBZ/ZIP langsung di browser |
| `js/db.js` | Penyimpanan di HP (IndexedDB) |
| `sw.js` | Bikin aplikasi bisa jalan offline. **Naikin `VERSION`** tiap kali ubah file aplikasi, biar HP ngambil versi baru |
| `manifest.webmanifest`, `icons/` | Biar bisa di-install ke home screen |
