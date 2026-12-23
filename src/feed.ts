import { editsPerWindow, STEP } from "./edits.ts";
import { type Io, json } from "./http.ts";
import { type Wiki, watchOf } from "./wikis.ts";

export const API = "https://api.countwatch.com";
/** Each run reads this much again. `set` replaces a window's total, so a repeat counts nothing twice, and a missed run
 * (or one wiki that did not answer) is filled by the next run within the hour. */
const LOOK_BACK = 60 * 60_000;
/** Wikimedia allows at most 3 requests at a time. */
const AT_ONCE = 3;

export const post = (path: string, key: string, body: unknown, on: Io) =>
  json(API + path, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }, on);

/** One run at `now`: every wiki's last hour of closed windows, in one request to CountWatch. A wiki that cannot be read
 * is left out, never sent as 0; the run still sends the others, then fails so that the log shows it. */
export async function run(wikis: readonly Wiki[], key: string, now: number, on: Io, agent?: string) {
  const end = now - (now % STEP);
  const start = end - LOOK_BACK;
  const points: object[] = [];
  const problems: string[] = [];
  const queue = [...wikis];
  const worker = async () => {
    for (let w = queue.shift(); w; w = queue.shift()) {
      try {
        const counts = await editsPerWindow(w, start, end, on, agent ? { agent } : {});
        counts.forEach((set, i) => points.push({ ...watchOf(w), ts: new Date(start + i * STEP).toISOString(), set }));
      } catch (e) {
        problems.push(String(e));
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  if (points.length) {
    const r = await post("/v1/ingest", key, { points, service: "Wikipedia" }, on);
    if (r.rejected?.length) problems.push(`CountWatch refused ${r.rejected.length} points: ${JSON.stringify(r.rejected[0]).slice(0, 300)}`);
  }
  if (problems.length) throw new Error(problems.join("\n"));
  return points.length;
}
