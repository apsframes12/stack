// The Hideaway inbox: Claude (Avy's assistant in Claude Duet) adds things to Docket and Fit Check
// by appending events to one JSON file in Avy's own Google Drive. Each Hideaway app that runs
// inbox.auto() reads the file on open and every couple of minutes, applies each new event once,
// and remembers it (record 'hideaway.inbox' / <event id>, which also syncs, so other devices skip it).
//
// File:   hideaway-inbox.json   (Google Drive, folder "Hideaway"; the name is what matters)
// Shape:  { "v": 1, "events": [ { "id", "type" | "action", "date", "data" | "payload", "said", "created_at" } ] }
// See /mnt/project-files/hideaway/SHARED.md for the event types.
import { google } from './google.js';
import { store } from './store.js';
import { act } from './hideaway.js';

export const INBOX_NAME = 'hideaway-inbox.json';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const READ_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const listeners = new Set();
let state = { status: 'off', at: null, applied: 0, error: '', last: [] };
const set = (s) => { state = { ...state, ...s }; listeners.forEach((f) => f(state)); };

// Friendly event types -> Hideaway actions (any "<app>.<verb>" from SHARED.md also works as "action").
const TYPES = {
  laundry_done: (e) => ['closet.laundry_done', { date: e.date || e.data?.date, items: e.data?.items }],
  laundry_schedule: (e) => ['closet.laundry_schedule', { days: e.data?.days, time: e.data?.time }],
  wore: (e) => ['closet.wore', { items: e.data?.items, date: e.date }],
  closet_add: (e) => ['closet.add_item', e.data || {}],
  event_add: (e) => ['docket.add_item', { date: e.date, ...(e.data || {}) }],
  test_add: (e) => ['docket.add_test', { date: e.date, ...(e.data || {}) }],
  task_add: (e) => ['docket.add_task', { date: e.date, ...(e.data || {}) }],
  event_move: (e) => ['docket.move', { date: e.date, ...(e.data || {}) }],
  event_done: (e) => ['docket.complete', { date: e.date, ...(e.data || {}) }],
  event_delete: (e) => ['docket.delete', e.data || {}],
  note_add: (e) => ['docket.add_note', e.data || {}],
  money_in: (e) => ['stack.add_money', { account: 'cash', date: e.date, ...(e.data || {}) }],
  money_out: (e) => ['stack.spend', { account: 'cash', date: e.date, ...(e.data || {}) }],
  balance_set: (e) => ['stack.set_balance', { date: e.date, ...(e.data || {}) }],
  money_move: (e) => ['stack.move', { date: e.date, ...(e.data || {}) }],
  wishlist_add: (e) => ['stack.wish_add', e.data || {}],
  wishlist_bought: (e) => ['stack.wish_bought', { date: e.date, ...(e.data || {}) }],
  wishlist_remove: (e) => ['stack.wish_remove', e.data || {}],
  purge_add: (e) => ['stack.sell_add', e.data || {}],
  purge_sold: (e) => ['stack.sold', { date: e.date, ...(e.data || {}) }],
  purge_status: (e) => ['stack.sell_status', e.data || {}],
};
export function toAction(e) {
  if (e.action && /^[a-z]+\.[a-z_]+$/.test(e.action)) return [e.action, { ...(e.date && !(e.payload || e.data || {}).date ? { date: e.date } : {}), ...(e.payload || e.data || {}) }];
  const f = TYPES[e.type]; return f ? f(e) : null;
}

export const inbox = {
  get state() { return state; },
  onState(fn) { listeners.add(fn); fn(state); return () => listeners.delete(fn); },
  canRead() { const i = google.info('drive'); return !!(i && (i.scope || '').includes(READ_SCOPE)); },
  async pull() {
    if (!google.connected('drive')) return set({ status: 'off' });
    if (!this.canRead()) return set({ status: 'needs-scope' });
    if (!google.token('drive') || !navigator.onLine) return set({ status: 'waiting' });
    set({ status: 'checking', error: '' });
    try {
      const q = encodeURIComponent(`name='${INBOX_NAME}' and trashed=false`);
      const list = await (await google.fetch('drive', `${DRIVE}?q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc&pageSize=1`)).json();
      const f = list.files && list.files[0];
      if (!f) return set({ status: 'nofile', at: Date.now() });
      const lastMod = await store.meta('inbox.mod');
      if (lastMod === f.modifiedTime && state.status !== 'error') return set({ status: 'idle', at: Date.now() });
      const r = await google.fetch('drive', `${DRIVE}/${f.id}?alt=media`);
      if (!r.ok) throw new Error('Could not read the inbox (' + r.status + ')');
      let doc; try { doc = JSON.parse(await r.text()); } catch { throw new Error('The inbox file is not valid JSON'); }
      const events = (Array.isArray(doc) ? doc : doc.events || []).filter((e) => e && e.id);
      const seen = new Set((await store.all('hideaway.inbox')).map((x) => x.id));
      const done = [];
      for (const e of events.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')))) {
        const id = String(e.id).slice(0, 120);
        if (seen.has(id)) continue;
        const a = toAction(e);
        let rec;
        if (!a) rec = { id, status: 'skipped', error: 'unknown type ' + (e.type || e.action), at: Date.now() };
        else {
          const [type, payload] = a;
          if (type.startsWith('docket.add_') && !payload.id) payload.id = 'inbox-' + id.replace(/[^a-z0-9-]/gi, '-');
          const res = await act(type, payload, e.said || null, 'claude');
          rec = { id, status: res.status, type, result: res.result || null, error: res.error || null, at: Date.now() };
          if (res.status !== 'failed') done.push(e.said || res.result?.title || type);
        }
        await store.put('hideaway.inbox', rec);
      }
      await store.meta('inbox.mod', f.modifiedTime);
      set({ status: 'idle', at: Date.now(), applied: state.applied + done.length, last: done });
      return done;
    } catch (e) {
      set({ status: e.purpose ? 'waiting' : 'error', error: e.message || String(e) });
    }
  },
  auto() {
    const go = () => { if (document.visibilityState === 'visible') this.pull(); };
    go(); setInterval(go, 120e3);
    document.addEventListener('visibilitychange', go);
  },
};
