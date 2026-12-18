// Fungsi kecil yang dipakai di semua halaman

const enc = encodeURIComponent;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c !== null && c !== undefined) node.append(c);
  return node;
}

function readerUrl(seriesId, chapterId, page) {
  let url = `reader.html?s=${enc(seriesId)}&c=${enc(chapterId)}`;
  if (page) url += `&p=${page}`;
  return url;
}

function formatBytes(n) {
  if (!n) return '0 MB';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i >= 2 ? 1 : 0)} ${units[i]}`;
}

// Ambil gambar halaman ke-i (mulai dari 0) dari satu chapter
async function getPageBlob(chapter, i) {
  if (chapter.kind === 'zip') return extractZipEntry(chapter.blob, chapter.entries[i]);
  return chapter.pages[i];
}

// Bikin gambar cover kecil (300x450) dari satu halaman, biar library ringan
async function makeThumbnail(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = 300;
    const h = 450;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    canvas.getContext('2d').drawImage(img, (w - dw) / 2, 0, dw, dh);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
  } catch {
    return null; // gagal bikin cover bukan masalah besar
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Gambar cover: dari blob tersimpan, atau kotak warna + judul kalau nggak ada
function coverElement(series) {
  if (series.cover) {
    const img = el('img', { alt: '' });
    img.src = URL.createObjectURL(series.cover);
    return img;
  }
  return el('div', { class: 'cover-placeholder' }, series.title);
}

// Minta browser jangan hapus data kita kalau memori HP mulai penuh
function requestPersistentStorage() {
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
}

// Aktifkan mode offline (service worker)
if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
