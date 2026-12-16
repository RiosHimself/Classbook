/* Classbook: Google sign-in for the teacher's own browser tab.
   Uses Google Identity Services' token flow: each permission (scope) is asked for once, and the access
   it grants lasts about an hour. Tokens live only in this tab's memory; nothing is saved. */
window.ClassbookGoogle = (function () {
  const cfg = () => window.CLASSBOOK_CONFIG || {};
  // The OAuth client ID from config.js ('' if Google isn't set up).
  const clientId = () => (cfg().GOOGLE_CLIENT_ID || '').trim();
  let gisPromise = null;
  // Loads Google Identity Services once.
  function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => resolve(); s.onerror = () => { gisPromise = null; reject(new Error('Couldn’t load Google sign-in. Check your connection, or whether an extension blocks accounts.google.com.')); };
      document.head.appendChild(s);
    });
    return gisPromise;
  }
  const tokens = {}; // scope → { token, exp }
  // A token for the scope that's good for at least another minute, or null.
  const valid = scope => { const t = tokens[scope]; return t && t.exp > Date.now() + 60000 ? t.token : null; };
  // Opens Google's sign-in window if needed, so call it from a click.
  let hint = '';
  // An access token for a scope, opening Google's sign-in window if needed (call from a click: browsers block pop-ups otherwise).
  function getToken(scope) {
    const have = valid(scope); if (have) return Promise.resolve(have);
    const id = clientId(); if (!id) return Promise.reject(new Error('Google sign-in isn’t set up for this Classbook yet. Add a Google client ID to config.js (see the setup guide).'));
    return loadGis().then(() => new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: id, scope, prompt: '', login_hint: hint || undefined,
        callback: r => {
          if (r.error) return reject(new Error(r.error === 'access_denied' ? 'Google sign-in was cancelled.' : 'Google sign-in failed: ' + (r.error_description || r.error)));
          if (r.scope && !String(r.scope).split(' ').includes(scope)) return reject(new Error('Google didn’t give Classbook the permission it asked for. Try again and leave the box checked.'));
          const exp = Date.now() + (r.expires_in || 3600) * 1000;
          String(r.scope || scope).split(' ').forEach(sc => { tokens[sc] = { token: r.access_token, exp }; });
          resolve(r.access_token);
        },
        error_callback: e => reject(new Error(e && e.type === 'popup_closed' ? 'The Google sign-in window was closed.' : e && e.type === 'popup_failed_to_open' ? 'The browser blocked the Google sign-in window. Allow pop-ups for this site and try again.' : 'Google sign-in didn’t finish.'))
      });
      client.requestAccessToken();
    }));
  }
  // Drops a token (after a 401, or on sign-out).
  function forget(scope) { delete tokens[scope]; }
  return { setHint: h => { hint = h || ''; }, configured: () => !!clientId(), loadGis, getToken, tokenNow: valid, forget, preload: () => (clientId() ? loadGis().catch(() => {}) : Promise.resolve()) };
})();
