// Counts a Wikipedia's human edits (and new pages) per 5 minutes, from its public list of recent changes. It asks for
// the times only: no names, no titles.
import { type Io, json } from "./http.ts";
import type { Wiki } from "./wikis.ts";

export const STEP = 5 * 60_000;
/** Wikimedia asks every client to say who it is and how to reach it; without that the limit is 10 requests a minute. */
export const USER_AGENT = "CountWatchLive/1.0 (https://countwatch.com)";

const iso = (t: number) => new Date(t).toISOString().slice(0, 19) + "Z";
const headers = (agent: string) => ({ "User-Agent": agent, "Api-User-Agent": agent });

function address(w: Wiki, more: Record<string, string>): string {
  const q = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", list: "recentchanges",
    rcprop: "timestamp", rctype: "edit|new", rcshow: "!bot", rcdir: "newer", ...more,
  });
  return `https://${w.lang}.wikipedia.org/w/api.php?${q}`;
}

async function ask(w: Wiki, more: Record<string, string>, on: Io, agent: string) {
  const d = await json(address(w, more), { headers: headers(agent) }, on);
  // The API answers 200 with an `error` when it refuses: never read that as "no edits".
  if (!Array.isArray(d?.query?.recentchanges)) throw new Error(`${w.lang}: ${JSON.stringify(d?.error ?? d).slice(0, 200)}`);
  return d as { query: { recentchanges: { timestamp: string }[] }; continue?: { rccontinue: string } };
}

/** Edits in each 5-minute window from `start` up to `end` (both on a 5-minute mark). All of them, or an error. */
export async function editsPerWindow(w: Wiki, start: number, end: number, on: Io, o: { pause?: number; agent?: string } = {}): Promise<number[]> {
  const counts = new Array<number>((end - start) / STEP).fill(0);
  let more: Record<string, string> = {};
  for (;;) {
    const d = await ask(w, { rclimit: "500", rcstart: iso(start), rcend: iso(end - 1000), ...more }, on, o.agent ?? USER_AGENT);
    for (const e of d.query.recentchanges) {
      const i = Math.floor((Date.parse(e.timestamp) - start) / STEP);
      if (!(i >= 0 && i < counts.length)) throw new Error(`${w.lang}: an edit outside the time asked for: ${e.timestamp}`);
      counts[i]!++;
    }
    if (!d.continue) return counts;
    more = { rccontinue: d.continue.rccontinue };
    if (o.pause) await on.sleep(o.pause);
  }
}

/** The time of the oldest edit the wiki still lists (about 30 days back). */
export async function oldestEdit(w: Wiki, on: Io, agent = USER_AGENT): Promise<number> {
  const d = await ask(w, { rclimit: "1" }, on, agent);
  const at = d.query.recentchanges[0]?.timestamp;
  if (!at) throw new Error(`${w.lang}: the list is empty`);
  return Date.parse(at);
}
