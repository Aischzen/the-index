// Nyimpen "terakhir baca sampai mana" ke file data/progress.json
const fs = require('node:fs');
const path = require('node:path');

class ProgressStore {
  constructor(file) {
    this.file = file;
    this.data = {};
    try {
      this.data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      this.data = {}; // file belum ada / rusak: mulai dari kosong
    }
  }

  get(seriesId) {
    return this.data[seriesId] ?? null;
  }

  all() {
    return this.data;
  }

  set(seriesId, chapterId, page, totalPages) {
    const series = this.data[seriesId] ?? { chapters: {} };
    series.last = { chapter: chapterId, page, updatedAt: new Date().toISOString() };
    series.chapters[chapterId] = { page, totalPages };
    this.data[seriesId] = series;
    this.save();
    return series;
  }

  save() {
    // Tulis ke file sementara dulu, baru di-rename: biar file nggak rusak kalau PC mati mendadak
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { ProgressStore };
