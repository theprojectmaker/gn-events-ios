import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

export interface Line { h: string; e?: string; n?: 1 }
export interface Part { t: string; ht: string; hs: string; es: string; lines: Line[] }
export interface Service { id: string; label: string; parts: Part[]; missing: string[] }
export interface Book { services: Service[] }
export type Nusach = "ashkenaz" | "sefard" | "ari" | "edot";

export const NUSACHOT: { id: Nusach; label: string; en: string }[] = [
  { id: "ashkenaz", label: "אשכנז", en: "Ashkenaz" },
  { id: "sefard", label: "ספרד", en: "Sefard" },
  { id: "ari", label: "אר״י", en: "Ari" },
  { id: "edot", label: "עדות המזרח", en: "Edut HaMizrach" },
];

export const HE_SERVICE: Record<string, string> = {
  shacharit: "שחרית",
  mincha: "מנחה",
  arvit: "מעריב",
  bentching: "ברכת המזון",
  berachot: "ברכות",
  bedtime: "קריאת שמע שעל המיטה",
  hallel: "הלל",
  chanukah: "הדלקת נרות חנוכה",
  bracha: "ברכה מעין שלוש",
  derech: "תפילת הדרך",
};

// Each book is about 1 MB, so only the chosen one is loaded.
export function book(n: Nusach): Book {
  if (n === "sefard") return require("./siddur/sefard.json");
  if (n === "edot") return require("./siddur/edot.json");
  if (n === "ari") return require("./siddur/ari.json");
  return require("./siddur/ashkenaz.json");
}

export interface SiddurPrefs { nusach: Nusach; size: number; service?: string; place: Record<string, number> }
const KEY = "gnevents.siddur";
let state: SiddurPrefs = { nusach: "ashkenaz", size: 24, place: {} };
const subs = new Set<(s: SiddurPrefs) => void>();
let loaded = false;
const loading = AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v) {
      state = { ...state, ...JSON.parse(v) };
      subs.forEach((f) => f(state));
    }
  })
  .catch(() => {})
  .then(() => {
    loaded = true;
  });

export function setSiddur(patch: Partial<SiddurPrefs>) {
  state = { ...state, ...patch };
  subs.forEach((f) => f(state));
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

// Waits for the saved data first so opening a page at launch can't wipe an older bookmark.
export const savePlace = (key: string, part: number) =>
  loading.then(() => setSiddur({ place: { ...state.place, [key]: part } }));

// `loaded` turns true once the saved place has been read, so a book never opens before it knows where you were.
export function useSiddur() {
  const [s, set] = useState(state);
  const [ready, setReady] = useState(loaded);
  useEffect(() => {
    set(state);
    subs.add(set);
    if (!loaded) loading.then(() => setReady(true));
    return () => {
      subs.delete(set);
    };
  }, []);
  return { ...s, loaded: ready };
}
