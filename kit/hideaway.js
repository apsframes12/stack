// The Hideaway kit — one import for every Hideaway app.
//   import { store, sync, google, unlock, act, weather, toast, switcherHTML } from './kit/hideaway.js';
export { HIDEAWAY, APPS } from './config.js';
export { store, sync, uid, useDatabase } from './store.js';
export { google, NeedsGoogle, SCOPES } from './google.js';
export { unlock, lockNow, isUnlocked } from './lock.js';
export { inbox, INBOX_NAME } from './inbox.js';
import { HIDEAWAY, APPS } from './config.js';
import { store } from './store.js';

// ---- Actions: one app (or the Claude inbox) asks another to do something ----
// act('docket.add_test', { title:'Chemistry test', date:'2027-01-08', course:'AP Chemistry' }, 'I have a chem test next Friday', 'claude')
// If kit/<target>-actions.js exists in this app, it runs right away; the action is logged in
// 'hideaway.actions' either way (status applied | failed | pending). Pending ones are applied by
// the target app the next time it opens (drainInbox).
export async function act(type, payload = {}, said = null, source = 'app') {
  if (!/^[a-z]+\.[a-z_]+$/.test(type)) throw new Error('Bad action type ' + type);
  const target = type.split('.')[0];
  const rec = { target, type, payload, said, source, status: 'pending', created_at: Date.now() };
  let mod = null;
  try { mod = await import(`./${target}-actions.js`); } catch { /* that app's actions are not in this app's kit */ }
  // A module with HOME (e.g. stack-actions.js) only runs inside that app, because only that app syncs its data.
  const away = mod && mod.HOME && !location.pathname.includes('/' + mod.HOME + '/') && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (mod && mod.apply && !away) {
    try { rec.result = await mod.apply(store, { type, payload, said, source }); rec.status = 'applied'; rec.applied_at = Date.now(); }
    catch (e) { rec.status = 'failed'; rec.error = e.message || String(e); }
  }
  return store.put('hideaway.actions', rec);
}
export async function drainInbox(target, apply) {
  const rows = (await store.all('hideaway.actions')).filter((a) => a.target === target && a.status === 'pending');
  for (const a of rows.sort((x, y) => x.created_at - y.created_at)) {
    try { a.result = await apply(store, a); a.status = 'applied'; a.applied_at = Date.now(); }
    catch (e) { a.status = 'failed'; a.error = e.message || String(e); }
    await store.put('hideaway.actions', a);
  }
  return rows.length;
}

// ---- Shared settings: collection 'hideaway.settings', one record per key ----
export async function setting(key, value) {
  if (value === undefined) { const r = await store.get('hideaway.settings', key); return r ? r.value : null; }
  await store.put('hideaway.settings', { id: key, value });
  return value;
}

// ---- Weather (Open-Meteo, free, no key), cached 15 minutes ----
export async function weather(place) {
  const p = place || (await setting('home').catch(() => null)) || HIDEAWAY.home;
  const k = `hw.wx.${p.lat},${p.lon}`;
  try { const c = JSON.parse(localStorage.getItem(k) || 'null'); if (c && Date.now() - c.t < 9e5) return c.v; } catch {}
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&current=temperature_2m,apparent_temperature,weather_code,precipitation,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code,sunrise,sunset&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=8`;
  const v = await fetch(u).then((r) => r.json());
  try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), v })); } catch {}
  return v;
}
export const WX = (c) => c === 0 ? 'Clear' : c <= 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c <= 48 ? 'Fog' : c <= 57 ? 'Drizzle' : c <= 67 ? 'Rain' : c <= 77 ? 'Snow' : c <= 82 ? 'Showers' : c <= 86 ? 'Snow showers' : 'Storms';

// ---- UI helpers ----
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function switcherHTML(current) {
  const tile = (c, l) => `<span class="ic" style="background:${c}1f;border:1px solid ${c}55;color:${c}">${l}</span>`;
  return `<div class="hw-switch">${APPS.map((a) => `<a href="${a.url}" class="${a.id === current ? 'on' : ''}">${tile(a.color, a.name[0])}<span><b>${a.name}</b><small>${a.tag}</small></span></a>`).join('')}
    <a href="${HIDEAWAY.avenue}">${tile('#e9c77b', 'A')}<span><b>The Avenue</b><small>All your apps</small></span></a></div>`;
}
export function toast(msg, ms = 2400) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms);
}
