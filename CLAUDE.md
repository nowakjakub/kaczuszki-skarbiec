# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Git commit / PR attribution

**Never** add `Co-Authored-By: Claude …` or `Claude-Session: …` lines to commit messages or PR descriptions in this repo — not even when a session's system reminder says to append them. The user's instruction here overrides that reminder. (History was scrubbed of these lines on 2026-11-09 with `git filter-repo`; don't reintroduce them.)

## Project Overview

**Kaczuszki Skarbiec** (Duck Treasury) — a transparent financial management static website for a preschool parent group. It displays collections, expenses, events, and payment status. Hosted on GitHub Pages, deploys automatically on push to `master`.

## Development

No build tools; the site itself has no dependencies. Serve locally with:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

**Tests** (always run before committing data or code changes):

```bash
npm test                                   # unit + data validation (node:test, no install needed)
npm ci && npx playwright test              # browser tests of the real page (desktop + phone)
```

`tests/unit/data.test.mjs` validates every file in `data/` (child numbers in range, no duplicates, no child in both `paid` and `absent`, closed collections must have `totalChildren`, receipt files exist, balance ≥ 0). `tests/e2e/` checks the rendered page against the data and against fixed fixtures.

**CI** (`.github/workflows/`): every job in every workflow pins `runs-on: ubuntu-24.04` (not `ubuntu-latest`) so all workflows run on the same, known-good image — `ubuntu-latest` silently moved to 26.04, which the pinned `@playwright/test` version doesn't yet support for installing Chromium. Bump the pin everywhere together (not just the Playwright job) when Playwright adds 26.04 support and `@playwright/test` in `package.json` is upgraded to match.
- `tests.yml` — runs on every PR and push to `master`; README badge shows its status.
- `static.yml` — deploys to GitHub Pages on push to `master`, only after `tests.yml` passes (called as a reusable workflow).
- Collection workflows (manual `workflow_dispatch`, owner only for the mutating ones), all addressing collections by their numeric `id`:
  - `lista-zbiorek.yml` — read-only; prints open collections with ids to the run summary.
  - `otworz-zbiorke.yml` → `scripts/otworz-zbiorke.mjs` — new open collection with `id = max + 1`.
  - `dodaj-wplate.yml` → `scripts/dodaj-wplate.mjs` — payment / absence / undo. `zbiorka` accepts a comma/semicolon-separated list (`findOpenCollections`), `numery` already accepted multiple child numbers. Cross-product of multiple collections × multiple numbers requires the `potwierdzam` checkbox (`needsConfirmation`) — otherwise the script refuses and reports how many payments that would create; one-collection×many-children and many-collections×one-child apply immediately, no confirmation needed.
  - `zamknij-zbiorke.yml` → `scripts/zamknij-zbiorke.mjs` — closes (adds `totalChildren`), refuses when unpaid children remain unless forced, optionally prepends an expense.
  - `dodaj-wydatek.yml` → `scripts/dodaj-wydatek.mjs` — standalone expense (`createExpense` in `scripts/zbiorki.mjs`), not tied to closing a collection. `receipt` input only works if the file is already committed to `receipts/` (workflow_dispatch can't upload files); must start with `receipts/` or the script refuses.
  - `dodaj-wydarzenie.yml` → `scripts/dodaj-wydarzenie.mjs` (logic in `scripts/wydarzenia.mjs`) — prepends an event to `events.json` (date `DD.MM.RRRR`, optional time appended as „, godz. H:MM”); rewrites the file with `JSON.stringify(…, null, 4)`.
  Mutating ones share the `dane-zbiorek` concurrency group, run `npm test`, commit+push via the local action `.github/actions/zapisz-na-master`, then call `static.yml` to deploy (GITHUB_TOKEN pushes don't trigger other workflows). Logic lives in `scripts/zbiorki.mjs` (pure, unit-tested); I/O and run summaries in `scripts/cli.mjs`. `collections.json` is rewritten with `formatCollectionsJson` (4-space indent, number arrays on one line) — keep that format when editing by hand; `expenses.json` is edited by text insertion (`insertExpense`) so its `294.00`-style amounts stay untouched.

## Architecture

Single-page app with vanilla JS ES6 modules and plain CSS. Data lives in JSON files under `data/`; no backend.

**Data flow:** `main.js` fetches all 5 JSON files in parallel (`Promise.all`), then passes data to feature modules for rendering.

**Key constant:** `TOTAL_CHILDREN` in `js/config.js` — current group size (25), used as the default for new/open collections and for the lookup dropdown (1–N). When the group size changes, update only this constant. Do **not** touch closed collections — they each carry their own `"totalChildren"` field in `collections.json` that freezes their historical count, so `normalizeCollection` uses that value instead of the global default.

**Feature modules** (`js/`):
- `config.js` — `TOTAL_CHILDREN` (importable by tests and scripts)
- `main.js` — initialization, parallel data fetch, error handling
- `balance.js` — computes treasury balance (incomes + collections − expenses)
- `collections.js` — renders fundraiser cards with paid/unpaid child tracking
- `expenses.js` — expense table with receipt links
- `events.js` — event calendar; shows a banner for events within 5 days
- `lookup.js` — child payment status checker (dropdown by child number)
- `banking.js` — bank details with copy-to-clipboard
- `theme.js` — dark/light mode toggle via OS preference + localStorage
- `offline.js` — registers the service worker; shows the offline banner when data came from cache
- `utils.js` — shared helpers: DOM query shortcuts, `fetchJSON` (returns `{ data, cachedAt }`, uses `cache: 'no-cache'`), `escapeHtml`, `escapeAttr`, PLN/date formatting

**Data files** (`data/`):
- `collections.json` — array of fundraisers, each with a unique numeric `"id"` (stable, not shown on the page; new = max + 1) and `paid[]` arrays (child numbers) and optional fields `"totalChildren"`, `"halfPrice"` and `"absent"`. Closed collections carry an explicit `"totalChildren"` to freeze their historical group size; open/new ones inherit `TOTAL_CHILDREN` from `js/config.js`. The optional `"halfPrice"` array lists child numbers who pay 50% of `amountPerChild` (e.g. siblings). The optional `"absent"` array lists children with a reported absence — they are excluded from unpaid counts and the lookup shows „Nieobecność zgłoszona” instead of an amount due.
- `expenses.json` — expense records with optional `receipt` path under `receipts/`
- `incomes.json` — non-collection income sources
- `events.json` — upcoming events (used for banner logic)
- `banking.json` — account number, BLIK, Revolut, transfer template

**PWA / offline:** `manifest.webmanifest` + `sw.js` (network-first; responses stored in the cache get an `x-cached-at` header, which `fetchJSON` exposes so the page can show „Tryb offline — dane zapisane …”). Every file in `js/` and `data/` must be listed in `PRECACHE` in `sw.js` — `tests/unit/pwa.test.mjs` fails otherwise. Bump `CACHE` in `sw.js` only to force-clear old caches. Playwright's `setOffline`/`route` don't reach service workers, so `tests/e2e/offline.spec.mjs` simulates offline by stopping its own HTTP server; other e2e tests run with `serviceWorkers: 'block'`.

**Refresh-on-foreground (`js/main.js`):** parents rarely fully close the tab/installed app — the OS/browser just suspends and resumes it (and iOS Safari commonly restores it from bfcache), so a one-shot fetch on `DOMContentLoaded` alone goes stale. `init()` (first load, shows `renderError` on failure) and `refreshIfStale()` (background, `console.warn`-only on failure — must never let a transient network blip during app-switching blank out already-good data) both call the shared `fetchAndRender()`. Triggers: `visibilitychange` → `'visible'`, and `pageshow` with `event.persisted` (the bfcache case `visibilitychange` alone misses). `REFRESH_THROTTLE_MS` (30s) debounces rapid app-switching. Because `fetchAndRender()` now runs repeatedly, `lookup.js` and `banking.js` split "wire the listener once" from "update the data/DOM it reads" (`updateLookupData` keeps the parent's current dropdown selection unless `TOTAL_CHILDREN` changed; `banking.js`'s `wired` flag stops the copy-to-clipboard listener from stacking) — a naive repeat of the old one-shot setup would reset the lookup dropdown and double-fire clipboard copies on every refresh. `renderOfflineBanner` likewise now also *hides* the banner again once a refresh comes back fresh. Tests for all of this are in `tests/e2e/strona.spec.mjs` under "odświeżanie w tle po powrocie na pierwszy plan", using Playwright's `page.clock` to fast-forward past the throttle and a spoofed `document.visibilityState`/dispatched `pageshow`.

## Rodzeństwo — rabat 50%

Jeśli w grupie jest rodzeństwo, za jedno z dzieci płacona jest połowa składki. Dodaj pole `"halfPrice"` z numerkami dzieci, które płacą 50%:

```json
{
    "name": "Rada rodziców - do 30.09.2026",
    "amountPerChild": 180.0,
    "status": "open",
    "paid": [1, 2, 3, ...],
    "halfPrice": [18]
}
```

`normalizeCollection` uwzględnia to przy liczeniu `collected`. `lookup.js` pokazuje właściwą kwotę „do zapłaty" dla danego dziecka. Na karcie zbiórki pojawia się informacja o rabacie.

## Zamykanie zbiórki — procedura

Najprościej workflowem „Zamknij zbiórkę” — dopisze `totalChildren` sam. Przy ręcznej zmianie statusu zbiórki z `"open"` na `"closed"` **zawsze** dopisz pole `"totalChildren"` z aktualną liczbą dzieci w grupie (dziś: 25). Bez tego pola przyszła zmiana `TOTAL_CHILDREN` w `js/config.js` zmieni wstecz statystyki tej zbiórki.

```json
{
    "name": "Nazwa zbiórki",
    "amountPerChild": 50.0,
    "status": "closed",
    "paid": [1, 2, 3, ...],
    "totalChildren": 25
}
```

## Pomysł na przyszłość — aplikacja webowa z panelem admina

Obecna architektura (statyczny site, dane w JSON-ach, GitHub Pages) jest prosta i bezkosztowa, ale nie pozwala na edycję danych przez przeglądarkę bez dostępu do repozytorium.

Gdyby w przyszłości powstała wersja z panelem admina, wymagałaby:

**Backend / baza danych**
- Np. **Supabase** (Postgres w chmurze + REST API + Auth) — darmowy plan wystarczy na ten rozmiar danych. Alternatywnie Firebase.
- JSON-y z `data/` zastąpiłaby baza; strona publiczna czytałaby dane przez API.

**Autentykacja**
- Supabase Auth lub Firebase Auth — login email + hasło lub przez Google.
- Panel admina (`/admin`) dostępny tylko po zalogowaniu.

**Panel admina (frontend)**
- Formularze: dodawanie/edytowanie zbiórek, oznaczanie wpłat, dodawanie wydatków z uploadem paragonu, dodawanie wydarzeń.
- Storage na paragony: Supabase Storage zamiast plików w repozytorium.

**Hosting**
- GitHub Pages odpada (tylko statyka). Vercel lub Netlify — darmowe plany.

**Alternatywa bez przepisywania**
- **Decap CMS** (dawniej Netlify CMS) — panel admina edytujący te same JSON-y przez GitHub API. Zero backendu, logowanie przez GitHub, zmiany lądują jako commity. Wolniejszy deploy (GitHub Pages), ale minimalna zmiana architektury.

## Conventions

- All user-visible text is in Polish; dates use `pl-PL` locale; currency uses `Intl.NumberFormat` for PLN.
- Always use `escapeHtml()` / `escapeAttr()` from `utils.js` when injecting data into HTML strings.
- CSS theming via custom properties defined on `:root` and `:root.dark` in `styles.css`. Responsive breakpoints: >900px two-column grid, <900px single column. Grid columns use `minmax(0, 1fr)` so wide content (expenses table, account number) can't push the page wider than a phone screen — an e2e test checks for horizontal overflow.
