// Bikin ikon aplikasi (PNG) tanpa library tambahan: node scripts/make-icons.js
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      // 4x4 supersampling biar pinggirannya halus
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
        const c = pixel((x + (sx + 0.5) / 4) / size, (y + (sy + 0.5) / 4) / size);
        r += c[0]; g += c[1]; b += c[2];
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r / 16; raw[o + 1] = g / 16; raw[o + 2] = b / 16; raw[o + 3] = 255;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const BG = [15, 17, 21];
const ACCENT = [255, 107, 107];
const PAGE = [240, 236, 228];
const inRect = (x, y, x0, y0, x1, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

// Gambar: buku terbuka warna terang di atas latar gelap, punggung buku merah
function icon(x, y) {
  const left = inRect(x, y, 0.2, 0.28, 0.485, 0.72) && y >= 0.28 + (0.485 - x) * 0.12;
  const right = inRect(x, y, 0.515, 0.28, 0.8, 0.72) && y >= 0.28 + (x - 0.515) * 0.12;
  if (inRect(x, y, 0.485, 0.3, 0.515, 0.76)) return ACCENT;
  if (left || right) {
    // garis-garis teks
    const inner = (left ? x > 0.26 && x < 0.44 : x > 0.56 && x < 0.74);
    const line = Math.floor((y - 0.4) / 0.06);
    if (inner && y > 0.4 && y < 0.66 && (y - 0.4) % 0.06 < 0.02 && line >= 0) return [150, 150, 160];
    return PAGE;
  }
  if (inRect(x, y, 0.18, 0.72, 0.82, 0.76)) return ACCENT;
  return BG;
}

const out = path.join(__dirname, '..', 'icons');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon-192.png'), png(192, icon));
fs.writeFileSync(path.join(out, 'icon-512.png'), png(512, icon));
fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), png(180, icon));
console.log('Ikon dibuat di', out);
