# Cinema Together
A private watch party: React, TypeScript, Vite and Supabase.

## Setup
1. Create a Supabase project. Run `supabase/migrations/001_init.sql` once in the SQL Editor.
2. Authentication → URL Configuration: set Site URL and redirect URLs to your app address (and `http://localhost:5173/`).
3. Copy `.env.example` to `.env.local`; fill in the project URL and anon key (Project Settings → API). Never use the service-role key.
4. `npm install && npm run dev`

## GitHub Pages
Push to the `main` branch of a new repository. Add repository secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Set Settings → Pages → Source to GitHub Actions, then run the Deploy workflow. Relative paths and hash links work with any repository name.

## Limits
- Supabase Free has had a 50 MB per-file limit and 1 GB of storage; full movies need a paid plan and a raised upload limit. Check current pricing, including bandwidth.
- Browsers play MP4 (H.264/AAC), WebM and MP3 reliably; not every VLC format.

## Security
RLS on all tables, private bucket, 6-hour signed URLs (a shared URL works until it expires), private realtime channel. Anyone with an invite link and an account can join that room, so share it privately.

## Not included yet
Playlists and queue, shuffle/repeat, watch history and resume, favorites, profiles and avatars, reactions, typing indicator, unread badge, custom player skin, Tailwind/Framer Motion, automated tests.

## Troubleshooting
Stuck on "Reconnecting": check the migration ran fully. Upload rejected: check the file size limit in Storage settings.

## License
MIT
