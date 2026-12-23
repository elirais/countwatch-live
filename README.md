# countwatch-live

CountWatch Live: public data watched by [CountWatch](https://countwatch.com) as an ordinary customer. It is a test of the
product end to end and the source of the charts we post. Decisions: ADR 0066 in `elirais/Magnum`.

## What runs

- **Wikipedia edits (SR-1).** One Durable Object reads the Wikimedia
  [EventStreams](https://stream.wikimedia.org/v2/stream/recentchange) `recentchange` stream. It counts edits and new
  pages per 5-minute window, **by each edit's own time**, for 21 Wikipedias: 31 watches, metric `wiki_edits`, tags `wiki` and
  `editor`. Ten (en, de, fr, es, ja, ru, it, zh, pt, he) are split into human and bot edits; eleven (nl, uk, pl, ca, tr,
  ar, fa, id, sv, cs, ko) have human edits only, each in its own time zone. The list is in `src/config.ts`.
- A wiki added later is counted from where the stream stood at the deploy. Its earlier windows are missing, never zeros.
- Every cycle reads until 20 s after the next 5-minute boundary, then sends the closed windows to
  `POST /v1/ingest` as totals (`set`), zeros included. It resends the last 30 minutes, so late events land in their
  own window, and every window CountWatch has not accepted yet, back to 5 h 50 min.
- It resumes the stream from the last event id. If the stream could not resume, the windows in between stay
  **missing**; they are never sent as zeros. A stuck stream sends nothing, so CountWatch raises Silence.
- A cron every 5 minutes re-arms the reader's alarm if it is missing.
- `GET /status` shows the stream position, the last read and the last flush. It shows no counts and no secrets.

- **Wikipedia history (SR-2).** **Actions → history** (or `npm run import:wiki` on your own computer) fetches the last
  30 days of the eleven human-only wikis from each wiki's recent-changes API, one request at a time, and imports them with
  `POST /v1/import` (5-minute counts, zeros included). The first ten were imported on 1 November. Other wikis:
  `--wikis enwiki,hewiki`. Count only, send nothing: `--dry-run`. The counts are saved in `.history/`.

## Set up (once)

1. Showcase account on countwatch.com (Pro). Its sign-in address goes in CountWatch's `INTERNAL_EMAILS` secret, not in
   this repository.
2. Write key, from this folder, signed in as the showcase account:
   `npx countwatch init --print | npx wrangler secret put COUNTWATCH_API_KEY`
3. In **Settings → Secrets and variables → Actions**, add two repository secrets: `CLOUDFLARE_API_TOKEN` (Cloudflare's
   template **Edit Cloudflare Workers**) and `COUNTWATCH_API_KEY` (a write key of the showcase account, for the history).

## Add wikis

1. Add them to `HUMAN_WIKIS` in `src/config.ts`, run `npm run check`, and merge to `main`.
2. **Actions → deploy → Run workflow.** The reader goes on where it stopped, and the Worker keeps its own key.
3. After the first counts arrive, **Actions → history**, with only the new wikis.

## Develop

- `npm run check`: typecheck and tests. The cycle (`src/cycle.ts`) has no Cloudflare imports, so it is tested in Node
  with a fake stream, a fake clock and a fake CountWatch.
- Every step's PR ends with its **product notes** (`PRODUCT-NOTES.md`): what in CountWatch got in the way, with
  evidence. Each real note becomes a task in `elirais/Magnum`. Nothing is worked around here.
