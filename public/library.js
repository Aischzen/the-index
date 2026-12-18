const grid = document.getElementById('grid');
const empty = document.getElementById('empty');
const search = document.getElementById('search');
let allSeries = [];

function render() {
  const q = search.value.trim().toLowerCase();
  const list = allSeries.filter((s) => s.title.toLowerCase().includes(q));
  grid.replaceChildren(...list.map((s) => {
    const meta = s.last ? `Lanjut: ${s.last.chapter.replace(/\.(cbz|zip)$/i, '')}` : `${s.chapterCount} chapter`;
    return el('a', { class: 'card', href: `series.html?s=${enc(s.id)}` },
      el('img', { src: s.cover, alt: '', loading: 'lazy' }),
      el('div', { class: 'info' },
        el('div', { class: 'title' }, s.title),
        el('div', { class: 'meta' }, meta)));
  }));
  if (!allSeries.length) {
    empty.innerHTML = 'Belum ada manga.<br>Taruh folder judul di dalam folder <code>manga</code>, lalu refresh halaman ini.';
    empty.classList.remove('hidden');
  } else if (!list.length) {
    empty.textContent = 'Nggak ada judul yang cocok.';
    empty.classList.remove('hidden');
  } else {
    empty.classList.add('hidden');
  }
}

search.addEventListener('input', render);

api('/api/series')
  .then((series) => {
    // Yang terakhir dibaca taruh paling depan
    allSeries = series.sort((a, b) => (b.last?.updatedAt ?? '').localeCompare(a.last?.updatedAt ?? ''));
    render();
  })
  .catch((err) => {
    empty.textContent = err.message;
    empty.classList.remove('hidden');
  });
