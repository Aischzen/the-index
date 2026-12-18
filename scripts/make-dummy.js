// Bikin file CBZ contoh buat ngetes fitur import: npm run dummy
// Hasilnya ada di folder test-files/ (file ini cuma buat ngetes, nggak ikut ke GitHub)
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const OUT = path.join(__dirname, '..', 'test-files');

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

// ZIP sederhana: halaman ganjil dikompres (deflate), genap nggak, biar dua-duanya kecoba
function makeZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  files.forEach(({ name, data }, i) => {
    const method = i % 2 === 0 ? 8 : 0;
    const stored = method === 8 ? zlib.deflateRawSync(data) : data;
    const nameBuf = Buffer.from(name);
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(stored.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, stored);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(stored.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + stored.length;
  });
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

fs.mkdirSync(OUT, { recursive: true });
const title = 'Manga Tes';
for (let c = 1; c <= 4; c++) {
  const total = 8 + (c % 3);
  const chName = `Chapter ${c}`;
  const files = [];
  for (let p = 1; p <= total; p++) {
    files.push({ name: `${chName}/${pad(p)}.svg`, data: Buffer.from(pageSvg(title, chName, p, total, (c * 50) % 360)) });
  }
  fs.writeFileSync(path.join(OUT, `${title} - ${chName}.cbz`), makeZip(files));
}
console.log(`File CBZ contoh dibuat di: ${path.resolve(OUT)}`);
