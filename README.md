# News Integrity TR — X evidence capture toolkit

A local research tool for documenting manipulative behaviour patterns of Turkish news-style X accounts.
You browse X yourself; on a post you click **Yakala**, tag it with the codebook, and the tool stores a
screenshot, its SHA-256, a write-once sidecar and two archive jobs. Nothing is crawled, nothing leaves your
machine except the archive submissions you complete yourself.

- Design: `ARCHITECTURE.md` · decisions: `DECISIONS.md` (ADR-001…033) · plan: `PLAN.md` · early experiments: `docs/SPIKES.md`
- Research plan (Turkish): `docs/Proje-Plani-v1.0.docx` · measured state (Turkish): `DURUM.md`
- Interface design and tokens: [`DESIGN.md`](DESIGN.md) · codebook: `taxonomy.json` (v1.1, 22 codes)

## 1. Backend (Python 3.12)

```bash
cd backend
uv venv .venv --python 3.12              # or: python -m venv .venv
uv pip install --python .venv/Scripts/python.exe -r requirements-dev.txt
cp .env.example .env                     # adjust NIT_PHASE, keys (see §5)
.venv/Scripts/python.exe -m app.main     # http://127.0.0.1:8765, loopback only (ADR-014)
```

On start the backend migrates the DB to Alembic head, seeds the codebook from `taxonomy.json` (a broken
codebook aborts startup) and starts the archive worker. `GET /healthz` answers when it is ready.

## 2. Extension (Chrome or Edge)

```bash
cd extension
npm install
npm run build                            # → extension/dist/
```

1. Open `chrome://extensions` (or `edge://extensions`), enable **Developer mode**, **Load unpacked** →
   `extension/dist`.
2. The browser warns that the extension can read all sites. That is ADR-028: `captureVisibleTab` needs
   `<all_urls>` when triggered from an in-page button. The content script only runs on x.com / twitter.com
   and the worker refuses captures from any other tab.
3. **Pin the extension id (numbered setup step, ADR-021):** copy the id shown on the extension card into
   `backend/.env` as `NIT_EXTENSION_ID=<id>` and restart the backend. Until then CORS accepts any
   `chrome-extension://` origin and the backend logs a warning.

A different backend port: `NIT_BACKEND=http://127.0.0.1:<port> npm run build` (loopback only).

## 3. Capturing

![Coding keyboard open under a post: four codes and an account category are pressed, and the tape lists the codes observed in this post](docs/screenshots/coding-light.webp)

*Each code is a key. The corner marks show what the main image will hold.*

| After saving | On a narrow screen |
|---|---|
| ![Printed label on the dark theme: evidence name, full SHA-256, account, post number and the four recorded codes](docs/screenshots/label-dark.webp) | <img src="docs/screenshots/narrow-light.webp" width="260" alt="The panel at 390 pixels: one axis at a time behind named tabs, with the save button fixed at the bottom"> |

*The page, accounts and posts in these pictures are invented.*

- Every post gets **Yakala** and **Kenar** buttons in the free space under the author's picture. Click **Yakala**:
  a keyboard opens at the bottom. Each code is a key, one row per axis; the categories are on the last row. The
  panel also says whether the numeric id (rest_id) was read and from where.
- Press the letter on a key, or click it, or use Tab and space. Press again to take the code back. The letters
  follow your keyboard layout. While the panel is open no key reaches X; in the note, letters are text.
- **Identity:** the rest_id is read from the follow button and accepted only if its @handle is the author's
  (ADR-026). X does not render it for accounts you follow or on timeline rows; open the author's profile and
  capture from there (the profile header carries it), or type it in. If the account is already recorded the
  panel offers its id. It is never guessed; a typed id that contradicts the archive must be confirmed (ADR-032).
- **Kanıtı kaydet** (Ctrl+Enter) finds the same post again, scrolls it clear of X's sticky bars, hides the
  panel and buttons, takes the screenshot and saves. If the row now holds another post, nothing is saved. The printed label shows the evidence name `{account_id}-{seq}` and the full hash.
- A quote or reply detected on the post can be saved as an edge in the same action. **Kenar** records an
  interaction on its own (quote, reply, repost, or a manual mention). If the same one is already on record the
  label names the first; both are kept.
- Backend down: the panel says so and keeps everything you typed; start the backend and press **Yeniden dene**.
  A retry after a lost answer returns the record already written, not a second one.
- An unfinished form (capture or edge) is kept per post until you save it or reload the page.
- After rebuilding the extension press **Reload** on its card and refresh open X tabs.

Files land in `backend/data/evidence/{phase}-{account_id}/`: the crop under the canonical name, the full
viewport as `-viewport.png`, and the sidecar `.json`. They are never edited; corrections are new captures.

## 4. CLI (`backend/`, backend running)

```bash
.venv/Scripts/python.exe -m app.cli bulk-archive --handle ornekhaber --urls-file urls.txt
.venv/Scripts/python.exe -m app.cli pending list              # open each, click Yakala → row completes in place
.venv/Scripts/python.exe -m app.cli pending archive-only 42   # post was deleted before completion
.venv/Scripts/python.exe -m app.cli archive pending           # jobs waiting for you
.venv/Scripts/python.exe -m app.cli archive manual            # opens the submit page, paste the link back
.venv/Scripts/python.exe -m app.cli export manifest --verify  # exit 1 on any mismatch / untracked file
.venv/Scripts/python.exe -m app.cli export case-file 1234567890123456789 -o case.json
.venv/Scripts/python.exe -m app.cli export edges -o edges.csv
```

`edges.csv` ids have up to 19 digits: in Excel import those columns as **Text**, or it rounds them.

The URL list is yours: the tool never fetches X. A handle the backend has not seen needs `--rest-id`.

## 5. Archiving — what is automatic and what is not

For X URLs both services are **manual-first**: Wayback's Save Page Now answers x.com with
`error:blocked-url` (ADR-025) and archive.today answers automated submits with a CAPTCHA (S2). The worker
therefore moves those jobs straight to `manual_pending` without any network call, and `archive manual`
walks you through them. Jobs are never deleted; re-captures of an already archived URL reuse the link
(ADR-022). SPN2 keys (`NIT_WAYBACK_S3_ACCESSKEY` / `NIT_WAYBACK_S3_SECRET`, from archive.org → account →
S3 keys) keep the automated path ready for non-X URLs and for the day archive.org lifts the block.

## 6. Phase switch, backup, restore

- `NIT_PHASE=VK1` during the first case-study sprint; switch to `VK2` **once**, at the start of sprint S2,
  and restart. Every evidence and edge row and the evidence folder carry the phase.
- **Backup:** stop the backend, copy the whole `backend/data/` folder (SQLite + evidence tree together).
- `data/unfinished/` holds files of captures that were cut off (power loss, killed process). They are not
  evidence; look, then delete them yourself. `news_integrity.pre-*.db` is the copy taken before an upgrade.
- **Restore:** stop the backend, put the folder back, start, then run `export manifest --verify`.

## 7. Tests

```bash
cd backend && .venv/Scripts/python.exe -m pytest -q          # 152 tests; `-m ruff check .` for lint
cd extension && npm run check                                # typecheck + 72 unit tests + build into build-check/ (dist/ untouched)
cd extension && npm run e2e                                  # 92 checks in a real Edge/Chrome; add `-- --headless` for Playwright's Chromium
```

`npm run e2e` starts its own backend on a free port with a temporary data folder and serves x.com from a
fixture with a CSP like X's: it never touches your data, X or an archive service. CI runs all three on every push.

Not yet verified: a capture on live x.com with a logged-in session (the extractor fixtures are synthetic,
modelled on the S1 spike's markup) and the Day 7 shakedown in `PLAN.md`.
