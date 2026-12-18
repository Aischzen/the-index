// Google Drive: tempat simpan manga, INDEX tinggal narik pas mau dibaca.
//
// Struktur folder di Drive:
//   INDEX/                       <- folder utama (namanya bisa diganti di pengaturan)
//     One Piece/                 <- satu folder = satu judul
//       cover.jpg                (opsional)
//       Chapter 1.cbz            <- file CBZ/ZIP = satu chapter
//       Chapter 2/               <- atau folder isi gambar = satu chapter
//         001.jpg ...
//
// Dua cara nyambung (dua-duanya cuma izin BACA / drive.readonly):
//  1. Jembatan Apps Script (disarankan): script kecil di akun Google lo yang ngasih token baca
//     ke INDEX kalau kuncinya cocok. Token habis? INDEX minta lagi diam-diam, nggak perlu login.
//  2. Client ID (Google Identity Services): login lewat popup, token berlaku ±1 jam.
// Token disimpan di HP biar nggak minta ulang tiap pindah halaman.

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const COVER_RE = /^cover\.(jpe?g|png|webp)$/i;

class DriveAuthError extends Error {
  constructor(message = 'Google Drive needs you to sign in again.') { super(message); this.name = 'DriveAuthError'; }
}

// ---------- Pengaturan ----------
const driveConfig = {
  get() {
    try { return JSON.parse(localStorage.getItem('driveConfig')) || {}; } catch { return {}; }
  },
  set(patch) {
    const next = { ...this.get(), ...patch };
    localStorage.setItem('driveConfig', JSON.stringify(next));
    return next;
  },
  cacheLimit() {
    return (this.get().cacheLimitMB || 500) * 1024 * 1024;
  },
};

// ---------- Login / token ----------
let tokenClient = null;
let gisLoading = null;
let pendingToken = null;

function saveToken(accessToken, seconds) {
  localStorage.setItem('driveToken', JSON.stringify({ accessToken, expiresAt: Date.now() + seconds * 1000 }));
}

function savedToken() {
  try {
    const t = JSON.parse(localStorage.getItem('driveToken'));
    if (t && t.expiresAt - 60_000 > Date.now()) return t.accessToken;
  } catch { /* token rusak, anggap nggak ada */ }
  return null;
}

// Muat script login Google (dipanggil lebih awal biar tombol Connect langsung jalan)
function loadGoogleSignIn() {
  const { clientId } = driveConfig.get();
  if (!clientId) return Promise.reject(new Error('Add your Google OAuth Client ID first.'));
  if (tokenClient) return Promise.resolve();
  if (!gisLoading) {
    gisLoading = new Promise((resolve, reject) => {
      const init = () => {
        tokenClient = google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: DRIVE_SCOPE,
          callback: (resp) => {
            const p = pendingToken; pendingToken = null;
            if (resp.error || !resp.access_token) return p?.reject(new DriveAuthError(resp.error_description || 'Google sign-in was cancelled.'));
            saveToken(resp.access_token, Number(resp.expires_in || 3600));
            driveConfig.set({ consented: true });
            p?.resolve(resp.access_token);
          },
          error_callback: (err) => {
            const p = pendingToken; pendingToken = null;
            p?.reject(new DriveAuthError(err?.type === 'popup_closed' ? 'Google sign-in was closed.' : 'Google sign-in failed.'));
          },
        });
        resolve();
      };
      if (window.google?.accounts?.oauth2) return init();
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = init;
      s.onerror = () => { gisLoading = null; reject(new Error('Could not reach Google. Check your connection.')); };
      document.head.append(s);
    });
  }
  return gisLoading;
}

// ---------- Jembatan Apps Script ----------
const usingBridge = () => !!driveConfig.get().bridgeUrl;
const BRIDGE_URL_RE = /^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/;

let bridgeLoading = null;
function bridgeToken() {
  // Banyak halaman bisa minta token barengan: cukup satu permintaan ke jembatan
  if (!bridgeLoading) {
    const { bridgeUrl, bridgeKey } = driveConfig.get();
    bridgeLoading = (async () => {
      let res;
      try {
        res = await fetch(`${bridgeUrl}?${new URLSearchParams({ key: bridgeKey || '', t: Date.now() })}`, { cache: 'no-store' });
      } catch {
        throw new Error(navigator.onLine === false ? 'You are offline.'
          : 'Could not reach your Apps Script bridge. Check the Web app URL and that access is set to “Anyone”.');
      }
      let data;
      try { data = await res.json(); } catch {
        throw new Error('The bridge did not answer properly. Check the Web app URL and that access is set to “Anyone”.');
      }
      if (data.error === 'bad-key') throw new Error('The bridge rejected the secret key. It must match KEY in the script exactly.');
      if (!data.token) throw new Error('The bridge did not send a Drive key.');
      // Umur token dari Apps Script nggak dikasih tau: anggap 30 menit, kalau ditolak duluan diminta ulang
      saveToken(data.token, 30 * 60);
      return data.token;
    })().finally(() => { bridgeLoading = null; });
  }
  return bridgeLoading;
}

// Minta token. interactive=true HARUS dipanggil langsung dari klik tombol (biar popup nggak diblok).
function getDriveToken({ interactive = false } = {}) {
  const t = savedToken();
  if (t) return Promise.resolve(t);
  if (usingBridge()) return bridgeToken();
  if (!interactive) return Promise.reject(new DriveAuthError());
  if (!tokenClient) return Promise.reject(new Error('Google sign-in is still loading. Tap again in a moment.'));
  return new Promise((resolve, reject) => {
    pendingToken = { resolve, reject };
    tokenClient.requestAccessToken({ prompt: driveConfig.get().consented ? '' : 'consent' });
  });
}

function driveSignOut() {
  const t = savedToken();
  localStorage.removeItem('driveToken');
  // Token dari jembatan jangan dicabut: itu kunci punya script-nya sendiri
  if (t && !usingBridge() && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(t, () => {});
}

// Jembatan selalu bisa ngambil token sendiri, jadi dianggap tersambung terus
const driveConnected = () => usingBridge() || !!savedToken();

// ---------- Panggil API Drive ----------
let active = 0;
const waiting = [];
async function withSlot(fn) {
  // Maksimal 4 permintaan barengan biar nggak dibatasi Google
  if (active >= 4) await new Promise((r) => waiting.push(r));
  active++;
  try { return await fn(); } finally { active--; waiting.shift()?.(); }
}

async function driveFetch(url, { headers = {} } = {}) {
  return withSlot(async () => {
    for (let attempt = 0; ; attempt++) {
      const token = await getDriveToken();
      let res;
      try {
        res = await fetch(url, { headers: { ...headers, Authorization: `Bearer ${token}` } });
      } catch {
        throw new Error(navigator.onLine === false ? 'You are offline.' : 'Could not reach Google Drive.');
      }
      if (res.status === 401) {
        localStorage.removeItem('driveToken');
        // Lewat jembatan: token kadaluarsa duluan, minta yang baru terus coba lagi
        if (usingBridge() && attempt < 2) continue;
        throw new DriveAuthError();
      }
      // Kebanyakan permintaan / server lagi sibuk: tunggu sebentar terus coba lagi (maks 2x)
      if ((res.status === 429 || res.status >= 500) && attempt < 2) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }
      if (res.status === 403) {
        const why = (await res.json().catch(() => null))?.error?.message || '';
        if (/has not been used|is disabled|not enabled/i.test(why)) {
          throw new Error('Google Drive API is turned off for this connection. See the README (Apps Script bridge → If it fails).');
        }
      }
      if (res.status === 403 || res.status === 404) throw new Error('Google Drive refused this file (it may have been moved or unshared).');
      if (!res.ok) throw new Error(`Google Drive error ${res.status}`);
      return res;
    }
  });
}

const qs = (o) => new URLSearchParams(o).toString();
const escapeQ = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

async function driveList(q) {
  const files = [];
  let pageToken = '';
  do {
    const params = { q, fields: 'nextPageToken,files(id,name,mimeType,size,modifiedTime)', pageSize: '1000', spaces: 'drive' };
    if (pageToken) params.pageToken = pageToken;
    const data = await (await driveFetch(`${DRIVE_API}/files?${qs(params)}`)).json();
    files.push(...(data.files || []));
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return files;
}
const driveChildren = (folderId) => driveList(`'${folderId}' in parents and trashed = false`);

async function driveDownload(fileId) {
  return (await driveFetch(`${DRIVE_API}/files/${fileId}?alt=media`)).blob();
}

// Sumber file Drive buat pembaca ZIP: ngambil potongan file pakai header Range
function driveSource(fileId, size) {
  return {
    size,
    async read(start, length) {
      const end = Math.min(start + length, size) - 1;
      const res = await driveFetch(`${DRIVE_API}/files/${fileId}?alt=media`, { headers: { Range: `bytes=${start}-${end}` } });
      const buf = await res.arrayBuffer();
      // Kalau server ngirim file utuh (nggak dukung Range), potong sendiri
      return res.status === 200 && buf.byteLength > length ? buf.slice(start, start + length) : buf;
    },
  };
}

// ---------- Siapin chapter Drive sebelum dibaca ----------
async function ensureDriveChapter(chapter) {
  if (chapter.kind === 'drive-zip' && !chapter.entries) {
    const src = chapter.blob || driveSource(chapter.driveId, chapter.size);
    chapter.entries = await readZipIndex(src);
    chapter.pageCount = chapter.entries.length;
    await db.putChapter(chapter);
  } else if (chapter.kind === 'drive-folder' && !chapter.files) {
    const kids = await driveChildren(chapter.driveId);
    chapter.files = kids
      .filter((f) => f.mimeType !== FOLDER_MIME && IMAGE_RE.test(f.name))
      .sort((a, b) => naturalSort(a.name, b.name))
      .map((f) => ({ id: f.id, name: f.name, size: Number(f.size) || 0 }));
    chapter.pageCount = chapter.files.length;
    chapter.size = chapter.files.reduce((n, f) => n + f.size, 0);
    await db.putChapter(chapter);
  }
  if (!chapter.pageCount) throw new Error('This chapter has no images.');
  return chapter;
}

// Ambil satu halaman chapter Drive: dari download offline -> cache -> Drive
let putsSinceTrim = 0;
async function getDrivePageBlob(chapter, i) {
  if (chapter.kind === 'drive-zip' && chapter.blob) return extractZipEntry(chapter.blob, chapter.entries[i]);
  if (chapter.kind === 'drive-folder' && chapter.offlinePages?.[i]) return chapter.offlinePages[i];

  const key = `${chapter.id}|${i}`;
  const cached = await db.getCachedPage(key);
  if (cached) return cached;

  let blob;
  if (chapter.kind === 'drive-zip') {
    blob = await extractZipEntry(driveSource(chapter.driveId, chapter.size), chapter.entries[i]);
  } else {
    const f = chapter.files[i];
    const raw = await driveDownload(f.id);
    blob = new Blob([raw], { type: mimeOf(f.name) });
  }
  await db.putCachedPage(key, chapter.id, blob);
  if (++putsSinceTrim >= 15) { putsSinceTrim = 0; db.trimPageCache(driveConfig.cacheLimit()).catch(() => {}); }
  return blob;
}

// ---------- Download buat offline ----------
async function downloadChapterOffline(chapterId, onProgress) {
  const ch = await ensureDriveChapter(await db.getChapter(chapterId));
  if (ch.kind === 'drive-zip') {
    onProgress?.(0, 1);
    ch.blob = await driveDownload(ch.driveId);
    onProgress?.(1, 1);
  } else {
    const pages = [];
    for (let i = 0; i < ch.files.length; i++) {
      onProgress?.(i, ch.files.length);
      const raw = await driveDownload(ch.files[i].id);
      pages.push(new Blob([raw], { type: mimeOf(ch.files[i].name) }));
    }
    ch.offlinePages = pages;
  }
  await db.putChapter(ch);
  await db.clearPageCache(ch.id); // udah ada versi lengkap, cache halaman nggak perlu
  requestPersistentStorage();
}

async function removeChapterOffline(chapterId) {
  const ch = await db.getChapter(chapterId);
  if (!ch) return;
  delete ch.blob;
  delete ch.offlinePages;
  await db.putChapter(ch);
}

// ---------- Sinkron: samain library INDEX dengan isi folder Drive ----------
async function findRootFolder(name) {
  const folders = await driveList(`name = '${escapeQ(name)}' and mimeType = '${FOLDER_MIME}' and trashed = false`);
  if (!folders.length) throw new Error(`No folder named "${name}" was found in your Google Drive.`);
  // Kalau ada beberapa, pakai yang paling baru diubah
  return folders.sort((a, b) => (b.modifiedTime || '').localeCompare(a.modifiedTime || ''))[0];
}

async function syncDrive(onProgress = () => {}) {
  const cfg = driveConfig.get();
  const rootName = (cfg.rootName || 'INDEX').trim();
  onProgress(`Looking for the “${rootName}” folder…`);
  const root = cfg.rootId && cfg.rootName === rootName
    ? { id: cfg.rootId, name: rootName }
    : await findRootFolder(rootName);
  driveConfig.set({ rootId: root.id, rootName });

  const seriesFolders = (await driveChildren(root.id))
    .filter((f) => f.mimeType === FOLDER_MIME)
    .sort((a, b) => naturalSort(a.name, b.name));
  const existing = (await db.allSeries()).filter((s) => s.source === 'drive');
  const seen = new Set();
  const stats = { series: 0, added: 0, removed: 0 };
  const needCover = [];

  for (const [n, folder] of seriesFolders.entries()) {
    onProgress(`Reading ${n + 1} of ${seriesFolders.length}: ${folder.name}`);
    const id = `drive:${folder.id}`;
    seen.add(id);
    let series = existing.find((s) => s.id === id);
    if (!series) {
      series = { id, title: folder.name, source: 'drive', driveId: folder.id, cover: null, createdAt: Date.now(), last: null };
    }
    series.title = folder.name;

    const kids = await driveChildren(folder.id);
    const coverFile = kids.find((f) => COVER_RE.test(f.name));
    const chapterFiles = kids.filter((f) => f.mimeType === FOLDER_MIME || ARCHIVE_RE.test(f.name));
    const old = new Map((await db.chaptersOf(id)).map((c) => [c.id, c]));
    const keep = new Set();

    for (const f of chapterFiles) {
      const chId = `drive:${f.id}`;
      keep.add(chId);
      const prev = old.has(chId) ? await db.getChapter(chId) : null;
      const isFolder = f.mimeType === FOLDER_MIME;
      const title = isFolder ? f.name : chapterTitleFromFile(f.name, series.title);
      if (prev && prev.modifiedTime === f.modifiedTime) {
        if (prev.title !== title) { prev.title = title; await db.putChapter(prev); }
        continue;
      }
      // Chapter baru, atau file-nya diganti di Drive: siapin ulang (progress tetap disimpan)
      await db.putChapter({
        id: chId, seriesId: id, title, kind: isFolder ? 'drive-folder' : 'drive-zip',
        driveId: f.id, size: Number(f.size) || 0, modifiedTime: f.modifiedTime,
        pageCount: null, progress: prev?.progress ?? null, addedAt: prev?.addedAt ?? Date.now(),
      });
      if (prev) await db.clearPageCache(chId); else stats.added++;
    }
    for (const chId of old.keys()) {
      if (!keep.has(chId)) { await db.deleteChapter(chId); stats.removed++; }
    }

    if (coverFile && series.coverFileId !== coverFile.id + coverFile.modifiedTime) {
      try {
        series.cover = await makeThumbnail(await driveDownload(coverFile.id));
        series.coverFileId = coverFile.id + coverFile.modifiedTime;
      } catch { /* lanjut tanpa cover */ }
    }
    if (!series.cover) needCover.push(series);
    series.updatedAt = series.updatedAt || Date.now();
    await db.putSeries(series);
    stats.series++;
  }

  // Judul yang foldernya udah nggak ada di Drive dihapus dari INDEX
  for (const s of existing) {
    if (!seen.has(s.id)) { await db.deleteSeries(s.id); stats.removed++; }
  }

  // Cover dari halaman pertama chapter pertama (buat judul tanpa cover.jpg)
  for (const [n, series] of needCover.entries()) {
    onProgress(`Making covers ${n + 1} of ${needCover.length}…`);
    try {
      const [first] = await db.chaptersOf(series.id);
      if (!first) continue;
      const ch = await ensureDriveChapter(await db.getChapter(first.id));
      series.cover = await makeThumbnail(await getDrivePageBlob(ch, 0));
      await db.putSeries(series);
    } catch (err) {
      if (err instanceof DriveAuthError) throw err;
    }
  }

  driveConfig.set({ lastSync: Date.now() });
  return stats;
}
