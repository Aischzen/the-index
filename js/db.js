// Penyimpanan di HP pakai IndexedDB (database bawaan browser).
// Isinya:
//   series   : { id, title, cover (gambar kecil), createdAt, last: { chapterId, page, updatedAt } }
//   chapters : { id, seriesId, title, kind: 'zip' | 'images', blob, entries, pages, pageCount, size, progress }

const DB_NAME = 'manga-reader';
let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('series', { keyPath: 'id' });
        const chapters = db.createObjectStore('chapters', { keyPath: 'id' });
        chapters.createIndex('seriesId', 'seriesId');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

// Bungkus request IndexedDB jadi Promise biar enak dipakai pakai await
function done(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name, mode = 'readonly') {
  return (await openDb()).transaction(name, mode).objectStore(name);
}

function newId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const db = {
  async allSeries() {
    return done((await store('series')).getAll());
  },
  async getSeries(id) {
    return done((await store('series')).get(id));
  },
  async putSeries(series) {
    return done((await store('series', 'readwrite')).put(series));
  },
  async getChapter(id) {
    return done((await store('chapters')).get(id));
  },
  async putChapter(chapter) {
    return done((await store('chapters', 'readwrite')).put(chapter));
  },
  // Daftar chapter tanpa isi file (biar ringan), diurutkan natural
  async chaptersOf(seriesId) {
    const s = await store('chapters');
    const list = [];
    await new Promise((resolve, reject) => {
      const req = s.index('seriesId').openCursor(IDBKeyRange.only(seriesId));
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return resolve();
        const { blob, pages, entries, ...meta } = cursor.value;
        list.push(meta);
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
    return list.sort((a, b) => naturalSort(a.title, b.title));
  },
  async deleteChapter(id) {
    return done((await store('chapters', 'readwrite')).delete(id));
  },
  async deleteSeries(id) {
    for (const ch of await this.chaptersOf(id)) await this.deleteChapter(ch.id);
    return done((await store('series', 'readwrite')).delete(id));
  },
};
