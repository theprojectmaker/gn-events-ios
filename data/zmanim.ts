import AsyncStorage from "@react-native-async-storage/async-storage";

export type Minyan = {
  type: string; // Shacharit | Mincha | Arvit
  color: string;
  shul: string;
  time: string; // "9:00 PM"
  detail: string;
  at: number; // epoch ms the minyan starts
};

const URL = "https://www.gnzmanim.com/";
const CACHE = "gnevents.minyanim.v1";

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

export type Loaded = { list: Minyan[]; fresh: boolean; tomorrow: boolean };

// Home page = what is left today. After the last Arvit it is empty, so fall back to the Shacharit
// page (today's schedule) moved forward a day: the times can drift by a minute or two.
export async function loadMinyanim(): Promise<Loaded> {
  try {
    const now = Date.now();
    let list = (await page("")).filter((m) => m.at > now);
    let tomorrow = false;
    if (!list.length) {
      list = (await page("shacharit")).map((m) => {
        let at = m.at;
        while (at <= now) at += 86400000;
        return { ...m, at };
      });
      list.sort((a, b) => a.at - b.at);
      tomorrow = true;
    }
    await AsyncStorage.setItem(CACHE, JSON.stringify({ list, tomorrow }));
    return { list, fresh: true, tomorrow };
  } catch {
    const cached = await AsyncStorage.getItem(CACHE);
    const c = cached ? JSON.parse(cached) : { list: [], tomorrow: false };
    return { list: c.list.filter((m: Minyan) => m.at > Date.now()), fresh: false, tomorrow: c.tomorrow };
  }
}
