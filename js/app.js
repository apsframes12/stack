// Stack — the app. Home (net worth), Invest (Fidelity + your real Alpaca account, live), Lists, Activity, Accounts.
import { unlock, lockNow, isUnlocked } from '../kit/lock.js';
import { store, sync } from '../kit/store.js';
import { act, drainInbox, inbox } from '../kit/hideaway.js';
import { apply as kitApply } from '../kit/stack-actions.js';
import { google } from '../kit/google.js';
import { APPS, HIDEAWAY } from '../kit/config.js';
import * as M from './model.js?v=14';
import * as St from './store.js?v=14';
import { S, PROVIDERS } from './store.js?v=14';
import { lineChart, spark, donut } from './charts.js?v=14';
import { parseSay, describe } from './say.js?v=14';
import { fromSay } from './actions.js?v=14';
import { memStore } from './store.js?v=14';
import { parseCSV, detect, read, LABEL, PROVIDER } from './importers.js?v=14';
import { demoData } from './demo.js?v=14';

const DEMO = new URLSearchParams(location.search).has('demo');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { fmt, pct } = M;

// ---------- icons (1.75 stroke line icons) ----------
const I = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const ic = {
  home: I('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/>'),
  invest: I('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
  activity: I('<path d="M4 6h16M4 12h10M4 18h7"/>'),
  lists: I('<path d="M5 4h14v16l-7-4-7 4z"/>'),
  accounts: I('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18"/><path d="M7 15h3"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  eye: I('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeoff: I('<path d="M3 3l18 18"/><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.2 6.2A17.3 17.3 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  grid: I('<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>'),
  up: I('<path d="M7 17 17 7M9 7h8v8"/>'), down: I('<path d="M7 7l10 10M17 9v8H9"/>'),
  cash: I('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v.01M18 14.5v.01"/>'),
  bell: I('<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
  in: I('<path d="M12 4v12M6 10l6 6 6-6"/><path d="M5 20h14"/>'), out: I('<path d="M12 20V8M6 14l6-6 6 6"/><path d="M5 4h14"/>'),
  move: I('<path d="M4 8h13l-3-3M20 16H7l3 3"/>'), pen: I('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  file: I('<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/><path d="M9 13h6M9 17h4"/>'),
  trade: I('<path d="M7 4v16M17 4v16"/><rect x="4" y="8" width="6" height="7" rx="1"/><rect x="14" y="6" width="6" height="9" rx="1"/>'),
  chev: I('<path d="M9 6l6 6-6 6"/>'), x: I('<path d="M6 6l12 12M18 6 6 18"/>'),
  spark: I('<path d="M4 18c3-1 4-6 8-6s5 4 8 3"/><path d="M4 6h4M16 6h4"/>'),
  say: I('<path d="M4 5h16v10H9l-5 4z"/>'), lock: I('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  cloud: I('<path d="M7 18a4.5 4.5 0 1 1 1-8.9A6 6 0 0 1 19.5 11 3.5 3.5 0 0 1 18 18z"/>'),
  refresh: I('<path d="M20 11a8 8 0 0 0-14.7-4.3L4 8M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.7 4.3L20 16M20 20v-4h-4"/>'),
  list: I('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>'),
  bag: I('<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
  tag: I('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  send: I('<path d="M4 12l16-8-6 16-2-6z"/>'),
  link: I('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  camera: I('<path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  key: I('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>'), trash: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
};
const LOGO = `<svg viewBox="0 0 24 24" fill="none"><rect x="5" y="15" width="14" height="3.4" rx="1.2" fill="#3ddc97"/><rect x="6.5" y="10.3" width="11" height="3.4" rx="1.2" fill="#3ddc97" opacity=".72"/><rect x="8" y="5.6" width="8" height="3.4" rx="1.2" fill="#3ddc97" opacity=".45"/></svg>`;

// ---------- money display ----------
const amt = (n, o) => `<span class="amt">${fmt(n, o)}</span>`;
const chgCls = (n) => (n > 0.004 ? 'up' : n < -0.004 ? 'down' : 'flatc');
function bigMoney(n) {
  const s = fmt(Math.abs(n)); const [w, c] = s.slice(1).split('.');
  return `${n < 0 ? '<span class="d">−</span>' : ''}<span class="d">$</span><span class="amt">${w}</span><span class="c amt">.${c}</span>`;
}
function delta(abs, p, when) {
  const cls = abs > 0.004 ? 'up' : abs < -0.004 ? 'down' : 'flat';
  return `<span class="delta ${cls}">${cls === 'up' ? ic.up : cls === 'down' ? ic.down : ''}<span class="amt">${fmt(abs, { sign: true })}</span> · ${pct(p)}</span>${when ? `<span class="when">${when}</span>` : ''}`;
}
const since = (d, acct) => { const ts = M.trackStart(d, acct); return new Date(ts).toDateString() === new Date().toDateString() ? 'since today' : 'since ' + fdate(ts); };
const when = (key, d, acct) => (M.isClipped(key, d, acct) ? since(d, acct) : RANGE_WORD[key]);
const RANGE_WORD = { '1W': 'past week', '1M': 'past month', '3M': 'past 3 months', YTD: 'this year', '1Y': 'past year', ALL: 'all time' };

function markHTML(a, sm = false) {
  const p = PROVIDERS[a.provider] || PROVIDERS.other; const col = a.color || p.color;
  const inner = p.mark === 'cash' ? ic.cash : p.mark === 'bell' ? ic.bell : esc(p.mark === '•' ? (a.name || '?')[0].toUpperCase() : p.mark);
  return `<span class="mark${sm ? ' sm' : ''}" style="background:color-mix(in srgb, ${col} 16%, #14161a);color:${col};box-shadow:inset 0 0 0 1px color-mix(in srgb, ${col} 34%, transparent)">${inner}</span>`;
}
const ago = (iso) => { if (!iso) return ''; const s = (Date.now() - new Date(iso)) / 1e3; if (s < 90) return 'just now'; if (s < 3600) return Math.round(s / 60) + 'm ago'; if (s < 86400) return Math.round(s / 3600) + 'h ago'; const d = Math.round(s / 86400); return d === 1 ? 'yesterday' : d + 'd ago'; };
const fdate = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: new Date(ms).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
const KIND_WORD = { brokerage: 'Brokerage', bank: 'Bank', wallet: 'Wallet', cash: 'Cash', paper: 'Paper trading', other: 'Account' };

function lastUpdate(a) {
  const xs = [...S.d.balances.filter((b) => b.account_id === a.id).map((b) => b.at), ...S.d.transactions.filter((t) => t.account_id === a.id).map((t) => t.at)];
  if (S.d.live?.[a.provider]?.at) xs.push(S.d.live[a.provider].at);
  return xs.sort().pop();
}
const hasAny = (a) => !!lastUpdate(a) || S.d.holdings.some((h) => h.account_id === a.id) || !!S.d.live?.[a.provider];

// ---------- shell ----------
let view = 'home', range = '1M';
const NAV = [['home', 'Home'], ['invest', 'Invest'], ['lists', 'Lists'], ['activity', 'Activity'], ['accounts', 'Accounts']];
const VIEWS = [...NAV.map(([k]) => k), 'updates'];
function shell() {
  document.body.innerHTML = `
  ${DEMO ? '<div class="demo-flag">Sample data</div>' : ''}
  <div class="app">
    <aside class="side">
      <a class="brand" href="./">${'<span class="logo">' + LOGO + '</span>'}<b>Stack</b></a>
      ${NAV.map(([k, l]) => `<button class="nav" data-go="${k}">${ic[k]}${l}</button>`).join('')}
      <button class="btn primary add" data-go="updates">${ic.say}Update</button>
      <div class="grow"></div>
      <button class="nav" data-hide>${ic.eye}<span>Hide amounts</span></button>
      <button class="nav" data-switch>${ic.grid}The Hideaway</button>
      <button class="nav" data-lock>${ic.lock}Lock</button>
    </aside>
    <main class="main" id="main"></main>
  </div>
  <nav class="tabs glass">
    ${[NAV[0], NAV[1]].map(([k, l]) => `<button data-go="${k}">${ic[k]}${l}</button>`).join('')}
    <button class="fab" data-go="updates" aria-label="Update">${ic.say}</button>
    ${[NAV[2], NAV[4]].map(([k, l]) => `<button data-go="${k}">${ic[k]}${l}</button>`).join('')}
  </nav>`;
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
    if (e.target.closest('[data-add]')) return addSheet();
    if (e.target.closest('[data-hide]')) return toggleHide();
    if (e.target.closest('[data-switch]')) return switchSheet();
    if (e.target.closest('[data-lock]')) return DEMO ? toast('Sample mode') : lockNow();
  });
  document.body.classList.toggle('hide-amt', !!S.d.settings.hide);
}
addEventListener('hashchange', () => { const v = location.hash.slice(1); if (S.d && VIEWS.includes(v) && v !== view) { view = v; render(); } });
function go(v) { view = v; history.replaceState(null, '', '#' + v); render(); window.scrollTo({ top: 0 }); }
function toggleHide() { const h = !S.d.settings.hide; if (DEMO) S.d.settings.hide = h; else St.saveSettings({ hide: h }); document.body.classList.toggle('hide-amt', h); render(); }
function topbar(title, extra = '') {
  return `<div class="top">${title ? `<h2>${title}</h2>` : `<a class="brand" href="./"><span class="logo">${LOGO}</span><b>Stack</b></a>`}
    <div class="acts">${extra}<button class="icon-btn" data-hide aria-label="Hide amounts">${S.d.settings.hide ? ic.eyeoff : ic.eye}</button><button class="icon-btn" data-switch aria-label="Hideaway apps">${ic.grid}</button></div></div>`;
}
function render() {
  $$('[data-go]').forEach((b) => b.classList.toggle('on', b.dataset.go === view));
  document.body.classList.toggle('v-updates', view === 'updates');
  const m = $('#main');
  try {
    m.innerHTML = ({ home: homeHTML, invest: investHTML, activity: activityHTML, accounts: accountsHTML, lists: listsHTML, updates: updatesHTML })[view]();
    m.firstElementChild?.classList.add('fade-in');
    ({ home: homeMount, invest: investMount, activity: activityMount, accounts: accountsMount, lists: listsMount, updates: updatesMount })[view]?.();
  } catch (err) {
    console.error(err);
    // usually a half-loaded update (old and new files mixed): fetch everything fresh once, then show a way out
    if (!sessionStorage.getItem('stack.fixreload')) { sessionStorage.setItem('stack.fixreload', '1'); return freshReload(); }
    m.innerHTML = `<div class="card sec" style="margin-top:24px"><h3>This screen didn\u2019t load</h3><p class="lede">Your data is safe on this device. Reloading gets the newest version of Stack.</p><button class="btn primary" id="fixreload">Reload Stack</button></div>`;
    $('#fixreload').onclick = freshReload;
  }
}
async function freshReload() {
  try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); const rs = await navigator.serviceWorker?.getRegistrations(); await Promise.all((rs || []).map((r) => r.update().catch(() => {}))); } catch {}
  location.reload();
}

// ---------- HOME ----------
function homeHTML() {
  const d = S.d; range = d.settings.range || '1M';
  const live = d.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort);
  const empty = !live.some(hasAny);
  const pts = M.series(d, range); const ch = M.change(pts);
  return `<div>
  ${topbar('')}
  <div class="home-top">
    <section class="hero">
      <div class="kicker">Net worth</div>
      <div class="big" id="nw">${bigMoney(M.netWorth(d))}</div>
      <div class="delta-row" id="nwd">${empty ? '<span class="when">Add your balances to start tracking</span>' : delta(ch.abs, ch.pct, when(range, d))}</div>
      <div class="chartwrap" id="nwchart"></div>
      <div class="ranges">${Object.keys(M.RANGES).map((k) => `<button data-range="${k}" class="${k === range ? 'on' : ''}">${k}</button>`).join('')}</div>
      ${empty ? '' : `<div class="base-row">${M.baselineAt(d) ? `<span>Counting gains since ${fdate(M.baselineAt(d))}</span>` : '<span>Counting gains since your first balances</span>'}<button class="linkbtn" id="resetgain">Reset gains</button></div>`}
    </section>
    <section class="home-right">
      ${empty ? '' : monthCard()}
      <div class="say" id="say">${ic.say}<input id="sayin" placeholder="Type an update: got $100 cash" autocomplete="off" enterkeyhint="done"><button class="btn sm primary" id="saygo" disabled>Add</button></div>
      <div class="say-prev" id="sayprev"></div>
      ${empty ? setupCard() : ''}
    </section>
  </div>
  <div class="grid two">
    <section class="card sec">
      <div class="sec-h"><span class="kicker">Accounts</span><button class="link" data-go="accounts">Manage</button></div>
      <div class="rows">${live.map((a) => acctRow(a, pts)).join('')}</div>
    </section>
    <div class="grid" style="margin:0">
      <section class="card sec" id="alloc">${allocHTML('acct')}</section>
      <section class="card sec">
        <div class="sec-h"><span class="kicker">Recent</span><button class="link" data-go="activity">See all</button></div>
        <div class="rows">${M.timeline(d, null, 5).map(evRow).join('') || '<div class="empty">Nothing yet. Money in and out shows up here.</div>'}</div>
      </section>
    </div>
  </div></div>`;
}
function monthCard() {
  const f = M.monthFlow(S.d); const max = Math.max(f.inn, f.out, 1);
  return `<div class="card sec month"><div class="sec-h"><span class="kicker">${f.label} so far</span><span class="num ${chgCls(f.net)} amt" style="font-size:13px;font-weight:600">${fmt(f.net, { sign: true })}</span></div>
    <div class="flow"><span>In</span><div class="bar"><i style="width:${(f.inn / max * 100).toFixed(1)}%;background:var(--up)"></i></div><b class="amt">${fmt(f.inn)}</b></div>
    <div class="flow"><span>Out</span><div class="bar"><i style="width:${(f.out / max * 100).toFixed(1)}%;background:var(--down)"></i></div><b class="amt">${fmt(f.out)}</b></div>
    <div class="note" style="margin-top:8px">Chase, Venmo, Cash App and cash. Moves between your own accounts don't count.</div></div>`;
}
function setupCard() {
  return `<div class="card setup" style="margin-top:14px"><div class="kicker">Start here</div><h3>Stack your <i>money</i>.</h3>
    <p>Type what's in each account, or bring in a statement from Fidelity, Chase, Venmo or Cash App. Stack keeps it on this device.</p>
    <div class="btns"><button class="btn primary" id="startbal">Enter balances</button><button class="btn" id="startimp">${ic.file}Import a file</button></div></div>`;
}
function acctRow(a) {
  const v = M.accountValue(a, S.d);
  const ps = M.series(S.d, range, a); const c = M.change(ps);
  const lu = lastUpdate(a);
  const nh = S.d.holdings.filter((h) => h.account_id === a.id && +h.quantity).length;
  const lv = S.d.live?.[a.provider];
  const sub = St.liveFor(a) ? (lv ? `${KIND_WORD[a.kind]} · live · ${ago(lv.at)}` : `${KIND_WORD[a.kind]} · not connected yet`)
    : !hasAny(a) ? 'Tap to add a balance' : [KIND_WORD[a.kind], nh ? `${nh} holdings` : '', lu ? ago(lu) : ''].filter(Boolean).join(' · ');
  return `<button class="row" data-acct="${a.id}">${markHTML(a)}<span class="mid"><span class="nm">${esc(a.name)}${a.kind === 'paper' && !a.counts ? '<span class="tag paper">Not counted</span>' : ''}</span><span class="sub">${esc(sub)}</span></span>
    ${hasAny(a) && Math.abs(c.abs) > 0.004 ? spark(ps, { color: c.abs >= 0 ? '#3ddc97' : '#ff6b6b' }) : ''}
    <span class="rt"><div class="val">${amt(v)}</div>${hasAny(a) ? `<div class="chg ${chgCls(c.abs)}">${c.abs ? pct(c.pct) : '—'}</div>` : ''}</span></button>`;
}
function allocHTML(mode) {
  const al = M.allocation(S.d); const parts = mode === 'acct' ? al.byAcct : al.byType;
  const tot = parts.reduce((s, p) => s + p.value, 0);
  return `<div class="sec-h"><span class="kicker">Where it sits</span><div class="seg" id="allocseg"><button data-am="acct" class="${mode === 'acct' ? 'on' : ''}">Accounts</button><button data-am="type" class="${mode === 'type' ? 'on' : ''}">Type</button></div></div>
    ${tot <= 0 ? '<div class="empty">Your mix shows up once you add balances.</div>' : `<div class="alloc">${donut(parts, { center: `<text x="74" y="70" text-anchor="middle" class="donut-k">TOTAL</text><text x="74" y="88" text-anchor="middle" class="donut-c amt">${fmt(tot, { compact: true, cents: false })}</text>` })}
    <div class="legend">${parts.filter((p) => p.value > 0).sort((a, b) => b.value - a.value).map((p) => `<div class="li"><span class="dot" style="background:${p.color}"></span><span>${esc(p.label)}</span><b>${Math.round((p.value / tot) * 100)}%</b></div>`).join('')}</div></div>`}`;
}
function homeMount() {
  const d = S.d; const pts = M.series(d, range); const ch = M.change(pts);
  const nw = $('#nw'), nwd = $('#nwd'); const base = nw.innerHTML, based = nwd.innerHTML;
  lineChart($('#nwchart'), pts, { color: ch.abs < -0.004 ? '#ff6b6b' : '#3ddc97', onScrub: (p) => {
    if (!p) { nw.innerHTML = base; nwd.innerHTML = based; return; }
    nw.innerHTML = bigMoney(p[1]); const a = p[1] - pts[0][1];
    nwd.innerHTML = delta(a, pts[0][1] ? a / Math.abs(pts[0][1]) : 0, fdate(p[0]));
  } });
  $$('[data-range]').forEach((b) => b.onclick = () => { range = b.dataset.range; if (DEMO) S.d.settings.range = range; else St.saveSettings({ range }); render(); });
  $$('[data-acct]').forEach((b) => b.onclick = () => accountSheet(St.acct(b.dataset.acct)));
  $('#resetgain')?.addEventListener('click', baselineSheet);
  $('#alloc').addEventListener('click', (e) => { const b = e.target.closest('[data-am]'); if (b) $('#alloc').innerHTML = allocHTML(b.dataset.am); });
  bindEvRows();
  $('#startbal')?.addEventListener('click', setupSheet);
  $('#startimp')?.addEventListener('click', () => importSheet());
  bindSay($('#sayin'), $('#saygo'), $('#sayprev'));
}

// ---------- activity rows ----------
function evRow(e) {
  const a = e.acct || { name: '?', provider: 'other' };
  const sign = e.type === 'checkpoint' ? '' : e.amount > 0 ? 'pos' : '';
  const value = e.type === 'checkpoint' ? `<div class="val">${amt(e.amount)}</div><div class="chg flatc">balance</div>` : `<div class="val ${sign}">${amt(e.amount, { sign: true })}</div>`;
  return `<button class="row ev" data-ev="${e.table}:${e.id}">${markHTML(a, true)}<span class="mid"><span class="nm">${esc(e.title)}</span><span class="sub">${esc(a.name)} · ${fdate(e.at)}</span></span><span class="rt">${value}</span></button>`;
}
function bindEvRows(root = document) { $$('[data-ev]', root).forEach((b) => b.onclick = () => eventSheet(...b.dataset.ev.split(':'))); }

// ---------- INVEST ----------
let investTab = 'long', invSel = null, liveTimer = null, liveErr = '', lastLiveTry = 0;
const invAccounts = () => S.d.accounts.filter((a) => !a.archived && a.kind === 'brokerage').sort((a, b) => a.sort - b.sort);
function invPick() {
  const inv = invAccounts();
  let a = inv.find((x) => x.id === invSel);
  if (!a) a = inv.find((x) => S.d.live?.[x.provider]) || inv.find((x) => St.liveFor(x)) || inv[0];
  invSel = a?.id || null; return a;
}
function livePill(a) {
  const src = St.liveFor(a);
  if (!src) return '';
  const at = S.d.live?.[a.provider]?.at;
  if (!src.ready() && !DEMO) return `<span class="live off">Not connected</span>`;
  if (liveErr) return `<span class="live warn">${esc(liveErr.split('.')[0])}</span>`;
  return `<span class="live"><i></i>Live${at ? ' · ' + ago(at) : ''}</span>`;
}
function investHTML() {
  const inv = invAccounts();
  const a = invPick();
  if (!a) return `<div>${topbar('Invest')}<div class="card"><div class="empty"><div class="ill">${ic.invest}</div>No investing account yet.<div class="btns"><button class="btn primary" id="addfid">Add Fidelity</button></div></div></div></div>`;
  const chips = inv.length > 1 ? `<div class="inv-chips">${inv.map((x) => `<button class="chip ${x.id === a.id ? 'on' : ''}" data-inv="${x.id}">${markHTML(x, true)}${esc(x.name)}${St.liveFor(x) && S.d.live?.[x.provider] ? '<span class="livedot"></span>' : ''}</button>`).join('')}</div>` : '';
  return `<div>${topbar('Invest', `<button class="icon-btn" id="refresh" aria-label="Refresh">${ic.refresh}</button>`)}${chips}${St.liveFor(a) ? liveHTML(a) : brokerHTML(a)}</div>`;
}
function rangesHTML() { return `<div class="ranges">${Object.keys(M.RANGES).map((k) => `<button data-range="${k}" class="${k === range ? 'on' : ''}">${k}</button>`).join('')}</div>`; }
const chev = () => ic.chev.replace('<svg', '<svg class="chev"');
function brokerHTML(f) {
  const d = S.d;
  const hs = M.holdingsFor(d, f.id); const val = M.accountValue(f, d);
  const gain = hs.reduce((s, h) => s + (h.gain ?? 0), 0), cost = hs.reduce((s, h) => s + (h.cost ?? 0), 0);
  const day = hs.reduce((s, h) => s + (h.dayAbs ?? 0), 0);
  const prevVal = val - day;
  const long = hs.filter((h) => h.bucket !== 'swing'); const swingH = hs.filter((h) => h.bucket === 'swing');
  const book = M.swingBook(d, f.id);
  const pricedAt = Object.values(d.prices).map((p) => p.as_of).filter(Boolean).sort().pop();
  const src = St.liveFor(f);
  return `<div class="home-top">
    <section class="hero">
      <div class="kicker">${markHTML(f, true)} ${esc(f.name)} ${livePill(f)}</div>
      <div class="big">${bigMoney(val)}</div>
      <div class="delta-row">${day ? delta(day, prevVal ? day / prevVal : 0, 'today') : ''}${cost ? `<span class="delta ${gain >= 0 ? 'up' : 'down'}"><span class="amt">${fmt(gain, { sign: true })}</span> · ${pct(cost ? gain / cost : 0)}</span><span class="when">total gain</span>` : ''}</div>
      <div class="chartwrap" id="ichart"></div>
      ${rangesHTML()}
      <div class="note">${src ? '' : 'Live link not set up yet, so imports keep this current. '}${pricedAt ? `Prices ${ago(pricedAt)} · ` : ''}<button class="linkish" id="pricehelp" style="margin:0">${d.keys.finnhubKey || d.keys.liveKey ? 'Live prices on' : 'Turn on live prices'}</button></div>
    </section>
    <section class="opt-list">
      <button class="opt" id="impfid"><span class="ic">${ic.file}</span><span><b>Import from ${esc(f.name)}</b><small>Positions or activity file</small></span>${chev()}</button>
      <button class="opt" id="logtr"><span class="ic">${ic.trade}</span><span><b>Log a trade</b><small>Records it here. Nothing is bought or sold.</small></span>${chev()}</button>
      <button class="opt" id="addh"><span class="ic">${ic.plus}</span><span><b>Add a holding</b><small>An ETF, index fund or stock you own</small></span>${chev()}</button>
    </section>
  </div>
  <div class="grid two">
    <section class="card sec">
      <div class="sec-h"><div class="seg" id="itab"><button data-it="long" class="${investTab === 'long' ? 'on' : ''}">ETFs and funds</button><button data-it="swing" class="${investTab === 'swing' ? 'on' : ''}">Swing trades</button></div></div>
      ${investTab === 'long' ? longHTML(long, val) : swingHTML(book, swingH)}
    </section>
  </div>`;
}
function liveHTML(a) {
  const b = S.d.live?.[a.provider]; const src = St.liveFor(a);
  const head = `<div class="kicker">${markHTML(a, true)} ${esc(a.name)} ${livePill(a)}</div>`;
  if (!b) return `<section class="hero">${head}<div class="card setup" style="margin-top:14px"><h3>Connect your <i>${esc(a.name)}</i> account.</h3>
      <p>Paste your Alpaca live API key once and this updates by itself while you're on Invest, and counts in your net worth. Stack only reads it. It never places, changes or cancels a trade.</p>
      <div class="btns"><button class="btn primary" id="bellkey">${ic.key}Connect Alpaca</button><button class="btn" id="bellman">Type its balance</button></div></div></section>`;
  const day = b.equity - (b.last_equity || b.equity);
  const start = b.start?.equity; const tot = start ? b.equity - start : null;
  const posVal = (b.positions || []).reduce((s, p) => s + Math.abs(p.value), 0);
  return `<div class="home-top">
    <section class="hero">${head}
      <div class="big">${bigMoney(b.equity)}</div>
      <div class="delta-row">${delta(day, b.last_equity ? day / b.last_equity : 0, 'today')}${tot != null ? `<span class="delta ${tot >= 0 ? 'up' : 'down'}"><span class="amt">${fmt(tot, { sign: true })}</span> · ${pct(start ? tot / start : 0)}</span><span class="when">since ${fdate(b.start.at)}</span>` : ''}</div>
      <div class="chartwrap" id="ichart"></div>
      ${rangesHTML()}
      <div class="note">Read only: Stack never places, changes or cancels orders. ${a.counts ? 'Counted in your net worth.' : 'Not counted in your net worth (you turned that off).'}</div>
    </section>
    <section class="stats" style="align-self:end">
      <div class="stat"><div class="kicker">Cash</div><b class="amt">${fmt(b.cash, { cents: false })}</b><small>not in trades</small></div>
      <div class="stat"><div class="kicker">In trades</div><b class="amt">${fmt(posVal, { cents: false })}</b><small>${(b.positions || []).length} open</small></div>
      <div class="stat"><div class="kicker">Trades</div><b>${(b.fills || []).length}</b><small>recent fills</small></div>
    </section>
  </div>
  <div class="grid two">
    <section class="card sec"><div class="sec-h"><span class="kicker">Open positions</span></div>
      <div class="rows">${(b.positions || []).map((p) => `<div class="row"><span class="sym">${esc(p.symbol.slice(0, 5))}</span><span class="mid"><span class="nm">${esc(p.symbol)}</span><span class="sub">${p.qty} at ${fmt(p.avg || p.price)} · now ${fmt(p.price)}</span></span><span class="rt"><div class="val">${amt(p.value)}</div><div class="chg ${chgCls(p.pl)}"><span class="amt">${fmt(p.pl, { sign: true })}</span> ${pct(p.plpc)}</div></span></div>`).join('') || '<div class="empty" style="padding:14px">No open positions right now.</div>'}</div></section>
    <section class="card sec"><div class="sec-h"><span class="kicker">Recent trades</span></div>
      <div class="rows">${(b.fills || []).slice(0, 15).map((f) => `<div class="row"><span class="sym">${esc(f.symbol.slice(0, 5))}</span><span class="mid"><span class="nm">${f.side === 'buy' ? 'Bought' : 'Sold'} ${esc(f.symbol)}</span><span class="sub">${f.qty} at ${fmt(f.price)} · ${new Date(f.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></span><span class="rt"><div class="val">${amt(f.qty * f.price)}</div></span></div>`).join('') || '<div class="empty" style="padding:14px">No trades yet. They show up here after your next buy or sell.</div>'}</div></section>
  </div>`;
}
function holdRow(h, total) {
  const share = total && h.value ? h.value / total : 0;
  return `<button class="row" data-hold="${h.id}"><span class="sym">${esc(h.symbol.slice(0, 5))}</span><span class="mid"><span class="nm">${esc(h.symbol)}<span class="tag">${({ etf: 'ETF', index_fund: 'Index fund', mutual_fund: 'Fund', money_market: 'Cash', stock: 'Stock' })[h.asset_type] || 'Other'}</span></span>
    <span class="sub">${esc(h.name || '')}${h.asset_type !== 'money_market' ? ` · ${(+h.quantity).toLocaleString('en-US', { maximumFractionDigits: 4 })} sh` : ''}</span><div class="bar"><i style="width:${(share * 100).toFixed(1)}%;background:var(--accent)"></i></div></span>
    <span class="rt"><div class="val">${amt(h.value)}</div><div class="chg ${chgCls(h.gain ?? 0)}">${h.gain != null ? pct(h.gainPct) : h.dayPct != null ? pct(h.dayPct) + ' today' : ''}</div></span></button>`;
}
function longHTML(list, total) {
  if (!list.length) return `<div class="empty"><div class="ill">${ic.invest}</div>Your ETFs and index funds show here.<br>Import a Fidelity positions file or add one.</div>`;
  return `<div class="rows">${list.map((h) => holdRow(h, total)).join('')}</div>`;
}
function swingHTML(book, swingH) {
  const winTxt = book.winRate == null ? '—' : Math.round(book.winRate * 100) + '%';
  const openList = book.open.length ? book.open : swingH.map((h) => ({ symbol: h.symbol, qty: +h.quantity, buy: h.cost && h.quantity ? h.cost / h.quantity : null, price: h.price, pl: h.gain, plPct: h.gainPct, days: h.opened_at ? Math.round((Date.now() - new Date(h.opened_at)) / M.DAY) : null }));
  return `<div class="stats">
      <div class="stat"><div class="kicker">Realized</div><b class="${chgCls(book.realized)} amt">${fmt(book.realized, { sign: true, cents: false })}</b><small>${book.closed.length} closed</small></div>
      <div class="stat"><div class="kicker">Win rate</div><b>${winTxt}</b><small>of trades</small></div>
      <div class="stat"><div class="kicker">Avg hold</div><b>${book.avgDays == null ? '—' : Math.round(book.avgDays) + 'd'}</b><small>per trade</small></div>
    </div>
    <div class="sec-h" style="margin-top:18px"><span class="kicker">Open</span></div>
    <div class="rows">${openList.length ? openList.map((o) => `<div class="row"><span class="sym">${esc(o.symbol.slice(0, 5))}</span><span class="mid"><span class="nm">${esc(o.symbol)}</span><span class="sub">${+o.qty.toFixed(4)} sh${o.buy ? ` · in at ${fmt(o.buy)}` : ''}${o.days != null ? ` · ${o.days}d` : ''}</span></span><span class="rt"><div class="val ${chgCls(o.pl ?? 0)}">${o.pl == null ? '—' : amt(o.pl, { sign: true })}</div><div class="chg ${chgCls(o.pl ?? 0)}">${o.plPct == null ? 'no price' : pct(o.plPct)}</div></span></div>`).join('') : '<div class="empty" style="padding:14px">No open swing trades.</div>'}</div>
    <div class="sec-h" style="margin-top:18px"><span class="kicker">Closed</span></div>
    <div class="rows">${book.closed.length ? book.closed.slice(0, 30).map((c) => `<div class="row"><span class="sym">${esc(c.symbol.slice(0, 5))}</span><span class="mid"><span class="nm">${esc(c.symbol)}</span><span class="sub">${+c.qty.toFixed(4)} sh · ${fmt(c.buy)} → ${fmt(c.sell)} · ${c.days}d · ${fdate(c.closed)}</span></span><span class="rt"><div class="val ${chgCls(c.pl)}">${amt(c.pl, { sign: true })}</div><div class="chg ${chgCls(c.pl)}">${pct(c.plPct)}</div></span></div>`).join('') : '<div class="empty" style="padding:14px">Closed trades show here once you log or import sells.</div>'}</div>`;
}
async function refreshLive(quiet = true) {
  if (DEMO) return;
  lastLiveTry = Date.now();
  const a = invPick(); const src = St.liveFor(a);
  if (!src || !src.ready()) return;
  const r = await src.refresh();
  liveErr = r.error || '';
  if (view === 'invest') render();
  if (!quiet && r.error) toast(r.error);
}
function investMount() {
  const d = S.d;
  $('#addfid')?.addEventListener('click', () => { St.addAccount({ provider: 'fidelity', name: 'Fidelity' }); });
  $$('[data-inv]').forEach((b) => b.onclick = () => { invSel = b.dataset.inv; liveErr = ''; render(); refreshLive(); });
  const a = invPick(); if (!a) return;
  const pts = M.series(d, range, a); const c = M.change(pts);
  if ($('#ichart')) lineChart($('#ichart'), pts, { color: c.abs < -0.004 ? '#ff6b6b' : '#3ddc97', height: 150 });
  $$('[data-range]').forEach((b) => b.onclick = () => { range = b.dataset.range; if (!DEMO) St.saveSettings({ range }); else S.d.settings.range = range; render(); });
  $$('[data-it]').forEach((b) => b.onclick = () => { investTab = b.dataset.it; render(); });
  $$('[data-hold]').forEach((b) => b.onclick = () => holdingSheet(a, d.holdings.find((h) => h.id === b.dataset.hold)));
  $('#impfid')?.addEventListener('click', () => importSheet(a));
  $('#logtr')?.addEventListener('click', () => tradeSheet(a));
  $('#addh')?.addEventListener('click', () => holdingSheet(a));
  $('#pricehelp')?.addEventListener('click', keysSheet);
  $('#bellkey')?.addEventListener('click', keysSheet);
  $('#bellman')?.addEventListener('click', () => balanceSheet(a));
  $('#refresh').onclick = async () => {
    if (DEMO) return toast('Sample mode');
    if (St.liveFor(a)) { if (!St.liveFor(a).ready()) return keysSheet(); toast('Checking ' + a.name + '…'); return refreshLive(false); }
    if (!d.keys.finnhubKey && !d.keys.liveKey) return keysSheet();
    toast('Getting prices…'); const r = await St.refreshPrices(); toast(r.got ? `Updated ${r.got} of ${r.of} prices` : 'Prices didn\u2019t update. Check your keys.'); render();
  };
  if (St.liveFor(a)?.ready() && Date.now() - lastLiveTry > 30e3) { lastLiveTry = Date.now(); refreshLive(); }
  // live: refresh every 30 seconds while Invest is open and on screen
  clearInterval(liveTimer);
  liveTimer = setInterval(() => { if (view !== 'invest') return clearInterval(liveTimer); if (document.visibilityState === 'visible' && !document.querySelector('.sheet.show')) refreshLive(); }, 30e3);
}

// ---------- ACTIVITY ----------
let actFilter = null;
function activityHTML() {
  const d = S.d; const ev = M.timeline(d, actFilter, 400);
  const groups = []; let key = '';
  for (const e of ev) { const k = new Date(e.at).toDateString(); if (k !== key) { groups.push({ k, at: e.at, items: [] }); key = k; } groups[groups.length - 1].items.push(e); }
  const today = new Date().toDateString(), yest = new Date(Date.now() - M.DAY).toDateString();
  return `<div>${topbar('Activity')}
    <div style="display:flex;gap:6px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:none">
      <button class="chip ${!actFilter ? 'on' : ''}" data-af="">All</button>
      ${d.accounts.filter((a) => !a.archived).map((a) => `<button class="chip ${actFilter === a.id ? 'on' : ''}" data-af="${a.id}">${esc(a.name)}</button>`).join('')}
    </div>
    <div class="card sec" style="margin-top:8px">${groups.length ? groups.map((g) => `<div class="kicker day-h">${g.k === today ? 'Today' : g.k === yest ? 'Yesterday' : new Date(g.at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: new Date(g.at).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined })}</div><div class="rows">${g.items.map(evRow).join('')}</div>`).join('')
      : `<div class="empty"><div class="ill">${ic.activity}</div>Every change shows up here: money in and out, balance updates and trades.</div>`}</div></div>`;
}
function activityMount() { $$('[data-af]').forEach((b) => b.onclick = () => { actFilter = b.dataset.af || null; render(); }); bindEvRows(); }

// ---------- ACCOUNTS ----------
function accountsHTML() {
  const d = S.d; const live = d.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort); const arch = d.accounts.filter((a) => a.archived);
  const ss = sync.state;
  return `<div>${topbar('Accounts')}
  <div class="grid two" style="margin-top:6px">
    <section class="card sec">
      <div class="sec-h"><span class="kicker">Your accounts</span><button class="link" id="newacct">${'+ Add'}</button></div>
      <div class="rows">${live.map((a) => `<button class="row" data-edit="${a.id}">${markHTML(a)}<span class="mid"><span class="nm">${esc(a.name)}${!a.counts ? '<span class="tag">Not counted</span>' : ''}</span><span class="sub">${KIND_WORD[a.kind]}${lastUpdate(a) ? ' · updated ' + ago(lastUpdate(a)) : ''}</span></span><span class="rt"><div class="val">${amt(M.accountValue(a, d))}</div></span></button>`).join('')}</div>
      ${arch.length ? `<div class="note">Hidden: ${arch.map((a) => `<button class="linkish" data-edit="${a.id}">${esc(a.name)}</button>`).join(' · ')}</div>` : ''}
    </section>
    <div class="opt-list">
      <button class="opt" id="o-imp"><span class="ic">${ic.file}</span><span><b>Import a statement</b><small>Fidelity, Chase, Venmo, Cash App or any spreadsheet</small></span>${ic.chev.replace('<svg', '<svg class="chev"')}</button>
      <button class="opt" id="o-keys"><span class="ic">${ic.key}</span><span><b>Alpaca and live prices</b><small>${d.keys.liveKey ? 'Alpaca connected' : 'Connect Alpaca'} · ${d.keys.finnhubKey || d.keys.liveKey ? 'live prices on' : 'prices from your imports'}</small></span>${ic.chev.replace('<svg', '<svg class="chev"')}</button>
      <button class="opt" id="o-base"><span class="ic">${ic.refresh}</span><span><b>Reset gains</b><small>${M.baselineAt(S.d) ? 'Counting since ' + fdate(M.baselineAt(S.d)) : 'Start counting growth from today'}</small></span>${ic.chev.replace('<svg', '<svg class="chev"')}</button>
      <button class="opt" id="o-back"><span class="ic">${ic.cloud}</span><span><b>Backup</b><small>${ss.status === 'idle' ? 'Google Drive · saved ' + ago(new Date(ss.at).toISOString()) : ss.status === 'off' ? 'Only on this device right now' : ss.status === 'needs-auth' ? 'Google Drive · sign in again' : 'Google Drive · ' + ss.status}</small></span>${ic.chev.replace('<svg', '<svg class="chev"')}</button>
      <button class="opt" id="o-lock"><span class="ic">${ic.lock}</span><span><b>Lock Stack</b><small>Same passcode as The Avenue</small></span>${ic.chev.replace('<svg', '<svg class="chev"')}</button>
      <div class="note" style="padding:0 4px">Stack only tracks. It never signs in to your bank or Fidelity, never stores passwords, and can't move money or place trades.</div>
    </div>
  </div></div>`;
}
function accountsMount() {
  $$('[data-edit]').forEach((b) => b.onclick = () => editAccountSheet(St.acct(b.dataset.edit)));
  $('#newacct').onclick = () => editAccountSheet(null);
  $('#o-imp').onclick = () => importSheet();
  $('#o-keys').onclick = keysSheet;
  $('#o-back').onclick = backupSheet;
  $('#o-base').onclick = baselineSheet;
  $('#o-lock').onclick = () => (DEMO ? toast('Sample mode') : lockNow());
}

// ---------- sheets ----------
function sheet(html, mount) {
  closeSheet();
  const scrim = document.createElement('div'); scrim.className = 'scrim';
  const sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog');
  sh.innerHTML = `<div class="grab"></div><button class="icon-btn sheet-x" data-x aria-label="Close">${ic.x}</button>${html}`;
  document.body.append(scrim, sh);
  requestAnimationFrame(() => { scrim.classList.add('show'); sh.classList.add('show'); });
  scrim.onclick = closeSheet; sh.querySelector('[data-x]').onclick = closeSheet;
  mount?.(sh);
  setTimeout(() => sh.querySelector('[autofocus]')?.focus(), 320);
  return sh;
}
function closeSheet() { $$('.sheet, .scrim').forEach((n) => { n.classList.remove('show'); setTimeout(() => n.remove(), 320); }); }
const acctOptions = (sel, filter = () => true) => S.d.accounts.filter((a) => !a.archived && filter(a)).sort((a, b) => a.sort - b.sort).map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
const num = (v) => { const n = parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : null; };
const guard = (fn) => (...a) => { if (DEMO) { toast('Sample mode: nothing is saved'); closeSheet(); return; } try { fn(...a); } catch (e) { toast(e.message); } };

function addSheet() {
  const o = (id, icn, b, s) => `<button class="opt" id="${id}"><span class="ic">${icn}</span><span><b>${b}</b><small>${s}</small></span>${ic.chev.replace('<svg', '<svg class="chev"')}</button>`;
  sheet(`<h3>Add or <i>update</i></h3><p class="lede">Or type it as an update, like "got $40 cash".</p><div class="opt-list">
    ${o('a-in', ic.in, 'Money in', 'Got paid, cash gift, sold something')}
    ${o('a-out', ic.out, 'Money out', 'Spent or sent money')}
    ${o('a-bal', ic.pen, 'Update a balance', 'Type what an account shows now')}
    ${o('a-move', ic.move, 'Move money', 'Cash into Chase, Venmo to Chase')}
    ${o('a-trade', ic.trade, 'Log a trade', 'A Fidelity buy or sell')}
    ${o('a-imp', ic.file, 'Import a statement', 'CSV from Fidelity, Chase, Venmo, Cash App')}
  </div>`, (sh) => {
    sh.querySelector('#a-in').onclick = () => txSheet(null, 1);
    sh.querySelector('#a-out').onclick = () => txSheet(null, -1);
    sh.querySelector('#a-bal').onclick = () => balanceSheet(null);
    sh.querySelector('#a-move').onclick = moveSheet;
    sh.querySelector('#a-trade').onclick = () => tradeSheet(S.d.accounts.find((a) => a.kind === 'brokerage'));
    sh.querySelector('#a-imp').onclick = () => importSheet();
  });
}
function txSheet(a, sign) {
  const cash = S.d.accounts.find((x) => x.provider === 'cash');
  sheet(`<h3>${sign > 0 ? 'Money <i>in</i>' : 'Money <i>out</i>'}</h3><div class="form">
    <div class="moneyin huge"><input class="input big-in" id="t-amt" inputmode="decimal" placeholder="0.00" autofocus></div>
    <label class="field"><span>Account</span><select class="input" id="t-acct">${acctOptions(a?.id || cash?.id, (x) => x.kind !== 'brokerage' && x.kind !== 'paper')}</select></label>
    <label class="field"><span>What for</span><input class="input" id="t-note" placeholder="${sign > 0 ? 'Photo shoot, birthday money…' : 'Lunch, gas, tickets…'}"></label>
    <label class="field"><span>Date</span><input class="input" id="t-date" type="date" value="${new Date().toLocaleDateString('en-CA')}"></label>
  </div><div class="actions"><button class="btn primary" id="t-save">Save</button></div>`, (sh) => {
    sh.querySelector('#t-save').onclick = guard(() => {
      const v = num(sh.querySelector('#t-amt').value); if (!v) throw new Error('Type an amount');
      const d = sh.querySelector('#t-date').value; const at = d === new Date().toLocaleDateString('en-CA') ? new Date().toISOString() : new Date(d + 'T12:00:00').toISOString();
      St.addTx(sh.querySelector('#t-acct').value, sign * Math.abs(v), { at, description: sh.querySelector('#t-note').value.trim() || (sign > 0 ? 'Money in' : 'Money out') });
      closeSheet(); toast('Saved');
    });
  });
}
function baselineSheet() {
  const bs = S.d.settings.baselines || []; const last = bs[bs.length - 1];
  const ch = M.change(M.series(S.d, 'ALL'));
  sheet(`<h3>Reset your <i>gains</i></h3><p class="lede">Use this after setting things up or fixing a lot of balances. Your balances stay exactly as they are. The chart and the amount and percent gained start over from right now, at ${fmt(M.netWorth(S.d))}.</p>
    <div class="form">${bs.length ? `<div class="field"><span>Past resets</span><div class="rows">${bs.slice().reverse().map((b, i) => `<div class="row"><span class="mid"><span class="nm">${fdate(new Date(b.at).getTime())}</span><span class="sub">${new Date(b.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}${i === 0 ? ' · current' : ''}</span></span><span class="rt"><div class="val">${amt(b.nw)}</div></span></div>`).join('')}</div></div>` : `<div class="note">Gains right now: ${fmt(ch.abs)} since your first balances.</div>`}</div>
    <div class="actions">${last ? '<button class="btn" id="bl-undo">Undo last reset</button>' : ''}<button class="btn primary" id="bl-go">Start counting from here</button></div>`, (sh) => {
    sh.querySelector('#bl-go').onclick = () => {
      if (!sh.querySelector('#bl-go').dataset.sure) { sh.querySelector('#bl-go').dataset.sure = '1'; sh.querySelector('#bl-go').textContent = 'Tap again to reset gains to $0'; return; }
      if (DEMO) S.d.settings.baselines = [...bs, { at: new Date().toISOString(), nw: M.netWorth(S.d) }]; else St.startFromHere();
      closeSheet(); render(); toast('Gains reset. Counting from here.');
    };
    sh.querySelector('#bl-undo')?.addEventListener('click', () => { if (DEMO) S.d.settings.baselines = bs.slice(0, -1); else St.undoBaseline(); closeSheet(); render(); toast(`Back to counting from ${bs.length > 1 ? fdate(new Date(bs[bs.length - 2].at).getTime()) : 'your first balances'}`); });
  });
}
function balanceSheet(a) {
  const target = a || S.d.accounts.find((x) => !x.archived && x.kind !== 'brokerage');
  const cur = target ? M.accountValue(target, S.d) : 0;
  sheet(`<h3>Update a <i>balance</i></h3><p class="lede">Type what the account shows right now. Stack adds new money in and out from there.</p><div class="form">
    <label class="field"><span>Account</span><select class="input" id="b-acct">${acctOptions(target?.id)}</select></label>
    <div class="moneyin huge"><input class="input big-in" id="b-amt" inputmode="decimal" placeholder="${cur ? cur.toFixed(2) : '0.00'}" autofocus></div>
    ${target?.kind === 'brokerage' && S.d.holdings.some((h) => h.account_id === target.id) ? '<div class="note">This account has holdings, so its value comes from them and prices. A typed balance is used for the history chart.</div>' : ''}
    <label class="toggle"><span><b>Fixing it, not a gain</b><div class="note" style="margin:2px 0 0">Changes the balance without counting it as money gained or lost.</div></span><input type="checkbox" id="b-corr" ${(target && !St.hasCheckpoint(target.id)) ? 'checked' : ''}></label>
  </div><div class="actions"><button class="btn primary" id="b-save">Save balance</button></div>`, (sh) => {
    const sel = sh.querySelector('#b-acct'), cb = sh.querySelector('#b-corr');
    sel.addEventListener('change', () => { cb.checked = !St.hasCheckpoint(sel.value); });
    sh.querySelector('#b-save').onclick = guard(() => { const v = num(sh.querySelector('#b-amt').value); if (v == null) throw new Error('Type a balance'); St.setBalance(sel.value, v, { correction: cb.checked }); closeSheet(); toast(cb.checked ? 'Balance fixed, not counted as a gain' : 'Balance saved'); });
  });
}
function setupSheet() {
  const list = S.d.accounts.filter((a) => !a.archived && a.kind !== 'paper').sort((a, b) => a.sort - b.sort);
  sheet(`<h3>Your <i>balances</i></h3><p class="lede">Fill in what you know. Leave any blank and add it later.</p><div class="form">
    ${list.map((a) => `<label class="field"><span style="display:flex;align-items:center;gap:8px">${markHTML(a, true)} ${esc(a.name)}</span><div class="moneyin"><input class="input" inputmode="decimal" data-sb="${a.id}" placeholder="0.00"></div></label>`).join('')}
    <label class="toggle"><span><b>Starting balances, not gains</b><div class="note" style="margin:2px 0 0">Changes the balance without counting it as money gained or lost.</div></span><input type="checkbox" id="sb-corr" ${true ? 'checked' : ''}></label>
  </div><div class="actions"><button class="btn primary" id="sb-save">Save</button></div><div class="note">Fidelity: type its total for now, or import a positions file on the Invest tab to see every ETF and fund.</div>`, (sh) => {
    sh.querySelector('#sb-save').onclick = guard(() => { let n = 0; const corr = sh.querySelector('#sb-corr').checked; $$('[data-sb]', sh).forEach((i) => { const v = num(i.value); if (v != null) { St.setBalance(i.dataset.sb, v, { correction: corr }); n++; } }); closeSheet(); toast(n ? `Saved ${n} balance${n > 1 ? 's' : ''}` : 'Nothing to save'); });
  });
}
function moveSheet() {
  const cash = S.d.accounts.find((x) => x.provider === 'cash'), chase = S.d.accounts.find((x) => x.provider === 'chase');
  const f = (x) => x.kind !== 'paper';
  sheet(`<h3>Move <i>money</i></h3><p class="lede">For money that goes between your own accounts, so it doesn't count twice.</p><div class="form">
    <div class="moneyin huge"><input class="input big-in" id="m-amt" inputmode="decimal" placeholder="0.00" autofocus></div>
    <div class="two"><label class="field"><span>From</span><select class="input" id="m-from">${acctOptions(cash?.id, f)}</select></label><label class="field"><span>To</span><select class="input" id="m-to">${acctOptions(chase?.id, f)}</select></label></div>
  </div><div class="actions"><button class="btn primary" id="m-save">Move</button></div>`, (sh) => {
    sh.querySelector('#m-save').onclick = guard(() => {
      const v = num(sh.querySelector('#m-amt').value); const a = sh.querySelector('#m-from').value, b = sh.querySelector('#m-to').value;
      if (!v) throw new Error('Type an amount'); if (a === b) throw new Error('Pick two different accounts');
      St.addTx(a, -Math.abs(v), { kind: 'transfer', description: 'To ' + St.acct(b).name }); St.addTx(b, Math.abs(v), { kind: 'transfer', description: 'From ' + St.acct(a).name });
      closeSheet(); toast('Moved');
    });
  });
}
function tradeSheet(f) {
  if (!f) return toast('Add your Fidelity account first');
  sheet(`<h3>Log a <i>trade</i></h3><p class="lede">This only records it in Stack. Nothing is bought or sold.</p><div class="form">
    <div class="seg" id="tr-side" style="align-self:start"><button data-s="buy" class="on">Bought</button><button data-s="sell">Sold</button></div>
    <div class="two"><label class="field"><span>Symbol</span><input class="input" id="tr-sym" placeholder="NVDA" autocapitalize="characters" autofocus></label><label class="field"><span>Shares</span><input class="input" id="tr-q" inputmode="decimal" placeholder="2"></label></div>
    <div class="two"><label class="field"><span>Price per share</span><div class="moneyin"><input class="input" id="tr-p" inputmode="decimal" placeholder="131.20"></div></label><label class="field"><span>Date</span><input class="input" id="tr-d" type="date" value="${new Date().toLocaleDateString('en-CA')}"></label></div>
    <div class="seg" id="tr-b" style="align-self:start"><button data-b="swing" class="on">Swing trade</button><button data-b="long">Long-term</button></div>
  </div><div class="actions"><button class="btn primary" id="tr-save">Log trade</button></div>`, (sh) => {
    let side = 'buy', bucket = 'swing';
    $$('#tr-side button', sh).forEach((b) => b.onclick = () => { side = b.dataset.s; $$('#tr-side button', sh).forEach((x) => x.classList.toggle('on', x === b)); });
    $$('#tr-b button', sh).forEach((b) => b.onclick = () => { bucket = b.dataset.b; $$('#tr-b button', sh).forEach((x) => x.classList.toggle('on', x === b)); });
    sh.querySelector('#tr-save').onclick = guard(() => {
      doAction('stack.log_trade', { symbol: sh.querySelector('#tr-sym').value.trim(), side, quantity: num(sh.querySelector('#tr-q').value), price: num(sh.querySelector('#tr-p').value), date: sh.querySelector('#tr-d').value, bucket, account: f.name })
        .then((r) => { if (r.ok) closeSheet(); toast(r.ok ? r.say.split('.')[0] : r.say); });
    });
  });
}
function holdingSheet(f, h = null) {
  const types = [['etf', 'ETF'], ['index_fund', 'Index fund'], ['stock', 'Stock'], ['mutual_fund', 'Fund'], ['money_market', 'Cash / money market']];
  sheet(`<h3>${h ? esc(h.symbol) : 'Add a <i>holding</i>'}</h3><div class="form">
    <div class="two"><label class="field"><span>Symbol</span><input class="input" id="h-sym" value="${esc(h?.symbol || '')}" placeholder="VOO" autocapitalize="characters"></label><label class="field"><span>Shares</span><input class="input" id="h-q" inputmode="decimal" value="${h ? +h.quantity : ''}" placeholder="3.5"></label></div>
    <label class="field"><span>Name</span><input class="input" id="h-n" value="${esc(h?.name || '')}" placeholder="Vanguard S&P 500 ETF"></label>
    <div class="two"><label class="field"><span>Total paid</span><div class="moneyin"><input class="input" id="h-c" inputmode="decimal" value="${h?.cost_basis ?? ''}" placeholder="1,700"></div></label><label class="field"><span>Price now</span><div class="moneyin"><input class="input" id="h-p" inputmode="decimal" value="${h ? (M.priceOf(h.symbol, S.d.prices, h) ?? '') : ''}" placeholder="553.10"></div></label></div>
    <label class="field"><span>Type</span><select class="input" id="h-t">${types.map(([k, l]) => `<option value="${k}" ${(h?.asset_type || 'etf') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="seg" id="h-b" style="align-self:start"><button data-b="long" class="${h?.bucket !== 'swing' ? 'on' : ''}">Long-term</button><button data-b="swing" class="${h?.bucket === 'swing' ? 'on' : ''}">Swing</button></div>
  </div><div class="actions">${h ? `<button class="btn danger" id="h-del">${ic.trash}Remove</button>` : ''}<button class="btn primary" id="h-save">Save</button></div>`, (sh) => {
    let bucket = h?.bucket || 'long';
    $$('#h-b button', sh).forEach((b) => b.onclick = () => { bucket = b.dataset.b; $$('#h-b button', sh).forEach((x) => x.classList.toggle('on', x === b)); });
    sh.querySelector('#h-save').onclick = guard(() => {
      const sym = sh.querySelector('#h-sym').value.trim().toUpperCase(); const q = num(sh.querySelector('#h-q').value);
      if (!sym || q == null) throw new Error('Symbol and shares, please');
      St.upsertHolding(f.id, { symbol: sym, name: sh.querySelector('#h-n').value.trim(), quantity: q, cost_basis: num(sh.querySelector('#h-c').value), last_price: num(sh.querySelector('#h-p').value), asset_type: sh.querySelector('#h-t').value, bucket });
      St.snapshotLive(); closeSheet(); toast('Saved');
    });
    sh.querySelector('#h-del')?.addEventListener('click', guard(() => { if (!confirm(`Remove ${h.symbol} from Stack?`)) return; St.remove('holdings', h.id); closeSheet(); }));
  });
}
function accountSheet(a) {
  if (!a) return;
  const d = S.d; let r = d.settings.range || '1M';
  const draw = (sh) => {
    const pts = M.series(d, r, a); const c = M.change(pts);
    sh.querySelector('#as-d').innerHTML = hasAny(a) ? delta(c.abs, c.pct, when(r, d, a)) : '';
    lineChart(sh.querySelector('#as-c'), pts, { color: a.color || '#3ddc97', height: 140 });
    $$('[data-ar]', sh).forEach((b) => b.classList.toggle('on', b.dataset.ar === r));
  };
  const isCashy = a.kind !== 'brokerage' && a.kind !== 'paper';
  sheet(`<div style="display:flex;align-items:center;gap:12px;margin:4px 0 2px">${markHTML(a)}<div><div class="kicker">${KIND_WORD[a.kind]}</div><h3 style="margin:4px 0 0">${esc(a.name)}</h3></div></div>
    <div class="big" style="font-size:38px">${bigMoney(M.accountValue(a, d))}</div>
    <div class="delta-row" id="as-d"></div>
    <div class="chartwrap" id="as-c" style="margin:10px 0 0"></div>
    <div class="ranges">${Object.keys(M.RANGES).map((k) => `<button data-ar="${k}">${k}</button>`).join('')}</div>
    <div style="display:grid;grid-template-columns:repeat(${isCashy ? 4 : 2},1fr);gap:8px;margin:14px 0 6px">
      ${isCashy ? `<button class="btn sm" id="as-in">${ic.in}In</button><button class="btn sm" id="as-out">${ic.out}Out</button>` : ''}
      <button class="btn sm" id="as-bal">${ic.pen}Balance</button><button class="btn sm" id="as-imp">${ic.file}Import</button>
    </div>
    <div class="sec-h" style="margin-top:16px"><span class="kicker">History</span><button class="link" id="as-edit">Edit account</button></div>
    <div class="rows" id="as-h">${M.timeline(d, a.id, 60).map(evRow).join('') || '<div class="empty">No history yet.</div>'}</div>`, (sh) => {
    draw(sh);
    $$('[data-ar]', sh).forEach((b) => b.onclick = () => { r = b.dataset.ar; draw(sh); });
    sh.querySelector('#as-in')?.addEventListener('click', () => txSheet(a, 1));
    sh.querySelector('#as-out')?.addEventListener('click', () => txSheet(a, -1));
    sh.querySelector('#as-bal').onclick = () => balanceSheet(a);
    sh.querySelector('#as-imp').onclick = () => (St.liveFor(a) ? keysSheet() : importSheet(a));
    sh.querySelector('#as-edit').onclick = () => editAccountSheet(a);
    bindEvRows(sh);
  });
}
function editAccountSheet(a) {
  const isNew = !a; const provs = ['chase', 'venmo', 'cashapp', 'cash', 'fidelity', 'other'];
  const COLORS = ['#3fae6a', '#4c7dff', '#63c6ff', '#a6f25c', '#e9c77b', '#ff8a5b', '#f472b6', '#b9a3ff', '#9aa3ad'];
  sheet(`<h3>${isNew ? 'Add an <i>account</i>' : esc(a.name)}</h3><div class="form">
    ${isNew ? `<label class="field"><span>Kind</span><select class="input" id="e-p">${provs.map((p) => `<option value="${p}">${p === 'other' ? 'Other bank or wallet' : PROVIDERS[p].name}</option>`).join('')}</select></label>` : ''}
    <label class="field"><span>Name</span><input class="input" id="e-n" value="${esc(a?.name || '')}" placeholder="Chase Savings"></label>
    <div class="field"><span>Color</span><div class="swatches">${COLORS.map((c) => `<button style="background:${c}" data-c="${c}" class="${(a?.color || COLORS[1]) === c ? 'on' : ''}"></button>`).join('')}</div></div>
    ${!isNew ? `<label class="toggle"><span><b>Count in net worth</b><div class="note" style="margin:2px 0 0">Turn off for money that isn\u2019t really yours.</div></span><input type="checkbox" id="e-c" ${a.counts ? 'checked' : ''}></label>` : ''}
  </div><div class="actions">${!isNew ? `<button class="btn" id="e-a">${a.archived ? 'Show again' : 'Hide'}</button>` : ''}<button class="btn primary" id="e-s">Save</button></div>`, (sh) => {
    let color = a?.color || COLORS[1];
    $$('[data-c]', sh).forEach((b) => b.onclick = () => { color = b.dataset.c; $$('[data-c]', sh).forEach((x) => x.classList.toggle('on', x === b)); });
    sh.querySelector('#e-p')?.addEventListener('change', (e) => { const p = PROVIDERS[e.target.value]; if (!sh.querySelector('#e-n').value) sh.querySelector('#e-n').value = e.target.value === 'other' ? '' : p.name; color = p.color; });
    sh.querySelector('#e-s').onclick = guard(() => {
      const name = sh.querySelector('#e-n').value.trim();
      if (isNew) { const p = sh.querySelector('#e-p').value; St.addAccount({ provider: p, name: name || PROVIDERS[p].name, color }); }
      else St.updateAccount(a.id, { name: name || a.name, color, counts: sh.querySelector('#e-c').checked });
      closeSheet(); toast('Saved');
    });
    sh.querySelector('#e-a')?.addEventListener('click', guard(() => { St.updateAccount(a.id, { archived: !a.archived }); closeSheet(); }));
  });
}
function eventSheet(table, id) {
  const map = { stack_transactions: 'transactions', stack_balances: 'balances', stack_trades: 'trades' };
  const rec = S.d[map[table]]?.find((x) => x.id === id); if (!rec) return;
  const a = St.acct(rec.account_id);
  const title = table === 'stack_trades' ? `${rec.side === 'buy' ? 'Bought' : 'Sold'} ${rec.symbol}` : table === 'stack_balances' ? 'Balance update' : (rec.description || 'Entry');
  const v = table === 'stack_trades' ? rec.quantity * rec.price : table === 'stack_balances' ? rec.balance : rec.amount;
  sheet(`<div style="display:flex;align-items:center;gap:12px">${a ? markHTML(a) : ''}<div><div class="kicker">${esc(a?.name || '')}</div><h3 style="margin:4px 0 0">${esc(title)}</h3></div></div>
    <div class="big" style="font-size:36px">${table === 'stack_transactions' && v > 0 ? '<span class="d">+</span>' : ''}${bigMoney(v)}</div>
    <table class="prev-table"><tr><td class="muted">Date</td><td>${new Date(rec.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</td></tr>
    ${table === 'stack_trades' ? `<tr><td class="muted">Shares</td><td>${+rec.quantity} at ${fmt(+rec.price)}</td></tr><tr><td class="muted">Kind</td><td>${rec.bucket === 'long' ? 'Long-term' : 'Swing trade'}</td></tr>` : ''}
    <tr><td class="muted">Added by</td><td>${({ app: 'Another app', jarvis: 'Another app', csv: 'Import', manual: 'You', prices: 'Stack' })[rec.source] || 'You'}</td></tr></table>
    <div class="actions"><button class="btn danger" id="ev-del">${ic.trash}Delete</button><button class="btn" data-x2>Done</button></div>`, (sh) => {
    sh.querySelector('[data-x2]').onclick = closeSheet;
    sh.querySelector('#ev-del').onclick = guard(() => { St.remove(table, id); closeSheet(); toast('Deleted'); });
  });
}

// ---------- import ----------
function importSheet(target = null) {
  sheet(`<h3>Import a <i>statement</i></h3><p class="lede">Download a CSV from the bank or app, then pick it here. Stack reads it on this device.</p>
    <label class="drop" id="drop"><input type="file" accept=".csv,text/csv,.txt" hidden id="file"><div class="ill" style="margin:0 auto 10px;width:44px;height:44px;border-radius:13px;display:grid;place-items:center;background:var(--bg-2);color:var(--accent)">${ic.file}</div><b>Choose a CSV file</b><div class="note" style="margin-top:4px">or drop it here</div></label>
    <div id="imp-out"></div>
    <details style="margin-top:14px"><summary class="muted" style="cursor:pointer;font-size:13.5px">Where to find each file</summary><div class="note">
      <b>Fidelity holdings:</b> fidelity.com › Positions › Download (top right of the table).<br>
      <b>Fidelity trades:</b> Activity & Orders › History › Download.<br>
      <b>Chase:</b> open the account › Download account activity › CSV.<br>
      <b>Venmo:</b> venmo.com › Statements › pick a month › Download CSV.<br>
      <b>Cash App:</b> cash.app on a computer › Activity › Statements › Export CSV.</div></details>`, (sh) => {
    const inp = sh.querySelector('#file'), drop = sh.querySelector('#drop'), out = sh.querySelector('#imp-out');
    const handle = async (file) => {
      if (!file) return;
      const rows = parseCSV(await file.text()); const kind = detect(rows); let res = read(rows, kind);
      const prov = PROVIDER[kind];
      const guess = target?.id || (prov && S.d.accounts.find((a) => a.provider === prov && !a.archived)?.id) || S.d.accounts[0].id;
      const n = { tx: res.transactions?.length || 0, tr: res.trades?.length || 0, h: res.holdings?.length || 0 };
      const sample = [...(res.holdings || []).slice(0, 5).map((h) => [h.symbol + ' · ' + (+h.quantity).toLocaleString('en-US', { maximumFractionDigits: 4 }) + ' sh', h.last_price != null ? fmt(h.quantity * h.last_price) : '']),
        ...(res.trades || []).slice(0, 4).map((t) => [`${t.side === 'buy' ? 'Bought' : 'Sold'} ${t.quantity} ${t.symbol}`, fmt(t.price)]),
        ...(res.transactions || []).slice(0, 5).map((t) => [`${new Date(t.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${t.description || ''}`, fmt(t.amount, { sign: true })])];
      out.innerHTML = `<div class="card" style="padding:14px;margin-top:14px;background:var(--bg-2)"><div class="kicker">Looks like</div><div style="font-weight:600;margin:6px 0 2px">${LABEL[kind]}</div>
        <div class="note" style="margin:0">${[n.h && `${n.h} holdings`, n.tr && `${n.tr} trades`, n.tx && `${n.tx} transactions`, res.checkpoint && `balance ${fmt(res.checkpoint.balance)}`].filter(Boolean).join(' · ') || 'Nothing Stack could read. Try another file.'}</div>
        <table class="prev-table">${sample.map(([l, r]) => `<tr><td>${esc(l)}</td><td>${r}</td></tr>`).join('')}</table>
        ${(res.notes || []).map((x) => `<div class="note">${esc(x)}</div>`).join('')}</div>
        <label class="field" style="margin-top:12px"><span>Put it in</span><select class="input" id="imp-acct">${acctOptions(guess, (a) => a.kind !== 'paper')}</select></label>
        <div class="actions"><button class="btn primary" id="imp-go" ${n.tx + n.tr + n.h || res.checkpoint ? '' : 'disabled'}>Import</button></div>`;
      out.querySelector('#imp-go').onclick = guard(() => { const r = St.importInto(out.querySelector('#imp-acct').value, res); closeSheet(); toast([r.hold && `${r.hold} holdings`, r.tr && `${r.tr} trades`, r.tx && `${r.tx} entries`].filter(Boolean).join(', ') + (r.dup ? ` · ${r.dup} already there` : '') || 'Nothing new'); });
    };
    inp.onchange = () => handle(inp.files[0]);
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); handle(e.dataTransfer.files[0]); });
  });
}

// ---------- keys: Alpaca + live prices (stored on this device only) ----------
function keysSheet() {
  const k = S.d.keys;
  sheet(`<h3>Alpaca and <i>live prices</i></h3><p class="lede">Keys stay on this device. They're never synced, backed up or put in a repo, and Stack only reads with them.</p>
    <div class="kicker" style="margin:6px 0 10px">Your Alpaca account (real money)</div><div class="form">
      <label class="field"><span>API key ID</span><input class="input" id="k-ak" value="${esc(k.liveKey || '')}" placeholder="AK…" autocomplete="off" spellcheck="false"></label>
      <label class="field"><span>Secret key</span><input class="input" id="k-as" type="password" value="${esc(k.liveSecret || '')}" placeholder="Paste from Alpaca" autocomplete="off"></label>
      <div class="note" style="margin:0">On alpaca.markets, switch to your live account, then open API keys and make a new key. Alpaca keys can trade, which is why this one stays only on this device. Stack itself only reads your balance, positions and past trades with it. The same key gives free live prices too.</div>
    </div>
    <div class="kicker" style="margin:20px 0 10px">Live prices without Alpaca (optional)</div>
    <label class="field"><span>Finnhub free key</span><input class="input" id="k-fh" value="${esc(k.finnhubKey || '')}" placeholder="From finnhub.io (free account)" autocomplete="off" spellcheck="false"></label>
    <div class="actions"><button class="btn primary" id="k-save">Save and check</button></div>
    <div class="note" id="k-out"></div>`, (sh) => {
    sh.querySelector('#k-save').onclick = async () => {
      if (DEMO) return toast('Sample mode: nothing is saved');
      await St.saveKeys({ liveKey: sh.querySelector('#k-ak').value.trim(), liveSecret: sh.querySelector('#k-as').value.trim(), finnhubKey: sh.querySelector('#k-fh').value.trim(), alpacaKey: '', alpacaSecret: '' });
      const o = sh.querySelector('#k-out'); o.textContent = 'Checking…';
      const b = S.d.keys.liveKey ? await St.refreshAlpaca() : null; const p = await St.refreshPrices();
      o.textContent = [b ? (b.error || 'Alpaca connected.') : '', p.of ? (p.got ? `Live prices: ${p.got} of ${p.of}.` : 'Prices didn\u2019t come through.') : ''].filter(Boolean).join(' ') || 'Saved.';
      render();
    };
  });
}

// ---------- backup ----------
function backupSheet() {
  const cid = google.clientId(); const ss = sync.state;
  sheet(`<h3><i>Backup</i></h3><p class="lede">Your Stack lives on this device. Turn on Google Drive to keep a private copy in your own Drive (a hidden app folder only the Hideaway apps can see) and to see it on your other devices.</p>
    <div class="opt-list">
      ${cid ? `<button class="opt" id="bk-g"><span class="ic">${ic.cloud}</span><span><b>${google.connected('drive') ? 'Google Drive · ' + esc(google.email('drive') || 'connected') : 'Connect Google Drive'}</b><small>${ss.status === 'idle' ? 'Saved ' + ago(new Date(ss.at).toISOString()) : ss.status === 'needs-auth' ? 'Tap to sign in again' : google.connected('drive') ? 'Tap to sync now' : 'Free, uses your own Drive'}</small></span></button>` : `<div class="note" style="margin:0 0 6px">Google Drive backup turns on once the Hideaway's Google setup is done. It's one setup for all your Hideaway apps: do it in Docket's Settings (or send the client ID to Claude), and Stack picks it up. One sign-in in any Hideaway app connects Stack on this browser too.</div>`}
      <button class="opt" id="bk-x"><span class="ic">${ic.file}</span><span><b>Save a backup file</b><small>Everything in Stack, as one file you keep</small></span></button>
      <label class="opt"><input type="file" hidden id="bk-i" accept=".json,application/json"><span class="ic">${ic.refresh}</span><span><b>Restore from a file</b><small>Adds anything newer from a Stack backup</small></span></label>
    </div><div class="note">Keys for Alpaca and prices are never in backups.</div>`, (sh) => {
    sh.querySelector('#bk-g')?.addEventListener('click', () => { if (DEMO) return toast('Sample mode'); if (!google.token('drive')) return google.connect('drive'); sync.now().then(() => { toast('Synced'); closeSheet(); }); });
    sh.querySelector('#bk-x').onclick = async () => {
      if (DEMO) return toast('Sample mode');
      const dump = await store.exportAll(); dump.rows = dump.rows.filter((r) => r.col.startsWith('stack.')); dump.app = 'hideaway-stack';
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(dump)], { type: 'application/json' }));
      a.download = `stack-backup-${new Date().toLocaleDateString('en-CA')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };
    sh.querySelector('#bk-i').onchange = async (e) => {
      if (DEMO) return toast('Sample mode');
      try { const dump = JSON.parse(await e.target.files[0].text()); dump.rows = (dump.rows || []).filter((r) => String(r.col).startsWith('stack.')); const n = await store.importAll(dump); await reload(); toast(n ? 'Restored' : 'Nothing newer in that file'); closeSheet(); }
      catch { toast('That file is not a Stack backup'); }
    };
  });
}

function switchSheet() {
  sheet(`<div class="kicker">The Hideaway</div><h3 style="margin-bottom:16px">Your <i>apps</i></h3>
    <div class="hw-switch">${APPS.map((a) => `<a href="${a.url}" class="${a.id === 'stack' ? 'on' : ''}"><span class="ic" style="background:${a.color}1f;border:1px solid ${a.color}55;display:grid;place-items:center;color:${a.color};font:500 17px var(--serif)">${a.name[0]}</span><span><b>${a.name}</b><small>${a.tag}</small></span></a>`).join('')}
    <a href="${HIDEAWAY.avenue}"><span class="ic" style="background:#e9c77b1f;border:1px solid #e9c77b55;display:grid;place-items:center;color:#e9c77b;font:500 17px var(--serif)">A</span><span><b>The Avenue</b><small>All your apps</small></span></a></div>`);
}

// ---------- one way to change things: Stack's shared actions ----------
async function doAction(type, payload, said = null) {
  try {
    if (DEMO) { const r = await kitApply(memStore(), { type, payload, said, source: 'stack' }); render(); return { ok: true, say: r.say || 'Done' }; }
    await St.saved();
    const rec = await act(type, payload, said, 'stack');
    await reload();
    return rec.status === 'applied' ? { ok: true, say: rec.result?.say || 'Done' } : { ok: false, say: rec.error || 'That didn\u2019t work' };
  } catch (e) { return { ok: false, say: e.message }; }
}
const ctxNames = () => ({ wish: S.d.wishlist.filter((w) => w.status !== 'bought').map((w) => w.name), sell: S.d.sell.filter((x) => x.status !== 'sold').map((x) => x.name) });
const HINT = 'Try "got $40 cash", "Chase is 842", "add AirPods Max to my wishlist for 549", "sold my PS5 for 250"';

// Typed update -> change. Every update is kept as a little conversation.
async function sendUpdate(text) {
  const t = String(text || '').trim(); if (!t) return null;
  const lk = t.match(/^(?:add\s+)?(https:\/\/\S+)(?:\s+to\s+(?:my\s+)?wish\s?list)?$/i);
  if (lk) { wishSheet(null, { url: lk[1] }); return null; }
  const a = parseSay(t, ctxNames());
  let reply, ok = false;
  if (!a) reply = 'I didn\u2019t catch a change in that. ' + HINT + '.';
  else { const [type, p] = fromSay(a); const r = await doAction(type, p, t); reply = r.say; ok = r.ok; }
  const rec = { id: St.uid(), text: t, reply, ok, at: new Date().toISOString() };
  if (DEMO) S.d.updates.push(rec); else { await store.put('stack.updates', rec); S.d.updates.push(rec); }
  return rec;
}
function bindSay(inp, btn, prev, after) {
  if (!inp) return;
  const show = () => {
    const a = parseSay(inp.value, ctxNames());
    btn.disabled = !inp.value.trim();
    if (!prev) return;
    prev.className = 'say-prev' + (inp.value.trim() ? ' show' : '') + (inp.value.trim() && !a ? ' err' : '');
    prev.innerHTML = a ? `<span>${esc(describe(a))}</span>` : `<span class="muted">${esc(HINT)}</span>`;
  };
  inp.addEventListener('input', show);
  const go = async () => { const v = inp.value; if (!v.trim()) return; inp.value = ''; show(); const r = await sendUpdate(v); if (r) { after ? after(r) : toast(r.reply); } };
  btn.onclick = go; inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
}

// ---------- UPDATES (chat-style log) ----------
function updatesHTML() {
  const ups = S.d.updates.slice().sort((a, b) => (a.at > b.at ? 1 : -1)).slice(-80);
  const day = (iso) => new Date(iso).toDateString();
  let last = '';
  const bubbles = ups.map((u) => { const d = day(u.at); const h = d !== last ? `<div class="u-day">${d === new Date().toDateString() ? 'Today' : fdate(new Date(u.at).getTime())}</div>` : ''; last = d;
    return `${h}<div class="u-me">${esc(u.text)}</div><div class="u-bot ${u.ok ? '' : 'miss'}"><span class="u-av">${LOGO}</span><span>${esc(u.reply)}</span></div>`; }).join('');
  return `<div class="updates">${topbar('Updates', `<button class="icon-btn" data-add aria-label="More ways to add">${ic.plus}</button>`)}
    <div class="u-log" id="ulog">${bubbles || `<div class="u-bot"><span class="u-av">${LOGO}</span><span>Tell me what changed and I'll update your numbers. Money in or out, a balance, something for your wishlist, or something you sold.</span></div>`}</div>
    <div class="u-chips">${['got $40 cash', 'Chase is ', 'add  to my wishlist for ', 'sold my  for '].map((c) => `<button class="chip" data-chip="${esc(c)}">${esc(c.replace(/ {2}/g, ' … ').replace(/ $/, ' …'))}</button>`).join('')}</div>
    <div class="u-bar"><div class="say">${ic.say}<input id="uin" placeholder="Type an update" autocomplete="off" enterkeyhint="send"><button class="btn sm primary" id="ugo" disabled aria-label="Send">${ic.send}</button></div><div class="say-prev" id="uprev"></div></div></div>`;
}
function updatesMount() {
  const log = $('#ulog'); const scroll = () => { window.scrollTo({ top: document.body.scrollHeight }); log.scrollTop = log.scrollHeight; };
  setTimeout(scroll, 30);
  const inp = $('#uin');
  bindSay(inp, $('#ugo'), $('#uprev'), () => { render(); setTimeout(() => { scroll(); $('#uin')?.focus(); }, 40); });
  $$('[data-chip]').forEach((b) => b.onclick = () => { const c = b.dataset.chip; inp.value = c.replace(/ {2}/, ' '); inp.focus(); const i = c.indexOf('  '); const pos = i >= 0 ? i + 1 : inp.value.length; inp.setSelectionRange(pos, pos); inp.dispatchEvent(new Event('input')); });
}

// ---------- LISTS: wishlist + purge ----------
let listTab = 'wish';
const spendable = () => S.d.accounts.filter((a) => !a.archived && a.counts && ['bank', 'wallet', 'cash'].includes(a.kind)).reduce((s, a) => s + Math.max(0, M.accountValue(a, S.d)), 0);
const PRI = { high: ['High', 'bad'], medium: ['Medium', 'warn'], low: ['Low', 'muted'] };
const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/[^\s'"<>]+$/.test(u) ? u : null);
const thumb = (x, icn) => (!x.photo && safeUrl(x.image))
  ? (safeUrl(x.url) ? `<a class="thumb pv" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(x.name || 'product')}">` : '<span class="thumb pv">') + `<img src="${esc(x.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-ph="${esc((x.name || '?').slice(0, 1).toUpperCase())}">` + (safeUrl(x.url) ? '</a>' : '</span>')
  : x.photo ? `<span class="thumb" style="background-image:url('${x.photo.replace(/'/g, '')}')"></span>` : `<span class="thumb ph">${esc((x.name || '?').slice(0, 1).toUpperCase())}</span>`;

// Product link preview: a free public preview service reads the page (browsers can't read other sites directly).
// Only the product link goes out; the image stays a link saved on this device.
async function linkPreview(url) {
  if (!safeUrl(url)) return null;
  try {
    const q = new URLSearchParams({ url, 'data.p1.selector': 'meta[property="product:price:amount"]', 'data.p1.attr': 'content', 'data.p2.selector': 'meta[property="og:price:amount"]', 'data.p2.attr': 'content', 'data.p3.selector': '[itemprop="price"]', 'data.p3.attr': 'content', 'data.brand.selector': 'meta[property="og:site_name"]', 'data.brand.attr': 'content' });
    const r = await fetch('https://api.microlink.io/?' + q, { headers: { accept: 'application/json' } });
    if (!r.ok) return null; const j = await r.json(); if (j.status !== 'success' || !j.data) return null;
    const d = j.data; const img = safeUrl(d.image?.url) || safeUrl(d.logo?.url && d.image?.url) || null;
    let title = String(d.title || '').replace(/\s+/g, ' ').trim();
    title = title.replace(/\s*[|·–—-]\s*(Amazon\.com|Amazon|Best Buy|Target|Walmart\.com|Walmart|Nike\.com|Apple|eBay)\b.*$/i, '').replace(/^Amazon\.com\s*:\s*/i, '');
    if (title.length > 70) title = title.slice(0, 70).replace(/[\s,;:.-]+\S*$/, '') + '…';
    const metaP = [d.p1, d.p2, d.p3].map((x) => parseFloat(String(x ?? '').replace(/[^\d.]/g, ''))).find((x) => Number.isFinite(x) && x > 0);
    const m = `${d.title || ''} ${d.description || ''}`.match(/\$\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)/);
    const price = metaP ?? (m ? +m[1].replace(/,/g, '') : null);
    return { image: img, title: title || null, price: price != null ? Math.round(price * 100) / 100 : null, site: d.brand || d.publisher || new URL(url).hostname.replace(/^www\./, '') };
  } catch { return null; }
}
let previewBusy = false;
async function backfillPreviews() {
  if (previewBusy || DEMO) return; previewBusy = true;
  try {
    const todo = S.d.wishlist.filter((w) => w.status !== 'bought' && safeUrl(w.url) && !w.image && !w.photo && !w.preview_at).slice(0, 3);
    for (const w of todo) { const pv = await linkPreview(w.url); await putRec('stack.wishlist', { ...w, image: pv?.image || null, site: pv?.site || w.site || null, preview_at: new Date().toISOString() }); }
  } finally { previewBusy = false; }
}
document.addEventListener('error', (e) => { const im = e.target; if (im?.tagName === 'IMG' && im.closest('.thumb.pv')) { const th = im.closest('.thumb'); th.classList.remove('pv'); th.classList.add('ph'); th.textContent = im.dataset.ph || '?'; } }, true);

function listsHTML() {
  const cash = spendable();
  const wants = S.d.wishlist.filter((w) => w.status !== 'bought').sort((a, b) => ({ high: 0, medium: 1, low: 2 }[a.priority] - { high: 0, medium: 1, low: 2 }[b.priority]) || ((a.price ?? 1e12) - (b.price ?? 1e12)));
  const bought = S.d.wishlist.filter((w) => w.status === 'bought').sort((a, b) => (a.bought_at < b.bought_at ? 1 : -1));
  const wTotal = wants.reduce((s, w) => s + (w.price || 0), 0);
  const items = S.d.sell.filter((x) => x.status !== 'sold').sort((a, b) => (b.value || 0) - (a.value || 0));
  const active = items.filter((x) => x.status !== 'donated' && x.status !== 'kept');
  const sold = S.d.sell.filter((x) => x.status === 'sold').sort((a, b) => (a.sold_at < b.sold_at ? 1 : -1));
  const expect = active.reduce((s, x) => s + (x.value || 0), 0), made = sold.reduce((s, x) => s + (x.sold_price || 0), 0);
  const head = listTab === 'wish'
    ? `<section class="hero"><div class="kicker">Wishlist total</div><div class="big">${bigMoney(wTotal)}</div>
       <div class="delta-row"><span class="when">${wants.length} thing${wants.length === 1 ? '' : 's'} · ${cash > 0 && wTotal ? `${Math.round((wTotal / cash) * 100)}% of the ${fmt(cash, { cents: false })} you have in cash and banks` : 'add balances to compare with your cash'}</span></div>
       ${wTotal && cash ? `<div class="bar wide"><i style="width:${Math.min(100, (cash / wTotal) * 100).toFixed(1)}%;background:var(--accent)"></i></div><div class="note">${cash >= wTotal ? 'You could cover the whole list today.' : `${fmt(wTotal - cash)} more covers everything.`}</div>` : ''}</section>`
    : `<section class="hero"><div class="kicker">Could bring in</div><div class="big">${bigMoney(expect)}</div>
       <div class="delta-row"><span class="when">${active.length} thing${active.length === 1 ? '' : 's'} to get rid of${made ? ` · <span class="up amt">${fmt(made)}</span> made from sales so far` : ''}</span></div></section>`;
  const wishCard = (w) => { const can = w.price && cash >= w.price; const [pl, pc] = PRI[w.priority] || PRI.medium;
    return `<div class="li-card" data-wedit="${w.id}">${thumb(w)}<div class="mid"><div class="nm">${esc(w.name)}</div>
      <div class="sub"><span class="pri ${pc}">${pl}</span>${w.site ? ` · ${esc(w.site)}` : ''}${w.price && cash ? ` · ${can ? '<span class="up">you can cover it</span>' : `${Math.round((w.price / cash) * 100)}% of your cash`}` : ''}</div>
      <div class="li-acts"><button class="btn sm primary" data-buy="${w.id}">${ic.bag}Buy</button><button class="btn sm ghost" data-wrm="${w.id}">Remove</button>${w.url && !(safeUrl(w.image) && !w.photo) ? `<a class="btn sm ghost" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${ic.link}</a>` : ''}</div></div>
      <div class="rt"><div class="val">${w.price != null ? amt(w.price) : '<span class="faint">No price</span>'}</div></div></div>`; };
  const sellCard = (x) => `<div class="li-card ${x.status === 'donated' || x.status === 'kept' ? 'dim' : ''}" data-sedit="${x.id}">${thumb(x)}<div class="mid"><div class="nm">${esc(x.name)}</div>
      <div class="sub">${({ deciding: 'Not listed yet', listed: 'Listed' + (x.where ? ' on ' + esc(x.where) : ''), donated: 'Donated', kept: 'Keeping it' })[x.status] || ''}</div>
      <div class="li-acts">${x.status === 'donated' || x.status === 'kept' ? '' : `<button class="btn sm primary" data-sold="${x.id}">${ic.tag}Sold</button>`}<button class="btn sm ghost" data-sdel="${x.id}">Delete</button></div></div>
      <div class="rt"><div class="val">${x.value != null ? amt(x.value) : '<span class="faint">No value</span>'}</div><div class="chg flatc">${x.value != null ? 'est.' : ''}</div></div></div>`;
  return `<div>${topbar('Lists')}
    <div class="seg" id="ltab" style="margin:4px 0 6px"><button data-lt="wish" class="${listTab === 'wish' ? 'on' : ''}">Wishlist</button><button data-lt="sell" class="${listTab === 'sell' ? 'on' : ''}">Purge</button></div>
    <div class="grid two" style="margin-top:8px">
      <div>${head}<button class="btn primary" id="ladd" style="margin-top:14px">${ic.plus}${listTab === 'wish' ? 'Add to wishlist' : 'Add something to get rid of'}</button></div>
      <section class="card sec">
        ${listTab === 'wish'
          ? `<div class="rows">${wants.map(wishCard).join('') || `<div class="empty"><div class="ill">${ic.bag}</div>Things you want to buy go here, with what they cost next to your cash.<br>Type "add AirPods Max to my wishlist for 549" in Updates, or tap Add.</div>`}</div>
             ${bought.length ? `<div class="sec-h" style="margin-top:16px"><span class="kicker">Bought</span></div><div class="rows">${bought.slice(0, 20).map((w) => `<div class="li-card dim">${thumb(w)}<div class="mid"><div class="nm">${esc(w.name)}</div><div class="sub">Bought ${w.bought_at ? fdate(new Date(w.bought_at).getTime()) : ''}</div></div><div class="rt"><div class="val">${w.bought_price != null ? amt(w.bought_price) : ''}</div></div></div>`).join('')}</div>` : ''}`
          : `<div class="rows">${items.map(sellCard).join('') || `<div class="empty"><div class="ill">${ic.tag}</div>Things you want to sell or give away go here.<br>Type "get rid of my old PS5, worth 250" in Updates, or tap Add.</div>`}</div>
             ${sold.length ? `<div class="sec-h" style="margin-top:16px"><span class="kicker">Sold</span><span class="num up amt" style="font-size:13px">${fmt(made)}</span></div><div class="rows">${sold.slice(0, 20).map((x) => `<div class="li-card dim">${thumb(x)}<div class="mid"><div class="nm">${esc(x.name)}</div><div class="sub">Sold ${x.sold_at ? fdate(new Date(x.sold_at).getTime()) : ''}</div></div><div class="rt"><div class="val up">${amt(x.sold_price || 0)}</div></div></div>`).join('')}</div>` : ''}`}
      </section>
    </div></div>`;
}
function listsMount() {
  $$('[data-lt]').forEach((b) => b.onclick = () => { listTab = b.dataset.lt; render(); });
  $('#ladd').onclick = () => (listTab === 'wish' ? wishSheet() : sellSheet());
  const stop = (e) => e.stopPropagation();
  $$('[data-buy]').forEach((b) => b.onclick = (e) => { stop(e); buySheet(S.d.wishlist.find((w) => w.id === b.dataset.buy)); });
  $$('[data-wrm]').forEach((b) => b.onclick = async (e) => { stop(e); const w = S.d.wishlist.find((x) => x.id === b.dataset.wrm); if (!confirm(`Take ${w.name} off your wishlist?`)) return; toast((await doAction('stack.wish_remove', { id: w.id })).say); });
  $$('[data-sold]').forEach((b) => b.onclick = (e) => { stop(e); soldSheet(S.d.sell.find((x) => x.id === b.dataset.sold)); });
  $$('[data-sdel]').forEach((b) => b.onclick = async (e) => { stop(e); const x = S.d.sell.find((y) => y.id === b.dataset.sdel); if (!confirm(`Delete ${x.name} from this list?`)) return; await removeRec('stack.sell', x.id); toast('Deleted'); });
  $$('.li-card a').forEach((a) => a.addEventListener('click', stop));
  $$('[data-wedit]').forEach((c) => c.onclick = () => wishSheet(S.d.wishlist.find((w) => w.id === c.dataset.wedit)));
  $$('[data-sedit]').forEach((c) => c.onclick = () => sellSheet(S.d.sell.find((x) => x.id === c.dataset.sedit)));
  if (listTab === 'wish') backfillPreviews();
}
async function removeRec(col, id) { if (DEMO) { const k = col === 'stack.sell' ? 'sell' : 'wishlist'; S.d[k] = S.d[k].filter((x) => x.id !== id); render(); return; } await St.saved(); await store.del(col, id); await reload(); }
async function putRec(col, rec) { if (DEMO) { await memStore().put(col, rec); render(); return; } await St.saved(); await store.put(col, rec); await reload(); }

// shrink a photo to a small square-ish webp so it syncs cheaply
function shrink(file, max = 360) {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); res(c.toDataURL('image/webp', 0.78)); }; img.onerror = rej; img.src = URL.createObjectURL(file); });
}
function photoField(cur) {
  return `<label class="photo-pick" id="ph">${cur ? `<span class="thumb lg" style="background-image:url('${cur.replace(/'/g, '')}')"></span>` : `<span class="thumb lg ph">${ic.camera}</span>`}<span><b>${cur ? 'Change photo' : 'Add a photo'}</b><small>Optional</small></span><input type="file" accept="image/*" hidden id="ph-in"></label>`;
}
function bindPhoto(sh, holder) { sh.querySelector('#ph-in').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; holder.photo = await shrink(f); sh.querySelector('#ph .thumb').outerHTML = `<span class="thumb lg" style="background-image:url('${holder.photo}')"></span>`; }; }

function wishSheet(w = null, pre = {}) {
  const hold = { photo: w?.photo || null, image: w?.image || null, site: w?.site || null };
  sheet(`<h3>${w ? esc(w.name) : 'Add to your <i>wishlist</i>'}</h3><div class="form">
    <label class="field"><span>Product link</span><input class="input" id="w-u" value="${esc(w?.url || pre.url || '')}" placeholder="Paste the product link" inputmode="url" autofocus></label>
    <div class="pv-row" id="w-pv">${hold.image ? `<span class="thumb pv lg"><img src="${esc(hold.image)}" alt="" referrerpolicy="no-referrer" data-ph="?"></span><small>Photo from ${esc(hold.site || 'the link')}</small>` : ''}</div>
    <label class="field"><span>What is it</span><input class="input" id="w-n" value="${esc(w?.name || '')}" placeholder="Fills in from the link"></label>
    <div class="two"><label class="field"><span>Price</span><div class="moneyin"><input class="input" id="w-p" inputmode="decimal" value="${w?.price ?? ''}" placeholder="0.00"></div></label>
    <label class="field"><span>Store</span><input class="input" id="w-st" value="${esc(w?.site || '')}" placeholder="Fills in from the link"></label></div>
    <div class="field"><span>How much you want it</span><div class="seg" id="w-pr">${['high', 'medium', 'low'].map((k) => `<button data-p="${k}" class="${(w?.priority || 'medium') === k ? 'on' : ''}">${PRI[k][0]}</button>`).join('')}</div></div>
    ${photoField(hold.photo)}
  </div><div class="actions">${w ? `<button class="btn" id="w-rm">Remove</button>` : ''}<button class="btn primary" id="w-s">Save</button></div>`, (sh) => {
    let pri = w?.priority || 'medium';
    $$('#w-pr button', sh).forEach((b) => b.onclick = () => { pri = b.dataset.p; $$('#w-pr button', sh).forEach((x) => x.classList.toggle('on', x === b)); });
    bindPhoto(sh, hold);
    const pvBox = sh.querySelector('#w-pv'); let lastUrl = w?.url || '';
    const look = async () => {
      const u = sh.querySelector('#w-u').value.trim(); if (u === lastUrl) return; lastUrl = u;
      if (!u) { hold.image = null; pvBox.innerHTML = ''; return; }
      if (!safeUrl(u)) { pvBox.innerHTML = '<small>Links start with https://</small>'; return; }
      pvBox.innerHTML = '<span class="thumb lg ph">…</span><small>Looking up the product…</small>';
      const pv = DEMO ? null : await linkPreview(u); if (sh.querySelector('#w-u').value.trim() !== u) return;
      hold.image = pv?.image || null; hold.site = pv?.site || null;
      const n = sh.querySelector('#w-n'), pr = sh.querySelector('#w-p');
      if (pv?.title && !n.value.trim()) n.value = pv.title;
      if (pv?.price && !pr.value.trim()) pr.value = pv.price;
      const st = sh.querySelector('#w-st'); if (pv?.site && !st.value.trim()) st.value = pv.site;
      pvBox.innerHTML = hold.image ? `<span class="thumb pv lg"><img src="${esc(hold.image)}" alt="" referrerpolicy="no-referrer" data-ph="?"></span><small>Photo from ${esc(hold.site || 'the link')}${pv?.price ? ' · price found' : ''}</small>` : `<span class="thumb lg ph">${ic.bag}</span><small>${DEMO ? 'Sample mode skips the lookup.' : 'That site didn\u2019t share a photo. You can add your own below.'}</small>`;
    };
    const u0 = sh.querySelector('#w-u'); u0.addEventListener('change', look); u0.addEventListener('paste', () => setTimeout(look, 30)); u0.addEventListener('blur', look);
    if (pre.url) look();
    sh.querySelector('#w-s').onclick = async () => {
      const name = sh.querySelector('#w-n').value.trim(); if (!name) return toast('Give it a name');
      const url = sh.querySelector('#w-u').value.trim();
      if (url && !safeUrl(url)) return toast('Links start with https://');
      if (url && url !== lastUrl) await look();
      const rec = { ...(w || { status: 'wanted', created_at: new Date().toISOString(), source: 'manual' }), name, price: num(sh.querySelector('#w-p').value), priority: pri, url: url || null, photo: hold.photo, image: url ? hold.image : null, site: sh.querySelector('#w-st').value.trim() || (url ? hold.site : null), preview_at: url && lastUrl === url ? new Date().toISOString() : (w?.preview_at || null) };
      await putRec('stack.wishlist', rec); closeSheet(); toast(w ? 'Saved' : `Added ${name} to your wishlist`);
    };
    sh.querySelector('#w-rm')?.addEventListener('click', async () => { if (!confirm(`Take ${w.name} off your wishlist?`)) return; await removeRec('stack.wishlist', w.id); closeSheet(); });
  });
}
function buySheet(w) {
  const cash = S.d.accounts.find((a) => a.provider === 'cash' && !a.archived);
  sheet(`<h3>Bought <i>${esc(w.name)}</i>?</h3><p class="lede">It moves to your bought list. Stack can take what you paid out of an account too.</p><div class="form">
    <div class="moneyin huge"><input class="input big-in" id="b-p" inputmode="decimal" value="${w.price ?? ''}" placeholder="0.00"></div>
    <label class="field"><span>Paid from</span><select class="input" id="b-a"><option value="">Don't change any account</option>${acctOptions(cash?.id, (a) => ['bank', 'wallet', 'cash', 'other'].includes(a.kind))}</select></label>
    <div class="note" id="b-warn"></div>
  </div><div class="actions"><button class="btn primary" id="b-go">Mark as bought</button></div>`, (sh) => {
    const warn = () => { const id = sh.querySelector('#b-a').value; const p = num(sh.querySelector('#b-p').value) || 0; const bal = id ? M.accountValue(St.acct(id), S.d) : null;
      sh.querySelector('#b-warn').textContent = bal != null && p > bal ? `${St.acct(id).name} only shows ${fmt(bal)}, so it would go below zero.` : ''; };
    sh.querySelector('#b-a').onchange = warn; sh.querySelector('#b-p').oninput = warn; warn();
    sh.querySelector('#b-go').onclick = async () => {
      const acc = sh.querySelector('#b-a').value; const a = acc ? St.acct(acc) : null;
      const r = await doAction('stack.wish_bought', { id: w.id, price: num(sh.querySelector('#b-p').value), account: a ? a.name : undefined });
      closeSheet(); toast(r.say);
    };
  });
}
function sellSheet(x = null) {
  const hold = { photo: x?.photo || null };
  const st = [['deciding', 'Not listed'], ['listed', 'Listed'], ['donated', 'Donated'], ['kept', 'Keeping it']];
  sheet(`<h3>${x ? esc(x.name) : 'Something to <i>get rid of</i>'}</h3><div class="form">
    <label class="field"><span>What is it</span><input class="input" id="s-n" value="${esc(x?.name || '')}" placeholder="PS5" autofocus></label>
    <div class="two"><label class="field"><span>Could sell for</span><div class="moneyin"><input class="input" id="s-v" inputmode="decimal" value="${x?.value ?? ''}" placeholder="250"></div></label>
    <label class="field"><span>Where</span><input class="input" id="s-w" value="${esc(x?.where || '')}" placeholder="Facebook, eBay…"></label></div>
    ${x ? `<label class="field"><span>Status</span><select class="input" id="s-st">${st.map(([k, l]) => `<option value="${k}" ${x.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
    ${photoField(hold.photo)}
  </div><div class="actions">${x ? `<button class="btn" id="s-del">Delete</button>` : ''}<button class="btn primary" id="s-s">Save</button></div>`, (sh) => {
    bindPhoto(sh, hold);
    sh.querySelector('#s-s').onclick = async () => {
      const name = sh.querySelector('#s-n').value.trim(); if (!name) return toast('Give it a name');
      const rec = { ...(x || { status: 'deciding', created_at: new Date().toISOString(), source: 'manual' }), name, value: num(sh.querySelector('#s-v').value), where: sh.querySelector('#s-w').value.trim() || null, photo: hold.photo };
      if (x) rec.status = sh.querySelector('#s-st').value;
      await putRec('stack.sell', rec); closeSheet(); toast(x ? 'Saved' : `Added ${name}`);
    };
    sh.querySelector('#s-del')?.addEventListener('click', async () => { if (!confirm(`Delete ${x.name} from this list?`)) return; await removeRec('stack.sell', x.id); closeSheet(); });
  });
}
function soldSheet(x) {
  const cash = S.d.accounts.find((a) => a.provider === 'cash' && !a.archived);
  sheet(`<h3>Sold <i>${esc(x.name)}</i></h3><p class="lede">What did you get for it? Stack adds the money to the account you pick.</p><div class="form">
    <div class="moneyin huge"><input class="input big-in" id="sd-p" inputmode="decimal" value="${x.value ?? ''}" placeholder="0.00" autofocus></div>
    <label class="field"><span>Money went to</span><select class="input" id="sd-a">${acctOptions(cash?.id, (a) => ['bank', 'wallet', 'cash', 'other'].includes(a.kind))}</select></label>
  </div><div class="actions"><button class="btn primary" id="sd-go">Mark as sold</button></div>`, (sh) => {
    sh.querySelector('#sd-go').onclick = async () => {
      const p = num(sh.querySelector('#sd-p').value); if (!p) return toast('Type what you sold it for');
      const r = await doAction('stack.sold', { id: x.id, price: p, account: St.acct(sh.querySelector('#sd-a').value).name });
      closeSheet(); toast(r.say);
    };
  });
}

// ---------- toast ----------
function toast(msg, ms = 2600) {
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- inbox: apply pending 'stack.*' actions from the shared store ----------
let inboxBusy = false;
async function runInbox() {
  if (DEMO || inboxBusy) return; inboxBusy = true;
  try {
    await St.saved();
    let last = null;
    const n = await drainInbox('stack', async (st, a) => { const r = await kitApply(st, a); last = r; return r; });
    if (n) { await reload(); if (last?.say) toast(last.say); }
  } finally { inboxBusy = false; }
}

async function reload() { await St.load(); render(); }

// ---------- start ----------

// Snap: a Shortcut on the phone reads a balance off the bank app's screen and opens Stack with it,
// like ?snap=venmo:123.45 (several: ?snap=venmo:12.30,cashapp:40). Read once, then the link is cleaned.
const SNAP_NAMES = { venmo: 'venmo', cashapp: 'cashapp', cash: 'cash', chase: 'chase', fidelity: 'fidelity' };
function parseMoney(v) {
  let x = String(v || '').trim().replace(/[\s$,]/g, ''); let neg = false;
  if (/^\(.*\)$/.test(x)) { neg = true; x = x.slice(1, -1); }
  if (x.startsWith('-')) { neg = true; x = x.slice(1); }
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(x)) return null;
  const n = +x; return Number.isFinite(n) ? (neg ? -n : n) : null;
}
function readSnap() {
  const q = new URLSearchParams(location.search); const raw = [];
  if (q.get('snap')) raw.push(...q.get('snap').split(/[;,](?=\s*[a-z])/i));
  if (q.get('acct') && q.get('bal')) raw.push(q.get('acct') + ':' + q.get('bal'));
  if (['snap', 'acct', 'bal'].some((k) => q.has(k))) {
    ['snap', 'acct', 'bal'].forEach((k) => q.delete(k));
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
  }
  const out = [];
  for (const r of raw.slice(0, 8)) {
    const i = r.indexOf(':'); if (i < 1) continue;
    const who = SNAP_NAMES[r.slice(0, i).toLowerCase().replace(/[^a-z]/g, '')];
    out.push({ who, num: parseMoney(r.slice(i + 1)) });
  }
  return out;
}
const SNAP = DEMO ? [] : readSnap();
async function applySnap() {
  if (!SNAP.length) return;
  const done = [], bad = [];
  for (const { who, num } of SNAP) {
    const a = who && S.d.accounts.find((x) => x.provider === who && !x.archived);
    if (!a || num == null || St.liveFor(a)) { bad.push(who || 'an unknown account'); continue; }
    St.setBalance(a.id, num, { source: 'snap', note: 'From your phone' });
    done.push(`${a.name} ${fmt(num)}`);
  }
  const text = done.length ? `Snap from your phone: ${done.join(', ')}` : 'Snap from your phone';
  const reply = (done.length ? `Updated ${done.join(', ')}.` : 'Nothing updated.') + (bad.length ? ` Skipped ${bad.length === 1 ? 'one number' : bad.length + ' numbers'} Stack couldn't read.` : '');
  const rec = { id: St.uid(), text, reply, ok: done.length > 0, at: new Date().toISOString(), source: 'snap' };
  await store.put('stack.updates', rec); S.d.updates.push(rec);
  render(); toast(reply);
}

async function start() {
  if (DEMO) {
    S.demo = true; S.d = demoData(); range = S.d.settings.range; view = (location.hash.slice(1) || 'home'); if (!VIEWS.includes(view)) view = 'home';
    shell(); render(); St.on(() => render()); return;
  }
  const back = await google.handleRedirect().catch(() => null);
  await unlock({ title: 'Stack', line: 'Your net worth, on this device.', icon: 'icons/icon-192.png', onReset: async () => store.wipe() });
  await St.load();
  range = S.d.settings.range || '1M';
  view = location.hash.slice(1) || 'home'; if (!VIEWS.includes(view)) view = 'home';
  shell(); render();
  applySnap().catch(() => toast('That snap could not be saved.'));
  let t = null;
  St.on(() => { clearTimeout(t); t = setTimeout(render, 30); });
  store.on(async (cols, remote) => {
    if ([...cols].some((c) => c === 'hideaway.actions')) runInbox();
    if ((remote || !S.flushing) && [...cols].some((c) => c.startsWith('stack.'))) { await St.saved(); await reload(); }
  });
  sync.auto(['stack']);
  inbox.auto();   // Claude can add updates from the main chat through the Hideaway inbox file in Drive
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { runInbox(); St.saved().then(reload); } });
  sync.onState(() => { if (view === 'accounts') render(); });
  if (!back) google.renewIfNeeded('drive');
  runInbox();
  // fresh prices + your live Alpaca account when opened (quietly)
  if (S.d.keys.liveKey || S.d.keys.finnhubKey) { St.refreshPrices().then(() => (S.d.keys.liveKey ? St.refreshAlpaca() : null)).then(() => render()).catch(() => {}); }
  else if (S.d.holdings.length) St.snapshotLive();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}
start();
