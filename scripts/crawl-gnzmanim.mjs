// Snapshot of everything gnzmanim.com publishes: shuls (address, website, coordinates), every minyan
// for each published day, and the site's own zmanim for those days (used to verify our year of zmanim).
// The site only serves today + 6 days, so run this again to refresh. Usage: node scripts/crawl-gnzmanim.mjs
import fs from "node:fs";
import path from "node:path";

const BASE = "https://www.gnzmanim.com";
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\//, "")), "..", "data", "gnzmanim");
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(p) {
  await sleep(400);
  const r = await fetch(BASE + p, { headers: { Accept: "text/html", "User-Agent": "GN-Events personal schedule import" }, redirect: "manual" });
  if (r.status !== 200) return null;
  return r.text();
}
const clean = (s) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&rsquo;/g, "’")
    .replace(/&middot;/g, "·")
    .replace(/&mdash;/g, "—")
    .replace(/\s+/g, " ")
    .trim();
const slugOf = (href) => href.replace(BASE + "/", "").split("/")[0];

// ---- shuls ----
const locHtml = await get("/locations");
const places = [];
const cardRe = /<a href="https:\/\/www\.gnzmanim\.com\/([a-z0-9-]+)" class="block font-semibold[^>]*>([^<]+)<\/a>\s*<p data-location-address[\s\S]*?<span>([^<]+)<\/span>/g;
for (const m of locHtml.matchAll(cardRe)) places.push({ slug: m[1], name: clean(m[2]), address: clean(m[3]) });

for (const pl of places) {
  const h = await get("/" + pl.slug);
  if (!h) continue;
  const web = /data-schedule-website href="([^"]+)"/.exec(h);
  const addr = /data-schedule-address[^>]*>([^<]+)</.exec(h);
  pl.website = web ? web[1].replace(/&amp;/g, "&") : null;
  if (addr) pl.address = clean(addr[1]);
}

// ---- days the site publishes ----
const calHome = await get("/calendar");
const days = [...new Set([...calHome.matchAll(/gnzmanim\.com\/calendar\/(\d{4}-\d{2}-\d{2})/g)].map((m) => m[1]))];
const todayRow = /data-feedback-date="(\d{4}-\d{2}-\d{2})"/.exec(calHome);
if (todayRow && !days.includes(todayRow[1])) days.unshift(todayRow[1]);
days.sort();

const norm = (label) => {
  const l = label.toLowerCase();
  const types = [];
  if (l.startsWith("shachar")) types.push("Shacharit");
  if (l.includes("mincha")) types.push("Mincha");
  if (l.includes("arvit") || l.includes("maariv")) types.push("Arvit");
  return types;
};

const minyanim = [];
const zmanimSite = {};
const coords = {};
for (const d of days) {
  const h = await get("/calendar/" + d);
  if (!h) continue;
  for (const row of h.split("<li data-schedule-row").slice(1)) {
    const g = (re) => {
      const m = re.exec(row);
      return m ? m[1] : null;
    };
    const label = clean(g(/data-type-pill[^>]*>([^<]+)</) ?? "");
    const href = g(/<a href="([^"]+)" data-schedule-location/);
    const shul = clean(g(/data-schedule-location[^>]*>\s*<span>([^<]+)</) ?? "");
    const detail = clean(g(/data-schedule-detail[^>]*>([\s\S]*?)<\/span>\s*(?:<span aria-hidden|<button)/) ?? "");
    const time = g(/data-time="([^"]+)"/);
    const slug = href ? slugOf(href) : null;
    const lat = g(/data-latitude="([-\d.]+)"/);
    const lng = g(/data-longitude="([-\d.]+)"/);
    if (slug && lat && lng) coords[slug] = { lat: Number(lat), lng: Number(lng) };
    const [hm, ap] = time.split(" ");
    const [hh, mm] = hm.split(":").map(Number);
    minyanim.push({
      date: d,
      label,
      types: norm(label),
      color: g(/data-type-pill style="background-color: (#[0-9a-fA-F]+)/),
      shul,
      slug,
      time,
      min: (hh % 12) * 60 + mm + (ap === "PM" ? 720 : 0),
      detail,
      scheduleId: Number(g(/data-feedback-schedule="(\d+)"/)),
    });
  }
  const z = await get("/zmanim/" + d);
  if (z) {
    const items = {};
    for (const row of z.split("<li data-schedule-row").slice(1)) {
      const name = /font-semibold text-strong">([^<]+)</.exec(row);
      const time = /data-time="([^"]+)"/.exec(row);
      if (name && time) items[clean(name[1])] = time[1];
    }
    zmanimSite[d] = items;
  }
}

for (const pl of places) if (coords[pl.slug]) Object.assign(pl, coords[pl.slug]);
fs.writeFileSync(path.join(OUT, "places.json"), JSON.stringify(places, null, 1));
fs.writeFileSync(path.join(OUT, "minyanim.json"), JSON.stringify({ fetched: new Date().toISOString(), days, minyanim }, null, 0));
fs.writeFileSync(path.join(OUT, "zmanim-site.json"), JSON.stringify(zmanimSite, null, 1));
console.log(`places ${places.length}, days ${days.join(" ")}, minyanim ${minyanim.length}, zmanim days ${Object.keys(zmanimSite).length}`);
