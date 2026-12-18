const seriesId = new URLSearchParams(location.search).get('s');

function statusOf(p) {
  if (!p) return { text: '', cls: '' };
  if (p.page >= p.totalPages) return { text: '✓ Selesai', cls: 'done' };
  return { text: `Hal. ${p.page}/${p.totalPages}`, cls: 'reading' };
}

api(`/api/series/${enc(seriesId)}`)
  .then((s) => {
    document.title = s.title;
    document.getElementById('title').textContent = s.title;
    document.getElementById('name').textContent = s.title;
    document.getElementById('cover').src = s.cover;
    document.getElementById('count').textContent = `${s.chapters.length} chapter`;

    const btn = document.getElementById('continue-btn');
    const link = document.getElementById('continue');
    if (s.last) {
      const ch = s.chapters.find((c) => c.id === s.last.chapter);
      btn.textContent = `Lanjut baca: ${ch ? ch.title : s.last.chapter}`;
      link.href = readerUrl(s.id, s.last.chapter, s.last.page);
    } else if (s.chapters.length) {
      link.href = readerUrl(s.id, s.chapters[0].id);
    } else {
      btn.disabled = true;
    }

    document.getElementById('chapters').replaceChildren(...s.chapters.map((c) => {
      const st = statusOf(c.progress);
      return el('li', {},
        el('a', { href: readerUrl(s.id, c.id, c.progress && st.cls === 'reading' ? c.progress.page : null),
                  class: st.cls === 'done' ? 'read' : '' },
          el('span', {}, c.title),
          el('span', { class: `status ${st.cls}` }, st.text)));
    }));
  })
  .catch((err) => {
    const empty = document.getElementById('empty');
    empty.textContent = err.message;
    empty.classList.remove('hidden');
    document.querySelector('.series-head').classList.add('hidden');
  });
