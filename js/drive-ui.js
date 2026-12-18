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

function randomKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_');
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

// Isi file script jembatan (dari folder apps-script/), KEY-nya langsung diisi kunci lo
async function bridgeFile(name, key) {
  const res = await fetch(`apps-script/${name}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not load the script. Check your connection.');
  const text = await res.text();
  return key ? text.replace(/^const KEY = '.*';$/m, `const KEY = '${key}';`) : text;
}

async function openDriveSheet({ returnFocus = null, onSynced = () => {} } = {}) {
  let busy = false;
  const cfg = driveConfig.get();
  if (cfg.clientId && !cfg.bridgeUrl) loadGoogleSignIn().catch(() => {});

  const status = el('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const closeBtn = el('button', { type: 'button', class: 'icon-btn sheet-close', 'aria-label': 'Close' });
  closeBtn.innerHTML = icon('close');

  // --- Bagian 1a: Jembatan Apps Script (disarankan, nggak perlu login tiap jam) ---
  const keyInput = el('input', { id: 'bridge-key', class: 'input', value: cfg.bridgeKeyDraft || randomKey(),
    autocomplete: 'off', spellcheck: 'false' });
  driveConfig.set({ bridgeKeyDraft: keyInput.value });
  const urlInput = el('input', { id: 'bridge-url', class: 'input', type: 'url', placeholder: 'https://script.google.com/macros/s/…/exec',
    autocomplete: 'off', spellcheck: 'false' });
  const copyScriptBtn = el('button', { type: 'button', class: 'text-btn' }, 'Copy Code.gs');
  const copyManifestBtn = el('button', { type: 'button', class: 'text-btn' }, 'Copy appsscript.json');
  const saveBridgeBtn = el('button', { type: 'button', class: 'frame-btn small', 'data-fill': 'var(--surface)' }, 'Save bridge');
  const useClientBtn = el('button', { type: 'button', class: 'text-btn' }, 'Use a Client ID instead');
  const bridgeSetup = el('div', { class: 'drive-setup' },
    el('p', { class: 'hint' }, 'Stay signed in: a tiny Apps Script in your Google account hands INDEX a read-only Drive key, so you never sign in every hour. Steps are in the README on GitHub.'),
    el('label', { class: 'field', for: 'bridge-key' }, 'Secret key (put the same in the script)', keyInput),
    el('div', { class: 'row-center' }, copyScriptBtn, copyManifestBtn),
    el('label', { class: 'field', for: 'bridge-url' }, 'Web app URL', urlInput),
    saveBridgeBtn,
    el('div', { class: 'row-center' }, useClientBtn));
  const setupBridgeBtn = el('button', { type: 'button', class: 'text-btn' }, 'Stay signed in (Apps Script)');
  const removeBridgeBtn = el('button', { type: 'button', class: 'text-btn' }, 'Remove bridge');

  // --- Bagian 1b: Client ID (cara lama, login tiap ±1 jam) ---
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
    el('div', { class: 'row-center' }, clearCacheBtn, signOutBtn, editClientBtn, setupBridgeBtn, removeBridgeBtn));

  const body = el('div', { class: 'sheet-body' },
    closeBtn,
    el('h2', { id: 'drive-heading' }, 'Google Drive'),
    bridgeSetup, setup, main, status, cacheBox);
  for (const pos of ['tl', 'tr', 'bl', 'br']) body.insertAdjacentHTML('afterbegin', VINE.replace('class="orn vine"', `class="orn vine ${pos}"`));
  const dialog = el('dialog', { class: 'sheet', 'aria-labelledby': 'drive-heading' });
  dialog.innerHTML = SEAL;
  dialog.append(body);

  async function refresh() {
    const c = driveConfig.get();
    const bridge = !!c.bridgeUrl;
    const ready = bridge || !!c.clientId;
    // Belum ada apa-apa: tampilkan jembatan duluan (disarankan), Client ID kalau dipilih
    const showBridge = !bridge && (bridgeSetup.dataset.editing === '1' || (!c.clientId && setup.dataset.editing !== '1'));
    bridgeSetup.classList.toggle('hidden', !showBridge);
    setup.classList.toggle('hidden', bridge || showBridge || (!!c.clientId && setup.dataset.editing !== '1'));
    useClientBtn.classList.toggle('hidden', !!c.clientId);
    main.classList.toggle('hidden', !ready);
    cacheBox.classList.toggle('hidden', !ready);
    const connected = driveConnected();
    stateLine.replaceChildren(
      el('span', { class: `dot ${connected ? 'on' : ''}`, 'aria-hidden': 'true' }),
      bridge ? `Connected via Apps Script · last sync ${timeAgo(c.lastSync)}`
        : connected ? `Connected · last sync ${timeAgo(c.lastSync)}` : (c.lastSync ? `Signed out · last sync ${timeAgo(c.lastSync)}` : 'Not connected yet'));
    syncBtn.innerHTML = `${icon(connected ? 'sync' : 'cloud')}<span>${connected ? 'Sync now' : 'Connect & sync'}</span>`;
    signOutBtn.classList.toggle('hidden', bridge || !connected);
    editClientBtn.classList.toggle('hidden', bridge || !c.clientId);
    setupBridgeBtn.classList.toggle('hidden', bridge || showBridge);
    removeBridgeBtn.classList.toggle('hidden', !bridge);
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

  keyInput.addEventListener('input', () => driveConfig.set({ bridgeKeyDraft: keyInput.value.trim() }));

  async function copyBridgeFile(name, key) {
    try {
      const ok = await copyText(await bridgeFile(name, key));
      status.textContent = ok ? `${name} copied. Paste it into your Apps Script project.` : 'Copy was blocked. Take the file from the apps-script folder on GitHub.';
    } catch (err) {
      status.replaceChildren(el('div', { class: 'error' }, err.message));
    }
  }
  copyScriptBtn.addEventListener('click', () => {
    const key = keyInput.value.trim();
    if (key.length < 12 || /['\\\n]/.test(key)) {
      status.replaceChildren(el('div', { class: 'error' }, 'Use a secret key of at least 12 characters, without quotes or backslashes.'));
      return;
    }
    copyBridgeFile('Code.gs', key);
  });
  copyManifestBtn.addEventListener('click', () => copyBridgeFile('appsscript.json'));

  saveBridgeBtn.addEventListener('click', async () => {
    if (busy) return;
    const url = urlInput.value.trim().replace(/[?#].*$/, '');
    const key = keyInput.value.trim();
    if (!BRIDGE_URL_RE.test(url)) {
      status.replaceChildren(el('div', { class: 'error' }, 'That does not look like a Web app URL. It starts with https://script.google.com/macros/s/ and ends with /exec.'));
      return;
    }
    if (key.length < 12) {
      status.replaceChildren(el('div', { class: 'error' }, 'Use a secret key of at least 12 characters.'));
      return;
    }
    busy = true;
    status.textContent = 'Testing the bridge…';
    const before = driveConfig.get();
    localStorage.removeItem('driveToken');
    driveConfig.set({ bridgeUrl: url, bridgeKey: key });
    try {
      await bridgeToken();
      delete bridgeSetup.dataset.editing;
      driveConfig.set({ bridgeKeyDraft: null });
      status.replaceChildren(el('div', { class: 'ok' }, 'Bridge works. No more signing in every hour. Tap Sync now.'));
    } catch (err) {
      localStorage.removeItem('driveToken');
      driveConfig.set({ bridgeUrl: before.bridgeUrl || null, bridgeKey: before.bridgeKey || null });
      status.replaceChildren(el('div', { class: 'error' }, err.message));
    } finally {
      busy = false;
      refresh();
    }
  });

  setupBridgeBtn.addEventListener('click', () => {
    bridgeSetup.dataset.editing = '1';
    delete setup.dataset.editing;
    refresh();
    keyInput.focus();
  });

  useClientBtn.addEventListener('click', () => {
    setup.dataset.editing = '1';
    delete bridgeSetup.dataset.editing;
    refresh();
    clientInput.focus();
  });

  removeBridgeBtn.addEventListener('click', () => {
    localStorage.removeItem('driveToken');
    driveConfig.set({ bridgeUrl: null, bridgeKey: null });
    status.textContent = driveConfig.get().clientId
      ? 'Bridge removed. INDEX will use your Client ID (sign in every hour) again.'
      : 'Bridge removed. Downloaded chapters stay on this phone.';
    refresh();
  });

  editClientBtn.addEventListener('click', () => {
    setup.dataset.editing = '1';
    delete bridgeSetup.dataset.editing;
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
  { const c = driveConfig.get(); (c.bridgeUrl || c.clientId ? syncBtn : keyInput).focus(); }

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
  if (!(c.clientId || c.bridgeUrl) || !c.rootName || !driveConnected()) return;
  if (c.lastSync && Date.now() - c.lastSync < 15 * 60 * 1000) return;
  try {
    const stats = await syncDrive();
    onSynced(stats);
  } catch { /* diam aja, user bisa sinkron manual */ }
}
