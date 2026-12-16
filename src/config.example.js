/* Classbook settings: copy to site/config.js (the build writes an empty one) and fill in.
   Classbook settings. Pick where courses are stored, then fill in that part (see the setup guide).
   Leave everything empty to run the offline preview. Nothing here is a secret: these values are meant to be in a web page. */
window.CLASSBOOK_CONFIG = {
  // 'drive'    = each teacher's own Google Drive (no database to run). Needs the three Google values below.
  // 'supabase' = a shared Supabase database. Needs the two Supabase values.
  STORAGE: 'drive',

  // Google (Drive storage, Slides import and export, Drive backup)
  GOOGLE_CLIENT_ID: '',   // OAuth client ID, ends in .apps.googleusercontent.com
  GOOGLE_API_KEY: '',     // API key restricted to the Google Drive and Google Picker APIs and to this site's address
  GOOGLE_APP_ID: '',      // the Google Cloud project NUMBER (digits only), used by "Open a course shared with me"

  // Supabase (only when STORAGE is 'supabase')
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: ''
};
