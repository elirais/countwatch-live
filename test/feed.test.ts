import { expect, it, vi } from "vitest";
import { editsPerWindow, oldestEdit, STEP } from "../src/edits.ts";
import { run } from "../src/feed.ts";
import { type Io, json } from "../src/http.ts";
import { WIKIS } from "../src/wikis.ts";

const NOW = Date.parse("2026-12-23T18:00:03Z");
const END = Date.parse("2026-12-23T18:00:00Z");
const PL = { lang: "pl", tz: "Europe/Warsaw" };
const NL = { lang: "nl", tz: "Europe/Amsterdam" };

/** Wikipedia with these edit times per language (two to a page), and CountWatch, which keeps what it was sent. */
function world(edits: Record<string, string[] | "down">, answer: object = { accepted: 1, rejected: [] }) {
  const sent: { url: string; auth: string | null; body: any }[] = [];
  const asked: { url: URL; agent: string | null }[] = [];
  const sleep = vi.fn(async () => {});
  const fake = async (input: any, init: any) => {
    const url = new URL(String(input));
    const h = new Headers(init.headers);
    if (url.host === "api.countwatch.com") {
      sent.push({ url: url.pathname, auth: h.get("authorization"), body: JSON.parse(init.body) });
      return Response.json(answer);
    }
    asked.push({ url, agent: h.get("user-agent") });
    const all = edits[url.host.split(".")[0]!]!;
    if (all === "down") return new Response("busy", { status: 503 });
    const q = url.searchParams;
    const inside = all.filter((t) => (!q.has("rcstart") || t >= q.get("rcstart")!) && (!q.has("rcend") || t <= q.get("rcend")!)).sort();
    const from = Number(q.get("rccontinue") ?? 0);
    const size = Math.min(2, Number(q.get("rclimit")));
    return Response.json({
      ...(inside.length > from + size ? { continue: { rccontinue: String(from + size) } } : {}),
      query: { recentchanges: inside.slice(from, from + size).map((timestamp) => ({ timestamp })) },
    });
  };
  return { on: { fetch: fake as typeof fetch, sleep } satisfies Io, sent, asked, sleep };
}

it("counts every page of edits, each in its own 5-minute window, up to the last closed one", async () => {
  const w = world({ pl: ["2026-12-23T17:49:59Z", "2026-12-23T17:50:00Z", "2026-12-23T17:54:59Z", "2026-12-23T17:55:00Z", "2026-12-23T17:59:59Z", "2026-12-23T17:59:59Z", "2026-12-23T18:00:00Z"] });
  expect(await editsPerWindow(PL, END - 2 * STEP, END, w.on)).toEqual([2, 3]);
  expect(w.asked).toHaveLength(3);
  expect(w.asked[0]!.agent).toMatch(/^CountWatchLive\/.*https:/);
  expect(Object.fromEntries(w.asked[0]!.url.searchParams)).toMatchObject({ rcshow: "!bot", rctype: "edit|new", rcprop: "timestamp" });
});

it("sends the last hour of every wiki in one request, quiet windows as 0, as totals that a repeat replaces", async () => {
  const w = world({ pl: ["2026-12-23T17:59:00Z"], nl: [] });
  await run([PL, NL], "key", NOW, w.on);
  expect(w.sent).toHaveLength(1);
  const { url, auth, body } = w.sent[0]!;
  expect([url, auth, body.points.length]).toEqual(["/v1/ingest", "Bearer key", 24]);
  const pl = body.points.filter((p: any) => p.tags.wiki === "plwiki");
  expect(pl[0]).toEqual({ metric: "wiki_edits", tags: { wiki: "plwiki", editor: "human" }, tz: "Europe/Warsaw", ts: "2026-12-23T17:00:00.000Z", set: 0 });
  expect(pl.at(-1)).toMatchObject({ ts: "2026-12-23T17:55:00.000Z", set: 1 });
});

it("leaves out a wiki that does not answer, sends the others, and fails the run", async () => {
  const w = world({ pl: "down", nl: [] });
  await expect(run([PL, NL], "key", NOW, w.on)).rejects.toThrow(/pl\.wikipedia\.org: 503/);
  expect(new Set(w.sent[0]!.body.points.map((p: any) => p.tags.wiki))).toEqual(new Set(["nlwiki"]));
});

it("never reads a refusal that comes as 200 as no edits", async () => {
  const on: Io = { fetch: (async () => Response.json({ error: { code: "ratelimited" } })) as any, sleep: async () => {} };
  await expect(editsPerWindow(PL, END - STEP, END, on)).rejects.toThrow(/ratelimited/);
  await expect(oldestEdit(PL, on)).rejects.toThrow(/ratelimited/);
});

it("fails when CountWatch refuses points", async () => {
  const w = world({ pl: [] }, { accepted: 0, rejected: [{ index: 0, code: "watch_limit_reached" }] });
  await expect(run([PL], "key", NOW, w.on)).rejects.toThrow(/refused 1 points.*watch_limit_reached/);
});

it("waits as long as it is told on 429, and does not ask again when the key is wrong", async () => {
  const sleep = vi.fn(async () => {});
  const answers = [new Response("slow", { status: 429, headers: { "retry-after": "7" } }), Response.json({ ok: 1 })];
  expect(await json("https://x.test/", {}, { fetch: (async () => answers.shift()!) as any, sleep })).toEqual({ ok: 1 });
  expect(sleep).toHaveBeenCalledWith(7000);
  const no = vi.fn(async () => new Response("bad key", { status: 401 }));
  await expect(json("https://x.test/", {}, { fetch: no as any, sleep })).rejects.toThrow(/401 bad key/);
  expect(no).toHaveBeenCalledTimes(1);
});

it("follows no wiki twice, and none that the first feed sends", () => {
  const langs = WIKIS.map((w) => w.lang as string);
  expect(new Set(langs).size).toBe(langs.length);
  for (const l of ["en", "de", "fr", "es", "ja", "ru", "it", "zh", "pt", "he"]) expect(langs).not.toContain(l);
  for (const w of WIKIS) expect(() => new Intl.DateTimeFormat("en", { timeZone: w.tz })).not.toThrow();
});
