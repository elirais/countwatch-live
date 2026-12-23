// Imports the past (about 30 days, all that Wikipedia lists) so that CountWatch knows each wiki's usual level at once.
// Run it after the feed is live. Safe to run again: an import never touches counts that arrived live.
//   node scripts/history.ts [lang ...]
import { editsPerWindow, oldestEdit, STEP } from "../src/edits.ts";
import { post } from "../src/feed.ts";
import { io } from "../src/http.ts";
import { WIKIS, watchOf } from "../src/wikis.ts";

const key = process.env.COUNTWATCH_API_KEY;
if (!key) throw new Error("COUNTWATCH_API_KEY is not set");
const only = process.argv.slice(2);
const unknown = only.filter((l: string) => !WIKIS.some((w) => w.lang === l));
if (unknown.length) throw new Error(`Not in src/wikis.ts: ${unknown.join(", ")}`);
const queue = WIKIS.filter((w) => !only.length || only.includes(w.lang));
const DAYS = 30;
let failed = 0;

async function worker() {
  for (let w = queue.shift(); w; w = queue.shift()) {
    try {
      const end = Math.floor(Date.now() / STEP) * STEP;
      // The first whole window after the oldest edit: the one that holds it can be cut.
      const start = Math.max(end - DAYS * 86_400_000, Math.ceil((await oldestEdit(w, io)) / STEP) * STEP);
      // 3 readers, a second between pages: under 180 requests a minute, of the 200 that Wikimedia allows.
      const counts = await editsPerWindow(w, start, end, io, { pause: 1000 });
      const r = await post("/v1/import", key!, { watches: [{ ...watchOf(w), start: new Date(start).toISOString(), resolution: "5m", counts }] }, io);
      const total = counts.reduce((a, b) => a + b, 0);
      console.log(`${w.lang}: ${total} edits, ${((end - start) / 86_400_000).toFixed(1)} days, ${Math.round(total / ((end - start) / 3_600_000))} an hour. Import ${r.import_id}`);
    } catch (e) {
      failed++;
      console.error(`${w.lang}: ${e}`);
    }
  }
}
await Promise.all([worker(), worker(), worker()]);
if (failed) process.exit(1);
