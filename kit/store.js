// The Hideaway store: local-first data on the device (IndexedDB), with optional backup and
// sync through Avy's own Google Drive (the hidden app-data folder, which only these apps can see).
//
// Records live in collections named '<app>.<thing>', e.g. 'docket.items', 'closet.pieces',
// 'stack.accounts', 'jarvis.memory', 'hideaway.actions'. Each record is a plain object with an
// `id`; the store adds `updated_at` (ms). Deleting leaves a tombstone so deletes sync too.
// Drive keeps one file per app: docket.json, closet.json, stack.json, jarvis.json, hideaway.json.
// Merge rule: newest `updated_at` wins, record by record.
import { google, NeedsGoogle } from './google.js';

let DBN = 'hideaway'; const VER = 1;
let dbp = null;
// Demo/preview pages use their own database so they never touch real data.
export const useDatabase = (name) => { if (!dbp) DBN = name; };
const open = () => dbp || (dbp = new Promise((res, rej) => {
  const r = indexedDB.open(DBN, VER);
  r.onupgradeneeded = () => {
    const d = r.result;
    if (!d.objectStoreNames.contains('rec')) d.createObjectStore('rec', { keyPath: ['col', 'id'] }).createIndex('col', 'col');
    if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
  };
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}));
const P = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
async function run(stores, mode, fn) {
  const d = await open();
  const t = d.transaction(stores, mode);
  const done = new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  const out = await fn(t);
  await done;
  return out;
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const fileOf = (col) => col.split('.')[0];

// ---- change events (this tab + other tabs of the same app container) ----
const subs = new Set();
const bc = 'BroadcastChannel' in self ? new BroadcastChannel('hideaway') : null;
function emit(cols, remote = false) {
  if (!cols.size) return;
  for (const f of subs) try { f(cols, remote); } catch (e) { console.error(e); }
  if (!remote && bc) bc.postMessage({ cols: [...cols] });
}
if (bc) bc.onmessage = (e) => emit(new Set(e.data.cols), true);

export const store = {
  on(fn) { subs.add(fn); return () => subs.delete(fn); },

  async all(col, { withDeleted = false } = {}) {
    const rows = await run(['rec'], 'readonly', (t) => P(t.objectStore('rec').index('col').getAll(col)));
    return rows.filter((r) => withDeleted || !r.d).map((r) => r.data);
  },
  async get(col, id) {
    const r = await run(['rec'], 'readonly', (t) => P(t.objectStore('rec').get([col, id])));
    return r && !r.d ? r.data : null;
  },
  async put(col, obj) { return (await this.putMany(col, [obj]))[0]; },
  async putMany(col, list) {
    const now = Date.now(); let i = 0;
    const out = list.map((o) => ({ ...o, id: o.id || uid(), updated_at: now + (i++ * 0.001) }));
    await run(['rec'], 'readwrite', (t) => { const s = t.objectStore('rec'); out.forEach((o) => s.put({ col, id: o.id, u: o.updated_at, d: false, data: o })); });
    emit(new Set([col])); sync.soon();
    return out;
  },
  async del(col, id) {
    const now = Date.now();
    await run(['rec'], 'readwrite', async (t) => {
      const s = t.objectStore('rec'); const r = await P(s.get([col, id]));
      s.put({ col, id, u: now, d: true, data: { ...(r?.data || { id }), updated_at: now, deleted: true } });
    });
    emit(new Set([col])); sync.soon();
  },
  async meta(k, v) {
    if (v === undefined) return run(['meta'], 'readonly', (t) => P(t.objectStore('meta').get(k)));
    return run(['meta'], 'readwrite', (t) => { t.objectStore('meta').put(v, k); });
  },
  // Wipe this device's copy (Drive is not touched).
  async wipe() { await run(['rec', 'meta'], 'readwrite', (t) => { t.objectStore('rec').clear(); t.objectStore('meta').clear(); }); },
  // Everything as one JSON object (for a manual export file).
  async exportAll() {
    const rows = await run(['rec'], 'readonly', (t) => P(t.objectStore('rec').getAll()));
    return { app: 'hideaway', v: 1, at: new Date().toISOString(), rows };
  },
  async importAll(dump) {
    const rows = (dump && dump.rows) || [];
    const cols = new Set();
    await run(['rec'], 'readwrite', async (t) => {
      const s = t.objectStore('rec');
      for (const r of rows) { const cur = await P(s.get([r.col, r.id])); if (!cur || r.u > cur.u) { s.put(r); cols.add(r.col); } }
    });
    emit(cols); sync.soon();
    return cols.size;
  },
};

// ---- Google Drive sync ----
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const UP = 'https://www.googleapis.com/upload/drive/v3/files';
const TOMB_DAYS = 60;
const listeners = new Set();
let state = { status: 'off', at: null, error: '' };
const setState = (s) => { state = { ...state, ...s }; listeners.forEach((f) => f(state)); };

async function findFile(name) {
  const q = encodeURIComponent(`name='${name}' and trashed=false`);
  const r = await google.fetch('drive', `${DRIVE}?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`);
  const j = await r.json();
  return j.files && j.files[0] ? j.files[0].id : null;
}
async function upload(fid, name, body) {
  const json = JSON.stringify(body);
  if (fid) {
    const r = await google.fetch('drive', `${UP}/${fid}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: json });
    if (r.status === 404) return upload(null, name, body);
    if (!r.ok) throw new Error('Drive save failed (' + r.status + ')');
    return fid;
  }
  const b = 'hw' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' });
  const r = await google.fetch('drive', `${UP}?uploadType=multipart&fields=id`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` },
    body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${b}--`,
  });
  if (!r.ok) throw new Error('Drive save failed (' + r.status + ')');
  return (await r.json()).id;
}

async function syncFile(prefix) {
  const name = `${prefix}.json`;
  let fid = await store.meta('drive:' + prefix);
  if (!fid) fid = await findFile(name);
  let remote = { app: 'hideaway', v: 1, cols: {} };
  if (fid) {
    const r = await google.fetch('drive', `${DRIVE}/${fid}?alt=media`);
    if (r.status === 404) { fid = await findFile(name); if (fid) remote = await (await google.fetch('drive', `${DRIVE}/${fid}?alt=media`)).json(); }
    else if (r.ok) remote = await r.json();
    else throw new Error('Drive read failed (' + r.status + ')');
  }
  remote.cols = remote.cols || {};
  const cutoff = Date.now() - TOMB_DAYS * 864e5;
  const changed = new Set();
  let push = !fid;
  const merged = await run(['rec'], 'readwrite', async (t) => {
    const s = t.objectStore('rec');
    const all = (await P(s.getAll())).filter((r) => fileOf(r.col) === prefix);
    const local = new Map(all.map((r) => [r.col + '\u0000' + r.id, r]));
    for (const [col, recs] of Object.entries(remote.cols)) {
      for (const [id, rr] of Object.entries(recs)) {
        const k = col + '\u0000' + id; const l = local.get(k);
        if (!l || rr.u > l.u) { const row = { col, id, u: rr.u, d: !!rr.d, data: rr.data }; s.put(row); local.set(k, row); changed.add(col); }
        else if (l.u > rr.u) push = true;
      }
    }
    for (const l of all) if (!remote.cols[l.col] || !remote.cols[l.col][l.id]) push = true;
    const out = {};
    for (const r of local.values()) {
      if (r.d && r.u < cutoff) continue;
      (out[r.col] = out[r.col] || {})[r.id] = { u: r.u, d: r.d || undefined, data: r.data };
    }
    return out;
  });
  if (push) fid = await upload(fid, name, { app: 'hideaway', v: 1, at: new Date().toISOString(), cols: merged });
  await store.meta('drive:' + prefix, fid);
  emit(changed, true);
  return changed;
}

let timer = null, running = null;
export const sync = {
  get state() { return state; },
  onState(fn) { listeners.add(fn); fn(state); return () => listeners.delete(fn); },
  // which app files to sync; each app sets its own + 'hideaway' (shared actions/settings)
  files: ['hideaway'],
  ready() { return !!google.token('drive'); },
  soon(ms = 2500) { clearTimeout(timer); timer = setTimeout(() => this.now().catch(() => {}), ms); },
  async now() {
    if (running) return running;
    if (!google.clientId() || !google.connected('drive')) { setState({ status: 'off' }); return; }
    if (!google.token('drive')) { setState({ status: 'needs-auth' }); return; }
    if (!navigator.onLine) { setState({ status: 'offline' }); return; }
    setState({ status: 'syncing', error: '' });
    running = (async () => {
      try {
        for (const f of this.files) await syncFile(f);
        setState({ status: 'idle', at: Date.now() });
      } catch (e) {
        setState(e instanceof NeedsGoogle ? { status: 'needs-auth' } : { status: 'error', error: e.message || String(e) });
      } finally { running = null; }
    })();
    return running;
  },
  // keep in step while the app is open
  auto(files) {
    if (files) this.files = [...new Set([...files, 'hideaway'])];
    this.now();
    setInterval(() => { if (document.visibilityState === 'visible') this.now(); }, 90e3);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.now(); });
    addEventListener('online', () => this.now());
  },
  // Files that are not records (e.g. closet photos): stored as their own Drive app-data files.
  async putBlob(name, blob, fid = null) {
    if (fid) {
      const r = await google.fetch('drive', `${UP}/${fid}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob });
      if (r.ok) return fid;
    }
    const b = 'hw' + Math.random().toString(36).slice(2);
    const meta = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: ${blob.type || 'application/octet-stream'}\r\n\r\n`]);
    const r = await google.fetch('drive', `${UP}?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body: new Blob([meta, blob, `\r\n--${b}--`]) });
    if (!r.ok) throw new Error('Drive upload failed (' + r.status + ')');
    return (await r.json()).id;
  },
  async getBlob(fid) {
    const r = await google.fetch('drive', `${DRIVE}/${fid}?alt=media`);
    if (!r.ok) throw new Error('Drive download failed (' + r.status + ')');
    return r.blob();
  },
};
