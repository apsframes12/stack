// Stack actions — the one way anything (the "Tell Stack" box, Jarvis, a link) changes money in Stack.
// Verbs (type is "stack.<verb>", payload is plain JSON):
//   stack.add_cash    {amount, note}                       money in to cash on hand
//   stack.add_money   {amount, account, note}              money in to any account ("venmo", "cash app"...)
//   stack.spend       {amount, account, note}              money out
//   stack.set_balance {account, amount}                    "Chase is at 842.10"
//   stack.move        {amount, from, to, note}             cash -> Chase deposit, Venmo -> Chase cash-out...
//   stack.log_trade   {symbol, side, quantity, price, date, bucket: swing|long, fees}   record only, never trades
//   stack.summary     {}                                   -> {net_worth, accounts:[...]}
// Every verb returns a short result Jarvis can read out loud.
import { S, addTx, setBalance, addTrade, addAccount, acct } from './store.js';
import { accountValue, netWorth, fmt } from './model.js';

export function findAccount(hint, { create = true } = {}) {
  const h = String(hint ?? 'cash').toLowerCase().trim();
  const prov = /cash ?app|cashapp/.test(h) ? 'cashapp' : /venmo/.test(h) ? 'venmo' : /chase|bank|checking|savings/.test(h) ? 'chase'
    : /fidelity|brokerage|roth|ira/.test(h) ? 'fidelity' : /bell|alpaca|bot/.test(h) ? 'bell'
    : /^(cash|cash on hand|wallet|physical cash|bills|)$/.test(h) ? 'cash' : null;
  const live = S.d.accounts.filter((a) => !a.archived);
  let a = (prov && live.find((x) => x.provider === prov)) || live.find((x) => x.name.toLowerCase() === h) || live.find((x) => h && x.name.toLowerCase().includes(h));
  if (!a && prov === 'cash' && create) a = addAccount({ provider: 'cash', name: 'Cash on hand' });
  return a || null;
}

const money = (v) => { const n = Math.abs(parseFloat(String(v ?? '').replace(/[$,\s]/g, ''))); if (!isFinite(n) || n === 0) throw new Error('Need an amount'); return Math.round(n * 100) / 100; };

export function summary() {
  return {
    net_worth: Math.round(netWorth(S.d) * 100) / 100,
    accounts: S.d.accounts.filter((a) => !a.archived).map((a) => ({ name: a.name, counts: a.counts, balance: Math.round(accountValue(a, S.d) * 100) / 100 })),
    say: `Your net worth is ${fmt(netWorth(S.d))}.`,
  };
}

export function apply(type, p = {}, said = null, source = 'app') {
  const verb = String(type).replace(/^stack\./, '');
  const at = p.date ? new Date(p.date + (String(p.date).length === 10 ? 'T12:00:00' : '')).toISOString() : new Date().toISOString();
  const note = (p.note || '').toString().trim().slice(0, 80) || null;
  const src = source === 'jarvis' ? 'jarvis' : 'manual';
  const after = (a) => ({ account: a.name, balance: Math.round(accountValue(a, S.d) * 100) / 100, net_worth: Math.round(netWorth(S.d) * 100) / 100 });

  switch (verb) {
    case 'summary': return summary();
    case 'add_cash': case 'add_money': case 'spend': {
      const a = findAccount(verb === 'add_cash' ? 'cash' : p.account ?? 'cash');
      if (!a) throw new Error(`No account called "${p.account}"`);
      const amt = money(p.amount);
      addTx(a.id, verb === 'spend' ? -amt : amt, { at, description: note || (verb === 'spend' ? 'Spent' : 'Added'), source: src });
      const r = after(a);
      return { ...r, say: `${verb === 'spend' ? 'Took' : 'Added'} ${fmt(amt)} ${verb === 'spend' ? 'out of' : 'to'} ${a.name}. ${a.name} is now ${fmt(r.balance)}.` };
    }
    case 'set_balance': {
      const a = findAccount(p.account); if (!a) throw new Error(`No account called "${p.account}"`);
      const v = parseFloat(String(p.amount).replace(/[$,\s]/g, '')); if (!isFinite(v)) throw new Error('Need an amount');
      setBalance(a.id, v, { at, source: src, note });
      const r = after(a);
      return { ...r, say: `${a.name} is set to ${fmt(v)}. Net worth ${fmt(r.net_worth)}.` };
    }
    case 'move': {
      const a = findAccount(p.from ?? 'cash'), b = findAccount(p.to, { create: false });
      if (!a || !b || a === b) throw new Error('Need two different accounts');
      const amt = money(p.amount);
      addTx(a.id, -amt, { at, kind: 'transfer', description: note || `To ${b.name}`, source: src });
      addTx(b.id, amt, { at, kind: 'transfer', description: note || `From ${a.name}`, source: src });
      return { from: a.name, to: b.name, say: `Moved ${fmt(amt)} from ${a.name} to ${b.name}.` };
    }
    case 'log_trade': {
      const a = findAccount(p.account ?? 'fidelity', { create: false }); if (!a) throw new Error('Add your Fidelity account first');
      const side = String(p.side).toLowerCase(); if (!/^(buy|sell)$/.test(side)) throw new Error('Side is buy or sell');
      const q = Math.abs(+p.quantity), px = Math.abs(+p.price); if (!q || !isFinite(px)) throw new Error('Need quantity and price');
      addTrade(a.id, { at, symbol: String(p.symbol).toUpperCase(), side, quantity: q, price: px, fees: +p.fees || 0, bucket: p.bucket === 'long' ? 'long' : 'swing', note, source: src });
      return { say: `Logged: ${side === 'buy' ? 'bought' : 'sold'} ${q} ${String(p.symbol).toUpperCase()} at ${fmt(px)}. That's a record only. Nothing was bought or sold.` };
    }
    default: throw new Error(`Stack doesn't know "${type}"`);
  }
}

// Map the "Tell Stack" sentence parser output to a verb.
export const fromSay = (a) => a && [a.action === 'add_money' && a.account === 'cash' ? 'stack.add_cash' : 'stack.' + a.action, a];
