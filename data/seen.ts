import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { kindOf } from "./posts";
import { useStore } from "./store";

// Remembers when the person last opened the Announcements tab, so Home can say what they missed.
const KEY = "gnevents.annSeen.v1";
const FIRST_LOOK_BACK = 14 * 86400000; // a new phone counts the last two weeks as missed

let seenAt: string | null = null;
let loaded = false;
const subs = new Set<() => void>();

AsyncStorage.getItem(KEY)
  .then((v) => {
    seenAt = v ?? new Date(Date.now() - FIRST_LOOK_BACK).toISOString();
    loaded = true;
    subs.forEach((f) => f());
  })
  .catch(() => {
    seenAt = new Date(Date.now() - FIRST_LOOK_BACK).toISOString();
    loaded = true;
  });

// Pass the newest post time too, so a phone clock running slow still clears everything shown.
export function markAnnouncementsSeen(newest?: string) {
  const now = new Date().toISOString();
  seenAt = newest && newest > now ? newest : now;
  AsyncStorage.setItem(KEY, seenAt).catch(() => {});
  subs.forEach((f) => f());
}

export function useSeenAt() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => (loaded ? seenAt : null)
  );
}

// Live announcements posted since the last visit to the Announcements tab.
export function useMissed() {
  const { posts } = useStore();
  const seen = useSeenAt();
  if (!seen) return [];
  return posts.filter((p) => p.status !== "pending" && kindOf(p) === "announcement" && p.createdAt > seen);
}
