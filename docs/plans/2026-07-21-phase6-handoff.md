# Handoff — Phase 6 complete + real-site bugfix (2026-07-21)

Read this first in a new session. It's the fast path to full context — read `PLAN.md` in full afterward for the phase-by-phase history.

## Where things stand

- **Phases 0-6 complete.** Phase 6 (frontend UI, async job model) shipped in commit `a39e756`.
- **This session's bugfix shipped in commit `7bed8af`** ("Phase 6 - Fix bug"), on top of Phase 6. Working tree is clean.
- **Next up: Phase 7 — Tier 1 testing** (unit/integration/E2E, 80%+ server coverage target). See `PLAN.md`'s Phase 7 section for the planned scope.

## What happened this session (in order)

1. User ran the first real capture against their own live site, `https://helloitsphane.framer.website`.
2. Result: UI showed **"Capture complete — 0 pages captured of 1 discovered,"** preview iframe 404'd, Download button stayed enabled over an empty zip.
3. Root-caused and fixed in two layers (both in commit `7bed8af`):
   - **False success on total failure.** `crawlSite()` only downgraded status when a *guardrail* tripped (wall-clock timeout / workspace size cap) — a run where every page simply failed to capture still reported `status: 'complete'`. Fixed:
     - `apps/server/src/crawl/services/crawlSite.service.ts` — logs each page-capture failure (`console.error`) instead of silently stashing it in `warnings[]`.
     - `apps/server/src/jobs/services/captureJobManager.service.ts` — a run with **zero usable pages** (`captured`/`degraded` status) is now reported as job `status: 'failed'`, with the entry page's real failure reason surfaced to the client (e.g. `"Could not capture the page — <reason>"`) instead of a hollow "Complete."
   - **The actual page failure — a real, general bug, not Framer-specific.** Every HTTPS fetch through the SSRF-pinned `undici` dispatcher was crashing with `TypeError [ERR_INVALID_IP_ADDRESS]: Invalid IP address: undefined`. Root cause: Node's Happy-Eyeballs feature (`autoSelectFamily`, on by default in modern Node) asks a custom `lookup` function for **all** candidate addresses (`{ all: true }`) so it can race connections across them. Our SSRF-pinning `lookup` in `ssrf.service.ts` always replies in the single-address form `(err, address, family)` — Node mishandles that mismatch internally and throws on every TLS connect. Fixed with `autoSelectFamily: false` on the dispatcher's connect options (`apps/server/src/capture/services/ssrf.service.ts`) — we already pin to one deliberately-validated IP, so Happy-Eyeballs racing was never wanted anyway.
   - This bug affected **every** real-site capture (any HTTPS URL through the guard), not just this one Framer site. It was never caught by the fixture test suite, presumably because those tests exercise the guard/dispatcher against local fixture servers, not a real public dual-stack TLS host.
4. Also fixed while investigating: `apps/server/src/capture/services/fetchResource.service.ts` now sends real browser `User-Agent`/`Accept`/`Accept-Language` headers (defensive — some CDN edges challenge or redirect-loop header-less requests).
5. **Verified:** `tsc -b` clean, 186/186 backend tests passing, and — before touching production code — confirmed the actual fix via a throwaway CLI script that called the real `fetchRaw()`/`resolveSafeFetchTarget()` directly against the live URL (200 OK, ~239 KB body). Script was deleted after use, nothing scratch left behind.
6. User re-tested in the browser: **capture now completes successfully.** User flagged "have some issue/or not" but didn't specify what — that's open, see below.

## Dev workflow note learned this session

`npm run dev` at the repo root runs web + server together via `concurrently`, interleaving `[web]`/`[server]`-prefixed output — server-side errors (like the one above) were easy to miss in that combined stream. **When debugging server-side capture failures, run the two workspaces in separate terminals instead:**

```
npm run dev -w apps/web      # terminal 1 — UI on :5173
npm run dev -w apps/server   # terminal 2 — server on :3001, clean logs
```

The Vite dev proxy (`/api` → `:3001`) works unchanged either way.

## Open items for the next session

1. **"Have some issue/or not" — needs clarification from the user first.** The capture now completes, but the user flagged something as possibly still off without specifics (missing assets? broken animations? preview rendering oddly? something else?). **First thing to do in the new session: ask the user what specifically looked wrong**, ideally with a screenshot or the exact page/behavior that didn't match the live site. Don't guess or start "fixing" speculatively before that's clarified.

2. **Known, unfixed, already flagged in `PLAN.md`'s Phase 6 addendum:** `apps/server/src/capture/services/capturePage.service.ts` wraps the *entire* per-page pipeline (raw HTML fetch + resource fetches + the Playwright discovery pass) in a single `PER_PAGE_TIMEOUT_MS` (20s) race (`withTimeout(...)`). Framer pages commonly never reach Playwright's `networkidle` state (continuous animation/analytics traffic keeps the network "busy"), so a page whose HTML *was* successfully fetched and written can still lose that work if the Playwright enrichment pass runs past 20s — the current `catch` in `capturePage()` discards everything and reports the page `failed` instead of `degraded`. This is a strong candidate to fix as part of Phase 7 (or before, if the "some issue" the user saw turns out to be pages showing degraded/missing interactive behavior). The fix shape: don't let a slow-but-successful HTML fetch be thrown away by an enrichment-pass timeout — only the Playwright discovery portion should be best-effort/timeout-tolerant.

3. **Phase 7 — Tier 1 testing** is the planned next phase per `PLAN.md`: unit tests (SSRF/URL validator, normalized-URL dedupe, asset-URL rewriter, zip-slip prevention), integration tests against a local fixture mini-site and the checked-in real-Framer-page fixture, and a Playwright E2E test (paste fixture URL → download → unzip → serve → assert interactive behaviors + local link resolution). Target: 80%+ coverage on server-side logic.

## Session cost note

This session's spend was unusually high (~$970 across the full session that included Phase 6 implementation + this bugfix). If a similar live-site debugging need comes up again, prefer the "isolated CLI script hitting the real production function directly" approach used here — it found the root cause in two tool calls, versus a lot of back-and-forth over invisible server logs.

## Key files touched this session

- `apps/server/src/capture/services/ssrf.service.ts` — the real fix (`autoSelectFamily: false`)
- `apps/server/src/capture/services/fetchResource.service.ts` — browser headers
- `apps/server/src/crawl/services/crawlSite.service.ts` — log page failures
- `apps/server/src/jobs/services/captureJobManager.service.ts` (+ `.test.ts`) — zero-capture → failed status
- `PLAN.md` — Phase 6 addendum with full writeup (search for "Post-Phase-6 real-world bug fixes")
