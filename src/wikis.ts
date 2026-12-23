/** The Wikipedias this feed follows: human edits only. `tz` is where most of its editors live, so CountWatch learns
 * the hours of their day. The first feed already sends en, de, fr, es, ja, ru, it, zh, pt and he: never add those here
 * while it runs, or both would write the same watch. */
export const WIKIS = [
  { lang: "pl", tz: "Europe/Warsaw" },
  { lang: "nl", tz: "Europe/Amsterdam" },
  { lang: "uk", tz: "Europe/Kyiv" },
  { lang: "ar", tz: "Asia/Riyadh" },
  { lang: "fa", tz: "Asia/Tehran" },
  { lang: "sv", tz: "Europe/Stockholm" },
  { lang: "ko", tz: "Asia/Seoul" },
  { lang: "tr", tz: "Europe/Istanbul" },
  { lang: "vi", tz: "Asia/Ho_Chi_Minh" },
  { lang: "id", tz: "Asia/Jakarta" },
  { lang: "cs", tz: "Europe/Prague" },
  { lang: "fi", tz: "Europe/Helsinki" },
  { lang: "hu", tz: "Europe/Budapest" },
  { lang: "ca", tz: "Europe/Madrid" },
  { lang: "no", tz: "Europe/Oslo" },
] as const;

export type Wiki = { lang: string; tz: string };

/** The watch of one wiki, named as the first feed names its own. */
export const watchOf = (w: Wiki) => ({ metric: "wiki_edits", tags: { wiki: `${w.lang}wiki`, editor: "human" }, tz: w.tz });
