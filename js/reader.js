// Reader: dua mode, "scroll" (semua halaman ke bawah) dan "paged" (satu-satu)
const params = new URLSearchParams(location.search);
const seriesId = params.get('s');
const chapterId = params.get('c');
const startPage = Number.parseInt(params.get('p'), 10) || null;

const view = document.getElementById('view');
const slider = document.getElementById('slider');
const pageLabel = document.getElementById('page-label');
const settingsBox = document.getElementById('settings');

// Pengaturan disimpan di HP (localStorage)
const settings = {
  mode: localStorage.getItem('mode') || 'scroll',
  direction: localStorage.getItem('direction') || 'rtl',
  fit: localStorage.getItem('fit') || 'screen',
};

let series = null;
let chapter = null;  // data chapter lengkap (termasuk file)
let prevId = null;
let nextId = null;
let current = 1;     // halaman yang lagi dibaca (mulai dari 1)
let scrollImgs = [];

// ---------- Ambil gambar halaman (disimpan sementara biar nggak dibuka ulang) ----------
const urlCache = new Map(); // nomor halaman -> Promise<objectURL>
function pageUrl(n) {
  if (!urlCache.has(n)) {
    urlCache.set(n, getPageBlob(chapter, n - 1).then((blob) => URL.createObjectURL(blob)));
  }
  return urlCache.get(n);
}
// Mode per halaman: buang gambar yang jauh dari halaman sekarang biar memori HP lega
function trimCache(center) {
  for (const [n, promise] of urlCache) {
    if (Math.abs(n - center) > 4) {
      promise.then((url) => URL.revokeObjectURL(url)).catch(() => {});
      urlCache.delete(n);
    }
  }
}

// ---------- Simpan progress ----------
let saveTimer = null;
let lastSaved = null;
async function writeProgress() {
  if (lastSaved === current) return;
  lastSaved = current;
  const page = current;
  const fresh = await db.getChapter(chapter.id);
  if (fresh) { fresh.progress = { page }; await db.putChapter(fresh); }
  series.last = { chapterId: chapter.id, chapterTitle: chapter.title, page, updatedAt: Date.now() };
  await db.putSeries(series);
}
function saveProgress(now = false) {
  clearTimeout(saveTimer);
  if (now) writeProgress(); else saveTimer = setTimeout(writeProgress, 600);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && chapter) saveProgress(true); });
addEventListener('pagehide', () => { if (chapter) saveProgress(true); });

function setCurrent(n) {
  current = Math.min(Math.max(1, n), chapter.pageCount);
  slider.value = current;
  updateSliderFill();
  pageLabel.textContent = `${current} / ${chapter.pageCount}`;
  history.replaceState(null, '', readerUrl(seriesId, chapterId, current));
  saveProgress();
}

// Isi garis amber slider sampai posisi halaman sekarang
function updateSliderFill() {
  const max = Number(slider.max) || 1;
  const pct = max > 1 ? ((Number(slider.value) - 1) / (max - 1)) * 100 : 100;
  slider.style.setProperty('--pct', `${pct}%`);
}

// ---------- Ujung chapter ----------
function chapterEnd(paged) {
  const box = el('div', { class: `chapter-end ${paged ? 'paged' : ''}` },
    el('div', { class: 'end-title' }, `End of ${chapter.title}`));
  if (nextId) {
    box.append(el('a', { class: 'frame-btn primary', href: readerUrl(seriesId, nextId) }, 'Next chapter'));
  } else {
    box.append(el('div', { class: 'muted' }, 'This is the latest chapter.'));
  }
  box.append(el('a', { class: 'frame-btn small', href: `series.html?s=${enc(seriesId)}` }, 'All chapters'));
  if (paged) box.append(el('button', { class: 'text-btn', type: 'button', onclick: () => box.remove() }, 'Close'));
  requestAnimationFrame(() => applyFrames(box));
  return box;
}

// Bedakan tap dari geser/scroll: kalau jari pindah lebih dari 10px, itu bukan tap
let downAt = null;
addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; }, { passive: true });
function isTap(e) {
  if (!downAt) return true;
  return Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 10;
}

// ---------- Mode scroll ----------
let jumpTarget = null;
let observer = null;

function loadScrollImg(img) {
  if (img.dataset.state) return;
  img.dataset.state = 'loading';
  pageUrl(Number(img.dataset.page)).then((url) => { img.src = url; }).catch((err) => {
    img.alt = 'Page failed to load';
    delete img.dataset.state; // boleh dicoba lagi nanti
    urlCache.delete(Number(img.dataset.page));
    handleLoadError(err);
  });
}

function renderScroll() {
  const wrap = el('div', { class: 'scroll-view' });
  scrollImgs = [];
  observer?.disconnect();
  // Gambar dimuat pas udah mau kelihatan (1,5 layar sebelumnya)
  observer = new IntersectionObserver((items) => {
    for (const it of items) if (it.isIntersecting) loadScrollImg(it.target);
  }, { rootMargin: '150% 0px' });

  for (let n = 1; n <= chapter.pageCount; n++) {
    const img = el('img', { alt: `Halaman ${n}`, 'data-page': n });
    img.addEventListener('load', () => {
      img.classList.add('loaded');
      // Gambar di atas target baru kebuka -> posisi bisa geser, jadi lompat lagi ke target
      if (jumpTarget && n <= jumpTarget) scrollImgs[jumpTarget - 1].scrollIntoView({ block: 'start' });
      settleJump();
    });
    scrollImgs.push(img);
    observer.observe(img);
    wrap.append(img);
  }
  wrap.append(chapterEnd(false));
  wrap.addEventListener('click', (e) => { if (e.target.tagName === 'IMG' && isTap(e)) toggleUI(); });
  view.replaceChildren(wrap);
  goTo(current);
}

function settleJump() {
  if (!jumpTarget) return;
  // Target dan semua halaman di atasnya udah kebuka = posisi udah stabil
  if (scrollImgs.slice(0, jumpTarget).every((img) => img.classList.contains('loaded'))) jumpTarget = null;
}
// Begitu user scroll sendiri, berhenti maksa posisi
for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, () => { jumpTarget = null; }, { passive: true });

// Cari halaman yang lagi ada di tengah layar
let ticking = false;
addEventListener('scroll', () => {
  if (settings.mode !== 'scroll' || ticking || jumpTarget || !chapter) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    if (scrollY < 10) { if (current !== 1) setCurrent(1); return; }
    const mid = innerHeight * 0.4;
    for (const img of scrollImgs) {
      const r = img.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) {
        const n = Number(img.dataset.page);
        if (n !== current) setCurrent(n);
        break;
      }
    }
  });
}, { passive: true });

// ---------- Mode per halaman ----------
let pagedImg = null;
function renderPaged() {
  observer?.disconnect();
  const wrap = el('div', { class: `paged-view ${settings.fit === 'width' ? 'fit-width' : ''}` });
  pagedImg = el('img', { alt: '' });
  wrap.append(pagedImg);
  // Area tap kiri/kanan. Arah "maju" tergantung setting (manga: kiri = maju)
  const forwardIsLeft = settings.direction === 'rtl';
  const left = el('div', { class: 'tap-zone left', 'aria-hidden': 'true', onclick: (e) => { if (isTap(e)) (forwardIsLeft ? nextPage() : prevPage()); } });
  const right = el('div', { class: 'tap-zone right', 'aria-hidden': 'true', onclick: (e) => { if (isTap(e)) (forwardIsLeft ? prevPage() : nextPage()); } });
  wrap.addEventListener('click', (e) => { if ((e.target === wrap || e.target === pagedImg) && isTap(e)) toggleUI(); });
  view.replaceChildren(wrap, left, right);
  goTo(current);
}

async function showPaged(n) {
  trimCache(n);
  let url;
  try {
    url = await pageUrl(n);
  } catch (err) {
    urlCache.delete(n);
    handleLoadError(err);
    return;
  }
  if (n !== current) return; // user udah pindah halaman lagi
  pagedImg.src = url;
  pagedImg.alt = `Halaman ${n}`;
  if (settings.fit === 'width') scrollTo(0, 0);
  // Siapin 2 halaman berikutnya biar pas pindah langsung muncul
  for (let i = n + 1; i <= Math.min(n + 2, chapter.pageCount); i++) pageUrl(i);
}

function nextPage() {
  if (current >= chapter.pageCount) {
    if (!document.querySelector('.chapter-end.paged')) document.body.append(chapterEnd(true));
    return;
  }
  goTo(current + 1);
}
function prevPage() {
  document.querySelector('.chapter-end.paged')?.remove();
  if (current > 1) goTo(current - 1);
}

// ---------- Umum ----------
function goTo(n) {
  setCurrent(n);
  if (settings.mode === 'paged') {
    showPaged(current);
  } else {
    // Halaman sebelum target dibuka duluan biar posisinya cepat stabil
    scrollImgs.slice(0, current).forEach(loadScrollImg);
    jumpTarget = current > 1 ? current : null;
    if (current === 1) scrollTo(0, 0);
    else scrollImgs[current - 1].scrollIntoView({ block: 'start' });
    settleJump();
  }
}

function render() {
  document.querySelector('.chapter-end.paged')?.remove();
  document.getElementById('direction').closest('label').classList.toggle('hidden', settings.mode !== 'paged');
  document.getElementById('fit').closest('label').classList.toggle('hidden', settings.mode !== 'paged');
  if (settings.mode === 'paged') renderPaged(); else renderScroll();
}

function toggleUI() {
  document.body.classList.toggle('hide-ui');
  closeSettings();
}
function closeSettings() {
  settingsBox.classList.add('hidden');
  document.getElementById('settings-btn').setAttribute('aria-expanded', 'false');
}

for (const key of ['mode', 'direction', 'fit']) {
  const select = document.getElementById(key);
  select.value = settings[key];
  select.addEventListener('change', () => {
    settings[key] = select.value;
    localStorage.setItem(key, select.value);
    render();
  });
}

document.getElementById('settings-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  const open = settingsBox.classList.toggle('hidden') === false;
  e.currentTarget.setAttribute('aria-expanded', String(open));
});

slider.addEventListener('input', () => {
  pageLabel.textContent = `${slider.value} / ${chapter.pageCount}`;
  updateSliderFill();
});
slider.addEventListener('change', () => goTo(Number(slider.value)));

addEventListener('keydown', (e) => {
  if (!chapter || settings.mode !== 'paged' || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  const rtl = settings.direction === 'rtl';
  if (e.key === 'ArrowRight') { e.preventDefault(); rtl ? prevPage() : nextPage(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); rtl ? nextPage() : prevPage(); }
  else if (e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); nextPage(); }
  else if (e.key === 'PageUp') { e.preventDefault(); prevPage(); }
});

// ---------- Mulai ----------
async function start() {
  document.getElementById('back').href = `series.html?s=${enc(seriesId)}`;
  [series, chapter] = await Promise.all([db.getSeries(seriesId), db.getChapter(chapterId)]);
  if (!series || !chapter) {
    view.replaceChildren(el('div', { class: 'empty' }, el('p', {}, 'This chapter is no longer in your archive.')));
    return;
  }
  const chapters = await db.chaptersOf(seriesId);
  const idx = chapters.findIndex((c) => c.id === chapterId);
  prevId = chapters[idx - 1]?.id ?? null;
  nextId = chapters[idx + 1]?.id ?? null;

  document.title = `${chapter.title} · ${series.title}`;
  document.getElementById('title').textContent = series.title;
  document.getElementById('subtitle').textContent = chapter.title;
  // Chapter dari Google Drive: siapin daftar halamannya dulu (butuh login & internet)
  if (isDriveChapter(chapter)) {
    if (driveConfig.get().clientId) loadGoogleSignIn().catch(() => {});
    if (!chapter.pageCount) view.replaceChildren(el('div', { class: 'empty' }, el('p', {}, 'Opening from Google Drive…')));
    await ensureDriveChapter(chapter);
  }
  slider.max = chapter.pageCount;

  const prevBtn = document.getElementById('prev-ch');
  const nextBtn = document.getElementById('next-ch');
  prevBtn.disabled = !prevId;
  nextBtn.disabled = !nextId;
  prevBtn.onclick = () => { location.href = readerUrl(seriesId, prevId); };
  nextBtn.onclick = () => { location.href = readerUrl(seriesId, nextId); };

  // Halaman awal: dari alamat, kalau nggak ada dari progress tersimpan, kalau nggak ada halaman 1
  const saved = chapter.progress && chapter.progress.page < chapter.pageCount ? chapter.progress.page : 1;
  current = Math.min(startPage || saved, chapter.pageCount);
  lastSaved = chapter.progress?.page ?? null;
  render();
}

// ---------- Error saat ngambil dari Google Drive ----------
let errorShown = false;
function handleLoadError(err) {
  if (errorShown) return;
  if (err instanceof DriveAuthError) {
    errorShown = true;
    showDriveGate('Your Google Drive session has ended.', 'Sign in again');
  } else if (chapter && isDriveChapter(chapter)) {
    errorShown = true;
    toast(navigator.onLine === false ? 'You are offline. Download chapters to read them without internet.' : err.message);
    setTimeout(() => { errorShown = false; }, 4000);
  }
}

function showDriveGate(message, label) {
  document.querySelector('.drive-gate')?.remove();
  const btn = el('button', { class: 'frame-btn primary', type: 'button' });
  btn.innerHTML = `${icon('cloud')}<span>${label}</span>`;
  const gate = el('div', { class: 'chapter-end paged drive-gate' },
    el('div', { class: 'end-title' }, message),
    btn,
    el('a', { class: 'frame-btn small', href: `series.html?s=${enc(seriesId)}` }, 'All chapters'));
  btn.addEventListener('click', () => {
    getDriveToken({ interactive: true }) // langsung di dalam klik
      .then(() => { gate.remove(); errorShown = false; if (chapter?.pageCount) render(); else start().catch(startFailed); })
      .catch((err) => toast(err.message));
  });
  document.body.append(gate);
  requestAnimationFrame(() => applyFrames(gate));
}

function startFailed(err) {
  if (err instanceof DriveAuthError) {
    view.replaceChildren();
    showDriveGate('This chapter lives in your Google Drive.', 'Sign in to Google Drive');
    return;
  }
  view.replaceChildren(el('div', { class: 'empty' }, el('p', {}, `Could not open this chapter: ${err.message}`)));
}

start().catch(startFailed);
