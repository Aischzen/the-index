// Halaman satu judul: daftar chapter, lanjut baca, edit
const seriesId = new URLSearchParams(location.search).get('s');
let series = null;
let editing = false;

function statusOf(p, pageCount) {
  if (!p) return { text: '', cls: '' };
  if (p.page >= pageCount) return { text: '✓ Selesai', cls: 'done' };
  return { text: `Hal. ${p.page}/${pageCount}`, cls: 'reading' };
}

async function load() {
  series = await db.getSeries(seriesId);
  if (!series) {
    const empty = document.getElementById('empty');
    empty.textContent = 'Judul ini nggak ketemu (mungkin udah dihapus).';
    empty.classList.remove('hidden');
    document.querySelector('.series-head').classList.add('hidden');
    document.getElementById('edit-btn').classList.add('hidden');
    return;
  }
  const chapters = await db.chaptersOf(seriesId);
  document.title = series.title;
  document.getElementById('title').textContent = series.title;
  document.getElementById('name').textContent = series.title;
  document.getElementById('cover').replaceChildren(coverElement(series));
  const totalSize = chapters.reduce((n, c) => n + (c.size || 0), 0);
  document.getElementById('count').textContent = `${chapters.length} chapter · ${formatBytes(totalSize)}`;

  const btn = document.getElementById('continue-btn');
  const link = document.getElementById('continue');
  const lastCh = series.last && chapters.find((c) => c.id === series.last.chapterId);
  btn.disabled = false;
  if (lastCh) {
    btn.textContent = `Lanjut: ${lastCh.title}`;
    link.href = readerUrl(series.id, lastCh.id, series.last.page);
  } else if (chapters.length) {
    btn.textContent = 'Mulai baca';
    link.href = readerUrl(series.id, chapters[0].id);
  } else {
    btn.textContent = 'Belum ada chapter';
    btn.disabled = true;
    link.removeAttribute('href');
  }

  document.getElementById('chapters').replaceChildren(...chapters.map((c) => {
    const st = statusOf(c.progress, c.pageCount);
    const row = el('a', {
      href: readerUrl(series.id, c.id, st.cls === 'reading' ? c.progress.page : null),
      class: st.cls === 'done' ? 'read' : '',
    }, el('span', {}, c.title), el('span', { class: `status ${st.cls}` }, st.text || `${c.pageCount} hal.`));
    const del = el('button', {
      class: `btn-danger ${editing ? '' : 'hidden'}`,
      onclick: async () => {
        if (!confirm(`Hapus "${c.title}" dari HP?`)) return;
        await db.deleteChapter(c.id);
        if (series.last?.chapterId === c.id) { series.last = null; await db.putSeries(series); }
        load();
      },
    }, '🗑');
    return el('li', { class: 'chapter-row' }, row, del);
  }));
}

document.getElementById('edit-btn').addEventListener('click', (e) => {
  editing = !editing;
  e.target.textContent = editing ? 'Selesai' : 'Edit';
  document.getElementById('edit-actions').classList.toggle('hidden', !editing);
  document.querySelectorAll('.chapter-row .btn-danger').forEach((b) => b.classList.toggle('hidden', !editing));
});

document.getElementById('add-btn').addEventListener('click', async () => {
  const result = await openImportDialog({ presetTitle: series.title });
  if (!result) return;
  // Kalau judulnya diganti pas import, pindah ke halaman judul itu
  if (result.series.id !== seriesId) location.href = `series.html?s=${enc(result.series.id)}`;
  else load();
});

document.getElementById('rename-btn').addEventListener('click', async () => {
  const title = prompt('Judul baru:', series.title)?.trim();
  if (!title || title === series.title) return;
  series.title = title;
  await db.putSeries(series);
  load();
});

document.getElementById('delete-btn').addEventListener('click', async () => {
  if (!confirm(`Hapus "${series.title}" beserta semua chapternya dari HP?`)) return;
  await db.deleteSeries(series.id);
  location.href = './';
});

load();
