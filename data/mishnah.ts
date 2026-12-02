import AsyncStorage from "@react-native-async-storage/async-storage";
import { isoDay } from "./posts";

// The day's Mishnah Yomit (two mishnayot a day) from Sefaria's calendar. Hebrew is Torat Emet 357 (vowelled,
// CC-BY-NC) and the English preview is Dr. Joshua Kulp's Mishnah Yomit (CC-BY); see docs/CREDITS.md.
export type DailyMishnah = {
  date: string;
  ref: string; // "Mishnah Negaim 4:11-5:1"
  heRef: string; // "משנה נגעים ד׳:י״א-ה׳:א׳"
  he: string[];
  en: string[];
};

const API = "https://www.sefaria.org/api";
const HEB = "hebrew|Torat Emet 357";
const ENG = "english|Mishnah Yomit by Dr. Joshua Kulp";

const clean = (s: string) =>
  s
    .replace(/<sup[^>]*footnote-marker[^>]*>[\s\S]*?<\/sup>/g, "")
    .replace(/<i class="footnote">[\s\S]*?<\/i>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const flat = (t: unknown): string[] =>
  (Array.isArray(t) ? t.flatMap((x) => flat(x)) : typeof t === "string" ? [clean(t)] : []).filter(Boolean);

async function get(url: string) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function loadMishnah(date = isoDay(new Date())): Promise<DailyMishnah | null> {
  const key = `gnevents.mishnah.v1.${date}`;
  try {
    const cached = await AsyncStorage.getItem(key);
    if (cached) return JSON.parse(cached);
  } catch {}
  try {
    const [y, m, d] = date.split("-").map(Number);
    const cal = await get(`${API}/calendars?diaspora=1&year=${y}&month=${m}&day=${d}`);
    const item = (cal.calendar_items ?? []).find((i: any) => i?.title?.en === "Daily Mishnah");
    if (!item) return null;
    const url = `${API}/v3/texts/${item.url}?version=${encodeURIComponent(HEB)}&version=${encodeURIComponent(ENG)}`;
    const t = await get(url);
    const he = flat(t.versions?.find((v: any) => v.language === "he")?.text);
    const en = flat(t.versions?.find((v: any) => v.language === "en")?.text);
    if (!he.length) return null;
    const out: DailyMishnah = { date, ref: item.ref, heRef: t.heRef ?? item.displayValue?.he ?? "", he, en };
    AsyncStorage.setItem(key, JSON.stringify(out)).catch(() => {});
    return out;
  } catch {
    return null;
  }
}

// A short English preview for the banner: the first words of today's first mishnah.
export function previewOf(m: DailyMishnah, max = 120) {
  const t = m.en[0] ?? "";
  if (t.length <= max) return t;
  return t.slice(0, t.lastIndexOf(" ", max)).replace(/[,;:.\s]+$/, "") + "…";
}

// "Mishnah Negaim 4:11-5:1" without the leading "Mishnah ".
export const titleOf = (m: DailyMishnah) => m.ref.replace(/^Mishnah /, "").replace(/-/g, "–");
