// Pembaca file ZIP/CBZ yang jalan langsung di browser, tanpa library tambahan.
// Cara kerjanya: ZIP punya "daftar isi" (central directory) di bagian paling belakang file.
// Kita baca daftar isi itu sekali pas import, terus tiap halaman diambil sendiri-sendiri pas mau dibaca.
//
// "Sumber" file bisa dua macam:
//   - Blob/File biasa (file di HP)
//   - objek { size, read(start, length) } yang ngambil potongan file dari tempat lain (misal Google Drive)

const ZIP_IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|svg)$/i;

const MIME_BY_EXT = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml',
};

function mimeOf(name) {
  const ext = name.split('.').pop().toLowerCase();
  return MIME_BY_EXT[ext] || 'application/octet-stream';
}

const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const naturalSort = (a, b) => naturalCollator.compare(a, b);

// Ambil potongan file sebagai ArrayBuffer, dari Blob atau dari sumber lain
async function readRange(src, start, length) {
  if (src instanceof Blob) return src.slice(start, start + length).arrayBuffer();
  return src.read(start, length);
}
async function readBytes(src, start, length) {
  return new DataView(await readRange(src, start, length));
}

// Baca daftar halaman (gambar) di dalam ZIP. Hasilnya disimpan bareng chapter.
async function readZipIndex(blob) {
  // 1. Cari penanda akhir ZIP (End Of Central Directory) di 64 KB terakhir
  const tailSize = Math.min(blob.size, 65557);
  const tail = await readBytes(blob, blob.size - tailSize, tailSize);
  let eocd = -1;
  for (let i = tailSize - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd === -1) throw new Error('not a valid ZIP/CBZ file');

  const count = tail.getUint16(eocd + 10, true);
  const cdSize = tail.getUint32(eocd + 12, true);
  const cdOffset = tail.getUint32(eocd + 16, true);
  if (count === 0xffff || cdOffset === 0xffffffff) {
    throw new Error('this ZIP is too large (ZIP64), not supported yet');
  }

  // 2. Baca daftar isi
  const cd = await readBytes(blob, cdOffset, cdSize);
  const decoder = new TextDecoder();
  const entries = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (cd.getUint32(p, true) !== 0x02014b50) throw new Error('the ZIP file is damaged');
    const flags = cd.getUint16(p + 8, true);
    const method = cd.getUint16(p + 10, true);
    const compSize = cd.getUint32(p + 20, true);
    const size = cd.getUint32(p + 24, true);
    const nameLen = cd.getUint16(p + 28, true);
    const extraLen = cd.getUint16(p + 30, true);
    const commentLen = cd.getUint16(p + 32, true);
    const offset = cd.getUint32(p + 42, true);
    const name = decoder.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    p += 46 + nameLen + extraLen + commentLen;

    const hidden = name.split('/').some((part) => part.startsWith('.') || part === '__MACOSX');
    if (name.endsWith('/') || hidden || !ZIP_IMAGE_EXT.test(name)) continue;
    if (flags & 1) throw new Error('the ZIP is password-protected');
    if (method !== 0 && method !== 8) throw new Error('this ZIP compression method is not supported');
    entries.push({ name, method, compSize, size, offset });
  }
  return entries.sort((a, b) => naturalSort(a.name, b.name));
}

// Ambil satu gambar dari dalam ZIP
async function extractZipEntry(src, entry) {
  const type = mimeOf(entry.name);
  let data;
  if (src instanceof Blob) {
    const header = await readBytes(src, entry.offset, 30);
    if (header.getUint32(0, true) !== 0x04034b50) throw new Error('the ZIP file is damaged');
    const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
    data = src.slice(start, start + entry.compSize);
  } else {
    // Sumber jarak jauh: ambil header + isi sekaligus dalam 1 permintaan (tambah sedikit cadangan)
    const nameLen = new TextEncoder().encode(entry.name).length;
    const guess = 30 + nameLen + 64 + entry.compSize;
    let buf = await readRange(src, entry.offset, Math.min(guess, src.size - entry.offset));
    let view = new DataView(buf);
    if (view.getUint32(0, true) !== 0x04034b50) throw new Error('the ZIP file is damaged');
    const skip = 30 + view.getUint16(26, true) + view.getUint16(28, true);
    if (skip + entry.compSize > buf.byteLength) {
      buf = await readRange(src, entry.offset, skip + entry.compSize);
    }
    data = new Blob([buf.slice(skip, skip + entry.compSize)]);
  }
  if (entry.method === 0) return new Blob([data], { type });
  // method 8 = deflate, dibuka pakai fitur bawaan browser
  const stream = data.stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const raw = await new Response(stream).blob();
  return new Blob([raw], { type });
}
