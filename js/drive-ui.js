// Panel pengaturan Google Drive (dibuka dari ikon awan di Library)

function timeAgo(ts) {
  if (!ts) return 'never';
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

const CACHE_LIMITS = [250, 500, 1024, 2048, 5120];

async function openDriveSheet({ returnFocus = null, onSynced = () => {} } = {}) {
  let busy = false;
  const cfg = driveConfig.get();
  if (cfg.clientId) loadGoogleSignIn().catch(() => {});

  const status = el('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const closeBtn = el('button', { type: 'button', class: 'icon-btn sheet-close', 'aria-label': 'Close' });
  closeBtn.innerHTML = icon('close');

  // --- Bagian 1: Client ID (sekali doang) ---
  const clientInput = el('input', { id: 'drive-client', class: 'input', placeholder: '1234…apps.googleusercontent.com',
    value: cfg.clientId || '', autocomplete: 'off', spellcheck: 'false' });
  const saveClientBtn = el('button', { type: 'button', class: 'frame-btn small', 'data-fill': 'var(--surface)' }, 'Save Client ID');
  const setup = el('div', { class: 'drive-setup' },
    el('p', { class: 'hint' }, 'One-time setup: create a free OAuth Client ID in Google Cloud and paste it here. The step-by-step guide is in the README on GitHub.'),
    el('label', { class: 'field', for: 'drive-client' }, 'Google OAuth Client ID', clientInput),
    saveClientBtn);

  // --- Bagian 2: Folder + sinkron ---
  const folderInput = el('input', { id: 'drive-folder', class: 'input', value: cfg.rootName || 'INDEX', autocomplete: 'off' });
  const stateLine = el('div', { class: 'drive-state' });
  const syncBtn = el('button', { type: 'button', class: 'frame-btn primary', 'data-fill': 'var(--bg)' });
  const signOutBtn = el('button', { type: 'button', class: 'text-btn' }, 'Disconnect');
  const editClientBtn = el('button', { type: 'button', class: 'text-btn' }, 'Change Client ID');
  const main = el('div', { class: 'drive-main' },
    stateLine,
    el('label', { class: 'field', for: 'drive-folder' }, 'Drive folder name', folderInput),
    el('p', { class: 'hint' }, 'Inside it: one folder per title, holding CBZ/ZIP files or folders of images (one per chapter).'),
    syncBtn);

  // --- Bagian 3: Cache ---
  const limitSelect = el('select', { id: 'drive-cache-limit', class: 'input' },
    ...CACHE_LIMITS.map((mb) => el('option', { value: mb, selected: (cfg.cacheLimitMB || 500) === mb ? true : null },
      mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`)));
  const cacheLine = el('div', { class: 'muted small' }, 'Cache: …');
  const clearCacheBtn = el('button', { type: 'button', class: 'text-btn' }, 'Clear cache');
  const cacheBox = el('div', { class: 'drive-cache' },
    el('label', { class: 'field', for: 'drive-cache-limit' }, 'Keep recently read pages up to', limitSelect),
    cacheLine,
    el('div', { class: 'row-center' }, clearCacheBtn, signOutBtn, editClientBtn));

  const body = el('div', { class: 'sheet-body' },
    closeBtn,
    el('h2', { id: 'drive-heading' }, 'Google Drive'),
    setup, main, status, cacheBox);
  for (const pos of ['tl', 'tr', 'bl', 'br']) body.insertAdjacentHTML('afterbegin', VINE.replace('class="orn vine"', `class="orn vine ${pos}"`));
  const dialog = el('dialog', { class: 'sheet', 'aria-labelledby': 'drive-heading' });
  dialog.innerHTML = SEAL;
  dialog.append(body);

  async function refresh() {
    const c = driveConfig.get();
    const hasClient = !!c.clientId;
    setup.classList.toggle('hidden', hasClient && !setup.dataset.editing);
    main.classList.toggle('hidden', !hasClient);
    cacheBox.classList.toggle('hidden', !hasClient);
    const connected = driveConnected();
    stateLine.replaceChildren(
      el('span', { class: `dot ${connected ? 'on' : ''}`, 'aria-hidden': 'true' }),
      connected ? `Connected · last sync ${timeAgo(c.lastSync)}` : (c.lastSync ? `Signed out · last sync ${timeAgo(c.lastSync)}` : 'Not connected yet'));
    syncBtn.innerHTML = `${icon(connected ? 'sync' : 'cloud')}<span>${connected ? 'Sync now' : 'Connect & sync'}</span>`;
    signOutBtn.classList.toggle('hidden', !connected);
    syncBtn.disabled = busy;
    cacheLine.textContent = `Cache in use: ${formatBytes(await db.pageCacheSize())}`;
    applyFrames(dialog);
  }

  saveClientBtn.addEventListener('click', () => {
    const id = clientInput.value.trim();
    if (!/\.apps\.googleusercontent\.com$/.test(id)) {
      status.replaceChildren(el('div', { class: 'error' }, 'That does not look like a Client ID. It ends with “.apps.googleusercontent.com”.'));
      return;
    }
    if (id !== driveConfig.get().clientId) {
      driveSignOut();
      tokenClient = null;
      gisLoading = null;
      driveConfig.set({ clientId: id, consented: false });
    }
    delete setup.dataset.editing;
    status.textContent = 'Client ID saved. Now tap Connect & sync.';
    loadGoogleSignIn().catch((err) => { status.replaceChildren(el('div', { class: 'error' }, err.message)); });
    refresh();
  });

  editClientBtn.addEventListener('click', () => {
    setup.dataset.editing = '1';
    refresh();
    clientInput.focus();
  });

  syncBtn.addEventListener('click', () => {
    if (busy) return;
    const rootName = folderInput.value.trim() || 'INDEX';
    driveConfig.set({ rootName });
    // getDriveToken dipanggil langsung di sini (masih dalam klik) biar popup Google nggak diblok
    const tokenPromise = getDriveToken({ interactive: true });
    busy = true;
    refresh();
    status.textContent = 'Connecting to Google…';
    tokenPromise
      .then(() => syncDrive((msg) => { status.textContent = msg; }))
      .then((stats) => {
        status.replaceChildren(el('div', { class: 'ok' },
          `Synced ${stats.series} ${stats.series === 1 ? 'title' : 'titles'} · ${stats.added} new ${stats.added === 1 ? 'chapter' : 'chapters'}` +
          (stats.removed ? ` · ${stats.removed} removed` : '')));
        onSynced(stats);
      })
      .catch((err) => status.replaceChildren(el('div', { class: 'error' }, err.message)))
      .finally(() => { busy = false; refresh(); });
  });

  signOutBtn.addEventListener('click', () => {
    driveSignOut();
    status.textContent = 'Disconnected. Downloaded chapters stay on this phone.';
    refresh();
  });

  limitSelect.addEventListener('change', async () => {
    driveConfig.set({ cacheLimitMB: Number(limitSelect.value) });
    await db.trimPageCache(driveConfig.cacheLimit());
    refresh();
  });

  clearCacheBtn.addEventListener('click', async () => {
    await db.clearPageCache();
    status.textContent = 'Cache cleared. Offline downloads were kept.';
    refresh();
  });

  document.body.append(dialog);
  dialog.showModal();
  await refresh();
  (driveConfig.get().clientId ? syncBtn : clientInput).focus();

  return new Promise((resolve) => {
    const close = () => {
      if (busy) return;
      dialog.close();
      dialog.remove();
      returnFocus?.focus();
      resolve();
    };
    closeBtn.addEventListener('click', close);
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  });
}

// Sinkron otomatis diam-diam pas buka Library (kalau masih login & terakhir sinkron > 15 menit)
async function autoSyncDrive(onSynced) {
  const c = driveConfig.get();
  if (!c.clientId || !c.rootName || !driveConnected()) return;
  if (c.lastSync && Date.now() - c.lastSync < 15 * 60 * 1000) return;
  try {
    const stats = await syncDrive();
    onSynced(stats);
  } catch { /* diam aja, user bisa sinkron manual */ }
}
