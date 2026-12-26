// Dates, times and repeating items. Everything is in the device's local time (Avy: America/Chicago).
export const DAY = 864e5;
export const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WDL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MOL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const addMin = (d, n) => new Date(+d + n * 6e4);
export const sameDay = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const dayDiff = (a, b) => Math.round((sod(b) - sod(a)) / DAY);   // b - a in days
export const startOfWeek = (d) => addDays(sod(d), -sod(d).getDay());
export const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
export const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const atTime = (day, hhmm) => { const [h, m] = hhmm.split(':').map(Number); const x = sod(day); x.setHours(h, m || 0, 0, 0); return x; };

export function fmtTime(d, short = false) {
  let h = d.getHours(); const m = d.getMinutes(); const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  if (short) return `${h}${m ? ':' + String(m).padStart(2, '0') : ''}${ap === 'PM' ? 'p' : 'a'}`;
  return `${h}${m ? ':' + String(m).padStart(2, '0') : ''} ${ap}`;
}
export const fmtRange = (a, b) => b ? `${fmtTime(a)} – ${fmtTime(b)}` : fmtTime(a);
export function fmtDay(d, now = new Date()) {
  const n = dayDiff(now, d);
  if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return WDL[d.getDay()];
  return `${WD[d.getDay()]}, ${MO[d.getMonth()]} ${d.getDate()}${d.getFullYear() !== now.getFullYear() ? ', ' + d.getFullYear() : ''}`;
}
export function fmtIn(d, now = new Date()) {
  const n = dayDiff(now, d);
  if (n === 0) return 'today'; if (n === 1) return 'tomorrow'; if (n < 0) return `${-n} day${n === -1 ? '' : 's'} ago`;
  return `in ${n} days`;
}
export function fmtDur(min) {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
}

// --- repeating items (mirrors public.docket_occurs_on in SQL) ---
export function occursOn(it, day) {
  if (!it.start_at || it.deleted_at) return false;
  const s = new Date(it.start_at); const b = sod(s); const d = sod(day);
  const r = it.recur;
  if (!r || !r.freq) {
    let e = it.end_at ? sod(new Date(it.end_at)) : b;
    if (it.end_at && !it.all_day && hm(new Date(it.end_at)) === '00:00' && e > b) e = addDays(e, -1);
    return d >= b && d <= (e > b ? e : b);
  }
  if (d < b) return false;
  if (r.until && d > fromYmd(r.until)) return false;
  if ((it.recur_skip || []).includes(ymd(d))) return false;
  const n = Math.max(1, r.interval || 1);
  const diff = dayDiff(b, d);
  if (r.freq === 'daily') return diff % n === 0;
  if (r.freq === 'weekly') {
    const days = r.days && r.days.length ? r.days : [b.getDay()];
    return days.includes(d.getDay()) && (dayDiff(startOfWeek(b), startOfWeek(d)) / 7) % n === 0;
  }
  if (r.freq === 'monthly') return d.getDate() === b.getDate() && ((d.getFullYear() * 12 + d.getMonth()) - (b.getFullYear() * 12 + b.getMonth())) % n === 0;
  if (r.freq === 'yearly') return d.getDate() === b.getDate() && d.getMonth() === b.getMonth() && (d.getFullYear() - b.getFullYear()) % n === 0;
  return false;
}

// One occurrence of an item on a day: { it, day, start, end, done, key }
export function occ(it, day) {
  const s = new Date(it.start_at);
  const d = sod(day);
  let start, end = null;
  if (!it.recur) { start = s; end = it.end_at ? new Date(it.end_at) : null; }
  else {
    start = new Date(d); start.setHours(s.getHours(), s.getMinutes(), 0, 0);
    if (it.end_at) end = new Date(+start + (new Date(it.end_at) - s));
  }
  const done = it.recur ? (it.recur_done || []).includes(ymd(d)) : !!it.done;
  return { it, day: d, start, end, done, key: `${it.id}|${ymd(d)}` };
}

// All occurrences in [from, to) (days). Multi-day single items appear once per day they cover.
export function expand(items, from, to) {
  const out = [];
  const f = sod(from), t = sod(to);
  for (const it of items) {
    if (!it.start_at || it.deleted_at || it.kind === 'note') continue;
    if (!it.recur) {
      const b = sod(new Date(it.start_at));
      let e = it.end_at ? sod(new Date(it.end_at)) : b;
      if (it.end_at && !it.all_day && hm(new Date(it.end_at)) === '00:00' && e > b) e = addDays(e, -1);
      if (e < f || b >= t) continue;
      for (let d = b < f ? f : b; d <= e && d < t; d = addDays(d, 1)) out.push(occ(it, d));
      continue;
    }
    for (let d = f; d < t; d = addDays(d, 1)) if (occursOn(it, d)) out.push(occ(it, d));
  }
  return out.sort((a, b) => (b.it.all_day - a.it.all_day) || (a.start - b.start) || a.it.title.localeCompare(b.it.title));
}

export function recurLabel(r, start) {
  if (!r || !r.freq) return 'Does not repeat';
  const n = r.interval || 1;
  const every = (u) => n === 1 ? `Every ${u}` : n === 2 ? `Every other ${u}` : `Every ${n} ${u}s`;
  let s;
  if (r.freq === 'daily') s = n === 1 ? 'Every day' : `Every ${n} days`;
  else if (r.freq === 'weekly') {
    const days = (r.days && r.days.length ? r.days : [new Date(start).getDay()]).slice().sort();
    const names = days.join() === '1,2,3,4,5' ? 'weekday' : days.map((d) => WD[d]).join(', ');
    s = every(names.includes(',') || names === 'weekday' ? names : WDL[days[0]]);
    if (names.includes(',')) s = (n === 1 ? 'Every ' : n === 2 ? 'Every other ' : `Every ${n} weeks on `) + names;
  } else if (r.freq === 'monthly') s = every('month');
  else s = every('year');
  if (r.until) { const u = fromYmd(r.until); s += ` until ${MO[u.getMonth()]} ${u.getDate()}`; }
  return s;
}
