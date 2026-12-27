// Stack — in-memory copy of your data, written through to the Hideaway store on this device
// (IndexedDB 'hideaway', collections 'stack.*'), which can back up to your own Google Drive.
// Keys for Alpaca/Finnhub stay on this device only (store meta, never synced, never in a repo).
import { store } from '../kit/store.js';
import { accountValue, netWorth, fmt } from './model.js?v=14';

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const nowISO = () => new Date().toISOString();

export const PROVIDERS = {
  fidelity: { name: 'Fidelity', kind: 'brokerage', color: '#3fae6a', mark: 'F' },
  chase:    { name: 'Chase', kind: 'bank', color: '#4c7dff', mark: 'C' },
  venmo:    { name: 'Venmo', kind: 'wallet', color: '#63c6ff', mark: 'V' },
  cashapp:  { name: 'Cash App', kind: 'wallet', color: '#a6f25c', mark: '$' },
  cash:     { name: 'Cash on hand', kind: 'cash', color: '#e9c77b', mark: 'cash' },
  alpaca:   { name: 'Alpaca', kind: 'brokerage', color: '#f2c94c', mark: 'A' },
  bell:     { name: 'Bell', kind: 'paper', color: '#b9a3ff', mark: 'bell' },
  other:    { name: 'Account', kind: 'bank', color: '#9aa3ad', mark: '•' },
};

export const COLS = { accounts: 'stack.accounts', balances: 'stack.balances', transactions: 'stack.transactions', holdings: 'stack.holdings', trades: 'stack.trades', wishlist: 'stack.wishlist', sell: 'stack.sell', updates: 'stack.updates' };
const DEFAULT_SETTINGS = { range: '1M', hide: false };

export const S = { d: null, listeners: new Set(), dirty: new Map() };
export const on = (fn) => (S.listeners.add(fn), () => S.listeners.delete(fn));

function starterAccounts() {
  const mk = (provider, sort) => ({ id: uid(), provider, kind: PROVIDERS[provider].kind, name: PROVIDERS[provider].name, color: PROVIDERS[provider].color, counts: provider !== 'bell', sort, archived: false, created_at: nowISO() });
  return [mk('fidelity', 10), mk('alpaca', 15), mk('chase', 20), mk('venmo', 30), mk('cashapp', 40), mk('cash', 50)];
}

export async function load() {
  const d = { accounts: [], balances: [], transactions: [], holdings: [], trades: [], wishlist: [], sell: [], updates: [], prices: {}, bell: null, live: {}, settings: { ...DEFAULT_SETTINGS }, keys: {} };
  for (const [k, col] of Object.entries(COLS)) d[k] = await store.all(col);
  for (const p of await store.all('stack.prices')) d.prices[p.id] = p;
  const misc = Object.fromEntries((await store.all('stack.misc')).map((x) => [x.id, x]));
  d.bell = null;   // Bell (paper) is no longer shown in Stack
  d.live = { alpaca: misc.alpaca?.value || null };
  d.settings = { ...DEFAULT_SETTINGS, ...(misc.settings?.value || {}) };
  d.keys = (await store.meta('stack.keys')) || {};
  if (!d.accounts.length && !(await store.meta('stack.started'))) {
    d.accounts = starterAccounts();
    await store.putMany(COLS.accounts, d.accounts);
    await store.meta('stack.started', true);
  }
  // Dec 26: Stack shows Avy's real Alpaca account instead of Bell's paper one. Hide Bell (kept, not deleted) and add Alpaca once.
  if (!(await store.meta('stack.real_alpaca'))) {
    const bell = d.accounts.filter((a) => a.provider === 'bell' && !a.archived);
    for (const a of bell) { a.archived = true; a.counts = false; }
    if (bell.length) await store.putMany(COLS.accounts, bell);
    if (!d.accounts.some((a) => a.provider === 'alpaca')) { const a = { id: uid(), provider: 'alpaca', kind: 'brokerage', name: 'Alpaca', color: PROVIDERS.alpaca.color, counts: true, sort: 15, archived: false, created_at: nowISO() }; d.accounts.push(a); await store.put(COLS.accounts, a); }
    await store.meta('stack.real_alpaca', true);
  }
  S.d = d;
  return d;
}

// Mark records changed; they are written to the store right after this tick.
function touch(key, ...recs) { const m = S.dirty.get(key) || new Map(); for (const r of recs) m.set(r.id, r); S.dirty.set(key, m); }
let flushing = null;
async function flush() {
  S.flushing = true;
  try { await flushNow(); } finally { S.flushing = false; }
}
async function flushNow() {
  const jobs = [...S.dirty.entries()]; S.dirty.clear();
  for (const [key, m] of jobs) {
    const col = COLS[key] || key;
    const live = [...m.values()].filter((r) => !r.__gone); const gone = [...m.values()].filter((r) => r.__gone);
    if (live.length) await store.putMany(col, live);
    for (const g of gone) await store.del(col, g.id);
  }
}
export function commit(what) {
  if (S.demo) { S.dirty.clear(); for (const fn of S.listeners) fn(what); return Promise.resolve(); }
  for (const fn of S.listeners) fn(what);
  flushing = (flushing || Promise.resolve()).then(flush).catch((e) => console.error('save failed', e));
  return flushing;
}
export const saved = () => flushing || Promise.resolve();
export function saveSettings(patch) { Object.assign(S.d.settings, patch); touch('stack.misc', { id: 'settings', value: S.d.settings }); commit(); }
export async function saveKeys(patch) { Object.assign(S.d.keys, patch); if (S.demo) return; await store.meta('stack.keys', S.d.keys); commit(); }

export function startFromHere() { const bs = [...(S.d.settings.baselines || []), { at: nowISO(), nw: Math.round(netWorth(S.d) * 100) / 100 }].slice(-20); saveSettings({ baselines: bs }); }
export function undoBaseline() { const bs = (S.d.settings.baselines || []).slice(0, -1); saveSettings({ baselines: bs }); }
export const hasCheckpoint = (id) => S.d.balances.some((b) => b.account_id === id);
export const acct = (id) => S.d.accounts.find((a) => a.id === id);

// ---- edits ------------------------------------------------------------------
export function addAccount(a) { const p = PROVIDERS[a.provider] || PROVIDERS.other; const x = { id: uid(), kind: p.kind, color: p.color, counts: true, archived: false, sort: (Math.max(0, ...S.d.accounts.map((y) => y.sort)) + 10), created_at: nowISO(), ...a }; S.d.accounts.push(x); touch('accounts', x); commit(`Added ${x.name}`); return x; }
export function updateAccount(id, patch) { const a = acct(id); Object.assign(a, patch); touch('accounts', a); commit(); }
export function setBalance(accountId, balance, { at = nowISO(), source = 'manual', note = null, correction = false } = {}) {
  const a = acct(accountId); const before = a ? accountValue(a, S.d) : 0;
  const b = { id: uid(), account_id: accountId, at, balance: Math.round(+balance * 100) / 100, source, note, created_at: nowISO() };
  if (correction) { b.correction = true; b.delta = Math.round((b.balance - before) * 100) / 100; }
  S.d.balances.push(b); touch('balances', b);
  commit(source === 'prices' ? null : `${acct(accountId)?.name} set to ${fmt(+balance)}`);
}
export function addTx(accountId, amount, { at = nowISO(), kind, description, source = 'manual', category = null, external_id = null } = {}) {
  const x = { id: uid(), account_id: accountId, at, amount: Math.round(+amount * 100) / 100, kind: kind || (amount >= 0 ? 'income' : 'spend'), description, category, source, external_id, created_at: nowISO() };
  S.d.transactions.push(x); touch('transactions', x); commit(`${amount >= 0 ? '+' : ''}${fmt(+amount)} ${acct(accountId)?.name}`); return x;
}
export function remove(table, id) {
  const map = { stack_transactions: 'transactions', stack_balances: 'balances', stack_trades: 'trades', holdings: 'holdings' };
  const k = map[table] || table; S.d[k] = S.d[k].filter((x) => x.id !== id); touch(k, { id, __gone: true }); commit('Removed an entry');
}

// Import: returns counts. Skips rows already imported (same fingerprint).
export function importInto(accountId, res, { replaceHoldings = true } = {}) {
  let tx = 0, tr = 0, dup = 0;
  const seenTx = new Set(S.d.transactions.filter((x) => x.account_id === accountId && x.external_id).map((x) => x.external_id));
  for (const x of res.transactions || []) { if (x.external_id && seenTx.has(x.external_id)) { dup++; continue; } const r = { id: uid(), account_id: accountId, created_at: nowISO(), ...x }; S.d.transactions.push(r); touch('transactions', r); tx++; }
  const seenTr = new Set(S.d.trades.filter((x) => x.account_id === accountId && x.external_id).map((x) => x.external_id));
  for (const x of res.trades || []) { if (x.external_id && seenTr.has(x.external_id)) { dup++; continue; } const r = { id: uid(), account_id: accountId, created_at: nowISO(), ...x }; S.d.trades.push(r); touch('trades', r); tr++; }
  let hold = 0;
  if (res.holdings?.length) {
    if (replaceHoldings) { for (const h of S.d.holdings.filter((h) => h.account_id === accountId)) touch('holdings', { id: h.id, __gone: true }); S.d.holdings = S.d.holdings.filter((h) => h.account_id !== accountId); }
    for (const h of res.holdings) { const r = { id: uid(), account_id: accountId, ...h }; S.d.holdings.push(r); touch('holdings', r); hold++; if (h.last_price && h.asset_type !== 'money_market') setPrice(h.symbol, { price: h.last_price, source: 'import' }); }
  }
  if (res.checkpoint) { const b = { id: uid(), account_id: accountId, source: 'csv', created_at: nowISO(), ...res.checkpoint }; S.d.balances.push(b); touch('balances', b); }
  commit(`Imported into ${acct(accountId)?.name}`);
  return { tx, tr, hold, dup, checkpoint: !!res.checkpoint };
}
export function upsertHolding(accountId, h) {
  const ex = S.d.holdings.find((x) => x.account_id === accountId && x.symbol === h.symbol);
  let r = ex; if (ex) Object.assign(ex, h); else { r = { id: uid(), account_id: accountId, ...h }; S.d.holdings.push(r); }
  touch('holdings', r); if (h.last_price) setPrice(h.symbol, { price: h.last_price, source: 'manual' });
  commit(`${h.symbol} updated`);
}
export function setPrice(sym, { price, prev_close = null, source }) { const r = { id: sym, price: +price, prev_close: prev_close ?? S.d.prices[sym]?.prev_close ?? null, source, as_of: nowISO() }; S.d.prices[sym] = r; touch('stack.prices', r); }
export function addTrade(accountId, t) { const r = { id: uid(), account_id: accountId, source: 'manual', created_at: nowISO(), bucket: 'swing', fees: 0, ...t }; S.d.trades.push(r); touch('trades', r); commit(`Logged ${t.side} ${t.symbol}`); }

// ---- daily history points for brokerage accounts (so the chart has a past) -----
export function snapshotLive() {
  const today = new Date().toDateString();
  for (const a of S.d.accounts) {
    if (a.kind !== 'brokerage' && a.kind !== 'paper') continue;
    const v = accountValue(a, S.d);
    if (!v) continue;
    const last = S.d.balances.filter((b) => b.account_id === a.id && b.source === 'prices').sort((x, y) => new Date(y.at) - new Date(x.at))[0];
    if (last && new Date(last.at).toDateString() === today) { last.balance = Math.round(v * 100) / 100; last.at = nowISO(); touch('balances', last); }
    else { const b = { id: uid(), account_id: a.id, at: nowISO(), balance: Math.round(v * 100) / 100, source: 'prices', note: null, created_at: nowISO() }; S.d.balances.push(b); touch('balances', b); }
  }
  commit();
}

// ---- prices (browser only, free) ----------------------------------------------
// 1) Alpaca market data with your Alpaca key, if saved. 2) Finnhub free key, if saved.
// Otherwise prices stay at the last import or what you typed.
export async function refreshPrices() {
  const syms = [...new Set([...S.d.holdings.filter((h) => h.asset_type !== 'money_market' && +h.quantity).map((h) => h.symbol),
    ...openSwingSymbols()])];
  if (!syms.length) return { got: 0, of: 0 };
  const st = S.d.keys; let got = 0; const errs = [];
  const ak = st.liveKey || st.alpacaKey, as = st.liveSecret || st.alpacaSecret;
  if (ak && as) {
    try {
      const r = await fetch(`https://data.alpaca.markets/v2/stocks/snapshots?feed=iex&symbols=${syms.join(',')}`, { headers: { 'APCA-API-KEY-ID': ak, 'APCA-API-SECRET-KEY': as } });
      if (r.ok) { const d = await r.json(); for (const [s, v] of Object.entries(d || {})) { const p = v?.latestTrade?.p ?? v?.dailyBar?.c; if (p) { setPrice(s, { price: +p, prev_close: v?.prevDailyBar?.c ?? null, source: 'alpaca' }); got++; } } }
      else errs.push('Alpaca ' + r.status);
    } catch { errs.push('Alpaca blocked'); }
  }
  const left = syms.filter((s) => !(S.d.prices[s]?.source === 'alpaca' && Date.now() - new Date(S.d.prices[s].as_of) < 6e4));
  if (st.finnhubKey && left.length) {
    for (const s of left) {
      try { const r = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(s)}&token=${encodeURIComponent(st.finnhubKey)}`); const q = await r.json();
        if (q && q.c) { setPrice(s, { price: +q.c, prev_close: q.pc ? +q.pc : null, source: 'finnhub' }); got++; } } catch { errs.push('Finnhub'); }
    }
  }
  if (got) snapshotLive(); else commit();
  return { got, of: syms.length, errs };
}
function openSwingSymbols() {
  const n = {}; for (const t of S.d.trades) n[t.symbol] = (n[t.symbol] || 0) + (t.side === 'buy' ? 1 : -1) * t.quantity;
  return Object.keys(n).filter((s) => n[s] > 1e-9);
}

// ---- Live investing accounts ----------------------------------------------
// Each live source is read-only and keyed by provider. Invest shows it and refreshes every 30 seconds while open.
// Fidelity has a slot: when a live Fidelity link is set up, add it here (same shape: ready(), refresh() -> {connected, error});
// until then Fidelity stays current through imports.
export const LIVE = {
  alpaca: { name: 'Alpaca (real account)', ready: () => !!(S.d.keys.liveKey && S.d.keys.liveSecret), refresh: () => refreshAlpaca() },
  fidelity: null,
};
export const liveFor = (a) => (a && LIVE[a.provider]) || null;

// Avy's REAL Alpaca account. Only GET requests to read endpoints (account, positions, history, fills).
// Stack never places, changes or cancels orders. The key stays on this device (store meta), never synced.
export async function refreshAlpaca() {
  const st = S.d.keys;
  if (!st.liveKey || !st.liveSecret) return { connected: false };
  const h = { 'APCA-API-KEY-ID': st.liveKey, 'APCA-API-SECRET-KEY': st.liveSecret };
  const get = async (p) => { const r = await fetch('https://api.alpaca.markets' + p, { method: 'GET', headers: h }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
  try {
    const [a, pos, hist, fills] = await Promise.all([get('/v2/account'), get('/v2/positions'),
      get('/v2/account/portfolio/history?period=1A&timeframe=1D').catch(() => null),
      get('/v2/account/activities/FILL?direction=desc&page_size=30').catch(() => [])]);
    const history = hist ? hist.timestamp.map((t, i) => [t * 1000, hist.equity[i]]).filter((x) => x[1] != null && x[1] > 0) : [];
    S.d.live.alpaca = {
      at: nowISO(), equity: +a.equity, last_equity: +a.last_equity, cash: +a.cash,
      start: history.length ? { at: history[0][0], equity: history[0][1] } : null,
      positions: pos.map((p) => ({ symbol: p.symbol, qty: +p.qty, price: +p.current_price, avg: +p.avg_entry_price, value: +p.market_value, cost: +p.cost_basis, pl: +p.unrealized_pl, plpc: +p.unrealized_plpc, today: +p.change_today })),
      fills: (fills || []).map((f) => ({ id: f.id, symbol: f.symbol, side: f.side, qty: +f.qty, price: +f.price, at: f.transaction_time })),
      history,
    };
    touch('stack.misc', { id: 'alpaca', value: S.d.live.alpaca });
    snapshotLive();
    return { connected: true };
  } catch (e) {
    return { connected: true, error: /401|403/.test(e.message) ? 'Alpaca said the key is wrong. Use a live (not paper) key.' : 'Couldn\u2019t reach Alpaca from this browser. You can type the balance instead.' };
  }
}

export const total = () => netWorth(S.d);

// A store that works on the in-memory copy (sample mode): same calls as the kit store, nothing saved.
export function memStore() {
  const key = (col) => Object.entries(COLS).find(([, c]) => c === col)?.[0];
  const list = (col) => { const k = key(col); if (k) return S.d[k]; if (col === 'stack.prices') return Object.values(S.d.prices); if (col === 'stack.misc') return S.d.live?.alpaca ? [{ id: 'alpaca', value: S.d.live.alpaca }] : []; return (S.mem ||= {})[col] ||= []; };
  const put1 = (col, o) => { const r = { ...o, id: o.id || uid(), updated_at: Date.now() }; const k = key(col);
    if (col === 'stack.prices') { S.d.prices[r.id] = r; return r; }
    const arr = list(col); const i = arr.findIndex((x) => x.id === r.id); if (i >= 0) arr[i] = r; else arr.push(r); if (!k && col !== 'stack.misc') S.mem[col] = arr; return r; };
  return {
    async all(col) { return list(col).slice(); },
    async get(col, id) { return list(col).find((x) => x.id === id) || null; },
    async put(col, o) { const r = put1(col, o); return r; },
    async putMany(col, l) { return l.map((o) => put1(col, o)); },
    async del(col, id) { const k = key(col); if (k) S.d[k] = S.d[k].filter((x) => x.id !== id); },
    async meta(k, v) { S.meta ||= { 'stack.started': true }; if (v === undefined) return S.meta[k]; S.meta[k] = v; },
  };
}
