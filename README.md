# countwatch-live

Sends the number of human edits on 15 Wikipedias to [CountWatch](https://countwatch.com), which alerts when a wiki
spikes, drops or goes silent. Counts only: no names, no titles, no users.

It is one Cloudflare Worker that runs every 5 minutes. Each run reads the last hour of
[recent changes](https://www.mediawiki.org/wiki/API:RecentChanges) again and sends each 5-minute total with `set`, so a
repeat counts nothing twice and a missed run is filled by the next one. There is no database. A wiki that does not
answer is left out of that run, never sent as 0.

The first feed (en, de, fr, es, ja, ru, it, zh, pt and he, human and bot) is a different Worker and keeps running. This
one has its own name, so a deploy does not replace it.

## Put it live

1. In CountWatch, open the CountWatch Live account and make a **write** key: **Settings → API keys**.
2. In this repository, open **Settings → Secrets and variables → Actions** and add three secrets:
   - `COUNTWATCH_API_KEY`: that write key.
   - `CLOUDFLARE_API_TOKEN`: a Cloudflare token made from the template **Edit Cloudflare Workers**.
   - `CLOUDFLARE_ACCOUNT_ID`: your Cloudflare account id.
3. **Actions → deploy → Run workflow.** The first counts arrive within 5 minutes.
4. **Actions → history → Run workflow**, once, after the first counts. It imports about 30 days, so CountWatch knows
   each wiki's usual level the same day.

## Change the wikis

Edit `src/wikis.ts`, run `npm run check`, deploy, then run `history` with the new languages.

## Check it

`npm run check` runs the types, the tests and a build. In Cloudflare, a run that could not read a wiki or send its counts
shows as failed, with the reason, in the Worker's logs.
