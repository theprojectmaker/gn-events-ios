import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { isoDay, zmanimFor } from "./schedule";

// Reminders are plain notifications scheduled on the phone itself: no account, no server.
export const canRemind = Platform.OS !== "web";

if (canRemind) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

export async function allowReminders(): Promise<boolean> {
  if (!canRemind) return false;
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const r = await Notifications.requestPermissionsAsync();
  return r.granted;
}

async function at(id: string, when: Date, title: string, body: string) {
  if (when.getTime() < Date.now() + 30000) return false;
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
  });
  return true;
}

// ---- one-off reminders (a minyan, an event) ----
const subs = new Set<() => void>();
const changed = () => subs.forEach((f) => f());

export async function remind(id: string, when: Date, title: string, body: string): Promise<"set" | "denied" | "past"> {
  if (!(await allowReminders())) return "denied";
  const ok = await at(id, when, title, body);
  changed();
  return ok ? "set" : "past";
}

export async function unremind(id: string) {
  if (!canRemind) return;
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  changed();
}

// The ids of everything waiting to go off, kept fresh for the screens that show bells.
export function useReminderIds() {
  const [ids, setIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!canRemind) return;
    let live = true;
    const load = () =>
      Notifications.getAllScheduledNotificationsAsync()
        .then((l) => live && setIds(new Set(l.map((n) => n.identifier))))
        .catch(() => {});
    load();
    subs.add(load);
    return () => {
      live = false;
      subs.delete(load);
    };
  }, []);
  return ids;
}

// ---- candle lighting: every Friday (18 minutes before sunset) and each night of Chanukah ----
const CANDLES = "gnevents.reminders.candles";
const pad = (n: number) => String(n).padStart(2, "0");
const clock = (min: number) => `${(Math.floor(min / 60) % 12) || 12}:${pad(min % 60)} ${min < 720 ? "AM" : "PM"}`;
const dayAt = (iso: string, min: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 0, min);
};

async function scheduleCandles() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((n) => n.identifier.startsWith("candles-")).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  const start = new Date();
  for (let i = 0; i < 60; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = isoDay(d);
    const z = zmanimFor(iso);
    const sunset = z?.times.find((t) => t.label === "Shekiah")?.min;
    if (!sunset) continue;
    if (d.getDay() === 5) {
      const light = sunset - 18;
      await at(`candles-shabbat-${iso}`, dayAt(iso, light - 30), "Shabbat candles in 30 minutes", `Candle lighting in Great Neck is at ${clock(light)}.`);
    }
    const tomorrow = zmanimFor(isoDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)));
    const n = tomorrow?.chanukah ?? 0;
    if (n > 0 && d.getDay() !== 5) {
      await at(`candles-chanukah-${iso}`, dayAt(iso, sunset), `Chanukah: light ${n} candle${n > 1 ? "s" : ""} tonight`, `Sunset in Great Neck is at ${clock(sunset)}.`);
    }
  }
}

export async function setCandleReminders(on: boolean): Promise<boolean> {
  if (!canRemind) return false;
  if (on && !(await allowReminders())) return false;
  await AsyncStorage.setItem(CANDLES, on ? "1" : "0");
  if (on) await scheduleCandles();
  else {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(all.filter((n) => n.identifier.startsWith("candles-")).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  }
  changed();
  return on;
}

export function useCandleReminders(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(CANDLES).then((v) => setOn(v === "1"));
  }, []);
  return [on, (want: boolean) => setCandleReminders(want).then((r) => setOn(r)).catch(() => {})];
}

// Opening the app tops the candle reminders up, so they never run out.
export function topUpReminders() {
  if (!canRemind) return;
  AsyncStorage.getItem(CANDLES)
    .then((v) => (v === "1" ? Notifications.getPermissionsAsync().then((p) => (p.granted ? scheduleCandles() : undefined)) : undefined))
    .catch(() => {});
}
