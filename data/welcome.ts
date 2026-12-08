import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

// Has this phone seen the one-time welcome? null = still reading storage.
const KEY = "gnevents.welcome.v1";
let done: boolean | null = null;
const subs = new Set<() => void>();
AsyncStorage.getItem(KEY)
  .then((v) => (done = v === "1"))
  .catch(() => (done = true))
  .finally(() => subs.forEach((f) => f()));

export function finishWelcome() {
  done = true;
  AsyncStorage.setItem(KEY, "1").catch(() => {});
  subs.forEach((f) => f());
}
export function useWelcomed() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => done,
    () => done,
  );
}
