// Builds data/siddur/musaf/<nusach>.json: Musaf for Rosh Chodesh and for Chol Hamoed, from OnlineSiddur.com
// (same source and permission as the rest of the Siddur, see docs/CREDITS.md). Kept in its own files so the
// main <nusach>.json that older app versions download stays exactly as it was.
//   node scripts/import-musaf.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const cache = path.join(root, "licensed", "onlinesiddur");
const out = path.join(root, "data", "siddur", "musaf");
fs.mkdirSync(cache, { recursive: true });
fs.mkdirSync(out, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NUSACH = { ashkenaz: "ashkenaz", sefard: "sefard", ari: "ari", edot: "edut" };
const SERVICES = {
  musaf: ["musaf", "Musaf for Rosh Chodesh", "מוסף לראש חודש"],
  musafmoed: ["musafmoed", "Musaf for Chol Hamoed", "מוסף לחול המועד"],
};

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
const clean = (p) => decode(p.replace(/<(?!\/?(?:b|small)>)[^>]+>/g, "")).replace(/\s+/g, " ").trim();

// Same conversion as scripts/import-onlinesiddur.mjs.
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
  const services = [];
  for (const [id, [prefix, label, heTitle]] of Object.entries(SERVICES)) {
    services.push({ id, label, parts: parse(await file(prefix, NUSACH[app]), heTitle), missing: [] });
  }
  fs.writeFileSync(path.join(out, `${app}.json`), JSON.stringify({ services }));
  console.log(app.padEnd(9), services.map((s) => `${s.id} ${s.parts.length} parts`).join(", "));
}
