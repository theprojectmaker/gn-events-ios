// Everything gnzmanim.com published when data/gnzmanim was crawled, bundled so it works offline:
// the 20 shuls, every minyan for each published day, and a year of zmanim computed with the
// site's own definitions. Refresh with scripts/crawl-gnzmanim.mjs and scripts/build-zmanim-year.mjs.
import type { Minyan } from "./zmanim";

export type Place = {
  slug: string;
  name: string;
  address: string;
  website: string | null;
  lat?: number;
  lng?: number;
};

type Row = {
  date: string;
  label: string;
  color: string | null;
  shul: string;
  slug: string;
  time: string;
  min: number;
  detail: string;
};

export const places: Place[] = require("./gnzmanim/places.json");
const snap = require("./gnzmanim/minyanim.json") as { fetched: string; days: string[]; minyanim: Row[] };
const yearData = require("./gnzmanim/zmanim-year.json") as {
  start: string;
  days: Record<string, { z: Record<string, number>; hebrew: string; hebrewHe: string; parsha?: string; yomTov?: string; chanukah?: number; roshChodesh?: boolean }>;
};

export const snapshotFetched = snap.fetched;
export const snapshotDays = snap.days;

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function clock(min: number) {
  const h = Math.floor(min / 60) % 24;
  return `${h % 12 || 12}:${pad(min % 60)} ${h < 12 ? "AM" : "PM"}`;
}

const startOf = (iso: string, min: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 0, min).getTime();
};

export function placeBySlug(slug: string) {
  return places.find((p) => p.slug === slug);
}

// Minyanim for one day from the bundled week, or null when that day was not published.
export function minyanimOn(iso: string): Minyan[] | null {
  if (!snap.days.includes(iso)) return null;
  return snap.minyanim
    .filter((r) => r.date === iso)
    .map((r) => ({ type: r.label, color: r.color ?? "#999999", shul: r.shul, time: r.time, detail: r.detail, at: startOf(r.date, r.min) }))
    .sort((a, b) => a.at - b.at);
}

// What is left in the bundled week from `now` on. Empty once the week has passed.
export function upcomingFromSnapshot(now = Date.now()): Minyan[] {
  return snap.days
    .flatMap((d) => minyanimOn(d) ?? [])
    .filter((m) => m.at > now)
    .sort((a, b) => a.at - b.at);
}

export type DayZmanim = {
  date: string;
  hebrew: string;
  hebrewHe: string;
  parsha?: string;
  yomTov?: string;
  chanukah?: number;
  roshChodesh?: boolean;
  times: { label: string; min: number; time: string }[];
};

// The year of zmanim (Dec 1 2026 to Dec 1 2027); null outside it.
export function zmanimFor(iso: string): DayZmanim | null {
  const d = yearData.days[iso];
  if (!d) return null;
  return {
    date: iso,
    hebrew: d.hebrew,
    hebrewHe: d.hebrewHe,
    parsha: d.parsha,
    yomTov: d.yomTov,
    chanukah: d.chanukah,
    roshChodesh: d.roshChodesh,
    times: Object.entries(d.z)
      .map(([label, min]) => ({ label, min, time: clock(min) }))
      .sort((a, b) => (a.label === "Chatzot Layla" ? 1 : b.label === "Chatzot Layla" ? -1 : a.min - b.min)),
  };
}
