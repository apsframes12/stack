// Stack — statement and export readers. Everything is read in the browser; the file never leaves your device
// except as the rows you choose to save to your own Stack database.
// Knows: Fidelity positions, Fidelity activity/history, Chase checking/savings, Chase card,
// Venmo statement, Cash App activity. Anything else: pick the columns yourself.

export function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim()));
}

export const num = (s) => {
  if (s == null) return null;
  let x = String(s).trim();
  if (!x || x === '--' || x === 'n/a') return null;
  const neg = /^\(.*\)$/.test(x) || /^-|^−|^- /.test(x) || /^-\s?\$/.test(x);
  x = x.replace(/[()$,+\s−-]/g, '');
  const v = parseFloat(x);
  return isFinite(v) ? (neg ? -v : v) : null;
};

export function parseDate(s) {
  if (!s) return null;
  s = String(s).trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; return new Date(y, +m[1] - 1, +m[2], 12).toISOString(); }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0, m[6] ? +m[6] : 0).toISOString();
  const d = new Date(s.replace(/ [A-Z]{2,4}$/, ''));
  return isNaN(d) ? null : d.toISOString();
}

// stable fingerprint so importing the same file twice doesn't double count
export function fingerprint(parts) {
  let h1 = 0x811c9dc5, h2 = 0x1000193;
  const s = parts.join('|');
  for (let i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619); h2 = Math.imul(h2 + s.charCodeAt(i), 2654435761); }
  return 'i' + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

const findHeader = (rows, must) => rows.findIndex((r) => must.every((m) => r.some((c) => c.toLowerCase() === m.toLowerCase())));
const col = (hdr, ...names) => { for (const n of names) { const i = hdr.findIndex((h) => h.toLowerCase() === n.toLowerCase()); if (i >= 0) return i; } for (const n of names) { const i = hdr.findIndex((h) => h.toLowerCase().includes(n.toLowerCase())); if (i >= 0) return i; } return -1; };

const ETF_HINT = /\b(etf|ishares|vanguard|spdr|invesco qqq|index|s&p 500|total market|total stock|select sector|trust)\b/i;
function assetType(sym, desc, type) {
  if (/\*\*$/.test(sym) || /money market|spaxx|fdrxx|fzfxx|core position|cash reserves/i.test(desc + ' ' + sym)) return 'money_market';
  if (/index/i.test(desc) && /fund|fd|fid/i.test(desc) && !/etf/i.test(desc)) return 'index_fund';
  if (ETF_HINT.test(desc) || /etf/i.test(type || '')) return 'etf';
  if (/fund|fd\b/i.test(desc)) return 'mutual_fund';
  return 'stock';
}

// ---- detectors -------------------------------------------------------------
export function detect(rows) {
  const flat = rows.slice(0, 15).map((r) => r.join(',').toLowerCase()).join('\n');
  if (/symbol/.test(flat) && /quantity/.test(flat) && /(current value|last price)/.test(flat)) return 'fidelity_positions';
  if (/run date/.test(flat) && /action/.test(flat) && /amount/.test(flat)) return 'fidelity_activity';
  if (/posting date/.test(flat) && /balance/.test(flat) && /description/.test(flat)) return 'chase_bank';
  if (/transaction date/.test(flat) && /post date/.test(flat) && /amount/.test(flat)) return 'chase_card';
  if (/datetime/.test(flat) && /amount \(total\)/.test(flat)) return 'venmo';
  if (/transaction id/.test(flat) && /transaction type/.test(flat) && /net amount/.test(flat)) return 'cashapp';
  return 'generic';
}

export const LABEL = {
  fidelity_positions: 'Fidelity positions', fidelity_activity: 'Fidelity activity', chase_bank: 'Chase checking or savings',
  chase_card: 'Chase credit card', venmo: 'Venmo statement', cashapp: 'Cash App activity', generic: 'Spreadsheet',
};
export const PROVIDER = { fidelity_positions: 'fidelity', fidelity_activity: 'fidelity', chase_bank: 'chase', chase_card: 'chase', venmo: 'venmo', cashapp: 'cashapp' };

// Each reader returns { kind, holdings?, trades?, transactions?, checkpoint?, notes[] }
export function read(rows, kind = detect(rows), mapping = null) {
  const R = READERS[kind] || READERS.generic;
  const out = R(rows, mapping);
  out.kind = kind;
  return out;
}

const READERS = {
  fidelity_positions(rows) {
    const hi = findHeader(rows, ['Symbol', 'Quantity']);
    const hdr = rows[hi];
    const c = { acct: col(hdr, 'Account Name', 'Account'), sym: col(hdr, 'Symbol'), desc: col(hdr, 'Description'), qty: col(hdr, 'Quantity'),
      last: col(hdr, 'Last Price'), val: col(hdr, 'Current Value'), cost: col(hdr, 'Cost Basis Total'), type: col(hdr, 'Type') };
    const holdings = []; const accts = new Set(); let total = 0;
    for (const r of rows.slice(hi + 1)) {
      const sym = (r[c.sym] || '').trim();
      if (!sym || r.length < 4 || /pending activity/i.test(sym) || /^the data and information/i.test(r[0])) continue;
      const desc = r[c.desc] || '';
      const at = assetType(sym, desc, r[c.type]);
      const val = num(r[c.val]);
      let qty = num(r[c.qty]); const last = num(r[c.last]);
      if (at === 'money_market' && qty == null) qty = val;
      if (qty == null && val == null) continue;
      if (c.acct >= 0 && r[c.acct]) accts.add(r[c.acct]);
      total += val || 0;
      holdings.push({ symbol: sym.replace(/\*+$/, ''), name: desc, asset_type: at, bucket: at === 'stock' ? 'swing' : 'long',
        quantity: qty ?? (val && last ? val / last : 0), cost_basis: num(r[c.cost]), last_price: at === 'money_market' ? 1 : last });
    }
    // merge duplicates across Fidelity sub-accounts
    const m = new Map();
    for (const h of holdings) { const k = h.symbol; if (!m.has(k)) m.set(k, { ...h }); else { const x = m.get(k); x.quantity += h.quantity; x.cost_basis = (x.cost_basis || 0) + (h.cost_basis || 0) || null; } }
    return { holdings: [...m.values()], checkpoint: total ? { balance: Math.round(total * 100) / 100, at: new Date().toISOString(), note: 'Fidelity positions import' } : null,
      notes: accts.size > 1 ? [`Found ${accts.size} Fidelity accounts in this file. They're added together.`] : [] };
  },

  fidelity_activity(rows) {
    const hi = findHeader(rows, ['Run Date', 'Action']);
    const hdr = rows[hi];
    const c = { date: col(hdr, 'Run Date'), action: col(hdr, 'Action'), sym: col(hdr, 'Symbol'), desc: col(hdr, 'Description'),
      qty: col(hdr, 'Quantity'), price: col(hdr, 'Price'), comm: col(hdr, 'Commission'), fees: col(hdr, 'Fees'), amt: col(hdr, 'Amount') };
    const trades = [], transactions = [];
    for (const r of rows.slice(hi + 1)) {
      const at = parseDate(r[c.date]); if (!at) continue;
      const action = r[c.action] || ''; const sym = (r[c.sym] || '').trim().replace(/\*+$/, '');
      const qty = Math.abs(num(r[c.qty]) || 0), price = num(r[c.price]) || 0, fees = (num(r[c.comm]) || 0) + (num(r[c.fees]) || 0);
      const fp = fingerprint(['fa', r.join('|')]);
      if (/YOU BOUGHT|YOU SOLD|BOUGHT|SOLD/i.test(action) && sym && qty && !/REINVEST/i.test(action)) {
        trades.push({ at, symbol: sym, side: /SOLD/i.test(action) ? 'sell' : 'buy', quantity: qty, price, fees: Math.abs(fees),
          bucket: ETF_HINT.test(r[c.desc] || action) ? 'long' : 'swing', external_id: fp, source: 'csv' });
      } else if (/DIVIDEND|INTEREST|EFT|TRANSFER|DEPOSIT|WITHDRAW|CONTRIBUTION|Electronic Funds/i.test(action)) {
        const amt = num(r[c.amt]); if (!amt) continue;
        transactions.push({ at, amount: amt, kind: /DIVIDEND/i.test(action) ? 'dividend' : /INTEREST/i.test(action) ? 'income' : amt > 0 ? 'deposit' : 'withdrawal',
          description: action.replace(/\s+/g, ' ').slice(0, 80), external_id: fp, source: 'csv' });
      }
    }
    return { trades, transactions, notes: ['Trades go into your swing and long-term history. Your Fidelity value comes from a positions file or a balance update.'] };
  },

  chase_bank(rows) {
    const hi = findHeader(rows, ['Posting Date', 'Description']);
    const hdr = rows[hi];
    const c = { date: col(hdr, 'Posting Date'), desc: col(hdr, 'Description'), amt: col(hdr, 'Amount'), type: col(hdr, 'Type'), bal: col(hdr, 'Balance') };
    const transactions = []; let checkpoint = null;
    for (const r of rows.slice(hi + 1)) {
      const at = parseDate(r[c.date]); const amt = num(r[c.amt]); if (!at || amt == null) continue;
      transactions.push({ at, amount: amt, kind: amt >= 0 ? 'income' : 'spend', description: tidy(r[c.desc]), category: r[c.type] || null, external_id: fingerprint(['cb', r.join('|')]), source: 'csv' });
      const bal = num(r[c.bal]);
      if (bal != null && (!checkpoint || at > checkpoint.at)) checkpoint = { balance: bal, at, note: 'From Chase statement' };
    }
    return { transactions, checkpoint, notes: checkpoint ? [] : ['No balance column found. Set the balance yourself after importing.'] };
  },

  chase_card(rows) {
    const hi = findHeader(rows, ['Transaction Date', 'Amount']);
    const hdr = rows[hi];
    const c = { date: col(hdr, 'Transaction Date'), desc: col(hdr, 'Description'), cat: col(hdr, 'Category'), amt: col(hdr, 'Amount') };
    const transactions = [];
    for (const r of rows.slice(hi + 1)) {
      const at = parseDate(r[c.date]); const amt = num(r[c.amt]); if (!at || amt == null) continue;
      transactions.push({ at, amount: amt, kind: amt >= 0 ? 'other' : 'spend', description: tidy(r[c.desc]), category: r[c.cat] || null, external_id: fingerprint(['cc', r.join('|')]), source: 'csv' });
    }
    return { transactions, notes: ['Card spending counts against your net worth. Set the card balance as a negative number, like -120.'] };
  },

  venmo(rows) {
    const hi = rows.findIndex((r) => r.some((x) => /^datetime$/i.test(x)));
    const hdr = rows[hi];
    const c = { id: col(hdr, 'ID'), date: col(hdr, 'Datetime'), type: col(hdr, 'Type'), status: col(hdr, 'Status'), note: col(hdr, 'Note'),
      from: col(hdr, 'From'), to: col(hdr, 'To'), amt: col(hdr, 'Amount (total)'), fee: col(hdr, 'Amount (fee)'), fund: col(hdr, 'Funding Source'), dest: col(hdr, 'Destination'),
      end: col(hdr, 'Ending Balance') };
    const transactions = []; let checkpoint = null; let lastAt = null;
    for (const r of rows.slice(hi + 1)) {
      const endBal = c.end >= 0 ? num(r[c.end]) : null;
      if (endBal != null && !r[c.date]) { checkpoint = { balance: endBal, at: lastAt || new Date().toISOString(), note: 'Venmo statement ending balance' }; continue; }
      const at = parseDate(r[c.date]); const amt = num(r[c.amt]); if (!at || amt == null) continue;
      if (c.status >= 0 && r[c.status] && !/complete|issued/i.test(r[c.status])) continue;
      // money paid straight from a bank or card never touched the Venmo balance
      const fund = (r[c.fund] || '').toLowerCase(), dest = (r[c.dest] || '').toLowerCase();
      if (amt < 0 && fund && !/venmo balance/.test(fund)) continue;
      if (amt > 0 && dest && !/venmo balance/.test(dest) && !/^$/.test(dest)) continue;
      lastAt = at;
      const who = amt >= 0 ? r[c.from] : r[c.to];
      transactions.push({ at, amount: amt, kind: /transfer/i.test(r[c.type]) ? 'transfer' : amt >= 0 ? 'income' : 'spend',
        description: [r[c.note], who].filter(Boolean).join(' · ').slice(0, 80) || r[c.type], external_id: r[c.id] ? 'venmo-' + r[c.id] : fingerprint(['v', r.join('|')]), source: 'csv' });
    }
    return { transactions, checkpoint, notes: [] };
  },

  cashapp(rows) {
    const hi = findHeader(rows, ['Transaction ID', 'Date']);
    const hdr = rows[hi];
    const c = { id: col(hdr, 'Transaction ID'), date: col(hdr, 'Date'), type: col(hdr, 'Transaction Type'), net: col(hdr, 'Net Amount'), amt: col(hdr, 'Amount'),
      asset: col(hdr, 'Asset Type'), status: col(hdr, 'Status'), notes: col(hdr, 'Notes'), who: col(hdr, 'Name of sender/receiver'), acct: col(hdr, 'Account') };
    const transactions = [];
    for (const r of rows.slice(hi + 1)) {
      const at = parseDate(r[c.date]); const amt = (c.net >= 0 ? num(r[c.net]) : null) ?? num(r[c.amt]); if (!at || amt == null) continue;
      if (c.status >= 0 && /fail|cancel|declin|refunded/i.test(r[c.status] || '')) continue;
      if (c.asset >= 0 && r[c.asset] && !/^(usd|)$/i.test(r[c.asset])) continue; // stock/bitcoin buys inside Cash App are separate assets
      transactions.push({ at, amount: amt, kind: /transfer|cash out|deposit/i.test(r[c.type]) ? 'transfer' : amt >= 0 ? 'income' : 'spend',
        description: [r[c.notes], r[c.who]].filter(Boolean).join(' · ').slice(0, 80) || r[c.type], external_id: r[c.id] ? 'ca-' + r[c.id] : fingerprint(['ca', r.join('|')]), source: 'csv' });
    }
    return { transactions, notes: ['Cash App exports have no balance column. Set your Cash App balance once and Stack keeps it current from there.'] };
  },

  generic(rows, map) {
    const hi = map?.header ?? Math.max(0, rows.findIndex((r) => r.filter(Boolean).length >= 3));
    const hdr = rows[hi] || [];
    const m = map || {
      date: col(hdr, 'date', 'posted', 'time'), desc: col(hdr, 'description', 'memo', 'payee', 'name', 'note'),
      amt: col(hdr, 'amount', 'net', 'value'), bal: col(hdr, 'balance'),
    };
    const transactions = []; let checkpoint = null;
    for (const r of rows.slice(hi + 1)) {
      const at = parseDate(r[m.date]); const amt = num(r[m.amt]); if (!at || amt == null) continue;
      transactions.push({ at, amount: amt, kind: amt >= 0 ? 'income' : 'spend', description: tidy(r[m.desc]) || 'Imported', external_id: fingerprint(['g', r.join('|')]), source: 'csv' });
      const bal = m.bal >= 0 ? num(r[m.bal]) : null;
      if (bal != null && (!checkpoint || at > checkpoint.at)) checkpoint = { balance: bal, at, note: 'From imported file' };
    }
    return { transactions, checkpoint, header: hdr, mapping: { header: hi, ...m }, notes: [] };
  },
};

function tidy(s) { return String(s || '').replace(/\s{2,}/g, ' ').replace(/\b(PPD ID|WEB ID|ID):?\s*\S+/gi, '').trim().slice(0, 80); }
