import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

// Your GN Events account: a name and email the admins can see, kept on this phone with a secret key.
// Posting needs an approved application; even then every post waits for an admin.
const API = "https://gn-events-posts.pages.dev/api";
const KEY = "gnevents.account.v1";

export type Application = {
  org: string;
  role?: string;
  reason: string;
  status: "pending" | "approved" | "denied" | "revoked";
  note?: string;
  at: string;
  decidedAt?: string;
};
export type Account = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  org?: string;
  role: "member" | "poster";
  app?: Application;
  createdAt: string;
};
type Saved = { key: string; account: Account } | null;

let saved: Saved = null;
let loaded = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const persist = () => (saved ? AsyncStorage.setItem(KEY, JSON.stringify(saved)) : AsyncStorage.removeItem(KEY)).catch(() => {});

AsyncStorage.getItem(KEY)
  .then((v) => {
    saved = v ? JSON.parse(v) : null;
  })
  .catch(() => {})
  .finally(() => {
    loaded = true;
    emit();
    refreshAccount();
  });

export const accountKey = () => saved?.key;

type Result = { ok: true } | { ok: false; error: string };
const OFFLINE = "No internet connection. Try again when you're online.";

async function call(path: string, method: string, body?: object): Promise<{ status: number; data: any }> {
  const r = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json", ...(saved ? { "x-account": saved.key } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

function take(account: Account) {
  if (!saved) return;
  saved = { ...saved, account };
  persist();
  emit();
}

export async function refreshAccount() {
  if (!saved) return;
  try {
    const { status, data } = await call("/account", "GET");
    if (status === 401) {
      saved = null; // removed on the server
      persist();
      emit();
    } else if (data.account) take(data.account);
  } catch {}
}

export async function createAccount(name: string, email: string, phone?: string): Promise<Result> {
  try {
    const { status, data } = await call("/account", "POST", { name, email, phone });
    if (status !== 201) return { ok: false, error: data.error || "Could not make the account." };
    saved = { key: data.key, account: data.account };
    persist();
    emit();
    return { ok: true };
  } catch {
    return { ok: false, error: OFFLINE };
  }
}

export async function updateAccount(patch: { name?: string; email?: string; phone?: string }): Promise<Result> {
  try {
    const { status, data } = await call("/account", "PUT", patch);
    if (status !== 200) return { ok: false, error: data.error || "Could not save." };
    take(data.account);
    return { ok: true };
  } catch {
    return { ok: false, error: OFFLINE };
  }
}

export async function deleteAccount(): Promise<Result> {
  try {
    const { status, data } = await call("/account", "DELETE");
    if (status !== 200 && status !== 401) return { ok: false, error: data.error || "Could not delete the account." };
    saved = null;
    persist();
    emit();
    return { ok: true };
  } catch {
    return { ok: false, error: OFFLINE };
  }
}

export async function applyToPost(a: { org: string; role?: string; reason: string; phone?: string }): Promise<Result> {
  try {
    const { status, data } = await call("/apply", "POST", a);
    if (status !== 200) return { ok: false, error: data.error || "Could not send the application." };
    take(data.account);
    return { ok: true };
  } catch {
    return { ok: false, error: OFFLINE };
  }
}

export async function myPosts(): Promise<any[] | null> {
  try {
    const { status, data } = await call("/mine", "GET");
    return status === 200 ? data : null;
  } catch {
    return null;
  }
}

export function useAccount() {
  const s = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => saved,
  );
  const l = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => loaded,
  );
  return { account: s?.account ?? null, loaded: l };
}
