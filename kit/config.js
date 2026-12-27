// The Hideaway — shared settings for the Hideaway apps (Docket, Fit Check, Stack). Jarvis was scrapped Dec 26.
// Nothing secret lives here. A Google OAuth client ID is public by design (Google says so);
// it only works from the addresses Avy lists in his own Google Cloud project.
export const HIDEAWAY = {
  // Paste the Web client ID from Google Cloud here once Avy makes it (or type it in any app's Settings on a device).
  googleClientId: '9950011007-47863ncd3saf793i0jdupv1j44ebo4t5.apps.googleusercontent.com',
  // Sign-in (Avy, Dec 27: one email + password on every device, off Supabase): Firebase Authentication,
  // free Spark plan, Avy's own project. Paste the web app config from Firebase here. These values are public by design.
  // While this is null, the apps keep the old per-device passcode.
  firebase: {
    apiKey: 'AIzaSyD8N18ocFWsrSWoip79U8tV444Ep4bi8f8',
    authDomain: 'hideaway-d682a.firebaseapp.com',
    projectId: 'hideaway-d682a',
    appId: '1:898980031394:web:df0a19371007edbd3a20fb',
    messagingSenderId: '898980031394',
  },
  // Only these emails can open the Hideaway (empty = any account in Avy's Firebase project).
  allowEmails: ['aps.frames12@gmail.com'],
  tz: 'America/Chicago',
  home: { name: 'Prosper, TX', lat: 33.24, lon: -96.8 },
  avenue: 'https://apsframes12.github.io/avenue/',
};

// Every Hideaway app. Keep in step with SHARED.md.
export const APPS = [
  { id: 'docket',   name: 'Docket',    tag: 'Calendar and tasks',   url: 'https://apsframes12.github.io/docket/',    color: '#6f8cff' },
  { id: 'fitcheck', name: 'Fit Check', tag: 'Closet and outfits',   url: 'https://apsframes12.github.io/fit-check/', color: '#ff8a5b' },
  { id: 'stack',    name: 'Stack',     tag: 'Net worth',            url: 'https://apsframes12.github.io/stack/',     color: '#3ddc97' },
];
