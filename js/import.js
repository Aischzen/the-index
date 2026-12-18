// Import manga dari memori HP ke dalam aplikasi
//  - Tiap file CBZ/ZIP = satu chapter
//  - Beberapa gambar yang dipilih barengan = satu chapter

const ARCHIVE_RE = /\.(cbz|zip)$/i;
const IMAGE_RE = /\.(jpe?g|png|webp|gif|avif|svg)$/i;

// Tebak judul dari nama file, misal "One Piece - Chapter 12.cbz" -> "One Piece"
function guessTitle(filename) {
  const base = filename.replace(/\.[^.]+$/, '');
  const cleaned = base
    .replace(/(^|[\s_\-–.]+)(ch(apter|ap)?|vol(ume)?|ep(isode)?|#)[\s._]*\d+.*$/i, '')
    .replace(/[\s_\-–]+\d+(\.\d+)?$/, '')
    .replace(/[_]+/g, ' ')
    .trim();
  return cleaned || base;
}

// Nama chapter dari nama file. Judul manga di depannya dibuang biar ringkas:
// "One Piece - Chapter 12.cbz" di judul "One Piece" -> "Chapter 12"
function chapterTitleFromFile(name, seriesTitle) {
  const base = name.replace(/\.(cbz|zip)$/i, '');
  if (base.toLowerCase().startsWith(seriesTitle.toLowerCase())) {
    const rest = base.slice(seriesTitle.length).replace(/^[\s_\-–.:]+/, '');
    if (rest) return rest;
  }
  return base;
}

async function findOrCreateSeries(title) {
  const all = await db.allSeries();
  const found = all.find((s) => s.title.toLowerCase() === title.toLowerCase());
  if (found) return found;
  const series = { id: newId(), title, cover: null, createdAt: Date.now(), last: null };
  await db.putSeries(series);
  return series;
}

async function importChapters({ title, archives, images, imageChapterTitle, onProgress }) {
  const series = await findOrCreateSeries(title);
  const existing = new Set((await db.chaptersOf(series.id)).map((c) => c.title.toLowerCase()));
  const errors = [];
  const added = [];
  const total = archives.length + (images.length ? 1 : 0);
  let step = 0;

  const sorted = [...archives].sort((a, b) => naturalSort(a.name, b.name));
  for (const file of sorted) {
    onProgress?.(++step, total, file.name);
    const chTitle = chapterTitleFromFile(file.name, series.title);
    if (existing.has(chTitle.toLowerCase())) { errors.push(`${file.name}: chapter ini udah ada`); continue; }
    try {
      const entries = await readZipIndex(file);
      if (!entries.length) throw new Error('nggak ada gambar di dalamnya');
      const chapter = {
        id: newId(), seriesId: series.id, title: chTitle, kind: 'zip',
        blob: file, entries, pageCount: entries.length, size: file.size, progress: null, addedAt: Date.now(),
      };
      await db.putChapter(chapter);
      existing.add(chTitle.toLowerCase());
      added.push(chapter);
    } catch (err) {
      errors.push(`${file.name}: ${err.message}`);
    }
  }

  if (images.length) {
    onProgress?.(++step, total, imageChapterTitle);
    const chTitle = imageChapterTitle.trim() || `Chapter ${existing.size + 1}`;
    if (existing.has(chTitle.toLowerCase())) {
      errors.push(`${chTitle}: chapter ini udah ada`);
    } else {
      const pages = [...images].sort((a, b) => naturalSort(a.name, b.name));
      const chapter = {
        id: newId(), seriesId: series.id, title: chTitle, kind: 'images',
        pages, pageCount: pages.length, size: pages.reduce((n, f) => n + f.size, 0), progress: null, addedAt: Date.now(),
      };
      await db.putChapter(chapter);
      added.push(chapter);
    }
  }

  // Bikin cover dari halaman pertama chapter pertama kalau belum ada
  if (!series.cover && added.length) {
    const first = [...added].sort((a, b) => naturalSort(a.title, b.title))[0];
    try {
      series.cover = await makeThumbnail(await getPageBlob(first, 0));
    } catch { /* biarin tanpa cover */ }
  }
  series.updatedAt = Date.now();
  await db.putSeries(series);
  if (added.length) requestPersistentStorage();
  return { series, added, errors };
}

// ---------- Tampilan dialog import ----------
async function openImportDialog({ presetTitle = '' } = {}) {
  const allSeries = await db.allSeries();
  let archives = [];
  let images = [];

  const fileInput = el('input', { type: 'file', multiple: true, class: 'hidden' });
  const titleInput = el('input', { class: 'input', list: 'series-titles', placeholder: 'Misal: One Piece', value: presetTitle });
  const datalist = el('datalist', { id: 'series-titles' }, ...allSeries.map((s) => el('option', { value: s.title })));
  const summary = el('div', { class: 'muted' }, 'Belum ada file dipilih');
  const chapterInput = el('input', { class: 'input', placeholder: 'Misal: Chapter 1' });
  const chapterRow = el('label', { class: 'field hidden' }, 'Nama chapter (buat gambar)', chapterInput);
  const status = el('div', { class: 'status' });
  const importBtn = el('button', { class: 'btn-accent', disabled: true }, 'Import');
  const cancelBtn = el('button', { type: 'button' }, 'Batal');

  const dialog = el('dialog', { class: 'sheet' },
    el('h3', {}, 'Tambah manga'),
    el('label', { class: 'field' }, 'Judul manga', titleInput, datalist),
    el('div', { class: 'field' },
      'File',
      el('button', { type: 'button', onclick: () => fileInput.click() }, '📁 Pilih file CBZ/ZIP atau gambar'),
      summary),
    chapterRow,
    el('div', { class: 'muted small' },
      'Tiap file CBZ/ZIP jadi 1 chapter. Kalau milih beberapa gambar sekaligus, semua gambarnya jadi 1 chapter.'),
    status,
    el('div', { class: 'actions' }, cancelBtn, importBtn),
    fileInput);

  fileInput.addEventListener('change', () => {
    const files = [...fileInput.files];
    archives = files.filter((f) => ARCHIVE_RE.test(f.name));
    images = files.filter((f) => !ARCHIVE_RE.test(f.name) && (f.type.startsWith('image/') || IMAGE_RE.test(f.name)));
    const ignored = files.length - archives.length - images.length;
    const parts = [];
    if (archives.length) parts.push(`${archives.length} file CBZ/ZIP`);
    if (images.length) parts.push(`${images.length} gambar`);
    if (ignored) parts.push(`${ignored} file dilewati (bukan CBZ/ZIP/gambar)`);
    summary.textContent = parts.join(' · ') || 'Nggak ada file yang bisa dipakai';
    chapterRow.classList.toggle('hidden', !images.length);
    if (images.length && !chapterInput.value) chapterInput.value = 'Chapter 1';
    if (!titleInput.value.trim() && files.length) titleInput.value = guessTitle((archives[0] || images[0] || files[0]).name);
    importBtn.disabled = !(archives.length || images.length);
  });

  document.body.append(dialog);
  dialog.showModal();

  return new Promise((resolve) => {
    const close = (result) => { dialog.close(); dialog.remove(); resolve(result); };
    cancelBtn.addEventListener('click', () => close(null));
    dialog.addEventListener('cancel', (e) => { if (importBtn.dataset.busy) e.preventDefault(); else close(null); });

    importBtn.addEventListener('click', async () => {
      const title = titleInput.value.trim();
      if (!title) { status.textContent = 'Isi judul manganya dulu ya'; titleInput.focus(); return; }
      importBtn.disabled = true;
      cancelBtn.disabled = true;
      importBtn.dataset.busy = '1';
      try {
        const result = await importChapters({
          title, archives, images, imageChapterTitle: chapterInput.value,
          onProgress: (i, n, name) => { status.textContent = `Mengimpor ${i}/${n}: ${name}`; },
        });
        if (result.errors.length) {
          status.replaceChildren(
            el('div', {}, `${result.added.length} chapter berhasil, ${result.errors.length} gagal:`),
            ...result.errors.map((e) => el('div', { class: 'error' }, `• ${e}`)));
          cancelBtn.disabled = false;
          cancelBtn.textContent = 'Tutup';
          delete importBtn.dataset.busy;
          cancelBtn.onclick = () => close(result);
        } else {
          close(result);
        }
      } catch (err) {
        status.textContent = `Gagal: ${err.message}`;
        importBtn.disabled = false;
        cancelBtn.disabled = false;
        delete importBtn.dataset.busy;
      }
    });
  });
}

// ---------- Manga contoh, biar bisa langsung nyobain ----------
function demoPageSvg(title, chapter, page, total, hue) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1200" viewBox="0 0 800 1200">
  <rect width="800" height="1200" fill="hsl(${hue},35%,92%)"/>
  <rect x="40" y="40" width="720" height="520" fill="none" stroke="#222" stroke-width="6"/>
  <rect x="40" y="590" width="340" height="570" fill="none" stroke="#222" stroke-width="6"/>
  <rect x="410" y="590" width="350" height="570" fill="none" stroke="#222" stroke-width="6"/>
  <text x="400" y="260" font-family="sans-serif" font-size="44" text-anchor="middle" fill="#333">${title}</text>
  <text x="400" y="330" font-family="sans-serif" font-size="32" text-anchor="middle" fill="#555">${chapter}</text>
  <text x="210" y="900" font-family="sans-serif" font-size="160" font-weight="bold" text-anchor="middle" fill="hsl(${hue},60%,45%)">${page}</text>
  <text x="585" y="900" font-family="sans-serif" font-size="36" text-anchor="middle" fill="#555">dari ${total}</text>
</svg>`;
}

// ZIP sederhana tanpa kompresi, cuma buat bikin CBZ contoh
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeStoredZip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  const te = new TextEncoder();
  for (const { name, bytes } of files) {
    const nameBytes = te.encode(name);
    const crc = crc32(bytes);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true);
    local.setUint32(14, crc, true); local.setUint32(18, bytes.length, true); local.setUint32(22, bytes.length, true);
    local.setUint16(26, nameBytes.length, true);
    parts.push(local, nameBytes, bytes);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true);
    cd.setUint32(16, crc, true); cd.setUint32(20, bytes.length, true); cd.setUint32(24, bytes.length, true);
    cd.setUint16(28, nameBytes.length, true); cd.setUint32(42, offset, true);
    central.push(cd, nameBytes);
    offset += 30 + nameBytes.length + bytes.length;
  }
  const cdSize = central.reduce((n, p) => n + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}

async function addDemoManga() {
  const te = new TextEncoder();
  const pad = (n) => String(n).padStart(3, '0');

  // Contoh 1: chapter dalam bentuk CBZ
  const t1 = 'Contoh Manga';
  const archives = [];
  for (let c = 1; c <= 5; c++) {
    const total = 8 + (c % 3);
    const files = [];
    for (let p = 1; p <= total; p++) {
      files.push({ name: `${pad(p)}.svg`, bytes: te.encode(demoPageSvg(t1, `Chapter ${c}`, p, total, (c * 40) % 360)) });
    }
    archives.push(new File([makeStoredZip(files)], `${t1} - Chapter ${c}.cbz`));
  }
  await importChapters({ title: t1, archives, images: [], imageChapterTitle: '' });

  // Contoh 2: chapter dari kumpulan gambar
  const t2 = 'Contoh Webtoon';
  for (let c = 1; c <= 2; c++) {
    const images = [];
    for (let p = 1; p <= 6; p++) {
      images.push(new File([demoPageSvg(t2, `Episode ${c}`, p, 6, 190 + c * 30)], `${pad(p)}.svg`, { type: 'image/svg+xml' }));
    }
    await importChapters({ title: t2, archives: [], images, imageChapterTitle: `Episode ${c}` });
  }
}
