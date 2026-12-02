import { isoDay, zmanimFor } from "./schedule";

export type PrayerId = "shacharit" | "mincha" | "arvit";

const at = (iso: string, label: string) => zmanimFor(iso)?.times.find((t) => t.label === label)?.min;

// Which service is for right now: morning from dawn to midday, Mincha until sunset, Arvit after.
export function currentPrayer(now = new Date()): PrayerId {
  const iso = isoDay(now);
  const min = now.getHours() * 60 + now.getMinutes();
  const dawn = at(iso, "Alot Hashachar") ?? 330;
  const noon = at(iso, "Chatzot") ?? 720;
  const sunset = at(iso, "Shekiah") ?? 1020;
  if (min < dawn) return "arvit";
  if (min < noon) return "shacharit";
  if (min < sunset) return "mincha";
  return "arvit";
}

// Days Hallel is said: Chanukah, Rosh Chodesh, Pesach, Shavuos, Succos and what follows it.
const HALLEL = /^(Chanukah|Pesach|Chol Hamoed|Shavuos|Succos|Hoshana Rabbah|Shemini|Simchas)/;

export function hallelToday(now = new Date()) {
  const z = zmanimFor(isoDay(now));
  if (!z) return false;
  return !!z.roshChodesh || (!!z.yomTov && HALLEL.test(z.yomTov) && !/Sheni/.test(z.yomTov));
}

// Candles are lit at night, so after sunset it is already tomorrow's Chanukah day.
export function chanukahCandlesNow(now = new Date()) {
  const sunset = at(isoDay(now), "Shekiah") ?? 1020;
  const min = now.getHours() * 60 + now.getMinutes();
  const day = min >= sunset ? new Date(now.getTime() + 86400000) : now;
  return (zmanimFor(isoDay(day))?.chanukah ?? 0) > 0;
}
