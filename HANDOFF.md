# wr1t3r handoff

For an engineer (human or AI) picking up this repo cold. Written 2026-12-18 against `main` at `73bc56e` (PR #293). There is no `CLAUDE.md` or `AGENTS.md` in the repo; the `README.md` and the four files in `docs/` are the real reference, and this file points at them rather than repeating them.

| Read next | What it covers |
|---|---|
| [README.md](README.md) | Deploy and develop in two minutes |
| [docs/architecture.md](docs/architecture.md) | Worker, storage, offline copy, sync, conflicts |
| [docs/editing.md](docs/editing.md) | Everything the editor does |
| [docs/features.md](docs/features.md) | Calendar, Google, Drive backup, transcripts, food, media logs, capture, Apple Health, website export |
| [docs/builds.md](docs/builds.md) | Dropbox / Nextcloud / Drive storage, the paid build, wr1t3r.app, self-host |
| top of [src/sync.js](src/sync.js) | The sync and conflict rules, in a comment |

---

## 1. Project goal and architecture

**Goal.** A Markdown notebook that runs in the browser, works offline, syncs in the background, and never reformats a note it didn't change. It started as Brandon's personal Obsidian-style vault editor (frontmatter, `[[links]]`, Bases, Dataview, Templater-style daily notes) and grew into a writing app (manuscripts, corkboard, outliner, compile), a day planner (calendar, habits, meds, food, Apple Health), media logs (books, comics, music, film, games, podcasts), and a website publisher (Neocities, GitHub). It is also sold to other people as a paid build.

**Three deployments from one codebase** (all Cloudflare Workers):

| Build | Command | Worker / host | Storage | Who |
|---|---|---|---|---|
| Personal | `npm run deploy` | `wr1t3r` at wr1t3r.brandonj.ink | R2 bucket `w3bz1n3-vault` via the Worker's file API | Brandon |
| Product (paid) | `npm run deploy:product` | `wr1t3r-user` at my.wr1t3r.app | Each user's own Dropbox (also Google Drive, Nextcloud) straight from the browser; Polar license key | Customers |
| Self-host (free) | `npm run deploy:selfhost` or the GitHub Pages workflow in a fork | user's own `wr1t3r` Worker or `yourname.github.io` | User's own Dropbox app | Anyone |
| Marketing site | `npm run deploy:site` | `wr1t3r-site` at wr1t3r.app | Static, built from `site/pages/*.md` | Public |

**How the personal build fits together**

```
Browser (index.html + src/*.js, CodeMirror 6)
  │  IndexedDB copy of every note (src/store.js) — typing saves here first
  │  Service worker (public/sw.js) — page opens with no connection
  │  Sync loop (src/sync.js): on reconnect, tab focus, every minute, Ctrl/Cmd-S
  ▼
Cloudflare Worker (worker/index.js)          cron: every minute + :17 hourly
  ├─ /api/file, /api/files, /api/attachment…  → backend: R2 (default) or a GitHub repo
  ├─ /api/capture, /api/health               → narrow tokens for iPhone Shortcuts
  ├─ /api/fetch, feeds, media, usda, define, grammar, ocr, transcribe, appeal …
  ├─ push reminders (VAPID web push), Neocities publish
  └─ hourly copy of the bucket to Google Drive (worker/backup.js)
```

Key ideas:

- **Storage is pluggable** (`src/storage.js`): `worker`, `dropbox`, `gdrive`, `nextcloud`, local-only. Every kind implements the same methods (list, read, conditional write, remove, pictures) and `test/storage.test.js` holds each to the same rules.
- **Sync is a pure planner.** `src/sync.js` compares local notes (each remembers its last-synced `base` version) with the remote listing and emits actions. Both changed → keep both (`Name (conflict YYYY-MM-DD).md`). Edit beats delete. No DOM or IndexedDB inside, so it runs under `node --test`.
- **Byte-faithful.** Frontmatter, spacing, BOMs and CRLF are preserved; a note is written only when edited.
- **Auth** on the personal Worker is one Bearer token (`WR1T3R_TOKEN`), plus single-purpose tokens that each open one route: `CAPTURE_TOKEN`, `HEALTH_TOKEN`, `ARTICLES_TOKEN`, `TRANSCRIPTS_TOKEN` (the last two can only *create* notes in one folder), and `ASSISTANT_TOKEN`, which lists, reads and writes (no delete) notes in `ASSISTANT_FOLDER` only, reads the notes `ASSISTANT_READ` lists, and adds lines to today's daily note under "## From the assistant" (`POST /api/assistant/daily`, add-only), for an AI assistant.

**Where it sits in the homelab.** The vault bucket `w3bz1n3-vault` is shared with Brandon's website (`librarykaiju/w3bz1n3`, brandonj.ink); `content/` is the site's content and `_includes/` holds site templates wr1t3r never touches (`EXCLUDE` in `wrangler.toml`). The Reader app (`librarykaiju/reader`) writes saved articles and transcripts in through the narrow tokens and exchanges book data and notes. A Forgejo mirror lives at git.brandonj.ink. Nextcloud (cloud.brandonj.ink) has a Cloudflare Access bypass on `/remote.php/dav` so wr1t3r's WebDAV calls get through; see the homelab's `cloudflare-tunnel/PUBLIC-ACCESS.md`.

## 2. Tech stack and dependencies

- **Language:** plain JavaScript ES modules, no TypeScript, no framework. UI is hand-written DOM in `src/*view.js` and `src/main.js`.
- **Build:** Vite 8 (`vite.config.js`, modes `product` and `selfhost`). Node 22 in CI.
- **Runtime:** Cloudflare Workers + static assets, R2, Workers AI (Deepgram Nova-3 transcripts), cron triggers. Wrangler 4. `compatibility_date = "2026-09-01"`.
- **Editor:** CodeMirror 6 (`@codemirror/*`, `@lezer/markdown` with custom extensions for live preview, lists, callouts, embeds).
- **Rendering/conversion:** markdown-it (+ footnote), mermaid, turndown (+gfm), mammoth (.docx in), docx (.docx out), jszip, pdfjs-dist, @mozilla/readability.
- **On-device:** tesseract.js (OCR), harper.js (grammar), @zxing/library (barcode scan for food).
- **Tests:** `node --test test/*.test.js`, 141 files, fakes for Drive, Dropbox, GitHub, Nextcloud, CalDAV and the filesystem in `test/fake*.js`. **879 tests pass** as of this commit (about 33 s).
- **External services** (all optional, each gated by a Worker secret or a `VITE_*` build var): Google Calendar/Drive (OAuth), Dropbox, Nextcloud WebDAV/CalDAV, Polar (license keys), Anthropic API (book appeal terms with `claude-opus-5-5`; media tagging and OCR still on `claude-haiku-4-5-20251001`), USDA FoodData Central, Open Library / Apple Books / Google Books, ComicVine, OMDb, RAWG, IGDB, LanguageTool, Neocities, Wikimedia.
- **Secrets the personal Worker reads** (names only; set with `npx wrangler secret put`): `WR1T3R_TOKEN`, `CAPTURE_TOKEN`, `HEALTH_TOKEN`, `ARTICLES_TOKEN`, `TRANSCRIPTS_TOKEN`, `ASSISTANT_TOKEN`, `READER_NOTES_TOKEN`, `ANTHROPIC_API_KEY`, `GOOGLE_CLIENT_ID`/`_SECRET`/`_REFRESH_TOKEN`, `VAPID_PUBLIC_KEY`/`_PRIVATE_KEY`, `GITHUB_TOKEN` (GitHub backend only), and the media/food API keys. For local runs, put `WR1T3R_TOKEN=anything` in `.dev.vars`. Product build IDs go in `.env.product.local` (gitignored).
- **License:** AGPL-3.0-only.

## 3. Key decisions and rejected alternatives

| Decision | Why | Rejected |
|---|---|---|
| Offline-first: IndexedDB copy, background sync | Typing never waits on the network; iPhone Home Screen use | Server-first editing |
| Conflicts keep both copies | Never lose text silently | Last-write-wins; three-way merge |
| Byte-faithful writes | The vault is also an Obsidian vault and a website's source | Normalizing on save |
| One Worker serves page + API | One deploy, one token, same origin | Separate API service, Pages Functions |
| R2 as the default backend | Shared with the website's content, cheap | GitHub as primary backend (kept as an option; warned against when something else writes the repo on a schedule) |
| Product build has no server-side data | Notes stay in each customer's own Dropbox/Drive; nothing to breach or host | Hosting customer notes in R2 |
| Product Worker only swaps Google OAuth tokens | Google needs a client secret for lasting sign-ins; Worker stores nothing | Pure in-browser OAuth (sign-in expires) |
| Google Drive uses `drive.file` scope only | No Google security review needed | Full Drive scope (would show files added outside wr1t3r, but needs review) |
| Nextcloud via pasted app password + WebAppPassword CORS app | Login Flow v2 is blocked from browsers; WebAppPassword's pop-up passwords expire in a day | Login Flow v2 |
| License check runs in the page (Polar) | Keeps honest people honest; works offline | Server-side license enforcement |
| Narrow single-route tokens for Shortcuts, Reader, transcriber | A leaked phone token can't read or delete the vault | Reusing `WR1T3R_TOKEN` everywhere |
| Ask Apple (books, podcasts) from the page | Apple 429s Cloudflare's shared Worker IPs (#254, #284) | Worker-only lookups |
| Picture search, grammar, OCR can run on-device | Dropbox/self-host builds have no Worker | Requiring a Worker for every build |
| Drive backup in batches of ~45 calls | Fits the free plan's 50 subrequests per run | One big hourly copy |
| No SVG uploads | SVG can carry scripts | Allowing all image types |
| Feature areas switchable per notebook (`_wr1t3r/Settings.md`) | Same settings on every device; app scales from a journal to a full planner | Per-device settings |
| Plain JS + Vite, no framework | Small, fast to load, easy to test pure modules | React/Svelte |

## 4. File and folder structure

```
wr1t3r/
├─ index.html              the whole app shell (~50 KB)
├─ vite.config.js          build modes: default, product, selfhost
├─ wrangler.toml           personal Worker (R2, AI, crons, vars)
├─ wrangler.product.toml   my.wr1t3r.app Worker (static + OAuth swap)
├─ wrangler.selfhost.toml  self-host Worker
├─ .env.product / .env.selfhost   non-secret build flags (real IDs go in *.local)
├─ pages                   stray 1-byte file (a newline); safe to delete
├─ src/                    196 browser modules
│   ├─ main.js             8.6k lines: wiring, commands, settings UI (the big one)
│   ├─ editor.js, livepreview.js, listnest.js, slash.js, hotkeys.js, toolbar.js …  editor
│   ├─ storage.js, store.js, sync.js, conflict*.js, api.js                         storage & sync
│   ├─ dropbox.js, gdrive.js, google.js, gcal.js, nextcloud.js, caldav.js, localvault*.js  backends
│   ├─ frontmatter.js, properties.js, bases*.js, dql.js, dataview.js, formula.js   Obsidian-style data
│   ├─ manuscript*.js, compile*.js, binder.js, cards*.js, scrivenings.js, trackchanges.js  writing
│   ├─ planner*.js, calendarview.js, recur.js, repeatrule.js, habits.js, meds.js, food*.js  planner/health
│   ├─ media*.js, readerbooks.js, appealfill.js, storygraph.js, mixtape.js        media logs
│   ├─ website*.js, githubpublish.js, neocitiespublish.js, newspost.js             publishing
│   ├─ *import.js          Obsidian, Notion, Scrivener, Day One, WordPress, Tandoor, StoryGraph
│   ├─ license.js, onboarding.js, features.js                                      product/first run
│   └─ style.css, w3bz1n3.css, fonts/
├─ worker/                 22 modules: index.js (router + cron), r2.js, github.js, backup.js,
│                          calendar.js, media.js, appeal.js, ocr.js, transcribe.js, push.js,
│                          feed.js, fetch.js, neocities.js, usda.js, product.js, googleauth.js …
├─ public/                 sw.js, _headers (CSP), manifest, icons, iOS splash screens, USDA food JSON
├─ scripts/                google-auth, vapid, splash, food-data, build-site, seed-local, site-keys
├─ site/                   wr1t3r.app: pages/*.md → public/*.html, wrangler.toml
├─ test/                   141 node --test files + fakes
├─ docs/                   architecture, builds, editing, features, screenshots/
└─ .github/workflows/self-host-pages.yml   runs only in forks, never this repo
```

Workflow conventions visible in history: one feature per PR into `main`; PR bodies explain why, what changed, and how it was tested (`npm test`, `npm run build`, often a Playwright screenshot). With the README's dashboard setup (Workers Builds), each push to `main` redeploys the personal build; confirm in the Cloudflare dashboard that this is how it's wired. Companion changes in `librarykaiju/reader` or `librarykaiju/w3bz1n3` use the same branch name and are merged together.

## 5. Immediate next steps

1. **Merge or close Dependabot PR #286** (dompurify 3.4.17 → 3.5.1, a transitive dependency of mermaid). Run `npm test` and `npm run build` on it first.
2. **Confirm the Anthropic key works.** #272 found the Worker's `ANTHROPIC_API_KEY` refused with 401. If **Fill book appeal terms** still logs errors in Settings › Logs, reset it with `npx wrangler secret put ANTHROPIC_API_KEY`.
3. **Move the two Haiku 4.5 calls to a current model** (`worker/media.js` `TAG_MODEL`, `worker/ocr.js` `MODEL`); `worker/appeal.js` already uses `claude-opus-5-5`. Check output quality on a few media logs and scanned pages.
4. **Finish the paid launch:** the `buy:` line in `site/pages/index.md` is empty, so wr1t3r.app has no checkout link yet. Needs the Polar product and Dropbox app approved for production (development status caps it at 500 accounts), then `npm run deploy:product` and `npm run deploy:site`. Google Drive storage is labelled "a test" and needs the OAuth app out of Testing (sign-ins expire after 7 days while it's in Testing).
5. **Split `src/main.js`** (8.6k lines). Pull settings UI and command-palette commands into their own modules, the way `plannerview.js` and `basesview.js` were split out; keep behavior identical and lean on the existing tests.
6. **Housekeeping:** delete the stray `pages` file at the repo root; consider adding a short `CLAUDE.md` that points at this file and `docs/` so AI sessions pick up the conventions automatically.
