// Pembaca file ZIP/CBZ yang jalan langsung di browser, tanpa library tambahan.
// Cara kerjanya: ZIP punya "daftar isi" (central directory) di bagian paling belakang file.
// Kita baca daftar isi itu sekali pas import, terus tiap halaman diambil sendiri-sendiri pas mau dibaca.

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

async function readBytes(blob, start, length) {
  return new DataView(await blob.slice(start, start + length).arrayBuffer());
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
  if (eocd === -1) throw new Error('Bukan file ZIP/CBZ yang valid');

  const count = tail.getUint16(eocd + 10, true);
  const cdSize = tail.getUint32(eocd + 12, true);
  const cdOffset = tail.getUint32(eocd + 16, true);
  if (count === 0xffff || cdOffset === 0xffffffff) {
    throw new Error('File ZIP ini kegedean (format ZIP64), belum didukung');
  }

  // 2. Baca daftar isi
  const cd = await readBytes(blob, cdOffset, cdSize);
  const decoder = new TextDecoder();
  const entries = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (cd.getUint32(p, true) !== 0x02014b50) throw new Error('Isi file ZIP rusak');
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
    if (flags & 1) throw new Error('File ZIP pakai password, nggak bisa dibuka');
    if (method !== 0 && method !== 8) throw new Error('Format kompresi ZIP ini belum didukung');
    entries.push({ name, method, compSize, size, offset });
  }
  return entries.sort((a, b) => naturalSort(a.name, b.name));
}

// Ambil satu gambar dari dalam ZIP
async function extractZipEntry(blob, entry) {
  const header = await readBytes(blob, entry.offset, 30);
  if (header.getUint32(0, true) !== 0x04034b50) throw new Error('Isi file ZIP rusak');
  const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
  const data = blob.slice(start, start + entry.compSize);
  const type = mimeOf(entry.name);
  if (entry.method === 0) return new Blob([data], { type });
  // method 8 = deflate, dibuka pakai fitur bawaan browser
  const stream = data.stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const raw = await new Response(stream).blob();
  return new Blob([raw], { type });
}
