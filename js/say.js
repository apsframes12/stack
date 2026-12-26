// "Tell Stack" — turns a plain sentence into the same actions Jarvis sends (stack_jarvis).
// Examples:
//   "I just got $100 cash"            -> add_money 100 cash
//   "spent 12.50 on lunch with cash app" -> spend 12.50 cashapp
//   "chase is at 842.10"              -> set_balance chase 842.10
//   "moved 50 from cash to chase"     -> move 50 cash -> chase
//   "bought 2 NVDA at 131.20"         -> log_trade
const ACCT = [
  ['cash app', /\bcash\s?app\b|\bcashapp\b/i],
  ['venmo', /\bvenmo\b/i],
  ['chase', /\bchase\b|\bchecking\b|\bsavings\b|\bbank\b/i],
  ['fidelity', /\bfidelity\b|\bbrokerage\b|\broth\b/i],
  ['cash', /\bcash\b|\bwallet\b|\bin hand\b|\bbills\b/i],
];
const money = (s) => { const m = s.match(/\$?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s?(k\b)?/i); if (!m) return null; let v = parseFloat(m[1].replace(/,/g, '') + (m[2] ? '.' + m[2] : '')); if (m[3]) v *= 1000; return v; };
const findAcct = (s) => { for (const [k, re] of ACCT) if (re.test(s)) return k; return null; };

export function parseSay(text) {
  const s = ' ' + String(text || '').trim() + ' ';
  if (!s.trim()) return null;

  let m = s.match(/\b(bought|buy|sold|sell)\s+(\d+(?:\.\d+)?)\s+(?:shares?\s+of\s+)?\$?([A-Za-z.]{1,6})\s+(?:at|@|for)\s+\$?(\d+(?:\.\d+)?)/i);
  if (m) return { action: 'log_trade', side: /b/i.test(m[1][0]) ? 'buy' : 'sell', quantity: +m[2], symbol: m[3].toUpperCase(), price: +m[4], bucket: /long|hold|etf|index/i.test(s) ? 'long' : 'swing', account: 'fidelity' };

  if (/\b(?:moved?|transferr?(?:ed)?|deposit(?:ed)?|put|sent)\b/i.test(s) && /\bfrom\b/i.test(s) && /\b(?:to|into)\b/i.test(s)) {
    const fromSeg = (s.match(/\bfrom\s+(.*?)(?=\s+(?:to|into)\b|$)/i) || [])[1] || '';
    const toSeg = (s.match(/\b(?:to|into)\s+(.*?)(?=\s+from\b|$)/i) || [])[1] || '';
    const amt = money(s), from = findAcct(fromSeg), to = findAcct(toSeg);
    if (amt && from && to && from !== to) return { action: 'move', amount: amt, from, to };
  }
  if ((m = s.match(/\bdeposit(?:ed)?\b(.*?)\b(?:in|into|at|to)\b(.*)/i))) {
    const amt = money(m[1]); const to = findAcct(m[2]);
    if (amt && to && to !== 'cash') return { action: 'move', amount: amt, from: 'cash', to };
  }

  const acct = findAcct(s) || 'cash';
  const amt = money(s);
  if (amt == null) return null;

  if (/\b(?:is|at|has|now|balance|sitting at|shows?)\b/i.test(s) && !/\b(got|get|earned|made|received|spent|paid|bought|lost|gave)\b/i.test(s))
    return { action: 'set_balance', account: acct, amount: amt };
  const note0 = (s.match(/\b(?:for|on|from)\s+([a-z][a-z' ]{2,40}?)(?:\s+(?:with|in|on|from|using|via)\b|[.!]|\s*$)/i) || [])[1];
  const note = note0 && !findAcct(note0) ? note0 : (note0 || '').replace(/\b(cash ?app|venmo|chase|fidelity|cash)\b/ig, '').replace(/^\s*(for|on)\s+/i, '').trim() || undefined;
  const income = /\b(got|get|earned|made|received|sold|won|found)\b/i.test(s) && !/\b(spent|bought|lost|gave)\b/i.test(s);
  if (!income && /\b(spent|spend|paid|pay|bought|lost|gave|sent|owe)\b/i.test(s)) return { action: 'spend', amount: amt, account: acct, note: note?.trim() || undefined };
  return { action: 'add_money', amount: amt, account: acct, note: note?.trim() || undefined };
}

export function describe(a) {
  const $ = (n) => '$' + (+n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nm = (k) => ({ cash: 'cash on hand', 'cash app': 'Cash App', venmo: 'Venmo', chase: 'Chase', fidelity: 'Fidelity' }[k] || k);
  switch (a?.action) {
    case 'add_money': return `Add ${$(a.amount)} to ${nm(a.account)}`;
    case 'spend': return `Take ${$(a.amount)} out of ${nm(a.account)}`;
    case 'set_balance': return `Set ${nm(a.account)} to ${$(a.amount)}`;
    case 'move': return `Move ${$(a.amount)} from ${nm(a.from)} to ${nm(a.to)}`;
    case 'log_trade': return `Log: ${a.side === 'buy' ? 'bought' : 'sold'} ${a.quantity} ${a.symbol} at ${$(a.price)}`;
    default: return '';
  }
}
