// Stack — the money math. Pure functions over plain data, no network.
// Ledger rule for cash-type accounts: balance = last checkpoint + every transaction after it.
// Brokerage: value of holdings at the latest price (falls back to the latest checkpoint).
// Live brokerage (real Alpaca): equity from the live link, history from its portfolio history.

export const DAY = 864e5;
const t = (x) => (x instanceof Date ? x.getTime() : new Date(x).getTime());

export function priceOf(sym, prices, holding) {
  const p = prices?.[sym];
  if (p && p.price != null) return +p.price;
  if (holding?.asset_type === 'money_market') return 1;
  return holding?.last_price != null ? +holding.last_price : null;
}

export function holdingValue(h, prices) {
  const p = priceOf(h.symbol, prices, h);
  return p == null ? 0 : +h.quantity * p;
}

export function lastCheckpoint(balances, accountId, at = Infinity) {
  let best = null;
  for (const b of balances) if (b.account_id === accountId && t(b.at) <= at && (!best || t(b.at) > t(best.at))) best = b;
  return best;
}

// value of one account at time `at` (ms). live = include live holdings/bell values for "now".
export function accountValue(acct, d, at = Date.now(), live = true) {
  const now = at >= Date.now() - 60e3;
  if (acct.kind === 'brokerage' && d.live?.[acct.provider]) {
    const lv = d.live[acct.provider];
    if (live && now && lv.equity != null) return +lv.equity;
    let v = null; for (const [ts, e] of lv.history || []) if (ts <= at) v = e;
    if (v != null) return +v;
    const cp = lastCheckpoint(d.balances, acct.id, at); return cp ? +cp.balance : 0;
  }
  if (acct.kind === 'brokerage') {
    const hs = d.holdings.filter((h) => h.account_id === acct.id && +h.quantity !== 0);
    const cp = lastCheckpoint(d.balances, acct.id, at);
    // a snap from the phone is the account's real total, so it wins over older imported holdings
    const held = hs.reduce((m, h) => Math.max(m, t(h.updated_at || h.created_at || 0) || 0), 0);
    if (live && now && hs.length && !(cp && cp.source === 'snap' && t(cp.at) > held)) return hs.reduce((s, h) => s + holdingValue(h, d.prices), 0);
    if (cp) return +cp.balance;
    return hs.length && now ? hs.reduce((s, h) => s + holdingValue(h, d.prices), 0) : 0;
  }
  if (acct.kind === 'paper') {
    if (live && now && d.bell?.equity != null) return +d.bell.equity;
    const hist = d.bell?.history;
    if (hist?.length) { let v = null; for (const [ts, e] of hist) if (ts <= at) v = e; if (v != null) return +v; }
    const cp = lastCheckpoint(d.balances, acct.id, at);
    return cp ? +cp.balance : 0;
  }
  const cp = lastCheckpoint(d.balances, acct.id, at);
  const from = cp ? t(cp.at) : -Infinity;
  let v = cp ? +cp.balance : 0;
  for (const x of d.transactions) if (x.account_id === acct.id && t(x.at) > from && t(x.at) <= at) v += +x.amount;
  return v;
}

export const counted = (d) => d.accounts.filter((a) => !a.archived && a.counts);

export function netWorth(d, at = Date.now()) {
  return counted(d).reduce((s, a) => s + accountValue(a, d, at), 0);
}

// first moment we know anything about
export function firstMoment(d, acct) {
  const xs = [];
  const id = acct?.id;
  for (const b of d.balances) if (!id || b.account_id === id) xs.push(t(b.at));
  for (const x of d.transactions) if (!id || x.account_id === id) xs.push(t(x.at));
  for (const [k, lv] of Object.entries(d.live || {})) if (lv?.history?.length && (!id || acct.provider === k)) xs.push(lv.history[0][0]);
  return xs.length ? Math.min(...xs) : Date.now();
}

export const RANGES = { '1W': 7, '1M': 30, '3M': 91, 'YTD': 'ytd', '1Y': 365, 'ALL': 'all' };

// When tracking really began: the first balance you entered (money before that point isn't known).
export const baselineAt = (d) => { const bs = d.settings?.baselines || []; return bs.length ? t(bs[bs.length - 1].at) : 0; };
export function trackStart(d, acct) { return Math.max(trackStart0(d, acct), baselineAt(d)); }
function trackStart0(d, acct) {
  if (!acct) {   // net worth: from when every counted account had a known value
    const opening = (a) => { let f = null; for (const b of d.balances) if (b.account_id === a.id && (!f || t(b.at) < t(f.at))) f = b; return f; };
    const xs = counted(d).filter((a) => d.balances.some((b) => b.account_id === a.id) || d.transactions.some((x) => x.account_id === a.id) || (a.kind === 'brokerage' && d.live?.[a.provider]))
      .filter((a) => !opening(a)?.correction).map((a) => trackStart0(d, a));
    if (!xs.length && d.balances.length) return Math.min(...d.balances.map((b) => t(b.at)));
    return xs.length ? Math.max(...xs) : Date.now();
  }
  const id = acct?.id;
  const cps = d.balances.filter((b) => (!id || b.account_id === id)).map((b) => t(b.at));
  const lvh = d.live?.[acct?.provider]?.history;
  if (cps.length) return Math.min(...cps, ...(lvh?.length ? [lvh[0][0]] : []));
  if (lvh?.length) return lvh[0][0];
  return firstMoment(d, acct);
}
export function rangeStart(key, d, acct) {
  const now = Date.now();
  const r = RANGES[key];
  let s = r === 'all' ? firstMoment(d, acct) : r === 'ytd' ? new Date(new Date().getFullYear(), 0, 1).getTime() : now - r * DAY;
  s = Math.max(s, trackStart(d, acct));
  return Math.min(s, now - 60e3);
}
export const isClipped = (key, d, acct) => {
  const r = RANGES[key]; const want = r === 'all' ? -Infinity : r === 'ytd' ? new Date(new Date().getFullYear(), 0, 1).getTime() : Date.now() - r * DAY;
  return trackStart(d, acct) > want + DAY / 2;
};

// daily points [ms, value] from start to now (last point = live now)
export function series(d, key = '1M', acct = null) {
  const start = rangeStart(key, d, acct);
  const now = Date.now();
  const span = now - start;
  const steps = Math.min(120, Math.max(8, Math.round(span / DAY)));
  const base = baselineAt(d);
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const at = i === steps ? now : start + (span * i) / steps;
    const ev = i === steps ? at : Math.max(at, Math.min(base, now));   // nothing before a gains reset counts
    const v = (acct ? accountValue(acct, d, ev) : netWorth(d, ev)) + corrAfter(d, ev, acct);
    out.push([at, v]);
  }
  return out;
}

// A balance marked as a correction (or a new account's opening) isn't growth: earlier points are shifted by it,
// so the chart has no jump and gains leave it out.
export function corrAfter(d, at, acct) {
  const ids = new Set(acct ? [acct.id] : counted(d).map((a) => a.id)); const now = Date.now(); let s = 0;
  for (const b of d.balances) if (b.correction && b.delta && ids.has(b.account_id) && t(b.at) > at && t(b.at) <= now) s += +b.delta;
  return s;
}
export function change(pts) {
  if (!pts.length) return { abs: 0, pct: 0 };
  const first = pts.find((p) => Math.abs(p[1]) > 0.004) || pts[0];   // skip the empty days before tracking began
  const a = first[1], b = pts[pts.length - 1][1];
  return { abs: b - a, pct: a ? (b - a) / Math.abs(a) : 0 };
}

// --- investing ---------------------------------------------------------------
export function holdingsFor(d, accountId) {
  return d.holdings
    .filter((h) => h.account_id === accountId && +h.quantity !== 0)
    .map((h) => {
      const price = priceOf(h.symbol, d.prices, h);
      const value = price == null ? null : price * +h.quantity;
      const cost = h.cost_basis != null ? +h.cost_basis : null;
      const prev = d.prices?.[h.symbol]?.prev_close;
      return {
        ...h, price, value, cost,
        gain: value != null && cost != null ? value - cost : null,
        gainPct: value != null && cost ? (value - cost) / cost : null,
        dayAbs: prev && price != null ? (price - prev) * +h.quantity : null,
        dayPct: prev && price != null ? (price - prev) / prev : null,
      };
    })
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
}

// FIFO match of trades into closed round trips + what's still open
export function swingBook(d, accountId) {
  const trades = d.trades.filter((x) => (!accountId || x.account_id === accountId) && (x.bucket || 'swing') === 'swing')
    .slice().sort((a, b) => t(a.at) - t(b.at));
  const lots = {}; const closed = [];
  for (const tr of trades) {
    const q = +tr.quantity, px = +tr.price, fee = +(tr.fees || 0);
    lots[tr.symbol] ||= [];
    if (tr.side === 'buy') { lots[tr.symbol].push({ q, px, at: t(tr.at), fee }); continue; }
    let left = q;
    while (left > 1e-9 && lots[tr.symbol].length) {
      const lot = lots[tr.symbol][0];
      const take = Math.min(left, lot.q);
      const feeShare = lot.fee * (take / lot.q) + fee * (take / q);
      closed.push({ symbol: tr.symbol, qty: take, buy: lot.px, sell: px, opened: lot.at, closed: t(tr.at),
        pl: (px - lot.px) * take - feeShare, plPct: lot.px ? (px - lot.px) / lot.px : 0, days: Math.max(0, Math.round((t(tr.at) - lot.at) / DAY)) });
      lot.fee -= lot.fee * (take / lot.q); lot.q -= take; left -= take;
      if (lot.q <= 1e-9) lots[tr.symbol].shift();
    }
  }
  const open = [];
  for (const [sym, ls] of Object.entries(lots)) for (const l of ls) {
    const price = priceOf(sym, d.prices, null);
    open.push({ symbol: sym, qty: l.q, buy: l.px, opened: l.at, price,
      pl: price == null ? null : (price - l.px) * l.q, plPct: price == null ? null : (price - l.px) / l.px,
      days: Math.round((Date.now() - l.at) / DAY) });
  }
  closed.sort((a, b) => b.closed - a.closed);
  const wins = closed.filter((c) => c.pl > 0);
  return {
    open, closed,
    realized: closed.reduce((s, c) => s + c.pl, 0),
    winRate: closed.length ? wins.length / closed.length : null,
    avgDays: closed.length ? closed.reduce((s, c) => s + c.days, 0) / closed.length : null,
    best: closed.slice().sort((a, b) => b.pl - a.pl)[0] || null,
  };
}

// --- allocation --------------------------------------------------------------
export function allocation(d) {
  const byAcct = counted(d).map((a) => ({ key: a.id, label: a.name, color: a.color, value: Math.max(0, accountValue(a, d)) }));
  const kinds = { cash: 0, etf: 0, stocks: 0 };
  for (const a of counted(d)) {
    if (a.kind === 'brokerage' && d.live?.[a.provider]) {
      const lv = d.live[a.provider]; const pv = (lv.positions || []).reduce((s, p) => s + Math.max(0, p.value), 0);
      kinds.stocks += pv; kinds.cash += Math.max(0, (lv.equity ?? 0) - pv); continue;
    }
    if (a.kind === 'brokerage') {
      const hs = holdingsFor(d, a.id);
      if (!hs.length) { kinds.etf += Math.max(0, accountValue(a, d)); continue; }
      for (const h of hs) {
        if (h.asset_type === 'money_market') kinds.cash += h.value || 0;
        else if (h.asset_type === 'etf' || h.asset_type === 'index_fund' || h.asset_type === 'mutual_fund') kinds.etf += h.value || 0;
        else kinds.stocks += h.value || 0;
      }
    } else kinds.cash += Math.max(0, accountValue(a, d));
  }
  const byType = [
    { key: 'cash', label: 'Cash', color: '#e9c77b', value: kinds.cash },
    { key: 'etf', label: 'ETFs and index funds', color: '#6ea8ff', value: kinds.etf },
    { key: 'stocks', label: 'Stocks and swing trades', color: '#b18cff', value: kinds.stocks },
  ];
  return { byAcct, byType };
}

// --- timeline ----------------------------------------------------------------
export function timeline(d, accountId = null, limit = 80) {
  const name = Object.fromEntries(d.accounts.map((a) => [a.id, a]));
  const ev = [];
  for (const x of d.transactions) if (!accountId || x.account_id === accountId)
    ev.push({ at: t(x.at), type: 'tx', amount: +x.amount, title: x.description || (x.amount >= 0 ? 'Money in' : 'Money out'), acct: name[x.account_id], source: x.source, id: x.id, table: 'stack_transactions' });
  for (const b of d.balances) if ((!accountId || b.account_id === accountId) && b.source !== 'prices' && b.source !== 'bell')
    ev.push({ at: t(b.at), type: 'checkpoint', amount: +b.balance, title: b.note || 'Balance updated', acct: name[b.account_id], source: b.source, id: b.id, table: 'stack_balances' });
  for (const tr of d.trades) if (!accountId || tr.account_id === accountId)
    ev.push({ at: t(tr.at), type: 'trade', amount: (tr.side === 'buy' ? -1 : 1) * tr.quantity * tr.price, title: `${tr.side === 'buy' ? 'Bought' : 'Sold'} ${+tr.quantity} ${tr.symbol} at ${fmt(+tr.price)}`, acct: name[tr.account_id], source: tr.source, id: tr.id, table: 'stack_trades' });
  return ev.sort((a, b) => b.at - a.at).slice(0, limit);
}

// --- formatting --------------------------------------------------------------
export function fmt(n, { cents = true, sign = false, compact = false } = {}) {
  if (n == null || !isFinite(n)) return '—';
  const abs = Math.abs(n);
  let s;
  if (compact && abs >= 1e4) s = '$' + (abs >= 1e6 ? (abs / 1e6).toFixed(2) + 'M' : (abs / 1e3).toFixed(1) + 'K');
  else s = '$' + abs.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  if (n < 0) return '−' + s;
  return sign ? '+' + s : s;
}
export const pct = (p, sign = true) => (p == null || !isFinite(p) ? '—' : (p >= 0 ? (sign ? '+' : '') : '−') + Math.abs(p * 100).toFixed(2) + '%');

// money in and out of everyday accounts this month (transfers between your own accounts left out)
export function monthFlow(d, ref = new Date()) {
  const start = new Date(ref.getFullYear(), ref.getMonth(), 1).getTime();
  const ok = new Set(d.accounts.filter((a) => a.counts && !a.archived && a.kind !== 'brokerage' && a.kind !== 'paper').map((a) => a.id));
  let inn = 0, out = 0;
  for (const x of d.transactions) {
    if (!ok.has(x.account_id) || x.kind === 'transfer' || t(x.at) < start) continue;
    if (+x.amount > 0) inn += +x.amount; else out -= +x.amount;
  }
  return { inn, out, net: inn - out, label: ref.toLocaleDateString('en-US', { month: 'long' }) };
}
