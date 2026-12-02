import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Post, seedPosts } from "./posts";

const POSTS_KEY = "gnevents.posts.v1";
const SAVED_KEY = "gnevents.saved.v1";

type Store = {
  ready: boolean;
  posts: Post[];
  saved: string[];
  addPost: (p: Omit<Post, "id" | "createdAt" | "source">) => void;
  removePost: (id: string) => void;
  toggleSaved: (id: string) => void;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [posts, setPosts] = useState<Post[]>([]);
  const [saved, setSaved] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      const [p, s] = await Promise.all([
        AsyncStorage.getItem(POSTS_KEY),
        AsyncStorage.getItem(SAVED_KEY),
      ]);
      setPosts(p ? JSON.parse(p) : seedPosts());
      setSaved(s ? JSON.parse(s) : []);
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(POSTS_KEY, JSON.stringify(posts));
  }, [posts, ready]);
  useEffect(() => {
    if (ready) AsyncStorage.setItem(SAVED_KEY, JSON.stringify(saved));
  }, [saved, ready]);

  const addPost = useCallback<Store["addPost"]>((p) => {
    const post: Post = {
      ...p,
      id: `m-${Date.now()}`,
      source: "manual",
      createdAt: new Date().toISOString(),
    };
    setPosts((prev) => [post, ...prev]);
  }, []);

  const removePost = useCallback((id: string) => {
    setPosts((prev) => prev.filter((x) => x.id !== id));
    setSaved((prev) => prev.filter((x) => x !== id));
  }, []);

  const toggleSaved = useCallback((id: string) => {
    setSaved((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }, []);

  const value = useMemo(
    () => ({ ready, posts, saved, addPost, removePost, toggleSaved }),
    [ready, posts, saved, addPost, removePost, toggleSaved],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("StoreProvider missing");
  return v;
}
