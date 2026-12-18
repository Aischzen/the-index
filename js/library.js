// Halaman library: Continue Reading, daftar judul, cari, urutkan
const grid = document.getElementById('grid');
const empty = document.getElementById('empty');
const search = document.getElementById('search');
const sortSelect = document.getElementById('sort');
const librarySection = document.getElementById('library-section');
let allSeries = [];
let chaptersBySeries = {};

sortSelect.value = localStorage.getItem('sort') || 'recent';

const lastRead = (s) => s.last?.updatedAt ?? 0;
const added = (s) => Math.max(s.updatedAt ?? 0, s.createdAt ?? 0);
const SORTERS = {
  recent: (a, b) => (lastRead(b) - lastRead(a)) || (added(b) - added(a)),
  added: (a, b) => added(b) - added(a),
  title: (a, b) => naturalSort(a.title, b.title),
  bookmarked: (a, b) => (Number(!!b.bookmarked) - Number(!!a.bookmarked)) || SORTERS.recent(a, b),
};

function renderGrid() {
  const q = search.value.trim().toLowerCase();
  const list = allSeries
    .filter((s) => s.title.toLowerCase().includes(q))
    .sort(SORTERS[sortSelect.value] || SORTERS.recent);

  grid.replaceChildren(...list.map((s) => {
    const count = chaptersBySeries[s.id]?.length ?? 0;
    const cv = el('div', { class: 'cv' }, coverElement(s));
    if (s.bookmarked) cv.insertAdjacentHTML('beforeend', ribbon());
    if (s.source === 'drive') cv.insertAdjacentHTML('beforeend', `<span class="src-badge" title="From Google Drive">${icon('cloud')}</span>`);
    return el('a', { class: 'card', href: `series.html?s=${enc(s.id)}`, 'aria-label': `${s.title}, ${count} chapters${s.bookmarked ? ', bookmarked' : ''}` },
      cv,
      el('span', { class: 'ct' }, s.title));
  }));
  document.getElementById('no-match').classList.toggle('hidden', list.length > 0 || !allSeries.length);
}

// Panel "Continue Reading": judul yang terakhir dibaca
function renderContinue() {
  const panel = document.getElementById('continue-panel');
  const s = [...allSeries].filter((x) => x.last).sort((a, b) => lastRead(b) - lastRead(a))[0];
  const ch = s && chaptersBySeries[s.id]?.find((c) => c.id === s.last.chapterId);
  if (!s || !ch) { panel.classList.add('hidden'); return; }

  const page = Math.min(s.last.page, ch.pageCount);
  const pct = ch.pageCount > 1 ? ((page - 1) / (ch.pageCount - 1)) * 100 : 100;
  panel.href = readerUrl(s.id, ch.id, page);
  panel.setAttribute('aria-label', `Continue reading ${s.title}, ${ch.title}, page ${page} of ${ch.pageCount}`);
  document.getElementById('continue-title').textContent = s.title;
  document.getElementById('continue-meta').textContent = `${shortChapter(ch.title)} · Page ${page}`;
  const bar = document.getElementById('continue-progress');
  bar.style.setProperty('--pct', `${pct}%`);
  bar.setAttribute('aria-valuenow', Math.round(pct));
  panel.classList.remove('hidden');
  applyFrames(panel.parentElement);
}

async function load() {
  allSeries = await db.allSeries();
  chaptersBySeries = {};
  for (const s of allSeries) chaptersBySeries[s.id] = await db.chaptersOf(s.id);
  const hasAny = allSeries.length > 0;
  empty.classList.toggle('hidden', hasAny);
  librarySection.classList.toggle('hidden', !hasAny);
  renderContinue();
  renderGrid();
  showStorage();
}

async function showStorage() {
  if (!navigator.storage?.estimate) return;
  const { usage, quota } = await navigator.storage.estimate();
  document.getElementById('storage').textContent = `Storage used: ${formatBytes(usage)} of ~${formatBytes(quota)}`;
}

// ---------- Cari ----------
const searchToggle = document.getElementById('search-toggle');
const searchRow = document.getElementById('search-row');
searchToggle.addEventListener('click', () => {
  const open = searchRow.classList.toggle('hidden') === false;
  searchToggle.setAttribute('aria-expanded', String(open));
  searchToggle.setAttribute('aria-pressed', String(open));
  if (open) search.focus();
  else if (search.value) { search.value = ''; renderGrid(); }
});
search.addEventListener('input', renderGrid);
sortSelect.addEventListener('change', () => {
  localStorage.setItem('sort', sortSelect.value);
  renderGrid();
});

// ---------- Import ----------
async function startImport(trigger) {
  const result = await openImportDialog({ returnFocus: trigger });
  if (result?.added.length) {
    await load();
    toast('A new story has been archived.');
  } else if (result) {
    await load();
  }
}
const addBtn = document.getElementById('add-btn');
addBtn.addEventListener('click', () => startImport(addBtn));
document.getElementById('empty-import').addEventListener('click', (e) => startImport(e.currentTarget));

document.getElementById('demo-btn').addEventListener('click', async (e) => {
  e.currentTarget.disabled = true;
  e.currentTarget.textContent = 'Preparing samples…';
  await addDemoManga();
  await load();
  toast('A new story has been archived.');
});

// ---------- Google Drive ----------
const driveBtn = document.getElementById('drive-btn');
driveBtn.addEventListener('click', () => openDriveSheet({ returnFocus: driveBtn, onSynced: () => load() }));
document.getElementById('empty-drive')?.addEventListener('click', (e) => openDriveSheet({ returnFocus: e.currentTarget, onSynced: () => load() }));
if (driveConfig.get().clientId) loadGoogleSignIn().catch(() => {});

// ---------- Install (Android/Chrome); di iPhone kasih petunjuk manual ----------
let installPrompt = null;
const installBtn = document.getElementById('install-btn');
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  installBtn.classList.remove('hidden');
  applyFrames(installBtn.parentElement);
});
installBtn.addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  installBtn.classList.add('hidden');
});
const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (isIos && !isStandalone) document.getElementById('ios-hint').classList.remove('hidden');

// Data bisa berubah di halaman lain (misal habis baca), muat ulang pas balik ke sini
addEventListener('pageshow', (e) => { if (e.persisted) load(); });

load().then(() => autoSyncDrive(() => load())).catch((err) => {
  empty.classList.remove('hidden');
  empty.querySelector('p').textContent = `Could not open your archive: ${err.message}`;
});
