# Upgrade report

**Already present:** auth, password reset, rooms and invite links, private Realtime channel, presence, chat, synced play/pause/seek/speed with drift correction, private storage with resumable upload, library search/rename/delete, Pages workflow.

**Changed:** new `src/Player.tsx`; edits to `Room.tsx`, `App.tsx`, `styles.css`, `.gitignore`; new migration and `movies/`. Env names, tables, bucket and workflow are unchanged.

**New:** custom player (5/10/30s skips, seek time preview, 0.25–4x, fullscreen, theater, picture-in-picture, aspect, shortcuts, auto-hide, resume), SRT/VTT subtitles with size, color, height, background and delay, floating synced reactions, opening large local files, library sorting and favorites (saved per browser).

**Configure:** run `supabase/migrations/002_playback_rates.sql` once in the SQL Editor. Without it, 2.5x, 3x and 4x are rejected.

**Test with two accounts:** join the same room in two browsers. Check play, pause, seek, speed, chat and reactions. For a large movie, both open the same file with "Open a file from this device".

**Deploy:** copy these files over your repository (keep your `.env`), commit and push to `main`.

**Storage and cost:** local-file mode costs nothing and has no size limit, but your partner needs her own copy. Uploads are bound by your Supabase plan's file, storage and bandwidth limits. GitHub blocks files over 100 MiB, so never commit movies.

**Limits:** MP4 (H.264/AAC) and WebM are safest; MKV and some audio codecs may fail. iPhone fullscreen uses the system player, which hides reactions and controls. Audio track switching, normalization and audio delay are not implemented.

**Not built yet:** peer-to-peer streaming (WebRTC, would need STUN and sometimes TURN), dedicated music mode, queue, playlists, shuffle/repeat, watch history, thumbnails and durations, filters, movie catalog scanning, landing page redesign.

**Verified:** `npm run build` (TypeScript and Vite) passed. Nothing was tested in a browser or against your Supabase project.

**Keys:** space/K play, arrows seek and volume, J/L 30s, M mute, F fullscreen, P picture-in-picture, < > speed, 1–9 reactions.

## Update 2
Run 003_shared_library.sql once. Small files in movies/ are now bundled and playable; this replaces the earlier git-ignore. Room members can see and play each other's whole library. Build checked; not tested in a browser.
