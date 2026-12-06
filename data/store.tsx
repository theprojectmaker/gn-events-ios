import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { accountKey } from "./account";
import { Post } from "./posts";

// Posts are shared: everyone sees the same feed from the GN Events server. A post someone sends is
// hidden until an admin approves it. The last feed is kept on the phone so the app works offline.
export const API_ORIGIN = "https://gn-events-posts.pages.dev";
const API = API_ORIGIN + "/api";
const FEED_KEY = "gnevents.feed.v1";
const ADMIN_KEY = "gnevents.admin";

export type ServerPost = Post & { status?: "live" | "pending" };
export type NewPost = Omit<Post, "id" | "createdAt" | "source" | "image"> & { imageBase64?: string; removeImage?: boolean };

type Store = {
  ready: boolean;
  online: boolean;
  posts: ServerPost[]; // live posts (and, for an admin, pending ones too)
  refresh: () => Promise<void>;
  submit: (p: NewPost, editId?: string) => Promise<{ ok: true; live: boolean } | { ok: false; error: string }>;
  admin: boolean;
  signIn: (code: string) => Promise<boolean>;
  signOut: () => void;
  approve: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  api: (path: string, init?: RequestInit) => Promise<Response>; // sends the admin code / account key
};

const Ctx = createContext<Store | null>(null);

const withImage = (p: ServerPost): ServerPost => (p.image?.startsWith("/") ? { ...p, image: API_ORIGIN + p.image } : p);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(true);
  const [posts, setPosts] = useState<ServerPost[]>([]);
  const [code, setCode] = useState<string | null>(null);

  const headers = useCallback(
    (extra?: Record<string, string>) => {
      const k = accountKey();
      return { ...(code ? { "x-admin": code } : {}), ...(k ? { "x-account": k } : {}), ...extra };
    },
    [code],
  );
  const api = useCallback((path: string, init?: RequestInit) => fetch(API + path, { ...init, headers: headers({ "content-type": "application/json" }) }), [headers]);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(API + "/posts", { headers: headers() });
      if (!r.ok) throw new Error(String(r.status));
      const list = ((await r.json()) as ServerPost[]).map(withImage);
      setPosts(list);
      setOnline(true);
      AsyncStorage.setItem(FEED_KEY, JSON.stringify(list.filter((p) => p.status !== "pending"))).catch(() => {});
    } catch {
      setOnline(false);
    } finally {
      setReady(true);
    }
  }, [headers]);

  // the saved feed first (instant, offline), then the live one
  useEffect(() => {
    Promise.all([AsyncStorage.getItem(FEED_KEY), AsyncStorage.getItem(ADMIN_KEY)])
      .then(([feed, admin]) => {
        if (feed) setPosts(JSON.parse(feed));
        if (admin) setCode(admin);
        else refresh();
      })
      .catch(() => refresh());
  }, []);
  useEffect(() => {
    if (code) refresh();
  }, [code]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s === "active" && refresh());
    return () => sub.remove();
  }, [refresh]);

  const submit = useCallback<Store["submit"]>(
    async (p, editId) => {
      try {
        const { imageBase64, ...rest } = p;
        const r = await fetch(API + "/posts" + (editId ? `/${editId}` : ""), {
          method: editId ? "PUT" : "POST",
          headers: headers({ "content-type": "application/json" }),
          body: JSON.stringify({ ...rest, image: imageBase64 }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return { ok: false, error: j.error || "Could not send the post. Try again." };
        await refresh();
        return { ok: true, live: j.status === "live" };
      } catch {
        return { ok: false, error: "No internet connection. Try again when you're online." };
      }
    },
    [headers, refresh],
  );

  const signIn = useCallback(async (c: string) => {
    try {
      const r = await fetch(API + "/admin/check", { headers: { "x-admin": c.trim() } });
      if (!r.ok) return false;
      await AsyncStorage.setItem(ADMIN_KEY, c.trim());
      setCode(c.trim());
      return true;
    } catch {
      return false;
    }
  }, []);
  const signOut = useCallback(() => {
    AsyncStorage.removeItem(ADMIN_KEY).catch(() => {});
    setCode(null);
    setPosts((l) => l.filter((p) => p.status !== "pending"));
  }, []);

  const approve = useCallback(
    async (id: string) => {
      await fetch(`${API}/posts/${id}/approve`, { method: "POST", headers: headers() }).catch(() => {});
      await refresh();
    },
    [headers, refresh],
  );
  const remove = useCallback(
    async (id: string) => {
      await fetch(`${API}/posts/${id}`, { method: "DELETE", headers: headers() }).catch(() => {});
      await refresh();
    },
    [headers, refresh],
  );

  const value = useMemo(
    () => ({ ready, online, posts, refresh, submit, admin: !!code, signIn, signOut, approve, remove, api }),
    [ready, online, posts, refresh, submit, code, signIn, signOut, approve, remove, api],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("StoreProvider missing");
  return v;
}
