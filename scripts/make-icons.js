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

const BG = [9, 9, 11];
const SILVER = [201, 201, 208];
const AMBER = [229, 184, 92];
const WINE = [121, 23, 41];

// Gambar: mata INDEX (garis perak, iris amber) di latar hitam, pita merah kecil di atas
function icon(x, y) {
  const cx = 0.5, cy = 0.54;
  const dx = (x - cx) / 0.34;
  // kelopak: dua busur, lebar 0.68, tinggi 0.36
  const lid = 0.18 * (1 - dx * dx);
  const dy = y - cy;
  const inside = Math.abs(dx) <= 1 && Math.abs(dy) <= lid;
  const edge = Math.abs(dx) <= 1.02 && Math.abs(Math.abs(dy) - lid) < 0.014;
  const r = Math.hypot(x - cx, y - cy);
  if (inside && r < 0.035 && Math.abs(x - cx) < 0.022) return BG;
  if (inside && r < 0.1) return AMBER;
  if (edge) return SILVER;
  // pita kecil
  if (x > 0.44 && x < 0.56 && y < 0.24 && y < 0.24 - Math.abs(x - 0.5) * 0.6 + 0.0) return WINE;
  return BG;
}

const out = path.join(__dirname, '..', 'icons');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon-192.png'), png(192, icon));
fs.writeFileSync(path.join(out, 'icon-512.png'), png(512, icon));
fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), png(180, icon));
console.log('Ikon dibuat di', out);
