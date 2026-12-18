// Halaman library: daftar semua judul
const grid = document.getElementById('grid');
const empty = document.getElementById('empty');
const search = document.getElementById('search');
let allSeries = [];
let chapterCounts = {};

function render() {
  const q = search.value.trim().toLowerCase();
  const list = allSeries.filter((s) => s.title.toLowerCase().includes(q));
  grid.replaceChildren(...list.map((s) => {
    const count = chapterCounts[s.id] ?? 0;
    const meta = s.last ? `Lanjut: ${s.last.chapterTitle ?? ''}` : `${count} chapter`;
    return el('a', { class: 'card', href: `series.html?s=${enc(s.id)}` },
      coverElement(s),
      el('div', { class: 'info' },
        el('div', { class: 'title' }, s.title),
        el('div', { class: 'meta' }, meta)));
  }));
  empty.classList.toggle('hidden', allSeries.length > 0);
  search.classList.toggle('hidden', allSeries.length < 6);
}

async function load() {
  const series = await db.allSeries();
  // Yang terakhir dibaca/ditambah taruh paling depan
  const recent = (s) => Math.max(s.last?.updatedAt ?? 0, s.updatedAt ?? 0, s.createdAt ?? 0);
  allSeries = series.sort((a, b) => recent(b) - recent(a));
  chapterCounts = {};
  for (const s of allSeries) chapterCounts[s.id] = (await db.chaptersOf(s.id)).length;
  render();
  showStorage();
}

async function showStorage() {
  if (!navigator.storage?.estimate) return;
  const { usage, quota } = await navigator.storage.estimate();
  document.getElementById('storage').textContent =
    `Memori kepake: ${formatBytes(usage)} dari jatah ±${formatBytes(quota)}`;
}

search.addEventListener('input', render);

document.getElementById('add-btn').addEventListener('click', async () => {
  const result = await openImportDialog();
  if (result) await load();
});

document.getElementById('demo-btn').addEventListener('click', async (e) => {
  e.target.disabled = true;
  e.target.textContent = 'Lagi bikin…';
  await addDemoManga();
  await load();
});

// Tombol install (Android/Chrome). Di iPhone kasih petunjuk manual.
let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  document.getElementById('install-btn').classList.remove('hidden');
});
document.getElementById('install-btn').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  document.getElementById('install-btn').classList.add('hidden');
});
const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (isIos && !isStandalone) document.getElementById('ios-hint').classList.remove('hidden');

load().catch((err) => {
  empty.classList.remove('hidden');
  empty.textContent = `Gagal membuka data: ${err.message}`;
});
