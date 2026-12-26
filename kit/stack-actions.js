// Stack's public contract. Any Hideaway app can import this to update Stack; Stack's Tell Stack box uses it too.
// apply(store, { type, payload, said, source }) -> { say, ... }   (throws on unknown type or bad input)
// Collections: 'stack.accounts', 'stack.balances', 'stack.transactions', 'stack.holdings', 'stack.trades', 'stack.prices'.
// Tracking only: nothing here can move real money or place a trade.
//
// Verbs:
//   stack.add_cash    {amount, note}                    money in to cash on hand ("I just got $100 cash")
//   stack.add_money   {amount, account, note}           money in to any account ("got $45 on Venmo")
//   stack.spend       {amount, account, note}           money out ("spent 12 on lunch with Cash App")
//   stack.set_balance {account, amount}                 "Chase is at 842.10"
//   stack.move        {amount, from, to, note}          between his own accounts ("deposited 200 cash into Chase")
//   stack.log_trade   {symbol, side: buy|sell, quantity, price, date 'YYYY-MM-DD', bucket: swing|long, fees}
//   stack.summary     {}                                -> {net_worth, accounts:[{name, balance, counts}], say}
// account / from / to are loose names: "cash", "cash app", "venmo", "chase", "fidelity", "bell", or an account's own name.

const T = (x) => new Date(x).getTime();
const r2 = (n) => Math.round(n * 100) / 100;
const $ = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const STARTERS = [
  ['fidelity', 'Fidelity', 'brokerage', '#3fae6a', 10], ['chase', 'Chase', 'bank', '#4c7dff', 20], ['venmo', 'Venmo', 'wallet', '#63c6ff', 30],
  ['cashapp', 'Cash App', 'wallet', '#a6f25c', 40], ['cash', 'Cash on hand', 'cash', '#e9c77b', 50], ['bell', 'Bell', 'paper', '#b9a3ff', 60],
];

async function accounts(store) {
  let list = await store.all('stack.accounts');
  if (!list.length && !(await store.meta('stack.started'))) {
    list = await store.putMany('stack.accounts', STARTERS.map(([provider, name, kind, color, sort]) => ({ id: uid(), provider, name, kind, color, sort, counts: provider !== 'bell', archived: false, created_at: new Date().toISOString() })));
    await store.meta('stack.started', true);
  }
  return list.filter((a) => !a.archived);
}

function find(list, hint) {
  const h = String(hint ?? 'cash').toLowerCase().trim();
  const prov = /cash ?app|cashapp/.test(h) ? 'cashapp' : /venmo/.test(h) ? 'venmo' : /chase|bank|checking|savings/.test(h) ? 'chase'
    : /fidelity|brokerage|roth|ira/.test(h) ? 'fidelity' : /bell|alpaca|bot/.test(h) ? 'bell'
    : /^(cash|cash on hand|wallet|physical cash|bills|)$/.test(h) ? 'cash' : null;
  return (prov && list.find((a) => a.provider === prov)) || list.find((a) => a.name.toLowerCase() === h) || list.find((a) => h && a.name.toLowerCase().includes(h)) || null;
}

// balance now, by the same rule as the app: last checkpoint + money in/out after it (brokerage: holdings x price)
export async function balances(store) {
  const [list, bal, tx, hold, prices] = await Promise.all([accounts(store), store.all('stack.balances'), store.all('stack.transactions'), store.all('stack.holdings'), store.all('stack.prices')]);
  const px = Object.fromEntries(prices.map((p) => [p.id, +p.price]));
  const misc = await store.get('stack.misc', 'bell');
  return list.map((a) => {
    const cps = bal.filter((b) => b.account_id === a.id).sort((x, y) => T(y.at) - T(x.at));
    const cp = cps[0];
    let v;
    if (a.kind === 'brokerage') {
      const hs = hold.filter((h) => h.account_id === a.id && +h.quantity);
      v = hs.length ? hs.reduce((s, h) => s + +h.quantity * (h.asset_type === 'money_market' ? 1 : px[h.symbol] ?? +h.last_price ?? 0), 0) : cp ? +cp.balance : 0;
    } else if (a.kind === 'paper') v = misc?.value?.equity ?? (cp ? +cp.balance : 0);
    else { const from = cp ? T(cp.at) : -Infinity; v = (cp ? +cp.balance : 0) + tx.filter((x) => x.account_id === a.id && T(x.at) > from).reduce((s, x) => s + +x.amount, 0); }
    return { id: a.id, name: a.name, provider: a.provider, counts: !!a.counts, balance: r2(v) };
  });
}

export async function summary(store) {
  const b = await balances(store);
  const nw = r2(b.filter((x) => x.counts).reduce((s, x) => s + x.balance, 0));
  return { net_worth: nw, accounts: b, say: `Your net worth is ${$(nw)}. ` + b.filter((x) => x.counts).map((x) => `${x.name} ${$(x.balance)}`).join(', ') + '.' };
}

const amount = (v) => { const n = Math.abs(parseFloat(String(v ?? '').replace(/[$,\s]/g, ''))); if (!isFinite(n) || !n) throw new Error('Need an amount'); return r2(n); };
const when = (d) => (d ? new Date(String(d).length === 10 ? d + 'T12:00:00' : d).toISOString() : new Date().toISOString());

export async function apply(store, { type, payload = {}, said = null, source = 'app' } = {}) {
  const verb = String(type).replace(/^stack\./, '');
  const p = payload || {};
  if (verb === 'summary') return summary(store);
  const list = await accounts(store);
  const src = source === 'stack' ? 'manual' : 'app';
  const note = (p.note ?? '').toString().trim().slice(0, 80) || null;
  const after = async (a) => { const s = await summary(store); const me = s.accounts.find((x) => x.id === a.id); return { account: a.name, balance: me?.balance ?? null, net_worth: s.net_worth }; };
  let a = null;
  const need = async (hint, create = true) => {
    let x = find(list, hint);
    if (!x && create && find([{ provider: 'cash', name: 'cash' }], hint)) { x = await store.put('stack.accounts', { provider: 'cash', name: 'Cash on hand', kind: 'cash', color: '#e9c77b', sort: 50, counts: true, archived: false }); list.push(x); }
    if (!x) throw new Error(`Stack has no account called "${hint}"`);
    return x;
  };

  switch (verb) {
    case 'add_cash': case 'add_money': case 'spend': {
      a = await need(verb === 'add_cash' ? 'cash' : p.account ?? 'cash');
      const n = amount(p.amount);
      await store.put('stack.transactions', { account_id: a.id, at: when(p.date), amount: verb === 'spend' ? -n : n, kind: verb === 'spend' ? 'spend' : 'income', description: note || (verb === 'spend' ? 'Spent' : 'Added'), source: src, said });
      const r = await after(a);
      return { ...r, say: `${verb === 'spend' ? 'Took' : 'Added'} ${$(n)} ${verb === 'spend' ? 'out of' : 'to'} ${a.name}. ${a.name} is now ${$(r.balance)}.` };
    }
    case 'set_balance': {
      a = await need(p.account);
      const v = parseFloat(String(p.amount ?? '').replace(/[$,\s]/g, '')); if (!isFinite(v)) throw new Error('Need an amount');
      await store.put('stack.balances', { account_id: a.id, at: when(p.date), balance: r2(v), source: src, note });
      const r = await after(a);
      return { ...r, say: `${a.name} is set to ${$(v)}. Net worth is ${$(r.net_worth)}.` };
    }
    case 'move': {
      const f = await need(p.from ?? 'cash'), t = await need(p.to, false);
      if (f.id === t.id) throw new Error('Need two different accounts');
      const n = amount(p.amount); const at = when(p.date);
      await store.putMany('stack.transactions', [
        { account_id: f.id, at, amount: -n, kind: 'transfer', description: note || `To ${t.name}`, source: src, said },
        { account_id: t.id, at, amount: n, kind: 'transfer', description: note || `From ${f.name}`, source: src, said }]);
      return { from: f.name, to: t.name, say: `Moved ${$(n)} from ${f.name} to ${t.name}.` };
    }
    case 'log_trade': {
      a = await need(p.account ?? 'fidelity', false);
      const side = String(p.side || '').toLowerCase(); if (side !== 'buy' && side !== 'sell') throw new Error('Side is buy or sell');
      const q = Math.abs(+p.quantity), px = Math.abs(+p.price), sym = String(p.symbol || '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
      if (!sym || !q || !isFinite(px)) throw new Error('Need a symbol, shares and price');
      await store.put('stack.trades', { account_id: a.id, at: when(p.date), symbol: sym, side, quantity: q, price: px, fees: +p.fees || 0, bucket: p.bucket === 'long' ? 'long' : 'swing', note, source: src });
      return { say: `Logged in Stack: ${side === 'buy' ? 'bought' : 'sold'} ${q} ${sym} at ${$(px)}. That's a record only. Nothing was bought or sold.` };
    }
    default: throw new Error(`Stack doesn't know "${type}"`);
  }
}
