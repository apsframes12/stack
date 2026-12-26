// The Hideaway — shared settings for all four apps (Docket, Fit Check, Jarvis, Stack).
// Nothing secret lives here. A Google OAuth client ID is public by design (Google says so);
// it only works from the addresses Avy lists in his own Google Cloud project.
export const HIDEAWAY = {
  // Paste the Web client ID from Google Cloud here once Avy makes it (or type it in any app's Settings on a device).
  googleClientId: '',
  tz: 'America/Chicago',
  home: { name: 'Prosper, TX', lat: 33.24, lon: -96.8 },
  avenue: 'https://apsframes12.github.io/avenue/',
};

// Every Hideaway app. Keep in step with SHARED.md.
export const APPS = [
  { id: 'docket',   name: 'Docket',    tag: 'Calendar and tasks',   url: 'https://apsframes12.github.io/docket/',    color: '#6f8cff' },
  { id: 'fitcheck', name: 'Fit Check', tag: 'Closet and outfits',   url: 'https://apsframes12.github.io/fit-check/', color: '#ff8a5b' },
  { id: 'jarvis',   name: 'Jarvis',    tag: 'Your assistant',       url: 'https://apsframes12.github.io/jarvis/',    color: '#4cc9ff' },
  { id: 'stack',    name: 'Stack',     tag: 'Net worth',            url: 'https://apsframes12.github.io/stack/',     color: '#3ddc97' },
];
