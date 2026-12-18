// Reader: dua mode, "scroll" (semua halaman ke bawah) dan "paged" (satu-satu)
const params = new URLSearchParams(location.search);
const seriesId = params.get('s');
const chapterId = params.get('c');
const startPage = Number.parseInt(params.get('p'), 10) || null;

const view = document.getElementById('view');
const slider = document.getElementById('slider');
const pageLabel = document.getElementById('page-label');
const settingsBox = document.getElementById('settings');

// Pengaturan disimpan di browser (localStorage), jadi tiap HP/PC bisa beda
const settings = {
  mode: localStorage.getItem('mode') || 'scroll',
  direction: localStorage.getItem('direction') || 'rtl',
  fit: localStorage.getItem('fit') || 'screen',
};

let chapter = null; // info dari server
let current = 1;    // halaman yang sedang dibaca
let scrollImgs = [];

const pageUrl = (n) => `/api/series/${enc(seriesId)}/chapters/${enc(chapterId)}/pages/${n}`;

// ---------- Simpan progress (ditunda sebentar biar nggak spam server) ----------
let saveTimer = null;
let lastSaved = null;
function saveProgress(now = false) {
  clearTimeout(saveTimer);
  const send = () => {
    if (lastSaved === current) return;
    lastSaved = current;
    const body = JSON.stringify({ series: seriesId, chapter: chapterId, page: current });
    if (now && navigator.sendBeacon) {
      navigator.sendBeacon('/api/progress', new Blob([body], { type: 'application/json' }));
    } else {
      fetch('/api/progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch(() => {});
    }
  };
  if (now) send(); else saveTimer = setTimeout(send, 800);
}
addEventListener('pagehide', () => saveProgress(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) saveProgress(true); });

function setCurrent(n) {
  current = Math.min(Math.max(1, n), chapter.pageCount);
  slider.value = current;
  pageLabel.textContent = `${current} / ${chapter.pageCount}`;
  history.replaceState(null, '', readerUrl(seriesId, chapterId, current));
  saveProgress();
}

// ---------- Ujung chapter ----------
function chapterEnd(paged) {
  const box = el('div', { class: `chapter-end ${paged ? 'paged' : ''}` },
    el('div', { class: 'muted' }, `Selesai: ${chapter.title}`));
  if (chapter.next) {
    box.append(el('a', { href: readerUrl(seriesId, chapter.next) },
      el('button', { class: 'btn-accent' }, 'Chapter berikutnya →')));
  } else {
    box.append(el('div', {}, 'Ini chapter terakhir 🎉'));
  }
  box.append(el('a', { href: `series.html?s=${enc(seriesId)}` }, el('button', {}, 'Daftar chapter')));
  if (paged) box.append(el('button', { onclick: () => box.remove() }, 'Tutup'));
  return box;
}

// ---------- Mode scroll ----------
function renderScroll() {
  const wrap = el('div', { class: 'scroll-view' });
  scrollImgs = [];
  for (let n = 1; n <= chapter.pageCount; n++) {
    const img = el('img', { src: pageUrl(n), alt: `Halaman ${n}`, loading: n <= 3 ? 'eager' : 'lazy', 'data-page': n });
    img.addEventListener('load', () => {
      img.classList.add('loaded');
      // Gambar di atas target baru selesai dimuat -> posisi bisa geser, jadi lompat lagi ke target
      if (jumpTarget && n < jumpTarget) scrollImgs[jumpTarget - 1].scrollIntoView({ block: 'start' });
    });
    scrollImgs.push(img);
    wrap.append(img);
  }
  wrap.append(chapterEnd(false));
  wrap.addEventListener('click', (e) => { if (e.target.tagName === 'IMG') toggleUI(); });
  view.replaceChildren(wrap);
  goTo(current);
}

// Saat lompat ke halaman tertentu, tahan dulu deteksi halaman sampai gambar di atasnya selesai dimuat
let jumpTarget = null;
function settleJump() {
  if (!jumpTarget) return;
  const above = scrollImgs.slice(0, jumpTarget - 1);
  if (above.every((img) => img.complete)) jumpTarget = null;
}
// Begitu user scroll sendiri, berhenti maksa posisi
for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, () => { jumpTarget = null; }, { passive: true });

// Cari halaman yang lagi ada di tengah layar
let ticking = false;
addEventListener('scroll', () => {
  settleJump();
  if (settings.mode !== 'scroll' || ticking || jumpTarget) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    // Masih di paling atas = pasti halaman 1 (gambar yang belum dimuat bisa bikin hitungan meleset)
    if (scrollY < 10) {
      if (current !== 1) setCurrent(1);
      return;
    }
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
  const wrap = el('div', { class: `paged-view ${settings.fit === 'width' ? 'fit-width' : ''}` });
  pagedImg = el('img', { alt: '' });
  wrap.append(pagedImg);
  // Area tap kiri/kanan. Arah "maju" tergantung setting (manga: kiri = maju)
  const forwardIsLeft = settings.direction === 'rtl';
  const left = el('div', { class: 'tap-zone left', onclick: () => (forwardIsLeft ? nextPage() : prevPage()) });
  const right = el('div', { class: 'tap-zone right', onclick: () => (forwardIsLeft ? prevPage() : nextPage()) });
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target === pagedImg) toggleUI(); });
  view.replaceChildren(wrap, left, right);
  goTo(current);
}

function showPaged(n) {
  pagedImg.src = pageUrl(n);
  pagedImg.alt = `Halaman ${n}`;
  if (settings.fit === 'width') scrollTo(0, 0);
  // Muat 2 halaman berikutnya duluan biar pas pindah langsung muncul
  for (let i = n + 1; i <= Math.min(n + 2, chapter.pageCount); i++) new Image().src = pageUrl(i);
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
    // Halaman sebelum target dimuat langsung biar posisinya cepat stabil
    for (const img of scrollImgs.slice(0, current)) img.loading = 'eager';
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
  settingsBox.classList.add('hidden');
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
  settingsBox.classList.toggle('hidden');
});

slider.addEventListener('input', () => {
  pageLabel.textContent = `${slider.value} / ${chapter.pageCount}`;
});
slider.addEventListener('change', () => goTo(Number(slider.value)));

addEventListener('keydown', (e) => {
  if (!chapter || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  if (settings.mode !== 'paged') return; // mode scroll: pakai scroll biasa
  const rtl = settings.direction === 'rtl';
  if (e.key === 'ArrowRight') { e.preventDefault(); rtl ? prevPage() : nextPage(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); rtl ? nextPage() : prevPage(); }
  else if (e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); nextPage(); }
  else if (e.key === 'PageUp') { e.preventDefault(); prevPage(); }
});

// ---------- Mulai ----------
api(`/api/series/${enc(seriesId)}/chapters/${enc(chapterId)}`)
  .then((ch) => {
    chapter = ch;
    document.title = `${ch.title} – ${seriesId}`;
    document.getElementById('title').textContent = `${seriesId} · ${ch.title}`;
    document.getElementById('back').href = `series.html?s=${enc(seriesId)}`;
    slider.max = ch.pageCount;

    const prevBtn = document.getElementById('prev-ch');
    const nextBtn = document.getElementById('next-ch');
    prevBtn.disabled = !ch.prev;
    nextBtn.disabled = !ch.next;
    prevBtn.onclick = () => { location.href = readerUrl(seriesId, ch.prev); };
    nextBtn.onclick = () => { location.href = readerUrl(seriesId, ch.next); };

    // Halaman awal: dari URL, kalau nggak ada dari progress tersimpan, kalau nggak ada halaman 1
    const saved = ch.progress && ch.progress.page < ch.pageCount ? ch.progress.page : 1;
    current = startPage || saved;
    lastSaved = ch.progress?.page ?? null;
    if (ch.pageCount === 0) {
      view.replaceChildren(el('div', { class: 'empty' }, 'Chapter ini nggak ada gambarnya.'));
      return;
    }
    render();
  })
  .catch((err) => {
    view.replaceChildren(el('div', { class: 'empty' }, err.message));
  });
