// Penyimpanan di HP pakai IndexedDB (database bawaan browser).
// Isinya:
//   series   : { id, title, cover (gambar kecil), createdAt, last: { chapterId, page, updatedAt } }
//   chapters : { id, seriesId, title, kind: 'zip' | 'images' | 'drive-zip' | 'drive-folder',
//                blob, entries, pages, pageCount, size, progress }
//   pages    : cache halaman dari Google Drive { key, chapterId, blob, size, usedAt }

const DB_NAME = 'manga-reader';
let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 2);
      req.onupgradeneeded = (e) => {
        // Upgrade bertahap: data lama tetap aman, cuma nambah tempat baru
        const db = req.result;
        if (e.oldVersion < 1) {
          db.createObjectStore('series', { keyPath: 'id' });
          const chapters = db.createObjectStore('chapters', { keyPath: 'id' });
          chapters.createIndex('seriesId', 'seriesId');
        }
        if (e.oldVersion < 2) {
          const pages = db.createObjectStore('pages', { keyPath: 'key' });
          pages.createIndex('usedAt', 'usedAt');
          pages.createIndex('chapterId', 'chapterId');
        }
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
        const { blob, pages, entries, files, offlinePages, ...meta } = cursor.value;
        meta.offline = !!(blob || offlinePages);
        list.push(meta);
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
    return list.sort((a, b) => naturalSort(a.title, b.title));
  },
  async deleteChapter(id) {
    await this.clearPageCache(id);
    return done((await store('chapters', 'readwrite')).delete(id));
  },

  // ---------- Cache halaman dari Drive ----------
  async getCachedPage(key) {
    const s = await store('pages', 'readwrite');
    const hit = await done(s.get(key));
    if (hit) { hit.usedAt = Date.now(); s.put(hit); }
    return hit?.blob ?? null;
  },
  async putCachedPage(key, chapterId, blob) {
    return done((await store('pages', 'readwrite')).put({ key, chapterId, blob, size: blob.size, usedAt: Date.now() }));
  },
  async pageCacheSize() {
    const s = await store('pages');
    let total = 0;
    await new Promise((resolve, reject) => {
      const req = s.openCursor();
      req.onsuccess = () => { const c = req.result; if (!c) return resolve(); total += c.value.size || 0; c.continue(); };
      req.onerror = () => reject(req.error);
    });
    return total;
  },
  // Buang halaman yang paling lama nggak dibuka sampai total di bawah batas
  async trimPageCache(limitBytes) {
    let total = await this.pageCacheSize();
    if (total <= limitBytes) return;
    const s = await store('pages', 'readwrite');
    await new Promise((resolve, reject) => {
      const req = s.index('usedAt').openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (!c || total <= limitBytes * 0.9) return resolve();
        total -= c.value.size || 0;
        c.delete();
        c.continue();
      };
      req.onerror = () => reject(req.error);
    });
  },
  async clearPageCache(chapterId = null) {
    const s = await store('pages', 'readwrite');
    if (!chapterId) return done(s.clear());
    await new Promise((resolve, reject) => {
      const req = s.index('chapterId').openCursor(IDBKeyRange.only(chapterId));
      req.onsuccess = () => { const c = req.result; if (!c) return resolve(); c.delete(); c.continue(); };
      req.onerror = () => reject(req.error);
    });
  },
  async deleteSeries(id) {
    for (const ch of await this.chaptersOf(id)) await this.deleteChapter(ch.id);
    return done((await store('series', 'readwrite')).delete(id));
  },
};
