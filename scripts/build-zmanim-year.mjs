// A year of Great Neck zmanim, computed with the same KosherJava definitions gnzmanim.com states on its
// Zmanim page (location 40.79602, -73.73434, sea level, New York time, rounded to the nearest minute).
// Needs: npm i --no-save kosher-zmanim luxon. Usage: node scripts/build-zmanim-year.mjs 2026-12-01 365
import fs from "node:fs";
import path from "node:path";
import kz from "kosher-zmanim";

const { ComplexZmanimCalendar, GeoLocation, JewishCalendar, HebrewDateFormatter, Luxon } = kz;
const { DateTime } = Luxon;

const ZONE = "America/New_York";
const OUT = process.env.OUT ?? path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\//, "")), "..", "data", "gnzmanim");

const geo = new GeoLocation("Great Neck", 40.79602, -73.73434, 0, ZONE);
const mins = (dt, add = 0) => {
  const z = dt.setZone(ZONE);
  const total = z.hour * 60 + z.minute + (z.second + z.millisecond / 1000 >= 30 ? 1 : 0) + add;
  return ((total % 1440) + 1440) % 1440;
};

export function zmanimFor(iso) {
  const c = new ComplexZmanimCalendar(geo);
  c.setDate(DateTime.fromISO(iso, { zone: ZONE }));
  const day = DateTime.fromISO(iso, { zone: ZONE }).weekday; // 5 = Friday
  const z = {
    "Alot Hashachar": mins(c.getAlos16Point1Degrees(), 10),
    "Earliest Tallit/Tefillin": mins(c.getMisheyakir11Point5Degrees(), -2),
    Sunrise: mins(c.getSunrise()),
    "Latest Shema (MA)": mins(c.getSofZmanShmaMGA72Minutes()),
    "Latest Shema (Gra)": mins(c.getSofZmanShmaGRA()),
    "Latest Berachot Shema": mins(c.getSofZmanTfilaGRA()),
    Chatzot: mins(c.getChatzos()),
    "Earliest Mincha": mins(c.getMinchaGedolaGreaterThan30()),
    "Preferable Mincha": mins(c.getMinchaKetana()),
    "Plag Hamincha - Halacha Berura": mins(c.getPlagHamincha()),
    "Plag Hamincha - Yalkut Yosef": mins(c.getPlagHaminchaAteretTorah(), -15),
    Shekiah: mins(c.getSunset()),
    "Tzet Hakokhavim": mins(c.getTzaisGeonim3Point7Degrees(), -1),
    "Tzet Lekhumra/Fasts Ends (when applicable)": mins(c.getTzaisGeonim3Point8Degrees(), 5),
    "Tzet (Rabbeinu Tam)": mins(c.getTzais72()),
    "Chatzot Layla": mins(c.getSolarMidnight()),
  };
  if (day === 5) z["Candle Lighting"] = mins(c.getSunset(), -18);
  return z;
}

export function calendarFor(iso) {
  const d = DateTime.fromISO(iso, { zone: ZONE });
  const jc = new JewishCalendar(new Date(d.year, d.month - 1, d.day));
  const en = new HebrewDateFormatter();
  const he = new HebrewDateFormatter();
  he.setHebrewFormat(true);
  const out = { hebrew: en.format(jc), hebrewHe: he.format(jc) };
  if (jc.getDayOfWeek() === 7) {
    const parsha = jc.getParsha();
    if (parsha) out.parsha = en.formatParsha(jc.getParsha());
  }
  const yomTov = en.formatYomTov(jc);
  if (yomTov) out.yomTov = yomTov;
  if (jc.isChanukah()) out.chanukah = jc.getDayOfChanukah();
  if (jc.isRoshChodesh()) out.roshChodesh = true;
  return out;
}

if (process.argv[1] && process.argv[1].endsWith("build-zmanim-year.mjs")) {
  const start = process.argv[2] ?? "2026-12-01";
  const count = Number(process.argv[3] ?? 365);
  const days = {};
  let d = DateTime.fromISO(start, { zone: ZONE });
  for (let i = 0; i < count; i++, d = d.plus({ days: 1 })) {
    const iso = d.toISODate();
    days[iso] = { z: zmanimFor(iso), ...calendarFor(iso) };
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "zmanim-year.json"), JSON.stringify({ location: { lat: 40.79602, lng: -73.73434, zone: ZONE }, start, days }));
  console.log("wrote", count, "days");
}
