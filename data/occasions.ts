import { isoDay, zmanimFor } from "./schedule";
import type { Part } from "./siddur";

// What is special about a day for the Siddur: Chanukah, Rosh Chodesh, the Ten Days, fasts, the rain
// season, whether Tachanun is said, and so on. Worked out from the Hebrew date and holiday that ship
// with the app (Dec 2026 to Dec 2027). Outside that year nothing is marked.

type Day = {
  date: Date;
  dow: number; // 0 Sunday ... 6 Shabbat
  month: string;
  day: number;
  yomTov: string;
  rc: boolean;
  chanukah: boolean;
};

const DAY_MS = 86400000;

function dayOf(date: Date): Day | null {
  const z = zmanimFor(isoDay(date));
  if (!z) return null;
  const m = /^(\d+) ([A-Za-z ]+?), \d+$/.exec(z.hebrew);
  if (!m) return null;
  return { date, dow: date.getDay(), month: m[2], day: Number(m[1]), yomTov: z.yomTov ?? "", rc: !!z.roshChodesh, chanukah: (z.chanukah ?? 0) > 0 };
}

const FESTIVAL = /^(Pesach|Shavuos|Succos|Shemini|Simchas|Rosh Hashana|Yom Kippur)/;
const cholHamoed = (d: Day) => /^(Chol Hamoed|Hoshana)/.test(d.yomTov);
const purim = (d: Day) => d.yomTov === "Purim";
const fast = (d: Day) => /^(Tenth of Teves|Fast of|Seventeenth of Tammuz|Tishah B'Av)/.test(d.yomTov);
const aseret = (d: Day) => d.month === "Tishrei" && d.day <= 10;

// Days with no Tachanun at Shacharit.
function noTachanun(d: Day) {
  return (
    d.dow === 6 ||
    d.rc ||
    d.chanukah ||
    cholHamoed(d) ||
    FESTIVAL.test(d.yomTov) ||
    /Purim|Tu B'|Lag B'Omer|Pesach Sheni|Isru Chag|Tishah B'Av|Erev/.test(d.yomTov) ||
    d.month === "Nissan" ||
    (d.month === "Sivan" && d.day <= 12) ||
    (d.month === "Tishrei" && d.day >= 9)
  );
}

// Mashiv haruach from Shemini Atzeres to the first day of Pesach (switching at Musaf).
function winter(d: Day, service: string) {
  const early = service === "shacharit";
  if (d.month === "Tishrei") return d.day > 22 || (d.day === 22 && !early);
  if (d.month === "Nissan") return d.day < 15 || (d.day === 15 && early);
  return !["Iyar", "Sivan", "Tammuz", "Av", "Elul"].includes(d.month);
}

// Tal umatar outside Israel: from Maariv of Dec 4 (Dec 5 before a leap year) until Pesach.
function rainSeason(d: Day, service: string) {
  if (["Teves", "Shevat", "Adar", "Adar I", "Adar II"].includes(d.month)) return true;
  if (d.month === "Nissan") return d.day < 15 || (d.day === 15 && service === "shacharit");
  if (d.month === "Cheshvan" || d.month === "Kislev") {
    const y = d.date.getFullYear() + 1;
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return d.date.getMonth() === 11 && d.date.getDate() >= (leap ? 6 : 5);
  }
  return false;
}

// Which date's rules apply: Maariv, bedtime Shema and candle lighting belong to the coming night.
function dateFor(service: string, now: Date) {
  const after = (h: number) => now.getHours() >= h;
  const evening = ["arvit", "bedtime", "chanukah"].includes(service) ? after(12) : ["bentching", "bracha"].includes(service) ? after(17) : false;
  return evening ? new Date(now.getTime() + DAY_MS) : now;
}

type Key =
  | "chanukah" | "purim" | "nisim" | "aseret" | "rcmoed" | "rc" | "pesach" | "succos" | "shemini" | "shavuos" | "rh" | "yomtov"
  | "shabbat" | "fast" | "tishabav" | "rain" | "norain" | "geshem" | "tal";

function active(k: Key, d: Day, service: string): boolean {
  switch (k) {
    case "chanukah": return d.chanukah;
    case "purim": return purim(d);
    case "nisim": return d.chanukah || purim(d);
    case "aseret": return aseret(d);
    case "rcmoed": return d.rc || cholHamoed(d) || FESTIVAL.test(d.yomTov);
    case "rc": return d.rc;
    case "pesach": return /Pesach/.test(d.yomTov) && !/Erev|Sheni/.test(d.yomTov);
    case "succos": return /Succos|Hoshana/.test(d.yomTov) && !/Erev/.test(d.yomTov);
    case "shemini": return /Shemini|Simchas/.test(d.yomTov);
    case "shavuos": return d.yomTov === "Shavuos";
    case "rh": return d.yomTov === "Rosh Hashana";
    case "yomtov": return FESTIVAL.test(d.yomTov);
    case "shabbat": return d.dow === 6;
    case "fast": return fast(d) && service !== "arvit";
    case "tishabav": return d.yomTov === "Tishah B'Av";
    case "rain": return rainSeason(d, service);
    case "norain": return !rainSeason(d, service);
    case "geshem": return winter(d, service);
    case "tal": return !winter(d, service);
  }
}

// Plain text of a line: no tags, vowels or cantillation.
const plain = (h: string) =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/[֑-ׇ]/g, "")
    .replace(/^[\s>(#*]+/, "")
    .replace(/\s+/g, " ")
    .trim();

const RULES: [RegExp, Key | "season"][] = [
  [/^בחנו?כה ופורים/, "nisim"],
  [/^בחנו?כה/, "chanukah"],
  [/^בפורים/, "purim"],
  [/^ו?על הנסים/, "nisim"],
  [/^בעשי"ת|^בעשרת ימי תשובה|מי כמוך דינו/, "aseret"],
  [/^בראש[- ]חו?דש ובחו?ל המועד|^בראש[- ]חו?דש ובמועדים/, "rcmoed"],
  [/^בראש[- ]חו?דש|^לר"ח|^בר"ח/, "rc"],
  [/^בחוה"מ פסח|^לפסח|^בפסח/, "pesach"],
  [/^בחוה"מ סו?כות|^לסו?כות|^בסו?כות/, "succos"],
  [/^בשמיני עצרת/, "shemini"],
  [/^ל?בשבועות|^לשבועות/, "shavuos"],
  [/^בראש השנה/, "rh"],
  [/^ביום טוב/, "yomtov"],
  [/^בשבת/, "shabbat"],
  [/^בתענית|^ביום תענית|^נוסח עננו/, "fast"],
  [/^במנחת תשעה באב|^בתשעה באב/, "tishabav"],
  [/^בקיץ|^בימות החמה|^בחורף|^בימות הגשמים/, "season"],
  [/יעלה ויבו?א/, "rcmoed"],
];

function ruleOf(text: string, next: string): Key | null {
  for (const [re, k] of RULES) {
    if (!re.test(text)) continue;
    if (k !== "season") return k;
    if (/בקיץ/.test(text) && /בחורף/.test(text)) return null; // both on one line: can't box half a line
    const hot = /^(בקיץ|בימות החמה)/.test(text);
    const target = text.length > 20 ? text : next;
    const barech = /טל ומטר|ברכנו|ברך עלינו|^ברכה$/.test(target);
    return barech ? (hot ? "norain" : "rain") : hot ? "tal" : "geshem";
  }
  return null;
}

// A short line like "בקיץ:" is a heading for what follows; a long one carries its own text.
const isHeading = (text: string) => text.length < 50;

export type LineMark = { on: boolean; first: boolean; last: boolean };
export type PartMark = { part?: "on" | "off"; lines: (LineMark | undefined)[] };

// Whole sections that are said only on some days, by their title.
function partRule(t: string, service: string, d: Day): boolean | undefined {
  const tach = () => (service === "mincha" ? !(d.dow === 5 || noTachanunTomorrow(d) || noTachanun(d)) : !noTachanun(d));
  if (/^הלל$|^Hallel/.test(t)) return d.rc || (d.chanukah) || cholHamoed(d) || /^(Pesach|Shavuos|Succos|Shemini|Simchas)/.test(d.yomTov);
  if (/אבינו מלכנו/.test(t)) return ((aseret(d) && d.yomTov !== "Erev Yom Kippur") || (fast(d) && d.yomTov !== "Tishah B'Av")) && d.dow !== 6 && !(service === "mincha" && d.dow === 5);
  if (/^והוא רחום|^אל ארך אפים|^לשני וחמישי/.test(t)) return tach() && (d.dow === 1 || d.dow === 4);
  if (/תחנון|נפילת אפ|^שומר ישראל|^וידוי|^ה אל׳ ישראל/.test(t)) return tach();
  if (/^למנצח$/.test(t))
    return !(d.rc || d.chanukah || /Purim|Erev Pesach|Tishah B'Av|Erev Yom Kippur|Isru Chag/.test(d.yomTov) || cholHamoed(d) || FESTIVAL.test(d.yomTov));
  if (/הושענות/.test(t)) return /Succos|Hoshana/.test(d.yomTov) && !/Erev/.test(d.yomTov) && d.dow !== 6;
  if (/ספירת העומר/.test(t)) return (d.month === "Nissan" && d.day >= 16) || d.month === "Iyar" || (d.month === "Sivan" && d.day <= 5);
  if (/תוספות למוצאי שבת/.test(t)) return d.dow === 0;
  if (/^ברכי נפשי$/.test(t)) return d.rc;
  if (/קריאת התורה|^ויהי בנסוע|^בריך שמה|^הגבהה/.test(t))
    return d.dow === 1 || d.dow === 4 || d.rc || d.chanukah || purim(d) || fast(d) || cholHamoed(d) || FESTIVAL.test(d.yomTov);
  return undefined;
}

function noTachanunTomorrow(d: Day) {
  const t = dayOf(new Date(d.date.getTime() + DAY_MS));
  if (!t) return false;
  return t.dow === 6 || t.rc || t.chanukah || purim(t) || cholHamoed(t) || FESTIVAL.test(t.yomTov) || /Tu B'|Erev|Tishah B'Av/.test(t.yomTov);
}

// For every part of a service: is the whole part said today, and which of its lines are day-only
// additions (boxed when said today, grayed out when not).
export function markParts(parts: (Part & { big?: boolean })[], service: string, now = new Date()): PartMark[] | null {
  const d = dayOf(dateFor(service, now));
  if (!d) return null;
  return parts.map((p) => {
    if (p.big) return { lines: [] };
    const whole = partRule(p.t, service, d);
    const texts = p.lines.map((l) => plain(l.h));
    const keys: (Key | null)[] = texts.map(() => null);
    for (let i = 0; i < texts.length; i++) {
      if (keys[i]) continue;
      const k = ruleOf(texts[i], texts[i + 1] ?? "");
      if (!k) continue;
      keys[i] = k;
      const yaaleh = k === "rcmoed";
      if (!yaaleh && !isHeading(texts[i])) continue;
      // A heading covers the next line, then any small-print lines that follow it. Yaaleh Veyavo
      // runs on until the blessing goes back to the everyday words.
      let j = i + 1;
      while (j < texts.length) {
        const t = texts[j];
        if (yaaleh && /ותחזינה|ואתה ברחמיך|ובנה ירושלים/.test(t)) break;
        const own = ruleOf(t, texts[j + 1] ?? "");
        if (own && own !== k) {
          if (!yaaleh) break;
          keys[j] = own;
          j++; // its own day (e.g. "on Pesach: ..."); still inside Yaaleh Veyavo
          continue;
        }
        const follows = j === i + 1 || yaaleh || (p.lines[j].n && !isHeading(t)) || (k === "aseret" && /^אבינו מלכנו/.test(t));
        if (!follows || (j > i + 1 && own === k && isHeading(t))) break;
        keys[j] = k;
        j++;
      }
      i = j - 1;
    }
    const on = keys.map((k) => (k ? active(k, d, service) : undefined));
    const lines = on.map((v, i) => (v === undefined ? undefined : { on: v, first: on[i - 1] !== v, last: on[i + 1] !== v }));
    return { part: whole === undefined ? undefined : whole ? "on" : "off", lines };
  });
}

// One line for the top of the prayer: what is different today.
export function todayNote(service: string, now = new Date()): string {
  const d = dayOf(dateFor(service, now));
  if (!d) return "";
  const out: string[] = [];
  if (d.chanukah) out.push("חנוכה · על הנסים");
  if (purim(d)) out.push("פורים · על הנסים");
  if (d.rc) out.push("ראש חודש · יעלה ויבוא");
  if (cholHamoed(d)) out.push("חול המועד · יעלה ויבוא");
  if (aseret(d)) out.push("עשרת ימי תשובה");
  if (fast(d) && service !== "arvit") out.push("תענית · עננו");
  if (["shacharit", "mincha", "arvit"].includes(service)) {
    out.push(winter(d, service) ? "משיב הרוח" : "מוריד הטל");
    out.push(rainSeason(d, service) ? "טל ומטר" : "ותן ברכה");
  }
  if (service === "shacharit" || service === "mincha") {
    const tach = service === "mincha" ? !(d.dow === 5 || noTachanunTomorrow(d) || noTachanun(d)) : !noTachanun(d);
    out.push(tach ? "אומרים תחנון" : "אין תחנון");
  }
  return out.join("  ·  ");
}
