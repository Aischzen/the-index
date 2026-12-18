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
- **Google Drive**: simpen manga di Drive, INDEX narik halamannya pas dibaca (lihat bagian di bawah)
- Panel **Continue Reading**, bookmark (pita merah), pencarian, dan urutan library (terakhir dibaca, baru ditambah, A–Z, bookmark dulu)

## Google Drive (opsional)
Manga bisa disimpen di Google Drive biar nggak makan memori HP. INDEX cuma **membaca** isi Drive lo, nggak pernah ngubah atau ngehapus file di sana.

**Susunan folder di Drive:**
```
INDEX/                      ← nama folder bisa diganti di pengaturan
  One Piece/                ← 1 folder = 1 judul
    cover.jpg               ← opsional
    Chapter 1.cbz           ← 1 file CBZ/ZIP = 1 chapter
    Chapter 2/              ← atau 1 folder isi gambar = 1 chapter
      001.jpg
      002.jpg
```

**Cara kerjanya:**
- **Sync** = INDEX baca daftar folder dan nampilin judul plus chapternya. File-nya sendiri belum di-download.
- Pas baca, halaman diambil dari Drive **satu per satu**, nggak sekaligus satu chapter. Halaman yang udah dibaca disimpen di HP (cache), batasnya bisa diatur (default 500 MB). Kalau udah lewat batas, yang paling lama nggak dibuka dihapus otomatis.
- **Download all** di halaman judul, atau tombol ⬇ per chapter (lewat **Edit**) = simpen chapter utuh di HP biar bisa dibaca **tanpa internet**.
- Ada 2 cara nyambung, dua-duanya cuma izin **baca**:
  - **Jembatan Apps Script** (disarankan): nggak perlu login lagi, INDEX ngambil kunci baru sendiri.
  - **Client ID**: login Google berlaku ±1 jam. Kalau udah habis, INDEX minta login lagi (tinggal tap).

### Cara 1: Jembatan Apps Script (nggak perlu login tiap jam)
Script kecil di akun Google lo yang ngasih INDEX kunci baca Drive, tapi **cuma kalau kunci rahasianya cocok**. Paling enak dikerjain di PC.
1. Buka INDEX → ☁️ → **Stay signed in (Apps Script)**. Di situ udah ada **Secret key** acak (boleh diganti, minimal 12 karakter). Catat/kirim ke diri sendiri.
2. Buka **script.google.com** → **New project**, kasih nama `INDEX bridge`.
3. Ganti semua isi `Code.gs` pakai isi file [`apps-script/Code.gs`](apps-script/Code.gs) (atau tombol **Copy Code.gs** di INDEX, kunci lo udah langsung keisi). Kalau copy dari GitHub, ganti `CHANGE-ME-to-a-long-secret` pakai kunci lo.
4. ⚙️ **Project Settings** → centang **Show "appsscript.json" manifest file in editor** → balik ke Editor → ganti isi `appsscript.json` pakai [`apps-script/appsscript.json`](apps-script/appsscript.json) (tombol **Copy appsscript.json**). Ini yang bikin izinnya cuma **baca**. Klik 💾 Save.
5. **Deploy** → **New deployment** → ⚙️ pilih **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone** (aman, tanpa kunci rahasia script-nya nolak)
   - **Deploy** → **Authorize access** → pilih akun → *"Google hasn't verified this app"* → **Advanced** → **Go to INDEX bridge (unsafe)** → **Allow**. Itu normal buat script bikinan sendiri.
6. Copy **Web app URL** (`https://script.google.com/macros/s/…/exec`), tempel di INDEX → **Save bridge** → **Sync now**.

**Kalau gagal:**
- *"The bridge rejected the secret key"* → kunci di INDEX sama `KEY` di script beda. Kalau script-nya diubah, wajib **Deploy → Manage deployments → ✏️ → Version: New version → Deploy** biar perubahannya kepake.
- *"Could not reach your Apps Script bridge"* → cek URL-nya akhiran `/exec`, dan *Who has access* = **Anyone**.
- *"Google Drive API is turned off for this connection"* → Apps Script pake project Google Cloud tersembunyi miliknya sendiri, bukan project `INDEX` lo, dan di situ Drive API mati. Sambungin ke project `INDEX`:
  1. console.cloud.google.com → pilih project `INDEX` → copy **Project number** (angka, bukan Project ID)
  2. Apps Script → ⚙️ Project Settings → **Change project** → tempel angkanya → **Set project**
  3. Balik ke Editor → pilih `doGet` → **Run** → izinin aksesnya (sama kayak pas deploy)
  4. Deploy → Manage deployments → ✏️ → Version: **New version** → Deploy
  5. Google Auth Platform → **Audience** → **Publish app**. Kalau masih status *Testing*, izinnya **kedaluwarsa tiap 7 hari**. Aplikasi pribadi nggak perlu diverifikasi Google, cuma bakal muncul peringatan "unverified" pas izin.
- Kunci rahasia = kunci rumah. Jangan disebar. Kalau bocor, ganti `KEY` di script, deploy New version, terus tempel kunci baru di INDEX.

### Cara 2: Client ID (login tiap ±1 jam)
**Setup sekali doang (±10 menit, gratis):**
1. Buka **console.cloud.google.com**, login pake akun Google yang Drive-nya nyimpen manga.
2. Bikin project baru, misal namanya `INDEX`.
3. Cari **Google Drive API** di kolom pencarian atas → klik **Enable**.
4. Buka menu **Google Auth Platform** (dulu namanya *OAuth consent screen*) → **Get started**:
   - App name: `INDEX`, isi email lo sendiri
   - Audience: **External**
   - Selesaiin sampe beres
5. Masih di Google Auth Platform → **Audience** → **Test users** → **Add users** → masukin email Gmail lo sendiri.
6. Menu **Clients** → **Create client**:
   - Application type: **Web application**
   - Authorized JavaScript origins: `https://aischzen.github.io`
   - Klik **Create**, terus **copy Client ID**-nya (akhirannya `.apps.googleusercontent.com`)
7. Buka INDEX → ikon ☁️ di atas → paste Client ID → **Save Client ID** → **Connect & sync**.
8. Pas login pertama kali bakal muncul **"Google hasn't verified this app"**. Itu normal buat aplikasi pribadi, klik **Continue**.

> Nama menu di Google Cloud kadang berubah. Kalau ada yang beda, cari menu yang artinya sama: *Enable API*, *OAuth consent / Audience*, *Test users*, *Credentials / Clients*.
>
> Client ID **bukan rahasia** (memang dipake di browser), jadi aman ditempel di aplikasi.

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
| `js/drive.js`, `js/drive-ui.js` | Google Drive: login, sinkron folder, ambil halaman per potongan, cache, download offline |
| `apps-script/` | Script jembatan Apps Script (ditempel di script.google.com, bukan bagian aplikasinya) |
| `js/zip.js` | Pembaca file CBZ/ZIP langsung di browser |
| `js/db.js` | Penyimpanan di HP (IndexedDB) |
| `sw.js` | Bikin aplikasi bisa jalan offline. **Naikin `VERSION`** tiap kali ubah file aplikasi, biar HP ngambil versi baru |
| `manifest.webmanifest`, `icons/` | Biar bisa di-install ke home screen |
