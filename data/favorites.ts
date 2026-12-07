import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

// "My shuls": the shuls someone davens at, starred on the shul page. Kept on the phone.
const KEY = "gnevents.myshuls.v1";
let mine: string[] = [];
const subs = new Set<() => void>();
AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v) mine = JSON.parse(v);
    subs.forEach((f) => f());
  })
  .catch(() => {});

const norm = (shul: string) => shul.trim().toLowerCase();

export function toggleMyShul(shul: string) {
  const k = norm(shul);
  mine = mine.includes(k) ? mine.filter((x) => x !== k) : [...mine, k];
  AsyncStorage.setItem(KEY, JSON.stringify(mine)).catch(() => {});
  subs.forEach((f) => f());
}

export function useMyShuls() {
  const list = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => mine,
  );
  return { list, has: (shul: string) => list.includes(norm(shul)) };
}
