import AsyncStorage from "@react-native-async-storage/async-storage";
import { isoDay, minyanimOn, upcomingFromSnapshot } from "./schedule";

export type Minyan = {
  type: string; // Shacharit | Mincha | Arvit
  color: string;
  shul: string;
  time: string; // "9:00 PM"
  detail: string;
  at: number; // epoch ms the minyan starts
};

const URL = "https://www.gnzmanim.com/";
const CACHE = "gnevents.minyanim.v2";

const text = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

// gnzmanim.com has no API; its home page lists today's upcoming minyanim as <li data-schedule-row>.
export function parseMinyanim(html: string): Minyan[] {
  const out: Minyan[] = [];
  const rows = html.split("<li data-schedule-row").slice(1);
  for (const row of rows) {
    const passes = /data-(?:passes-at|at)="(\d+)"/.exec(row);
    const type = /data-type-pill[^>]*background-color:\s*(#[0-9a-fA-F]{3,8})[^>]*>([^<]+)</.exec(row);
    const shul = /data-schedule-location[^>]*>\s*<span>([^<]+)</.exec(row);
    const time = /data-time="([^"]+)"/.exec(row);
    const detail = /data-schedule-detail[^>]*>([\s\S]*?)<\/span>\s*(?:<span aria-hidden|<button|<\/div>)/.exec(row);
    if (!passes || !type || !shul || !time) continue;
    out.push({
      type: text(type[2]),
      color: type[1],
      shul: text(shul[1]),
      time: time[1],
      detail: detail ? text(detail[1]) : "",
      at: Number(passes[1]) * 1000,
    });
  }
  return out.sort((a, b) => a.at - b.at);
}

async function page(path: string) {
  const r = await fetch(URL + path, { headers: { Accept: "text/html" } });
  if (!r.ok) throw new Error(String(r.status));
  return parseMinyanim(await r.text());
}

export type Kind = "shacharit" | "mincha" | "arvit";

// Which list a row goes in. The site's "Mincha/Arvit" rows are Maariv, not a prayer of their own.
export function kindsOf(m: Minyan): Kind[] {
  const t = m.type.toLowerCase();
  if (/arvit|maariv|maarev/.test(t)) return ["arvit"];
  if (/mincha/.test(t)) return ["mincha"];
  return ["shacharit"];
}

// The name to show: Arvit and Mincha/Arvit are both just "Maariv".
export function prayerName(m: Minyan) {
  return { shacharit: "Shacharit", mincha: "Mincha", arvit: "Maariv" }[kindsOf(m)[0]];
}

export type Day = { list: Minyan[]; fresh: boolean; tomorrow: boolean };

const DAY = 86400000;

function dedupe(list: Minyan[]) {
  const seen = new Set<string>();
  return list.filter((m) => {
    const k = [m.at, m.shul, m.detail, m.type].join("|");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Every minyan for the day, from the site's own Shacharit, Mincha and Arvit pages. Once the last
// minyan of the day has passed this switches to tomorrow: the bundled day if the site published
// it, otherwise today's times moved forward a day (they can drift by a minute or two).
export async function loadDay(): Promise<Day> {
  const now = Date.now();
  try {
    const [a, b, c] = await Promise.all([page("shacharit"), page("mincha"), page("arvit")]);
    const today = dedupe([...a, ...b, ...c]).sort((x, y) => x.at - y.at);
    if (!today.length) throw new Error("empty");
    let day: Day = { list: today, fresh: true, tomorrow: false };
    if (!today.some((m) => m.at > now)) {
      const tm = isoDay(new Date(now + DAY));
      const bundled = minyanimOn(tm);
      day = {
        list: bundled && bundled.length ? bundled : today.map((m) => ({ ...m, at: m.at + DAY })),
        fresh: true,
        tomorrow: true,
      };
    }
    await AsyncStorage.setItem(CACHE, JSON.stringify({ day, saved: isoDay(new Date(now)) }));
    return day;
  } catch {
    const cached = await AsyncStorage.getItem(CACHE);
    if (cached) {
      const c = JSON.parse(cached) as { day: Day; saved: string };
      if (c.day.list.some((m) => m.at > Date.now())) return { ...c.day, fresh: false };
    }
    // No usable saved copy: the week bundled with the app.
    const today = minyanimOn(isoDay(new Date()));
    if (today && today.some((m) => m.at > Date.now())) return { list: today, fresh: false, tomorrow: false };
    const next = upcomingFromSnapshot();
    const tomorrow = next.length > 0 && isoDay(new Date(next[0].at)) !== isoDay(new Date());
    const day = next.length ? isoDay(new Date(next[0].at)) : null;
    return { list: day ? (minyanimOn(day) ?? next) : [], fresh: false, tomorrow };
  }
}
