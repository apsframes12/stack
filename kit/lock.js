// Device passcode, shared with The Avenue: same storage key and format, so on a device
// where The Avenue already has a passcode, the Hideaway apps use that same passcode.
// Only a salted PBKDF2 hash is kept, on this device. Unlock lasts for this tab/app session.
const LOCK = 'avenue.v1.lock';
const OPEN = 'hideaway.v1.open';
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function derive(pass, salt, iter) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256));
}
const readLock = () => { try { return JSON.parse(localStorage.getItem(LOCK)); } catch { return null; } };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const isUnlocked = () => sessionStorage.getItem(OPEN) === '1';
export function lockNow() { sessionStorage.removeItem(OPEN); location.reload(); }

// Resolves once unlocked. opts: { title:'Docket', line:'…', icon:'icons/icon-192.png', onReset: async () => {} }
export function unlock(opts = {}) {
  if (isUnlocked()) return Promise.resolve();
  return new Promise((resolve) => {
    const lk = readLock();
    const wrap = document.createElement('div');
    wrap.className = 'hw-login';
    wrap.innerHTML = `<div class="box">
      <div class="mark">${opts.icon ? `<img src="${esc(opts.icon)}" alt="">` : ''}</div>
      <div class="kicker">The Hideaway</div>
      <h1>${esc(opts.title || 'Hideaway')}<i>.</i></h1>
      <p>${lk ? 'Enter your passcode. It is the same one as The Avenue on this device.' : 'Choose a passcode for this device. It stays on this device only, and The Avenue will use it too.'}</p>
      <form autocomplete="off">
        <input class="input" name="p1" type="password" inputmode="numeric" placeholder="${lk ? 'Passcode' : 'New passcode'}" autocomplete="${lk ? 'current-password' : 'new-password'}" required>
        ${lk ? '' : '<input class="input" name="p2" type="password" inputmode="numeric" placeholder="Type it again" autocomplete="new-password" required>'}
        <div class="err"></div>
        <button class="btn primary" type="submit">${lk ? 'Open' : 'Set passcode and open'}</button>
        ${lk ? '<button class="linkish" type="button" data-reset>Forgot it? Reset this device</button>' : ''}
      </form></div>`;
    document.body.appendChild(wrap);
    const f = wrap.querySelector('form'); const err = wrap.querySelector('.err');
    setTimeout(() => f.p1.focus(), 60);
    const done = () => { sessionStorage.setItem(OPEN, '1'); wrap.classList.add('out'); setTimeout(() => wrap.remove(), 260); resolve(); };
    const fail = (m) => { err.textContent = m; f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); };
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const p = f.p1.value;
      if (!lk) {
        if (p.length < 4) return fail('Use at least 4 characters.');
        if (p !== f.p2.value) return fail("Those don't match.");
        const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 210000;
        localStorage.setItem(LOCK, JSON.stringify({ s: b64(salt), h: await derive(p, salt, iter), i: iter, ps: b64(crypto.getRandomValues(new Uint8Array(16))) }));
        return done();
      }
      const btn = f.querySelector('.primary'); btn.disabled = true;
      const ok = (await derive(p, unb64(lk.s), lk.i)) === lk.h;
      btn.disabled = false;
      ok ? done() : (fail('That passcode is not right.'), f.p1.select());
    });
    const r = wrap.querySelector('[data-reset]');
    if (r) r.onclick = async () => {
      if (!confirm('Reset this device? This removes the passcode and the Hideaway data saved on this device. Your Google Drive backup is not touched.')) return;
      localStorage.removeItem(LOCK);
      try { await opts.onReset?.(); } catch {}
      location.reload();
    };
  });
}
