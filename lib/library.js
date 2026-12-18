// Bagian ini yang "baca" folder manga lo.
// Struktur yang dikenali:
//   manga/<Judul>/cover.jpg                (opsional)
//   manga/<Judul>/<Chapter>.cbz atau .zip  (chapter dalam bentuk ZIP)
//   manga/<Judul>/<Chapter>/001.jpg ...    (chapter dalam bentuk folder gambar)

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const yauzl = require('yauzl');

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.svg']);
const ARCHIVE_EXT = new Set(['.cbz', '.zip']);
const COVER_NAMES = ['cover.jpg', 'cover.jpeg', 'cover.png', 'cover.webp', 'cover.svg'];

const MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
};

// Urutan "natural": Chapter 2 sebelum Chapter 10
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const naturalSort = (a, b) => collator.compare(a, b);

const isImage = (name) => IMAGE_EXT.has(path.extname(name).toLowerCase());
const isHidden = (name) => name.startsWith('.') || name.startsWith('__MACOSX');
const mimeOf = (name) => MIME[path.extname(name).toLowerCase()] || 'application/octet-stream';

// Nama dari URL nggak boleh dipakai buat keluar dari folder manga (misal "../")
function safeName(name) {
  if (typeof name !== 'string' || !name || name === '.' || name === '..' ||
      name.includes('/') || name.includes('\\') || name.includes('\0')) {
    return null;
  }
  return name;
}

// Daftar halaman di dalam file ZIP disimpan sementara biar nggak dibuka ulang terus
const archiveCache = new Map(); // path -> { mtimeMs, pages }

function openZip(file) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true, autoClose: false }, (err, zip) => (err ? reject(err) : resolve(zip)));
  });
}

async function listArchivePages(file) {
  const stat = await fsp.stat(file);
  const cached = archiveCache.get(file);
  if (cached && cached.mtimeMs === stat.mtimeMs) return cached.pages;

  const zip = await openZip(file);
  const pages = await new Promise((resolve, reject) => {
    const names = [];
    zip.on('entry', (entry) => {
      const name = entry.fileName;
      if (!name.endsWith('/') && isImage(name) && !name.split('/').some(isHidden)) names.push(name);
      zip.readEntry();
    });
    zip.on('end', () => resolve(names.sort(naturalSort)));
    zip.on('error', reject);
    zip.readEntry();
  }).finally(() => zip.close());

  archiveCache.set(file, { mtimeMs: stat.mtimeMs, pages });
  return pages;
}

// Kirim satu gambar dari dalam ZIP langsung ke browser, tanpa ekstrak ke disk
async function streamArchiveEntry(file, entryName, res) {
  const zip = await openZip(file);
  return new Promise((resolve, reject) => {
    let found = false;
    const fail = (err) => { zip.close(); reject(err); };
    zip.on('entry', (entry) => {
      if (entry.fileName !== entryName) return zip.readEntry();
      found = true;
      zip.openReadStream(entry, (err, stream) => {
        if (err) return fail(err);
        res.type(mimeOf(entryName));
        res.set('Cache-Control', 'private, max-age=86400');
        stream.on('error', fail);
        stream.on('end', () => { zip.close(); resolve(); });
        stream.pipe(res);
      });
    });
    zip.on('end', () => { if (!found) fail(new Error('Halaman tidak ditemukan')); });
    zip.on('error', fail);
    zip.readEntry();
  });
}

class Library {
  constructor(root) {
    this.root = path.resolve(root);
  }

  async listSeries() {
    let entries;
    try {
      entries = await fsp.readdir(this.root, { withFileTypes: true });
    } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
    const names = entries.filter((e) => e.isDirectory() && !isHidden(e.name)).map((e) => e.name).sort(naturalSort);
    const result = [];
    for (const name of names) {
      const chapters = await this.listChapters(name);
      result.push({ id: name, title: name, chapterCount: chapters.length });
    }
    return result;
  }

  seriesDir(seriesId) {
    const name = safeName(seriesId);
    if (!name) return null;
    const dir = path.join(this.root, name);
    return fs.existsSync(dir) && fs.statSync(dir).isDirectory() ? dir : null;
  }

  async listChapters(seriesId) {
    const dir = this.seriesDir(seriesId);
    if (!dir) return [];
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    const chapters = [];
    for (const e of entries) {
      if (isHidden(e.name)) continue;
      const ext = path.extname(e.name).toLowerCase();
      if (e.isFile() && ARCHIVE_EXT.has(ext)) {
        chapters.push({ id: e.name, title: path.basename(e.name, path.extname(e.name)), type: 'archive' });
      } else if (e.isDirectory()) {
        const files = await fsp.readdir(path.join(dir, e.name));
        if (files.some(isImage)) chapters.push({ id: e.name, title: e.name, type: 'folder' });
      }
    }
    return chapters.sort((a, b) => naturalSort(a.title, b.title));
  }

  async getChapter(seriesId, chapterId) {
    const dir = this.seriesDir(seriesId);
    const name = safeName(chapterId);
    if (!dir || !name) return null;
    const chapters = await this.listChapters(seriesId);
    const index = chapters.findIndex((c) => c.id === name);
    if (index === -1) return null;
    const chapter = chapters[index];
    const full = path.join(dir, name);
    const pages = chapter.type === 'archive'
      ? await listArchivePages(full)
      : (await fsp.readdir(full)).filter((f) => isImage(f) && !isHidden(f)).sort(naturalSort);
    return {
      ...chapter,
      path: full,
      pages,
      prev: chapters[index - 1]?.id ?? null,
      next: chapters[index + 1]?.id ?? null,
    };
  }

  // Kirim halaman ke-N (mulai dari 1) dari satu chapter
  async sendPage(seriesId, chapterId, pageNumber, res) {
    const chapter = await this.getChapter(seriesId, chapterId);
    if (!chapter) return false;
    const pageName = chapter.pages[pageNumber - 1];
    if (!pageName) return false;
    if (chapter.type === 'archive') {
      await streamArchiveEntry(chapter.path, pageName, res);
    } else {
      res.set('Cache-Control', 'private, max-age=86400');
      res.type(mimeOf(pageName));
      await new Promise((resolve, reject) => {
        res.sendFile(path.join(chapter.path, pageName), (err) => (err ? reject(err) : resolve()));
      });
    }
    return true;
  }

  // Cover: pakai cover.jpg kalau ada, kalau nggak pakai halaman pertama chapter pertama
  async sendCover(seriesId, res) {
    const dir = this.seriesDir(seriesId);
    if (!dir) return false;
    const files = await fsp.readdir(dir);
    const cover = files.find((f) => COVER_NAMES.includes(f.toLowerCase()));
    if (cover) {
      res.set('Cache-Control', 'private, max-age=3600');
      res.type(mimeOf(cover));
      await new Promise((resolve, reject) => {
        res.sendFile(path.join(dir, cover), (err) => (err ? reject(err) : resolve()));
      });
      return true;
    }
    const [first] = await this.listChapters(seriesId);
    if (!first) return false;
    return this.sendPage(seriesId, first.id, 1, res);
  }
}

module.exports = { Library };
