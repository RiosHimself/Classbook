/* Classbook: Google Apps Script mode (the Google Sites version).
   When Classbook runs as an Apps Script web app, Code.gs puts window.CLASSBOOK_GAS on the page:
     { role: 'teacher' | 'student', email, appUrl, share, day, courses: [{ id, title }] }
   The web app runs as the teacher who deployed it, so:
     • the teacher's browser gets Google access tokens from the server (no sign-in window, no Google Cloud setup),
       and the normal Google Drive storage (drivestore.js) and Slides, Calendar and export code work unchanged;
     • students never get a token: their page asks the server for the student copy of a course.
   This file replaces ClassbookGoogle (google.js) with the token-from-server version and adds ClassbookGas.run(). */
(function () {
  const G = window.CLASSBOOK_GAS; if (!G) return;
  // Calls a server function in Code.gs and returns a promise.
  function run(name, ...args) {
    return new Promise((resolve, reject) => {
      if (!(window.google && google.script && google.script.run)) { reject(new Error('This page isn’t running inside Google Apps Script.')); return; }
      google.script.run.withSuccessHandler(resolve).withFailureHandler(e => reject(e instanceof Error ? e : new Error(String((e && e.message) || e))))[name](...args);
    });
  }
  let tok = null, exp = 0, asking = null;
  const valid = () => (tok && exp > Date.now() + 60000 ? tok : null);
  // One token covers every scope the web app was approved for (drive.file, Slides and Calendar read-only).
  function getToken() {
    if (G.role !== 'teacher') return Promise.reject(new Error('Only the teacher who set up this Classbook can edit it.'));
    if (valid()) return Promise.resolve(tok);
    if (!asking) asking = run('getToken').then(r => { tok = r.token; exp = r.exp; asking = null; return tok; }, e => { asking = null; throw e; });
    return asking;
  }
  window.ClassbookGoogle = {
    setHint() {}, configured: () => G.role === 'teacher', loadGis: () => Promise.resolve(), preload: () => Promise.resolve(),
    getToken, tokenNow: () => valid(), forget() { tok = null; exp = 0; }
  };
  // Keeps a token on hand so saves never wait for one (tokens last about an hour).
  if (G.role === 'teacher') { getToken().catch(() => {}); setInterval(() => { if (!valid()) getToken().catch(() => {}); }, 10 * 60000); }
  window.ClassbookGas = { run, info: G, studentLink: id => G.appUrl + (id ? '?s=' + encodeURIComponent(id) : '') };
})();
