// Fungsi kecil yang dipakai di semua halaman
async function api(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`Gagal memuat (${res.status})`);
  return res.json();
}

const enc = encodeURIComponent;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c);
  return node;
}

function readerUrl(series, chapter, page) {
  let url = `reader.html?s=${enc(series)}&c=${enc(chapter)}`;
  if (page) url += `&p=${page}`;
  return url;
}
