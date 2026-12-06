export type PostKind = "event" | "announcement";

export type Post = {
  id: string;
  kind?: PostKind; // missing = "event" (older posts)
  title: string;
  body: string;
  // ISO dates (YYYY-MM-DD). endDate is set for events that run several days.
  date?: string;
  endDate?: string;
  // free text as written on the flyer ("7:30 PM"); no time = all day
  time?: string;
  endTime?: string;
  location?: string;
  host?: string;
  cost?: string;
  // sign-up details, only when the event needs it
  signup?: boolean;
  signupUrl?: string;
  signupContact?: string; // phone number or email
  signupBy?: string; // ISO date
  // poster picture (URL on the server) and its width / height
  image?: string;
  ratio?: number;
  // "more info" link
  url?: string;
  source: "manual" | "whatsapp" | "seed";
  by?: string; // account id of the poster
  createdAt: string; // ISO timestamp; Home shows newest first
};

export function isoDay(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export const kindOf = (p: Post): PostKind => p.kind ?? "event";
const at = (iso: string) => new Date(iso + "T00:00:00");
const short = (iso: string) => at(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const dayName = (iso: string) => {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  const diff = Math.round((at(iso).getTime() - t.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return at(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
};

// "Dec 7 – 14", "Dec 30 – Jan 2", or one day.
export function dateRange(p: Post) {
  if (!p.date) return "";
  if (!p.endDate || p.endDate === p.date) return dayName(p.date);
  const a = at(p.date);
  const b = at(p.endDate);
  const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  return sameMonth ? `${short(p.date)} – ${b.getDate()}` : `${short(p.date)} – ${short(p.endDate)}`;
}

export function timeRange(p: Post) {
  if (!p.time) return p.date ? "All day" : "";
  return p.endTime ? `${p.time} – ${p.endTime}` : p.time;
}

// The short label on a poster: "Tomorrow · 7:30 PM", "Dec 7 – 14 · all week".
export function whenLabel(p: Post) {
  if (!p.date) return "";
  const d = dateRange(p);
  if (p.time) return `${d} · ${timeRange(p)}`;
  return p.endDate && p.endDate !== p.date ? d : `${d} · all day`;
}

// Does the post take place on this day (multi-day events count on every day)?
export function occursOn(p: Post, iso: string) {
  if (!p.date) return false;
  return iso >= p.date && iso <= (p.endDate && p.endDate >= p.date ? p.endDate : p.date);
}

// Past = its last day is before today. Announcements never expire on their own.
export function isPast(p: Post) {
  const last = p.endDate ?? p.date;
  return !!last && last < isoDay(new Date());
}

// "7:30 PM" → minutes after midnight, if it can be read.
export function minutesOf(t?: string) {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t ?? "");
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3]?.toLowerCase() === "pm") h += 12;
  else if (!m[3] && Number(m[1]) < 8) h += 12; // "7:30" on a flyer means evening
  return h * 60 + Number(m[2] ?? 0);
}
