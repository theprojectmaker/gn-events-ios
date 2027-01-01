// Builds the Shnayim Mikra files: node scripts/build-parasha.mjs [cache folder]
//   data/parasha/weeks.json            which reading belongs to which Shabbat (goes inside the app)
//   data/parasha/v1/<reading>/torah.json   the seven aliyot, verse by verse
//   data/parasha/v1/<reading>/<source>.json   Onkelos or a commentary, by verse ("1:5")
// The app downloads a reading when it is opened and keeps it. If a file's shape changes, make a v2 folder.
// Texts: Sefaria's public API. Aliyot: Hebcal (diaspora).
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "parasha")
const cache = process.argv[2] ?? join(process.env.TMPDIR ?? "/tmp", "parasha-cache")
mkdirSync(cache, { recursive: true })

const BOOKS = { Genesis: 50, Exodus: 40, Leviticus: 27, Numbers: 36, Deuteronomy: 34 }
const TAJ = "Targum Onkelos, vocalized according to the Yemenite Taj"
const SOURCES = {
  onkelos: () => TAJ,
  rashi: () => "Rashi Chumash, Metsudah Publications, 2009",
  ramban: () => "Sefaria Vocalized Edition",
  ibnezra: () => "On Your Way",
  rashbam: (b) => ({ Genesis: "daat", Exodus: "Rashbam on Torah -- Daat", Leviticus: "Rashbam on Leviticus - Daat", Numbers: "Rashbam on Numbers -- Daat", Deuteronomy: "Rashbam on Deuteronomy -- Daat" })[b],
  sforno: () => "Sefaria Vocalized Edition",
}
const TITLES = { onkelos: "Onkelos", rashi: "Rashi on", ramban: "Ramban on", ibnezra: "Ibn Ezra on", rashbam: "Rashbam on", sforno: "Sforno on" }

function get(name, url) {
  const f = join(cache, name + ".json")
  if (!existsSync(f)) {
    const out = execFileSync("curl", ["-sS", "--fail", "--retry", "3", "--max-time", "100", url], { maxBuffer: 1 << 28 })
    JSON.parse(out)
    writeFileSync(f, out)
  }
  return JSON.parse(readFileSync(f, "utf8"))
}
function sefaria(name, ref, version) {
  const u = (v) => `https://www.sefaria.org/api/v3/texts/${encodeURIComponent(ref)}?version=${encodeURIComponent("hebrew|" + v)}`
  let d = get(name, u(version))
  // Genesis' Onkelos has a space at the end of its version name.
  if (!d.versions?.length) d = get(name + "-2", u(version + " "))
  if (!d.versions?.length) throw new Error(`No text: ${ref}, ${version}`)
  return d.versions[0].text
}

const ENT = { nbsp: " ", thinsp: " ", amp: "&", lt: "<", gt: ">", quot: '"' }
function clean(s, big) {
  s = s.replace(/<span class="mam-kq-k">\(?([^<]*?)\)?<\/span>/g, "<small>($1)</small>").replace(/<span class="mam-kq-q">\[?([^<]*?)\]?<\/span>/g, "$1")
    .replace(/<span class="mam-spi-(pe|samekh)">[^<]*<\/span>/g, " ")
    .replace(/<sup[^>]*>.*?<\/sup>/g, "").replace(/<i class="footnote">.*?<\/i>/g, "")
    .replace(/<strong>/g, "<b>").replace(/<\/strong>/g, "</b>").replace(/<br\s*\/?>/g, " ")
    .replace(/&(\w+);/g, (m, e) => ENT[e] ?? m).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/\u034f/g, "").replace(/<(?!\/?(b|small)>)[^>]*>/g, "")
  if (big) s = s.replace(/<\/?b>/g, "").replace(/<small>׀<\/small>/g, "׀")
  return s.replace(/<(b|small)>\s*<\/\1>/g, "").replace(/\s+/g, " ").trim()
}
const flat = (x) => (Array.isArray(x) ? x.flatMap(flat) : x ? [x] : [])

const torah = {}, notes = Object.fromEntries(Object.keys(SOURCES).map((k) => [k, {}]))
for (const [b, n] of Object.entries(BOOKS)) {
  torah[b] = sefaria(`torah-${b}`, `${b} 1-${n}`, "Miqra according to the Masorah").map((c) => c.map((v) => clean(v, true)))
  for (const k of Object.keys(SOURCES)) notes[k][b] = sefaria(`${k}-${b}`, `${TITLES[k]} ${b} 1-${n}`, SOURCES[k](b))
}

// The Ten Commandments come with both sets of trop on top of each other; use the one for private reading.
const letters = (s) => s.replace(/<small>.*?<\/small>/g, "").replace(/[^א-ת]/g, "")
for (const [b, c, from, to] of [["Exodus", 20, 2, 14], ["Deuteronomy", 5, 6, 18]]) {
  const low = sefaria(`lower-${b}`, `${b} ${c}`, "Wikisource -- Lower Accents")
  for (let v = from; v <= to; v++) {
    const t = clean(low[v - 1], true).replace("מצותו ", "<small>(מצותו)</small> ")
    if (letters(t) !== letters(torah[b][c - 1][v - 1])) console.log(`check ${b} ${c}:${v}`, letters(t), letters(torah[b][c - 1][v - 1]))
    torah[b][c - 1][v - 1] = t
  }
}

/// Long comments in pieces of a screen or so, cut after a sentence and never inside a tag: the app draws each piece as one picture.
function pieces(t, max = 900) {
  const out = []
  while (t.length > max) {
    let cut = -1, any = -1, open = 0
    for (let i = 0; i < t.length && i < max * 1.6; i++) {
      if (t[i] === "<") { open += t[i + 1] === "/" ? -1 : 1; i = t.indexOf(">", i); continue }
      if (open || t[i] !== " " || i < 200) continue
      if (i <= max || any < 0) any = i
      if (/[.:׃]/.test(t[i - 1]) && (i <= max || cut < 0)) cut = i
    }
    const at = cut > 0 ? cut : any
    if (at < 0) break
    out.push(t.slice(0, at).trim()); t = t.slice(at).trim()
  }
  return [...out, t]
}

// Every Shabbat reading through 2033. Holiday Shabbatot have none of their own, so the week after takes them.
const weeks = [], readings = {}
const slug = (s) => s.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")
function add(date, en, he, aliyot) {
  const s = slug(en)
  readings[s] ??= { en, he, seen: {} }
  const k = JSON.stringify(aliyot)
  readings[s].seen[k] = (readings[s].seen[k] ?? 0) + 1
  weeks.push({ d: date, s })
}
for (let y = 2026; y <= 2033; y++)
  for (const [a, b] of [["01-01", "06-28"], ["06-29", "12-25"], ["12-26", "12-31"]]) {
    if (y === 2026 && a === "01-01") continue
    for (const i of get(`leyning-${y}-${a}`, `https://www.hebcal.com/leyning?cfg=json&start=${y}-${a}&end=${y}-${b}`).items) {
      const plain = (i.name.he ?? "").replace(/[\u0591-\u05c7]/g, (c) => (c === "־" ? "־" : ""))
      if (i.type === "shabbat" && i.parshaNum && new Date(i.date + "T12:00Z").getUTCDay() === 6 && i.fullkriyah)
        add(i.date, i.name.en, plain, [1, 2, 3, 4, 5, 6, 7].map((n) => [i.fullkriyah[n].k, i.fullkriyah[n].b, i.fullkriyah[n].e]))
      else if (i.name.en === "Simchat Torah")
        add(i.date, "Vezot Haberachah", "וזאת הברכה", [["33:1", "33:7"], ["33:8", "33:12"], ["33:13", "33:17"], ["33:18", "33:21"], ["33:22", "33:26"], ["33:27", "34:12"]].map((r) => ["Deuteronomy", ...r]))
    }
  }
// On a Shabbat with more than one Torah scroll the last aliyot are joined; the usual division is the common one.
for (const [s, r] of Object.entries(readings)) {
  const ways = Object.entries(r.seen).sort((a, b) => b[1] - a[1])
  if (ways.length > 1) console.log(`${s}: ${ways.map((w) => w[1]).join(" / ")}`, ways[1][0].slice(-60), "| used", ways[0][0].slice(-60))
  r.aliyot = JSON.parse(ways[0][0])
  delete r.seen
}
weeks.sort((a, b) => (a.d < b.d ? -1 : 1))

rmSync(join(root, "v1"), { recursive: true, force: true })
const seen = new Set()
for (const [s, r] of Object.entries(readings)) {
  const dir = join(root, "v1", s)
  mkdirSync(dir, { recursive: true })
  const book = r.aliyot[0][0]
  const all = []
  const out = r.aliyot.map(([b, from, to]) => {
    if (b !== book) throw new Error(`${s}: two books`)
    let [c, v] = from.split(":").map(Number)
    const [ec, ev] = to.split(":").map(Number)
    const list = []
    while (c < ec || (c === ec && v <= ev)) {
      const t = torah[b][c - 1]?.[v - 1]
      if (!t) { if (v > torah[b][c - 1].length) { c++; v = 1; continue } throw new Error(`${s} ${c}:${v}`) }
      list.push({ c, v, t })
      all.push([c, v]); seen.add(`${b} ${c}:${v}`)
      v++
    }
    return list
  })
  // each aliyah starts where the last one stopped
  for (let i = 1; i < all.length; i++) {
    const [pc, pv] = all[i - 1], [c, v] = all[i]
    if (!((c === pc && v === pv + 1) || (c === pc + 1 && v === 1 && pv === torah[book][pc - 1].length))) throw new Error(`${s}: gap at ${c}:${v}`)
  }
  writeFileSync(join(dir, "torah.json"), JSON.stringify({ aliyot: out }))
  for (const k of Object.keys(SOURCES)) {
    const m = {}
    for (const [c, v] of all) {
      const t = flat(notes[k][book][c - 1]?.[v - 1]).map((x) => clean(x)).filter((x) => letters(x)).flatMap((x) => pieces(x))
      if (t.length) m[`${c}:${v}`] = t
      else if (k === "onkelos") throw new Error(`No Onkelos: ${book} ${c}:${v}`)
    }
    writeFileSync(join(dir, `${k}.json`), JSON.stringify({ verses: m }))
  }
  r.ref = `${book} ${r.aliyot[0][1]}–${r.aliyot.at(-1)[2]}`
}
const total = Object.values(torah).flat().reduce((n, c) => n + c.length, 0)
if (seen.size !== total) throw new Error(`Only ${seen.size} of ${total} verses are in a reading`)
writeFileSync(join(root, "weeks.json"), JSON.stringify({ weeks, readings: Object.fromEntries(Object.entries(readings).map(([s, r]) => [s, { en: r.en, he: r.he, ref: r.ref }])) }))
console.log(`${Object.keys(readings).length} readings, ${weeks.length} weeks (${weeks[0].d} to ${weeks.at(-1).d}), all ${total} verses`)
