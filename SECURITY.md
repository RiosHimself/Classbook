# Security

## Reporting a problem

If you find a security issue, please don't open a public issue. Use GitHub's **Report a vulnerability** button on the repository's **Security** tab, which sends a private report. Include the steps to reproduce it and what an attacker could do.

## How Classbook is protected

- **No server code of its own.** Classbook is static files. Access rules are enforced by Google (Drive permissions) or by Supabase (row-level security in `supabase/schema.sql`), not by the page.
- **Rich text is sanitized** with an allow-list (`sanitize()` in `src/app.js`) before it's saved or shown. Scripts, inline styles, event handlers and unknown attributes are removed. Picture URLs must be `https:` or `data:image/`.
- **Students get a separate, reduced copy** of each course: `publicView()` in `src/store.js`. In Supabase, students can only reach it through `get_shared_course()`. In Drive, it's a separate file.
- **Google tokens** stay in memory and expire in about an hour. Scopes are the narrowest available (`drive.file`, `presentations.readonly`, `calendar.readonly`).
- **Values in `config.js` aren't secrets.** The Google client ID, the API key and the Supabase anon key are designed to be visible in a web page. Restrict the API key to your site's address and to the Drive and Picker APIs, as the setup guide describes. Never put a Supabase `service_role` key in `config.js`.

## Known limits

- In Drive mode, the student file and pictures are public to anyone who has the link. Links can be turned off or replaced from **Share**.
- Scheduled days are in the student copy before their publish time and are hidden by the page. Someone who reads the raw file could see them early. Drafts are never included.
- There is no Content Security Policy header, because hosting varies. If your host supports headers, you can add one that allows the CDNs listed in `docs/PRIVACY.md`.
