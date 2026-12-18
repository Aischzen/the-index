// Server utama. Jalankan dengan: npm start
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const { Library } = require('./lib/library');
const { ProgressStore } = require('./lib/progress');

// Pengaturan: bisa diganti lewat environment variable
const PORT = Number(process.env.PORT) || 3000;
const MANGA_DIR = process.env.MANGA_DIR || path.join(__dirname, 'manga');
const DATA_FILE = path.join(__dirname, 'data', 'progress.json');

const library = new Library(MANGA_DIR);
const progress = new ProgressStore(DATA_FILE);
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Biar error di route async nggak bikin server mati
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// Daftar semua judul
app.get('/api/series', wrap(async (req, res) => {
  const series = await library.listSeries();
  res.json(series.map((s) => ({
    ...s,
    cover: `/api/series/${encodeURIComponent(s.id)}/cover`,
    last: progress.get(s.id)?.last ?? null,
  })));
}));

// Detail satu judul + daftar chapter
app.get('/api/series/:series', wrap(async (req, res) => {
  if (!library.seriesDir(req.params.series)) return res.status(404).json({ error: 'Judul tidak ditemukan' });
  const chapters = await library.listChapters(req.params.series);
  const p = progress.get(req.params.series);
  res.json({
    id: req.params.series,
    title: req.params.series,
    cover: `/api/series/${encodeURIComponent(req.params.series)}/cover`,
    last: p?.last ?? null,
    chapters: chapters.map((c) => ({ id: c.id, title: c.title, progress: p?.chapters?.[c.id] ?? null })),
  });
}));

app.get('/api/series/:series/cover', wrap(async (req, res) => {
  if (!(await library.sendCover(req.params.series, res))) res.status(404).end();
}));

// Info satu chapter: jumlah halaman + chapter sebelum/sesudah
app.get('/api/series/:series/chapters/:chapter', wrap(async (req, res) => {
  const ch = await library.getChapter(req.params.series, req.params.chapter);
  if (!ch) return res.status(404).json({ error: 'Chapter tidak ditemukan' });
  res.json({
    series: req.params.series,
    id: ch.id,
    title: ch.title,
    pageCount: ch.pages.length,
    prev: ch.prev,
    next: ch.next,
    progress: progress.get(req.params.series)?.chapters?.[ch.id] ?? null,
  });
}));

// Gambar halaman ke-N (mulai dari 1)
app.get('/api/series/:series/chapters/:chapter/pages/:page', wrap(async (req, res) => {
  const page = Number.parseInt(req.params.page, 10);
  if (!Number.isInteger(page) || page < 1) return res.status(400).end();
  if (!(await library.sendPage(req.params.series, req.params.chapter, page, res))) res.status(404).end();
}));

// Simpan progress baca
app.post('/api/progress', wrap(async (req, res) => {
  const { series, chapter, page } = req.body ?? {};
  const ch = await library.getChapter(series, chapter);
  const n = Number.parseInt(page, 10);
  if (!ch || !Number.isInteger(n) || n < 1 || n > ch.pages.length) {
    return res.status(400).json({ error: 'Data progress tidak valid' });
  }
  progress.set(series, chapter, n, ch.pages.length);
  res.json({ ok: true });
}));

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return res.destroy();
  res.status(500).json({ error: 'Terjadi kesalahan di server' });
});

// Alamat IP PC di jaringan WiFi, biar bisa dibuka dari HP
function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n📚 Manga Reader jalan!`);
  console.log(`   Folder manga : ${path.resolve(MANGA_DIR)}`);
  console.log(`   Di PC ini    : http://localhost:${PORT}`);
  for (const ip of lanAddresses()) console.log(`   Dari HP      : http://${ip}:${PORT}`);
  console.log('\n   Tekan Ctrl+C buat berhenti.\n');
});
