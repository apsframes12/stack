// Sign-in for the Hideaway (Docket, Fit Check, Stack).
// Avy's rule (Dec 27): one email + password, the same on every device, kept OFF Supabase.
// It uses Firebase Authentication (free Spark plan) in Avy's own Firebase project, only for signing in.
// No data goes to Firebase: Hideaway data stays on the device + Google Drive sync, as before.
// Until HIDEAWAY.firebase is filled in (kit/config.js), the old per-device passcode keeps working.
import { HIDEAWAY } from './config.js';

const FB_VER = '13.5.1';
const SEEN = 'hideaway.v2.user';      // email last signed in on this device (lets the app open offline)
const fbConf = () => (HIDEAWAY.firebase && HIDEAWAY.firebase.apiKey ? HIDEAWAY.firebase : null);
let fb = null;                        // { auth, api }
async function loadFirebase() {
  if (fb) return fb;
  const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
  const [{ initializeApp, getApps }, api] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js')]);
  const app = getApps()[0] || initializeApp(fbConf());
  let auth;
  try { auth = api.initializeAuth(app, { persistence: [api.indexedDBLocalPersistence, api.browserLocalPersistence] }); }
  catch { auth = api.getAuth(app); }
  await auth.authStateReady();
  fb = { auth, api };
  return fb;
}
const allowed = (email) => { const a = (HIDEAWAY.allowEmails || []).map((x) => x.toLowerCase()); return !a.length || a.includes(String(email || '').toLowerCase()); };
const MSG = {
  'auth/invalid-credential': 'That email or password is not right.', 'auth/wrong-password': 'That email or password is not right.',
  'auth/user-not-found': 'That email or password is not right.', 'auth/invalid-email': 'That email does not look right.',
  'auth/too-many-requests': 'Too many tries. Wait a minute and try again.', 'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/user-disabled': 'This account is turned off.', 'auth/missing-password': 'Type your password.',
};

export const signedInEmail = () => (fb?.auth.currentUser?.email) || '';
export const isUnlocked = () => (fbConf() ? !!fb?.auth.currentUser : passIsUnlocked());
export async function lockNow() {
  if (!fbConf()) return passLockNow();
  try { const { auth, api } = await loadFirebase(); await api.signOut(auth); } catch {}
  localStorage.removeItem(SEEN); location.reload();
}

// Resolves once signed in. opts: { title:'Docket', line:'…', icon:'icons/icon-192.png', onReset }
export async function unlock(opts = {}) {
  if (!fbConf()) return passUnlock(opts);
  let f = null;
  try { f = await loadFirebase(); } catch {
    // Could not reach Firebase (offline). If this device was signed in before, open anyway: the data lives here.
    if (localStorage.getItem(SEEN)) return;
  }
  if (f?.auth.currentUser && allowed(f.auth.currentUser.email)) { localStorage.setItem(SEEN, f.auth.currentUser.email); return; }
  if (f?.auth.currentUser) { try { await f.api.signOut(f.auth); } catch {} }
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'hw-login';
    wrap.innerHTML = `<div class="box">
      <div class="mark">${opts.icon ? `<img src="${esc(opts.icon)}" alt="">` : ''}</div>
      <div class="kicker">The Hideaway</div>
      <h1>${esc(opts.title || 'Hideaway')}<i>.</i></h1>
      <p>Sign in with your Hideaway email and password. It's the same on your phone and your Mac, and for every Hideaway app.</p>
      <form>
        <input class="input" name="em" type="email" placeholder="Email" autocomplete="username" autocapitalize="off" spellcheck="false" required style="text-align:left;letter-spacing:0">
        <input class="input" name="pw" type="password" placeholder="Password" autocomplete="current-password" required style="text-align:left;letter-spacing:0">
        <div class="err">${f ? '' : 'Can’t reach the sign-in service right now. Check your connection.'}</div>
        <button class="btn primary" type="submit">Sign in</button>
        <button class="linkish" type="button" data-forgot>Forgot your password?</button>
      </form></div>`;
    document.body.appendChild(wrap);
    const form = wrap.querySelector('form'); const err = wrap.querySelector('.err');
    const last = localStorage.getItem(SEEN) || (HIDEAWAY.allowEmails || [])[0] || '';
    if (last) form.em.value = last;
    setTimeout(() => (last ? form.pw : form.em).focus(), 60);
    const fail = (m) => { err.textContent = m; form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake'); };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('.primary'); btn.disabled = true; err.textContent = '';
      try {
        const { auth, api } = await loadFirebase();
        const cred = await api.signInWithEmailAndPassword(auth, form.em.value.trim(), form.pw.value);
        if (!allowed(cred.user.email)) { await api.signOut(auth); btn.disabled = false; return fail('This account can’t open the Hideaway.'); }
        localStorage.setItem(SEEN, cred.user.email);
        wrap.classList.add('out'); setTimeout(() => wrap.remove(), 260); resolve();
      } catch (x) { btn.disabled = false; fail(MSG[x?.code] || 'Couldn’t sign in. Try again.'); }
    });
    wrap.querySelector('[data-forgot]').onclick = async () => {
      const em = form.em.value.trim();
      if (!em) return fail('Type your email first, then tap this again.');
      try { const { auth, api } = await loadFirebase(); await api.sendPasswordResetEmail(auth, em); err.style.color = 'var(--ink-2)'; err.textContent = 'If that email has a Hideaway account, a reset link is on its way.'; setTimeout(() => (err.style.color = ''), 6000); }
      catch (x) { fail(MSG[x?.code] || 'Couldn’t send the reset email.'); }
    };
  });
}

// ---- the old per-device passcode (used only until Firebase is set up) ----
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

const passIsUnlocked = () => sessionStorage.getItem(OPEN) === '1';
function passLockNow() { sessionStorage.removeItem(OPEN); location.reload(); }

// Resolves once unlocked. opts: { title:'Docket', line:'…', icon:'icons/icon-192.png', onReset: async () => {} }
function passUnlock(opts = {}) {
  if (passIsUnlocked()) return Promise.resolve();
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
