const TRIES = 4;
const LONGEST_WAIT_S = 60;

export type Io = { fetch: typeof fetch; sleep: (ms: number) => Promise<unknown> };
export const io: Io = { fetch: (...a) => fetch(...a), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) };

/** One JSON answer. Asks again when the other side is busy (429, 5xx) or cannot be reached, after the wait it names. */
export async function json(url: string, init: RequestInit, on: Io): Promise<any> {
  const host = new URL(url).host;
  for (let n = 1; ; n++) {
    let why: string;
    let wait = 2 ** n;
    try {
      const res = await on.fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
      if (res.ok) return await res.json();
      why = `${res.status} ${(await res.text()).slice(0, 200)}`;
      if (res.status !== 429 && res.status < 500) throw new Refused(`${host}: ${why}`);
      wait = Number(res.headers.get("retry-after")) || wait;
    } catch (e) {
      if (e instanceof Refused) throw e;
      why = String(e);
    }
    if (n === TRIES || wait > LONGEST_WAIT_S) throw new Error(`${host}: ${why}`);
    await on.sleep(wait * 1000);
  }
}
class Refused extends Error {}
