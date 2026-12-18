// Bikin manga dummy buat ngetes reader: npm run dummy
// Hasilnya: 2 judul contoh di folder manga/ (satu pakai CBZ, satu pakai folder gambar)
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = process.env.MANGA_DIR || path.join(__dirname, '..', 'manga');

function pageSvg(title, chapter, page, total, hue) {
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

function coverSvg(title, hue) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="hsl(${hue},70%,55%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},70%,25%)"/>
  </linearGradient></defs>
  <rect width="600" height="900" fill="url(#g)"/>
  <text x="300" y="440" font-family="sans-serif" font-size="56" font-weight="bold" text-anchor="middle" fill="#fff">${title}</text>
  <text x="300" y="510" font-family="sans-serif" font-size="28" text-anchor="middle" fill="#fffc">manga dummy</text>
</svg>`;
}

// ZIP sederhana (tanpa kompresi). CBZ = ZIP isi gambar, jadi ini cukup.
function makeZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBuf = Buffer.from(name);
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

const pad = (n) => String(n).padStart(3, '0');

// Judul 1: chapter dalam bentuk CBZ, tanpa file cover (cover otomatis dari halaman pertama)
const s1 = 'Contoh Manga CBZ';
fs.mkdirSync(path.join(ROOT, s1), { recursive: true });
for (let c = 1; c <= 12; c++) {
  const total = 8 + (c % 4);
  const chName = `Chapter ${c}`;
  const files = [];
  for (let p = 1; p <= total; p++) {
    files.push({ name: `${pad(p)}.svg`, data: Buffer.from(pageSvg(s1, chName, p, total, (c * 30) % 360)) });
  }
  fs.writeFileSync(path.join(ROOT, s1, `${chName}.cbz`), makeZip(files));
}

// Judul 2: chapter dalam bentuk folder gambar
const s2 = 'Contoh Manga Folder';
for (let c = 1; c <= 3; c++) {
  const chName = `Chapter ${c}`;
  const dir = path.join(ROOT, s2, chName);
  fs.mkdirSync(dir, { recursive: true });
  const total = 6;
  for (let p = 1; p <= total; p++) {
    fs.writeFileSync(path.join(dir, `${pad(p)}.svg`), pageSvg(s2, chName, p, total, 200 + c * 20));
  }
}
// Judul ini punya file cover sendiri
fs.writeFileSync(path.join(ROOT, s2, 'cover.svg'), coverSvg(s2, 200));

console.log(`Manga dummy dibuat di: ${path.resolve(ROOT)}`);
