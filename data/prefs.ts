import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

// Small app settings kept on the phone.
export type Prefs = {
  mishnahBanner: boolean; // the "Mishnah of the day" card that drops in once a day
  textSize: "s" | "m" | "l"; // Siddur and Mishnah text
  missedBanner: boolean; // "N announcements you missed" on Home
};
const KEY = "gnevents.prefs.v1";
let prefs: Prefs = { mishnahBanner: true, textSize: "m", missedBanner: true };
const subs = new Set<() => void>();

export const prefsReady = AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v) prefs = { ...prefs, ...JSON.parse(v) };
    subs.forEach((f) => f());
  })
  .catch(() => {});

export const getPrefs = () => prefs;
export function setPrefs(p: Partial<Prefs>) {
  prefs = { ...prefs, ...p };
  subs.forEach((f) => f());
  AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => {});
}
export function usePrefs() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => prefs,
  );
}
export const TEXT_SIZE = { s: 22, m: 26, l: 31 } as const;
