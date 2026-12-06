import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { useSyncExternalStore } from "react";
import { minutesOf, Post } from "./posts";

// ---- saved posts: a bookmark list kept on the phone ----
const KEY = "gnevents.saved.v1";
let saved: string[] = [];
const subs = new Set<() => void>();
AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v) saved = JSON.parse(v);
    subs.forEach((f) => f());
  })
  .catch(() => {});

export function toggleSaved(id: string) {
  saved = saved.includes(id) ? saved.filter((x) => x !== id) : [id, ...saved];
  AsyncStorage.setItem(KEY, JSON.stringify(saved)).catch(() => {});
  subs.forEach((f) => f());
}
export function useSaved() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => saved,
  );
}

// ---- add an event to the phone's calendar ----
function span(p: Post) {
  const [y, m, d] = (p.date ?? "").split("-").map(Number);
  const last = (p.endDate ?? p.date ?? "").split("-").map(Number);
  const start = minutesOf(p.time);
  if (start == null) {
    // all day: from the first day to the end of the last day
    return { allDay: true, startDate: new Date(y, m - 1, d), endDate: new Date(last[0], last[1] - 1, last[2], 23, 59) };
  }
  const end = minutesOf(p.endTime);
  const s = new Date(y, m - 1, d, 0, start);
  const e = end != null && end > start ? new Date(y, m - 1, d, 0, end) : new Date(s.getTime() + 60 * 60000);
  return { allDay: false, startDate: s, endDate: e };
}

const notes = (p: Post) => [p.host ? `Hosted by ${p.host}` : "", p.body, p.signupUrl ? `Sign up: ${p.signupUrl}` : "", p.url].filter(Boolean).join("\n\n");

// Opens the iPhone's own "New Event" sheet, filled in. Returns false when it can't.
export async function addToCalendar(p: Post): Promise<"added" | "canceled" | "denied" | "failed"> {
  if (!p.date) return "failed";
  const when = span(p);
  if (Platform.OS === "web") return webIcs(p, when) ? "added" : "failed";
  try {
    const Cal = await import("expo-calendar");
    const perm = await Cal.requestCalendarPermissions(true);
    if (perm.status !== "granted") return "denied";
    const cal = Cal.getDefaultCalendarSync();
    const r = await cal.addEventWithForm({
      title: p.title,
      location: p.location,
      notes: notes(p),
      url: p.url ?? p.signupUrl,
      ...when,
      alarms: when.allDay ? undefined : [{ relativeOffset: -60 }],
    });
    return r.action === "canceled" ? "canceled" : "added";
  } catch {
    return "failed";
  }
}

// Web preview: download a standard calendar file instead.
function webIcs(p: Post, w: { allDay: boolean; startDate: Date; endDate: Date }) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const stamp = (d: Date) => `${day(d)}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const esc = (s: string) => s.replace(/[\\,;]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const end = new Date(w.endDate.getTime() + (w.allDay ? 60000 : 0));
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GN Events//EN",
    "BEGIN:VEVENT",
    `UID:${p.id}@gnevents`,
    w.allDay ? `DTSTART;VALUE=DATE:${day(w.startDate)}` : `DTSTART:${stamp(w.startDate)}`,
    w.allDay ? `DTEND;VALUE=DATE:${day(end)}` : `DTEND:${stamp(w.endDate)}`,
    `SUMMARY:${esc(p.title)}`,
    p.location ? `LOCATION:${esc(p.location)}` : "",
    `DESCRIPTION:${esc(notes(p))}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");
  try {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = `${p.title.replace(/[^\w ]+/g, "").slice(0, 40) || "event"}.ics`;
    a.click();
    return true;
  } catch {
    return false;
  }
}
