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

const POSTS_KEY = "gnevents.posts.v2";

type Store = {
  ready: boolean;
  posts: Post[];
  addPost: (p: Omit<Post, "id" | "createdAt" | "source">) => void;
  removePost: (id: string) => void;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [posts, setPosts] = useState<Post[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(POSTS_KEY).then((p) => {
      setPosts(p ? JSON.parse(p) : seedPosts());
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(POSTS_KEY, JSON.stringify(posts));
  }, [posts, ready]);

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
  }, []);

  const value = useMemo(
    () => ({ ready, posts, addPost, removePost }),
    [ready, posts, addPost, removePost],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("StoreProvider missing");
  return v;
}
