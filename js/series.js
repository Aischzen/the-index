// Halaman detail judul: cover, lanjut baca, bookmark, daftar chapter, edit
const seriesId = new URLSearchParams(location.search).get('s');
let series = null;
let editing = false;
let newestFirst = (localStorage.getItem('chapterOrder') || 'desc') === 'desc';

function stateOf(c, isActive) {
  const p = c.progress;
  if (p && p.page >= c.pageCount) return 'done';
  if (isActive || (p && p.page > 1)) return 'reading';
  return '';
}

async function load() {
  series = await db.getSeries(seriesId);
  if (!series) {
    const empty = document.getElementById('empty');
    empty.querySelector('p').textContent = 'This title is no longer in your archive.';
    empty.classList.remove('hidden');
    document.getElementById('detail').classList.add('hidden');
    document.querySelector('.section-title').classList.add('hidden');
    document.getElementById('bookmark-btn').classList.add('hidden');
    applyFrames();
    return;
  }
  const chapters = await db.chaptersOf(seriesId);
  document.title = `${series.title} · INDEX`;
  document.getElementById('name').textContent = series.title;
  document.getElementById('cover').replaceChildren(coverElement(series));
  showSharpCover(chapters[0]);
  const totalSize = chapters.reduce((n, c) => n + (c.size || 0), 0);
  document.getElementById('count').textContent =
    `${chapters.length} ${chapters.length === 1 ? 'chapter' : 'chapters'} · ${formatBytes(totalSize)}`;
  renderBookmark();

  // Tombol utama: Resume / Start reading
  const label = document.getElementById('continue-btn');
  const link = document.getElementById('continue');
  const lastCh = series.last && chapters.find((c) => c.id === series.last.chapterId);
  link.removeAttribute('aria-disabled');
  if (lastCh) {
    label.textContent = `Resume · ${shortChapter(lastCh.title)}`;
    link.href = readerUrl(series.id, lastCh.id, series.last.page);
  } else if (chapters.length) {
    label.textContent = 'Start reading';
    link.href = readerUrl(series.id, chapters[0].id);
  } else {
    label.textContent = 'No chapters yet';
    link.removeAttribute('href');
    link.setAttribute('aria-disabled', 'true');
  }

  const ordered = newestFirst ? [...chapters].reverse() : chapters;
  document.getElementById('chapters').replaceChildren(...ordered.map((c) => {
    const isActive = lastCh?.id === c.id;
    const st = stateOf(c, isActive);
    const page = c.progress?.page;
    let stateEl;
    if (st === 'done') {
      stateEl = el('span', { class: 'ch-state' });
      stateEl.innerHTML = icon('check', 'Finished');
    } else if (st === 'reading' && page) {
      stateEl = el('span', { class: 'ch-state' }, `${page} / ${c.pageCount}`);
      stateEl.insertAdjacentHTML('beforeend', icon('chevron'));
    } else {
      stateEl = el('span', { class: 'ch-state' });
      stateEl.innerHTML = icon('chevron');
    }
    const mark = el('span', { class: 'ch-ribbon' });
    mark.innerHTML = ribbon();
    const link = el('a', {
      href: readerUrl(series.id, c.id, st === 'reading' && page ? page : null),
      'aria-current': isActive ? 'true' : null,
    }, mark, el('span', { class: 'ch-name' }, c.title), stateEl);
    const li = el('li', { class: `${isActive ? 'active' : ''} ${st === 'done' ? 'done' : ''}` }, link);
    if (editing) {
      const del = el('button', {
        class: 'icon-btn del', type: 'button', 'aria-label': `Delete ${c.title}`,
        onclick: async () => {
          if (!confirm(`Delete "${c.title}" from this device?`)) return;
          await db.deleteChapter(c.id);
          if (series.last?.chapterId === c.id) { series.last = null; await db.putSeries(series); }
          load();
        },
      });
      del.innerHTML = icon('trash');
      li.append(del);
    }
    return li;
  }));
  applyFrames();
}

// Cover tersimpan cuma ukuran kecil; buat hero pakai halaman pertama resolusi penuh
let heroUrl = null;
async function showSharpCover(firstMeta) {
  if (!firstMeta || heroUrl) return;
  try {
    const ch = await db.getChapter(firstMeta.id);
    const blob = await getPageBlob(ch, 0);
    heroUrl = URL.createObjectURL(blob);
    const img = el('img', { alt: '' });
    img.onload = () => document.getElementById('cover').replaceChildren(img);
    img.src = heroUrl;
  } catch { /* tetap pakai cover kecil */ }
}

// ---------- Bookmark (pita merah) ----------
const bookmarkBtn = document.getElementById('bookmark-btn');
function renderBookmark() {
  const on = !!series.bookmarked;
  bookmarkBtn.setAttribute('aria-pressed', String(on));
  bookmarkBtn.setAttribute('aria-label', on ? 'Remove bookmark' : 'Bookmark this title');
}
bookmarkBtn.addEventListener('click', async () => {
  series.bookmarked = !series.bookmarked;
  await db.putSeries(series);
  renderBookmark();
  bookmarkBtn.classList.remove('bump');
  void bookmarkBtn.offsetWidth; // restart animasi
  bookmarkBtn.classList.add('bump');
  toast(series.bookmarked ? 'Bookmarked.' : 'Bookmark removed.');
});

// ---------- Urutan chapter ----------
const orderBtn = document.getElementById('order-btn');
function renderOrderLabel() {
  orderBtn.setAttribute('aria-label', newestFirst ? 'Showing newest first. Show oldest first' : 'Showing oldest first. Show newest first');
}
orderBtn.addEventListener('click', () => {
  newestFirst = !newestFirst;
  localStorage.setItem('chapterOrder', newestFirst ? 'desc' : 'asc');
  renderOrderLabel();
  load();
});
renderOrderLabel();

// ---------- Edit ----------
const editBtn = document.getElementById('edit-btn');
editBtn.addEventListener('click', () => {
  editing = !editing;
  editBtn.textContent = editing ? 'Done' : 'Edit';
  editBtn.setAttribute('aria-pressed', String(editing));
  document.getElementById('edit-actions').classList.toggle('hidden', !editing);
  load();
});

const addBtn = document.getElementById('add-btn');
addBtn.addEventListener('click', async () => {
  const result = await openImportDialog({ presetTitle: series.title, returnFocus: addBtn });
  if (!result) return;
  // Kalau judulnya diganti pas import, pindah ke halaman judul itu
  if (result.series.id !== seriesId) {
    if (result.added.length) toastAfterNavigate('A new story has been archived.');
    location.href = `series.html?s=${enc(result.series.id)}`;
    return;
  }
  await load();
  if (result.added.length) toast('A new story has been archived.');
});

document.getElementById('rename-btn').addEventListener('click', async () => {
  const title = prompt('New title:', series.title)?.trim();
  if (!title || title === series.title) return;
  series.title = title;
  await db.putSeries(series);
  load();
});

document.getElementById('delete-btn').addEventListener('click', async () => {
  if (!confirm(`Delete "${series.title}" and all its chapters from this device?`)) return;
  await db.deleteSeries(series.id);
  location.href = './';
});

addEventListener('pageshow', (e) => { if (e.persisted) load(); });
load();
