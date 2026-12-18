// Ornamen & ikon INDEX dalam bentuk SVG ringan.
// Semua ornamen dekoratif diberi aria-hidden + pointer-events none (lewat CSS .orn),
// jadi nggak ganggu pembaca layar dan nggak nutupin area sentuh.

const SVG_NS = 'http://www.w3.org/2000/svg';

// ---------- Ikon garis perak (pakai currentColor) ----------
const ICON_PATHS = {
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  back: '<path d="M15 4 7 12l8 8"/>',
  next: '<path d="M9 4l8 8-8 8"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  check: '<path d="M4 12.5l5 5L20 6.5"/>',
  sort: '<path d="M7 4v16M3.5 7.5 7 4l3.5 3.5M17 20V4M13.5 16.5 17 20l3.5-3.5"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3 5.5 5.5"/><circle cx="12" cy="12" r="6.6"/>',
  book: '<path d="M12 6.5C9.5 4.8 6.5 4.5 3 5v13.5c3.5-.5 6.5-.2 9 1.5 2.5-1.7 5.5-2 9-1.5V5c-3.5-.5-6.5-.2-9 1.5Z"/><path d="M12 6.5V20"/>',
  folder: '<path d="M3 6.5h6l2 2.2h10V19H3Z"/><path d="M14.5 11.5h4v6l-2-1.4-2 1.4Z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  install: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  cloud: '<path d="M7 18.5h10.5a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.6 9.6 4.5 4.5 0 0 0 7 18.5Z"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>',
  offline: '<path d="M7 18.5h10.5a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.6 9.6 4.5 4.5 0 0 0 7 18.5Z"/><path d="M9 13.5l2.2 2.2L15.5 11"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.3-4.6L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.6L20 16M20 20v-4h-4"/>',
};

function icon(name, label) {
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="icon" viewBox="0 0 24 24" ${a11y} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`;
}

// ---------- Mata amber ----------
const EYE = `<svg class="orn eye" viewBox="0 0 44 26" aria-hidden="true">
  <path class="eye-lid" d="M2 13C10 2 34 2 42 13C34 24 10 24 2 13Z" fill="var(--bg)" stroke="var(--silver)" stroke-width="1.4"/>
  <g class="eye-iris"><circle cx="22" cy="13" r="7" fill="var(--amber)"/><circle cx="22" cy="13" r="7" fill="none" stroke="#7a5a1c" stroke-width=".8"/>
  <ellipse cx="22" cy="13" rx="2" ry="4.2" fill="var(--bg)"/></g></svg>`;

// Mata kecil buat simbol di pita/segel (warna bisa diatur)
function eyeMark(color = 'var(--antique)', pupil = 'var(--wine)') {
  return `<path d="M-9 0C-5-5.5 5-5.5 9 0C5 5.5-5 5.5-9 0Z" fill="none" stroke="${color}" stroke-width="1.4"/>
    <circle r="3.1" fill="${color}"/><circle r="1.2" fill="${pupil}"/>`;
}

// ---------- Sayap perak dengan mata di tengah (header Library) ----------
const WING_HALF = `
  <path d="M128 30C112 18 92 14 72 20C56 25 44 33 26 32C17 31.5 9 28 2 23" />
  <path d="M126 36C110 30 94 30 80 34C66 38 52 43 34 41" />
  <path d="M122 22C110 10 94 6 80 9C70 11 62 16 54 17" />
  <path d="M72 20C66 14 58 12 50 14M80 34C74 41 64 44 56 43" />
  <path d="M26 32C30 27 37 25 44 27M34 41C36 46 31 49 26 48" />
  <path d="M54 17C48 12 40 12 35 16" />`;
const WINGS = `<svg class="orn wings" viewBox="0 0 300 52" aria-hidden="true" fill="none" stroke="var(--silver)" stroke-width="1.3" stroke-linecap="round">
  <g>${WING_HALF}</g><g transform="translate(300 0) scale(-1 1)">${WING_HALF}</g>
  <path d="M132 26 150 12 168 26 150 40Z" stroke-width="1.1"/>
  <g transform="translate(128 13)">${EYE.replace('class="orn eye"', 'class="eye" x="0" y="0" width="44" height="26"')}</g>
</svg>`;

// ---------- Garis pembatas dengan berlian ----------
function divider(cls = '') {
  return `<svg class="orn divider ${cls}" viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="var(--silver)" stroke-width="1">
    <path d="M0 6H100" vector-effect="non-scaling-stroke"/></svg>`;
}
// Berlian kecil (dipakai di judul seksi)
const DIAMOND_LINE = `<svg class="orn dline" viewBox="0 0 60 12" aria-hidden="true" fill="none" stroke="var(--silver)" stroke-width="1">
  <path d="M0 6H22M38 6H60"/><path d="M30 1l5 5-5 5-5-5Z"/><circle cx="30" cy="6" r="1.2" fill="var(--silver)"/></svg>`;
const STAR = `<svg class="orn star" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 0 7.2 4.8 12 6 7.2 7.2 6 12 4.8 7.2 0 6 4.8 4.8Z" fill="var(--silver)"/></svg>`;

// ---------- Pita merah anggur berujung V ----------
function ribbon(cls = '') {
  return `<svg class="orn ribbon ${cls}" viewBox="0 0 40 66" aria-hidden="true">
    <path d="M3 0H37V63L20 51 3 63Z" fill="var(--wine)"/>
    <path d="M3 0V63L20 51 37 63V0" fill="none" stroke="var(--antique)" stroke-width="1.6"/>
    <path d="M7 0V54.5L20 45 33 54.5V0" fill="none" stroke="var(--antique)" stroke-width=".6" opacity=".7"/>
    <g transform="translate(20 22)">${eyeMark('var(--antique)', 'var(--wine)')}</g></svg>`;
}

// ---------- Segel lilin merah bermata emas ----------
const SEAL = (() => {
  const bumps = 15;
  let d = '';
  for (let i = 0; i <= bumps * 2; i++) {
    const a = (i / (bumps * 2)) * Math.PI * 2;
    const r = i % 2 ? 29 : 31.5 + ((i * 7) % 3) * 0.6;
    d += `${i ? 'L' : 'M'}${(32 + r * Math.cos(a)).toFixed(1)} ${(32 + r * Math.sin(a)).toFixed(1)}`;
  }
  return `<svg class="orn seal" viewBox="0 0 64 64" aria-hidden="true">
    <path d="${d}Z" fill="#5c0f1d"/><circle cx="32" cy="32" r="24" fill="var(--wine)"/>
    <circle cx="32" cy="32" r="20" fill="none" stroke="#a3283d" stroke-width="1.5"/>
    <g transform="translate(32 32) scale(1.45)">${eyeMark('#e9c071', '#5c0f1d')}</g></svg>`;
})();

// ---------- Sulur daun emas (sudut) ----------
const VINE = `<svg class="orn vine" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="var(--antique)" stroke-width="1.3" stroke-linecap="round">
  <path d="M62 2C50 4 44 10 40 18C36 26 30 30 22 31C16 32 12 36 11 42"/>
  <path d="M40 18C46 18 50 22 50 28M22 31C22 25 18 22 13 22"/>
  <path d="M11 42C10 46 12 49 15 49C18 49 19 46 17 44"/>
  <g fill="var(--antique)" stroke="none">
    <path d="M52 8C55 4 60 4 62 6C59 9 55 10 52 8Z"/><path d="M44 12C43 7 46 4 49 4C49 8 47 11 44 12Z"/>
    <path d="M50 28C54 29 56 33 55 35C52 34 50 31 50 28Z"/><path d="M30 28C29 23 31 20 34 19C35 23 33 26 30 28Z"/>
    <path d="M13 22C9 20 6 21 5 23C8 25 11 25 13 22Z"/><path d="M18 34C14 36 13 39 14 41C17 40 19 37 18 34Z"/>
  </g></svg>`;

// ---------- Bingkai segi enam memanjang, garis ganda, berlian di atas/bawah ----------
// Digambar pakai ukuran asli elemen (px) biar sudutnya tetap tajam di layar berapa pun.
function hexPoints(w, h, d, g) {
  if (!g) return [[d, 0], [w - d, 0], [w, h / 2], [w - d, h], [d, h], [0, h / 2]];
  const L = Math.hypot(d, h / 2);
  const tipX = (2 * g * L) / h;
  const cornerX = d + ((g * L - d * g) * 2) / h;
  return [[cornerX, g], [w - cornerX, g], [w - tipX, h / 2], [w - cornerX, h - g], [cornerX, h - g], [tipX, h / 2]];
}
const pts = (p) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const diamond = (x, y, r) => `<path d="M${x} ${y - r}l${r} ${r}-${r} ${r}-${r}-${r}Z"/>`;

function drawFrame(el) {
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (!w || !h) return;
  const big = el.classList.contains('frame-panel');
  const d = Math.min(big ? 26 : 18, h / 2);
  const gap = big ? 5 : 4;
  const fill = el.dataset.fill || 'var(--bg)';
  let svg = el.querySelector(':scope > svg.frame');
  if (!svg) {
    // Isi tombol baru diganti (innerHTML), bingkainya ikut kehapus: bikin lagi
    svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'frame orn');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('preserveAspectRatio', 'none');
    el.prepend(svg);
  }
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const r = big ? 4.5 : 3.5;
  svg.innerHTML = `
    <polygon points="${pts(hexPoints(w, h, d, 0.5))}" fill="${fill}" stroke="var(--frame-line, var(--silver))" stroke-width="1"/>
    <polygon points="${pts(hexPoints(w, h, d, gap))}" fill="none" stroke="var(--frame-line, var(--silver))" stroke-width=".8" opacity=".75"/>
    <g fill="var(--bg)" stroke="var(--frame-line, var(--silver))" stroke-width="1">
      ${diamond(w / 2, 0.5 + r - 1, r)}${diamond(w / 2, h - 0.5 - r + 1, r)}
      ${big ? diamond(r + 1, h / 2, r) + diamond(w - r - 1, h / 2, r) : ''}
    </g>`;
}

const frameObserver = typeof ResizeObserver !== 'undefined'
  ? new ResizeObserver((entries) => entries.forEach((e) => drawFrame(e.target)))
  : null;

// Pasang bingkai ke semua elemen .frame-btn / .frame-panel di dalam root
function applyFrames(root = document) {
  root.querySelectorAll('.frame-btn, .frame-panel').forEach((el) => {
    if (!el.dataset.framed) {
      el.dataset.framed = '1';
      frameObserver?.observe(el);
    }
    drawFrame(el);
  });
}

// Isi elemen yang punya data-orn="nama" dengan ornamennya
function applyOrnaments(root = document) {
  const map = { wings: WINGS, seal: SEAL, vine: VINE, ribbon: ribbon(), dline: DIAMOND_LINE, star: STAR, eye: EYE };
  root.querySelectorAll('[data-orn]').forEach((el) => {
    if (el.dataset.ornDone) return;
    el.innerHTML = map[el.dataset.orn] || '';
    el.dataset.ornDone = '1';
    el.setAttribute('aria-hidden', 'true');
  });
  root.querySelectorAll('[data-icon]').forEach((el) => {
    if (el.dataset.iconDone) return;
    el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
    el.dataset.iconDone = '1';
  });
}
