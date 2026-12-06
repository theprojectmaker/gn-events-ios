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

// The prayer texts are not inside the app (that kept it small): the chosen nusach is downloaded once,
// about half a megabyte, and kept on the phone for good, so it works offline after that.
const RAW = "https://raw.githubusercontent.com/theprojectmaker/gn-events-ios/main/data/siddur/";
const BOOK_KEY = (n: Nusach) => `gnevents.book.${n}.v1`;
const mem: Partial<Record<Nusach, Book>> = {};
const inflight: Partial<Record<Nusach, Promise<Book>>> = {};

export function loadBook(n: Nusach): Promise<Book> {
  const have = mem[n];
  if (have) return Promise.resolve(have);
  if (!inflight[n]) {
    inflight[n] = (async () => {
      const cached = await AsyncStorage.getItem(BOOK_KEY(n)).catch(() => null);
      if (cached) {
        try {
          const b = JSON.parse(cached) as Book;
          if (b?.services?.length) return (mem[n] = b);
        } catch {}
      }
      const r = await fetch(RAW + n + ".json");
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const txt = await r.text();
      const b = JSON.parse(txt) as Book;
      if (!b?.services?.length) throw new Error("empty book");
      mem[n] = b;
      AsyncStorage.setItem(BOOK_KEY(n), txt).catch(() => {});
      return b;
    })().finally(() => {
      delete inflight[n];
    });
  }
  return inflight[n]!;
}

export function useBook(n: Nusach) {
  const [b, setB] = useState<Book | undefined>(mem[n]);
  const [err, setErr] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setB(mem[n]);
    setErr(false);
    loadBook(n)
      .then((x) => live && setB(x))
      .catch(() => live && setErr(true));
    return () => {
      live = false;
    };
  }, [n, tick]);
  return { book: b, failed: err && !b, retry: () => setTick((t) => t + 1) };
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
    // get the chosen nusach onto the phone early, so the Siddur opens at once (and offline later)
    loadBook(state.nusach).catch(() => {});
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
