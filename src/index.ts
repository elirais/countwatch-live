import { run } from "./feed.ts";
import { io } from "./http.ts";
import { WIKIS } from "./wikis.ts";

type Env = { COUNTWATCH_API_KEY: string };

export default {
  async scheduled(event, env) {
    if (!env.COUNTWATCH_API_KEY) throw new Error("COUNTWATCH_API_KEY is not set");
    // The newest edits need a few seconds to reach the list. CountWatch checks a minute after each 5-minute mark.
    await io.sleep(15_000);
    await run(WIKIS, env.COUNTWATCH_API_KEY, event.scheduledTime, io);
  },
} satisfies ExportedHandler<Env>;
