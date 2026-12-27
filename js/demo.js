// Sample data for ?demo (made-up numbers, nothing real, never saved).
import { PROVIDERS } from './store.js?v=14';
const DAY = 864e5;
export function demoData() {
  const now = Date.now();
  const iso = (dAgo, h = 12) => new Date(now - dAgo * DAY + (h - 12) * 36e5).toISOString();
  const A = (id, provider, sort, extra = {}) => ({ id, provider, kind: PROVIDERS[provider].kind, name: PROVIDERS[provider].name, color: PROVIDERS[provider].color, counts: provider !== 'bell', sort, archived: false, ...extra });
  const accounts = [A('f', 'fidelity', 10), A('c', 'chase', 20), A('v', 'venmo', 30), A('ca', 'cashapp', 40), A('h', 'cash', 50), A('al', 'alpaca', 15)];
  const balances = [], transactions = [];
  let n = 0; const id = () => 'd' + n++;
  // Chase: checkpoint 120 days ago then activity
  balances.push({ id: id(), account_id: 'c', at: iso(120), balance: 1460, source: 'manual' });
  for (let d = 118; d > 0; d -= 3) {
    const amt = d % 14 === 2 ? 185 : d % 21 === 5 ? 120 : -(6 + ((d * 37) % 40));
    transactions.push({ id: id(), account_id: 'c', at: iso(d, 9 + (d % 8)), amount: amt, kind: amt > 0 ? 'income' : 'spend', description: amt > 0 ? (amt === 185 ? 'Legacy Sports payroll' : 'Photo shoot client') : ['Starbucks', 'Chipotle', 'Shell', 'Target', 'Apple Music', 'Raising Cane\u2019s'][d % 6], source: 'csv' });
  }
  balances.push({ id: id(), account_id: 'v', at: iso(90), balance: 40, source: 'manual' });
  [[80, 45, 'Senior photos · Kai'], [62, -18, 'Pizza · Jordan'], [41, 60, 'Game photos · Coach R'], [20, -25, 'Tickets · Sam'], [6, 35, 'Headshots · Maya']].forEach(([d, a, t]) => transactions.push({ id: id(), account_id: 'v', at: iso(d), amount: a, kind: a > 0 ? 'income' : 'spend', description: t, source: 'csv' }));
  balances.push({ id: id(), account_id: 'ca', at: iso(70), balance: 22.5, source: 'manual' });
  [[55, 25, 'Lawn · Dad'], [30, -8.5, 'Chipotle'], [12, 40, 'Shoe resale']].forEach(([d, a, t]) => transactions.push({ id: id(), account_id: 'ca', at: iso(d), amount: a, kind: a > 0 ? 'income' : 'spend', description: t, source: 'csv' }));
  balances.push({ id: id(), account_id: 'h', at: iso(100), balance: 140, source: 'manual' });
  [[60, 100, 'Birthday money', 'manual'], [33, -40, 'Movies', 'manual'], [1, 100, 'Got $100 cash', 'manual'], [7, 50, 'Christmas money from grandma', 'manual']].forEach(([d, a, t, s]) => transactions.push({ id: id(), account_id: 'h', at: iso(d, 18), amount: a, kind: a > 0 ? 'income' : 'spend', description: t, source: s }));
  transactions.push({ id: id(), account_id: 'h', at: iso(15, 16), amount: -200, kind: 'transfer', description: 'To Chase', source: 'manual' });
  transactions.push({ id: id(), account_id: 'c', at: iso(15, 16), amount: 200, kind: 'transfer', description: 'From cash on hand', source: 'manual' });
  // Fidelity history (daily snapshots) gently rising with wiggle
  for (let d = 180; d >= 1; d -= 2) balances.push({ id: id(), account_id: 'f', at: iso(d, 16), balance: Math.round((3800 + (180 - d) * 8.4 + Math.sin(d / 7) * 120 + Math.sin(d / 2.3) * 40) * 100) / 100, source: 'prices' });
  const holdings = [
    { id: id(), account_id: 'f', symbol: 'VOO', name: 'Vanguard S&P 500 ETF', asset_type: 'etf', bucket: 'long', quantity: 3.4182, cost_basis: 1702.3, last_price: 553.1 },
    { id: id(), account_id: 'f', symbol: 'FXAIX', name: 'Fidelity 500 Index Fund', asset_type: 'index_fund', bucket: 'long', quantity: 6.25, cost_basis: 1180, last_price: 204.6 },
    { id: id(), account_id: 'f', symbol: 'QQQM', name: 'Invesco Nasdaq 100 ETF', asset_type: 'etf', bucket: 'long', quantity: 4, cost_basis: 820, last_price: 228.4 },
    { id: id(), account_id: 'f', symbol: 'NVDA', name: 'NVIDIA', asset_type: 'stock', bucket: 'swing', quantity: 4, cost_basis: 482, last_price: 136.9 },
    { id: id(), account_id: 'f', symbol: 'PLTR', name: 'Palantir', asset_type: 'stock', bucket: 'swing', quantity: 6, cost_basis: 402, last_price: 71.2 },
    { id: id(), account_id: 'f', symbol: 'SPAXX', name: 'Fidelity Government Money Market', asset_type: 'money_market', bucket: 'long', quantity: 184.22, cost_basis: null, last_price: 1 },
  ];
  const prices = {
    VOO: { id: 'VOO', price: 553.1, prev_close: 549.8 }, FXAIX: { id: 'FXAIX', price: 204.6, prev_close: 203.4 }, QQQM: { id: 'QQQM', price: 228.4, prev_close: 226.1 },
    NVDA: { id: 'NVDA', price: 136.9, prev_close: 139.2 }, PLTR: { id: 'PLTR', price: 71.2, prev_close: 69.4 }, AMD: { id: 'AMD', price: 129.4, prev_close: 128 },
  };
  const T = (d, symbol, side, quantity, price) => ({ id: id(), account_id: 'f', at: iso(d, 10), symbol, side, quantity, price, fees: 0, bucket: 'swing', source: 'csv' });
  const trades = [T(64, 'AMD', 'buy', 5, 118.2), T(41, 'AMD', 'sell', 5, 131.6), T(58, 'TSLA', 'buy', 2, 251), T(50, 'TSLA', 'sell', 2, 238.4),
    T(36, 'NVDA', 'buy', 6, 120.5), T(18, 'NVDA', 'sell', 2, 138.5), T(27, 'PLTR', 'buy', 6, 67), T(44, 'SOFI', 'buy', 30, 9.1), T(29, 'SOFI', 'sell', 30, 10.7)];
  const alpaca = { at: new Date(now - 12e3).toISOString(), equity: 251.37, last_equity: 248.9, cash: 38.12, start: { at: now - 60 * DAY, equity: 200 },
    positions: [{ symbol: 'SPY', qty: 0.21, price: 598.2, avg: 588.4, value: 125.62, cost: 123.56, pl: 2.06, plpc: 0.0167, today: 0.004 }, { symbol: 'NVDA', qty: 0.64, price: 136.9, avg: 129.1, value: 87.63, cost: 82.62, pl: 5.01, plpc: 0.0606, today: -0.016 }],
    fills: [{ id: 'f1', symbol: 'NVDA', side: 'buy', qty: 0.64, price: 129.1, at: iso(9, 11) }, { id: 'f2', symbol: 'SPY', side: 'buy', qty: 0.21, price: 588.4, at: iso(20, 10) }, { id: 'f3', symbol: 'AMD', side: 'sell', qty: 0.3, price: 131.6, at: iso(27, 14) }, { id: 'f4', symbol: 'AMD', side: 'buy', qty: 0.3, price: 118.2, at: iso(41, 10) }],
    history: Array.from({ length: 60 }, (_, i) => [now - (60 - i) * DAY, 200 + i * 0.75 + Math.sin(i / 4) * 4 + (i > 30 ? 5 : 0)]) };
  const wishlist = [
    { id: id(), name: 'AirPods Max', price: 549, priority: 'high', target_date: null, status: 'wanted', url: null },
    { id: id(), name: 'Fujifilm XF 35mm f/1.4 lens', price: 599, priority: 'medium', target_date: '2027-03-01', status: 'wanted', url: null },
    { id: id(), name: 'Nike Dunk Low', price: 115, priority: 'low', status: 'wanted', url: null },
    { id: id(), name: 'Desk lamp', price: 39, priority: 'low', status: 'bought', bought_at: iso(9), bought_price: 36 },
  ];
  const sell = [
    { id: id(), name: 'PS5 with two controllers', value: 300, where: 'Facebook Marketplace', status: 'listed' },
    { id: id(), name: 'Old iPad (9th gen)', value: 140, status: 'deciding' },
    { id: id(), name: 'Bag of old hoodies', value: null, status: 'donated' },
    { id: id(), name: 'Jordan 1 Mids', value: 90, status: 'sold', sold_price: 85, sold_at: iso(4) },
  ];
  const updates = [
    { id: id(), text: 'got $50 from grandma', reply: 'Added $50.00 to Cash on hand. Cash on hand is now $250.00.', ok: true, at: iso(7, 18) },
    { id: id(), text: 'sold my jordans for 85', reply: 'Sold Jordan 1 Mids for $85.00. Added it to Cash on hand, now $335.00.', ok: true, at: iso(4, 15) },
    { id: id(), text: 'add AirPods Max to my wishlist for 549', reply: 'Added AirPods Max ($549.00) to your wishlist.', ok: true, at: iso(2, 20) },
  ];
  return { accounts, balances, transactions, holdings, trades, prices, bell: null, live: { alpaca }, wishlist, sell, updates, settings: { range: '3M', hide: false }, keys: {} };
}
