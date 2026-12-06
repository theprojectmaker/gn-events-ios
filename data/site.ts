import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { clock, isoDay, minyanimOn, zmanimFor } from "./schedule";
import type { Minyan } from "./zmanim";

// Everything gnzmanim.com publishes for a day: every zman (with how the site works it out) and every
// minyan at every shul. The site only shows today and the next 6 days, so later days fall back to the
// year of zmanim that ships with the app (worked out the same way) and minyanim are not available.
const BASE = "https://www.gnzmanim.com";
const DAY = 86400000;

export type Zman = { label: string; short: string; he: string; time: string; at: number; how?: string; about: string };

// Hebrew names and a one-line meaning for each zman the site lists, in its own order.
export const ZMAN_INFO: Record<string, { short: string; he: string; about: string }> = {
  "Alot Hashachar": { short: "Dawn", he: "עלות השחר", about: "First light. The earliest time for most morning mitzvot." },
  "Earliest Tallit/Tefillin": { short: "Tallit & tefillin", he: "זמן ציצית ותפילין", about: "Light enough to recognize someone. The earliest time to put on tallit and tefillin." },
  Sunrise: { short: "Sunrise", he: "הנץ החמה", about: "The ideal time to start the Amidah of Shacharit (vatikin)." },
  "Latest Shema (MA)": { short: "Latest Shema (Magen Avraham)", he: "סוף זמן קריאת שמע מג״א", about: "The earlier, stricter deadline for saying Shema." },
  "Latest Shema (Gra)": { short: "Latest Shema (Gra)", he: "סוף זמן קריאת שמע גר״א", about: "The deadline for saying Shema according to the Vilna Gaon." },
  "Latest Berachot Shema": { short: "Latest Shacharit", he: "סוף זמן תפילה", about: "The last time for the morning Amidah and the blessings of Shema." },
  Chatzot: { short: "Midday", he: "חצות היום", about: "Halachic noon, halfway between sunrise and sunset." },
  "Earliest Mincha": { short: "Earliest Mincha", he: "מנחה גדולה", about: "Half an hour after midday. Mincha can be said from now." },
  "Preferable Mincha": { short: "Mincha ketana", he: "מנחה קטנה", about: "The preferred time to start Mincha." },
  "Plag Hamincha - Halacha Berura": { short: "Plag Hamincha (Halacha Berura)", he: "פלג המנחה", about: "From here Shabbat can be brought in early and Arvit said early." },
  "Plag Hamincha - Yalkut Yosef": { short: "Plag Hamincha (Yalkut Yosef)", he: "פלג המנחה", about: "Plag Hamincha as counted in Yalkut Yosef." },
  Shekiah: { short: "Sunset", he: "שקיעה", about: "Sunset. Mincha should be finished by now." },
  "Tzet Hakokhavim": { short: "Nightfall", he: "צאת הכוכבים", about: "Three stars are out. Shema of the night can be said." },
  "Tzet Lekhumra/Fasts Ends (when applicable)": { short: "Nightfall (stricter) · fasts end", he: "צאת הכוכבים לחומרא", about: "A later nightfall, used for when fasts end." },
  "Tzet (Rabbeinu Tam)": { short: "Rabbeinu Tam", he: "צאת ר״ת", about: "Nightfall according to Rabbeinu Tam, used by many for the end of Shabbat." },
  "Chatzot Layla": { short: "Midnight", he: "חצות הלילה", about: "Halachic midnight. The last time for the night Shema (preferably)." },
};

// The seven days the site publishes, starting today.
export function siteDays(now = new Date()) {
  return Array.from({ length: 7 }, (_, i) => isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)));
}

const text = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&apos;|&rsquo;/g, "'")
    .replace(/&middot;/g, "·")
    .replace(/&deg;/g, "°")
    .replace(/&mdash;/g, "—")
    .replace(/\s+/g, " ")
    .trim();

// "7:45 PM" on a given date, New York time on the phone.
function atOf(iso: string, time: string) {
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(time);
  if (!m) return 0;
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === "PM") h += 12;
  const [y, mo, d] = iso.split("-").map(Number);
  return new Date(y, mo - 1, d, h, Number(m[2])).getTime();
}

async function getHtml(path: string) {
  const r = await fetch(BASE + path, { headers: { Accept: "text/html" } });
  if (!r.ok) throw new Error(String(r.status));
  return r.text();
}

export function parseZmanim(html: string, iso: string): Zman[] {
  const out: Zman[] = [];
  for (const block of html.split(/<dialog id="schedule-zman-\d+"/).slice(1)) {
    const label = /<h2[^>]*>([^<]+)<\/h2>/.exec(block);
    const he = /lang="he">([^<]+)</.exec(block);
    const time = /text-2xl[^>]*>([^<]+)<\/p>/.exec(block);
    const how = /data-schedule-steps[^>]*>([\s\S]*?)<\/p>/.exec(block);
    if (!label || !time) continue;
    const l = text(label[1]);
    const info = ZMAN_INFO[l];
    out.push({
      label: l,
      short: info?.short ?? l,
      he: he ? text(he[1]) : info?.he ?? "",
      time: text(time[1]),
      at: atOf(iso, text(time[1])),
      how: how ? text(how[1]).replace(/^This schedule uses /, "").replace(/, rounded to the nearest minute\.$/, "") : undefined,
      about: info?.about ?? "",
    });
  }
  return out;
}

export function parseDay(html: string, iso: string): Minyan[] {
  const out: Minyan[] = [];
  for (const row of html.split("<li data-schedule-row").slice(1)) {
    const type = /data-type-pill[^>]*background-color:\s*(#[0-9a-fA-F]{3,8})[^>]*>([^<]+)</.exec(row);
    const shul = /data-schedule-location[^>]*>\s*<span>([^<]+)</.exec(row);
    const time = /data-time="([^"]+)"/.exec(row);
    const detail = /data-schedule-detail[^>]*>([\s\S]*?)<\/span>\s*(?:<span aria-hidden|<button|<\/div>)/.exec(row);
    if (!type || !shul || !time) continue;
    out.push({ type: text(type[2]), color: type[1], shul: text(shul[1]), time: time[1], detail: detail ? text(detail[1]) : "", at: atOf(iso, time[1]) });
  }
  return out.sort((a, b) => a.at - b.at);
}

// Bundled fallback for a day's zmanim (the year that ships with the app).
function bundledZmanim(iso: string): Zman[] {
  const z = zmanimFor(iso);
  if (!z) return [];
  const [y, mo, d] = iso.split("-").map(Number);
  return Object.keys(ZMAN_INFO)
    .map((label) => {
      const t = z.times.find((x) => x.label === label);
      if (!t) return null;
      const info = ZMAN_INFO[label];
      return { label, short: info.short, he: info.he, time: clock(t.min), at: new Date(y, mo - 1, d, 0, t.min).getTime(), about: info.about } as Zman;
    })
    .filter(Boolean) as Zman[];
}

type Got<T> = { data: T; live: boolean };
async function cached<T>(key: string, fetcher: () => Promise<T>, ok: (t: T) => boolean, fallback: () => T): Promise<Got<T>> {
  try {
    const data = await fetcher();
    if (!ok(data)) throw new Error("empty");
    AsyncStorage.setItem(key, JSON.stringify({ data, at: Date.now() })).catch(() => {});
    return { data, live: true };
  } catch {
    const s = await AsyncStorage.getItem(key).catch(() => null);
    if (s) return { data: JSON.parse(s).data as T, live: false };
    return { data: fallback(), live: false };
  }
}

const inWindow = (iso: string) => siteDays().includes(iso);
const today = () => isoDay(new Date());

export function loadZmanim(iso: string) {
  if (!inWindow(iso)) return Promise.resolve({ data: bundledZmanim(iso), live: false });
  return cached(`gnevents.site.z.${iso}`, async () => parseZmanim(await getHtml(iso === today() ? "/zmanim" : `/zmanim/${iso}`), iso), (z) => z.length > 8, () => bundledZmanim(iso));
}

export function loadMinyanim(iso: string) {
  if (!inWindow(iso)) return Promise.resolve({ data: [] as Minyan[], live: false });
  return cached(`gnevents.site.m.${iso}`, async () => parseDay(await getHtml(iso === today() ? "/calendar" : `/calendar/${iso}`), iso), (l) => l.length > 0, () => minyanimOn(iso) ?? []);
}

// Hooks for screens: the data for a day, refreshed when the day changes or `tick` goes up.
export function useSiteDay<T>(loader: (iso: string) => Promise<Got<T>>, iso: string, tick = 0) {
  const [got, setGot] = useState<(Got<T> & { iso: string }) | null>(null);
  useEffect(() => {
    let live = true;
    loader(iso).then((g) => live && setGot({ ...g, iso }));
    return () => {
      live = false;
    };
  }, [loader, iso, tick]);
  return got && got.iso === iso ? got : null;
}

export const hoursUntil = (at: number, now: number) => {
  const m = Math.round((at - now) / 60000);
  if (m < 1) return "";
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  return h < 24 ? `in ${h} hr${m % 60 ? ` ${m % 60} min` : ""}` : "";
};
export { DAY };

// Once a day (on opening the app, or coming back to it on a new day) pull the whole published week
// from gnzmanim.com: every zman and every minyan for today and the next 6 days, saved for offline.
const REFRESHED = "gnevents.site.refreshed";
let refreshing: Promise<void> | null = null;
export function refreshSiteWeek(force = false) {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const day = isoDay(new Date());
    if (!force && (await AsyncStorage.getItem(REFRESHED).catch(() => null)) === day) return;
    let ok = 0;
    for (const iso of siteDays()) {
      const [z, m] = await Promise.all([loadZmanim(iso), loadMinyanim(iso)]);
      if (z.live && m.live) ok++;
    }
    if (ok >= 5) await AsyncStorage.setItem(REFRESHED, day).catch(() => {});
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}
