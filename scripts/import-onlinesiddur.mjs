// Builds data/siddur/<nusach>.json from the prayer Markdown files that onlinesiddur.com offers for download
// (its Hebrew text is derived from Sefaria; used with the site owner's permission, see docs/CREDITS.md).
// Files are cached in licensed/onlinesiddur/ (git-ignored); missing ones are downloaded one at a time.
//   node scripts/import-onlinesiddur.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const cache = path.join(root, "licensed", "onlinesiddur");
const out = path.join(root, "data", "siddur");
fs.mkdirSync(cache, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NUSACH = { ashkenaz: "ashkenaz", sefard: "sefard", ari: "ari", edot: "edut" }; // app id -> site id
// app service id -> [site file prefix, English label, Hebrew title for a file with no ## headings]
const SERVICES = {
  shacharit: ["shacharit", "Shacharit", "שחרית"],
  mincha: ["mincha", "Mincha", "מנחה"],
  arvit: ["maariv", "Maariv", "מעריב"],
  bentching: ["birkat", "Birkat Hamazon", "ברכת המזון"],
  berachot: ["brachot", "Berachot", "ברכות"],
  bedtime: ["ksham", "Bedtime Shema", "קריאת שמע על המיטה"],
  chanukah: ["nerot", "Chanukah candles", "הדלקת נרות חנוכה"],
  bracha: ["bracha", "Bracha Achrona", "ברכה מעין שלוש"],
  derech: ["derech", "Tefilat HaDerech", "תפילת הדרך"],
};
// Hallel is not a separate file on the site: keep the one already in the app (Ari reads like Sefard).
const KEEP_HALLEL_FROM = { ashkenaz: "ashkenaz", sefard: "sefard", edot: "edot", ari: "sefard" };

async function file(prefix, siteNusach) {
  const f = path.join(cache, `${prefix}-${siteNusach}.md`);
  if (fs.existsSync(f)) return fs.readFileSync(f, "utf8");
  const r = await fetch(`https://onlinesiddur.com/prayers/${prefix}-${siteNusach}.md`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; GNEvents-import)" },
  });
  if (!r.ok) throw new Error(`${r.status} ${prefix}-${siteNusach}`);
  const t = await r.text();
  fs.writeFileSync(f, t);
  await sleep(250);
  return t;
}

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, " ");

// Keep only <b> and <small>; anything else is dropped.
function clean(p) {
  return decode(p.replace(/<(?!\/?(?:b|small)>)[^>]+>/g, "")).replace(/\s+/g, " ").trim();
}

function parse(md, fallbackTitle) {
  const parts = [];
  let cur = null;
  for (const block of md.split(/\n\s*\n/)) {
    const b = block.trim();
    if (!b || /^# /.test(b)) continue;
    const head = /^##\s+(.+)$/.exec(b);
    if (head) {
      cur = { t: head[1].trim(), ht: head[1].trim(), hs: "", es: "", lines: [] };
      parts.push(cur);
      continue;
    }
    if (!cur) {
      cur = { t: fallbackTitle, ht: fallbackTitle, hs: "", es: "", lines: [] };
      parts.push(cur);
    }
    const h = clean(b);
    if (!h) continue;
    const whole = /^<small>([\s\S]*)<\/small>$/.exec(h);
    if (whole && !/<\/?small>/.test(whole[1])) cur.lines.push({ h: whole[1].replace(/<\/?b>/g, "").trim(), n: 1 });
    else cur.lines.push({ h });
  }
  return parts.filter((p) => p.lines.length);
}

for (const app of Object.keys(NUSACH)) {
  const old = JSON.parse(fs.readFileSync(path.join(out, `${KEEP_HALLEL_FROM[app]}.json`), "utf8"));
  const services = [];
  for (const [id, [prefix, label, heTitle]] of Object.entries(SERVICES)) {
    const parts = parse(await file(prefix, NUSACH[app]), heTitle);
    services.push({ id, label, parts, missing: [] });
    if (id === "arvit") {
      const hallel = old.services.find((s) => s.id === "hallel");
      if (hallel) services.push({ ...hallel, parts: hallel.parts.map((p) => ({ ...p, lines: p.lines.map((l) => ({ h: l.h, ...(l.n ? { n: 1 } : null) })) })) });
    }
  }
  fs.writeFileSync(path.join(out, `${app}.json`), JSON.stringify({ services }));
  const n = services.reduce((a, s) => a + s.parts.reduce((b, p) => b + p.lines.length, 0), 0);
  console.log(app.padEnd(9), "services", services.length, "lines", n);
}
