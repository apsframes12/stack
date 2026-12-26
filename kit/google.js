// Google sign-in for the Hideaway, with no server: OAuth "token" flow by full-page redirect
// (works in home-screen apps on iPhone, where pop-ups do not). Tokens last about an hour and
// stay on this device. Two separate connections: 'drive' (personal Google, for backup/sync)
// and 'classroom' (school Google, for Docket). Same Google Cloud client ID for every app.
import { HIDEAWAY } from './config.js';

export const SCOPES = {
  // drive.readonly lets the apps read the Claude inbox file (hideaway-inbox.json) in Avy's Drive; they never write outside app-data.
  drive: ['openid', 'email', 'https://www.googleapis.com/auth/drive.appdata', 'https://www.googleapis.com/auth/drive.readonly'],
  classroom: ['openid', 'email',
    'https://www.googleapis.com/auth/classroom.courses.readonly',
    'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
    'https://www.googleapis.com/auth/classroom.announcements.readonly'],
};
const K = (p) => `hideaway.google.${p}`;
const here = () => location.origin + location.pathname;

export class NeedsGoogle extends Error { constructor(p) { super('Google sign-in needed'); this.purpose = p; } }

export const google = {
  clientId: () => localStorage.getItem('hideaway.googleClientId') || HIDEAWAY.googleClientId || '',
  setClientId: (v) => v ? localStorage.setItem('hideaway.googleClientId', v.trim()) : localStorage.removeItem('hideaway.googleClientId'),
  info(p = 'drive') { try { return JSON.parse(localStorage.getItem(K(p))); } catch { return null; } },
  token(p = 'drive') { const t = this.info(p); return t && t.exp > Date.now() + 60e3 ? t.access : null; },
  connected(p = 'drive') { return !!this.info(p); },   // ever connected on this device
  email(p = 'drive') { return this.info(p)?.email || ''; },

  // Leaves the page and comes back signed in. silent: try without any Google screen first.
  connect(p = 'drive', { silent = false, account = false } = {}) {
    const id = this.clientId();
    if (!id) throw new Error('Add the Google client ID first.');
    const state = crypto.getRandomValues(new Uint32Array(2)).join('');
    sessionStorage.setItem('hideaway.oauth', JSON.stringify({ state, p, silent, back: location.hash }));
    const q = new URLSearchParams({
      client_id: id, redirect_uri: here(), response_type: 'token', scope: SCOPES[p].join(' '),
      include_granted_scopes: 'false', state,
      prompt: silent ? 'none' : (account ? 'select_account' : ''),
    });
    const hint = this.email(p); if (hint) q.set('login_hint', hint);
    if (!q.get('prompt')) q.delete('prompt');
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
  },

  // Call first thing on page load. Returns { purpose, ok, error } when coming back from Google, else null.
  async handleRedirect() {
    const h = location.hash;
    if (!/access_token=|error=/.test(h)) return null;
    const pr = new URLSearchParams(h.slice(1));
    let st; try { st = JSON.parse(sessionStorage.getItem('hideaway.oauth')); } catch {}
    sessionStorage.removeItem('hideaway.oauth');
    history.replaceState(null, '', here() + (st?.back || ''));
    if (!st || pr.get('state') !== st.state) return { ok: false, error: 'state' };
    if (pr.get('error')) return { purpose: st.p, ok: false, error: pr.get('error'), silent: st.silent };
    const t = { access: pr.get('access_token'), exp: Date.now() + (+pr.get('expires_in') || 3600) * 1000, scope: pr.get('scope') || '', email: this.email(st.p) };
    try {
      const u = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + t.access } }).then((r) => r.json());
      if (u.email) t.email = u.email;
    } catch {}
    localStorage.setItem(K(st.p), JSON.stringify(t));
    return { purpose: st.p, ok: true };
  },

  // If this device was connected before and the hour ran out, quietly renew once per session.
  renewIfNeeded(p = 'drive') {
    if (!this.clientId() || !this.connected(p) || this.token(p) || !navigator.onLine) return false;
    const k = `hideaway.renewed.${p}`;
    if (sessionStorage.getItem(k)) return false;
    sessionStorage.setItem(k, '1');
    this.connect(p, { silent: true });
    return true;
  },

  disconnect(p = 'drive') {
    const t = this.token(p);
    if (t) fetch('https://oauth2.googleapis.com/revoke?token=' + t, { method: 'POST' }).catch(() => {});
    localStorage.removeItem(K(p));
  },

  async fetch(p, url, opts = {}) {
    const t = this.token(p);
    if (!t) throw new NeedsGoogle(p);
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + t } });
    if (r.status === 401) { const i = this.info(p); if (i) { i.exp = 0; localStorage.setItem(K(p), JSON.stringify(i)); } throw new NeedsGoogle(p); }
    return r;
  },
};
