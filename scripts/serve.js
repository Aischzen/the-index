// Server kecil buat ngetes aplikasi di komputer: npm run dev
// (Buat dipakai di HP nggak perlu ini, cukup buka alamat GitHub Pages-nya.)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT) || 8080;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.cbz': 'application/zip', '.zip': 'application/zip',
};

http.createServer((req, res) => {
  let file = path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (!file || file.endsWith('/') || file.endsWith('\\')) file = path.join(file, 'index.html');
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT + path.sep) || full.includes(`${path.sep}.git`)) { res.writeHead(403); return res.end(); }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(PORT, () => console.log(`Buka http://localhost:${PORT}`));
