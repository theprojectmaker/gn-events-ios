import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { KIND_LABEL, Post, PostKind } from "../../data/posts";
import { useStore } from "../../data/store";
import { PostCard } from "../../components/PostCard";

const FILTERS: (PostKind | "all")[] = ["all", "event", "shiur", "news", "tzedaka"];

function todayIso() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// upcoming dated posts first (soonest first), then undated by newest, past dropped
function orderPosts(posts: Post[]) {
  const today = todayIso();
  const dated = posts
    .filter((p) => p.date && p.date >= today)
    .sort((a, b) => a.date!.localeCompare(b.date!));
  const undated = posts
    .filter((p) => !p.date)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return [...dated, ...undated];
}

export default function Feed() {
  const { posts, ready } = useStore();
  const [filter, setFilter] = useState<PostKind | "all">("all");
  const [q, setQ] = useState("");

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return orderPosts(posts).filter(
      (p) =>
        (filter === "all" || p.kind === filter) &&
        (!needle ||
          `${p.title} ${p.body} ${p.location ?? ""}`.toLowerCase().includes(needle)),
    );
  }, [posts, filter, q]);

  return (
    <View style={styles.screen}>
      <TextInput
        style={styles.search}
        placeholder="Search posts"
        placeholderTextColor="#8A94A3"
        value={q}
        onChangeText={setQ}
      />
      <View style={styles.chipWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {FILTERS.map((f) => (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[styles.chip, filter === f && styles.chipOn]}
            >
              <Text style={[styles.chipText, filter === f && styles.chipTextOn]}>
                {f === "all" ? "All" : KIND_LABEL[f]}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={list}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => <PostCard post={item} />}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {ready ? "Nothing here yet." : "Loading..."}
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F5F7FA" },
  search: {
    backgroundColor: "#fff",
    margin: 12,
    marginBottom: 6,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    minWidth: 0,
  },
  chipWrap: { paddingHorizontal: 12, paddingBottom: 6, flexGrow: 0 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: "#E7ECF3",
    marginRight: 8,
  },
  chipOn: { backgroundColor: "#0B3D91" },
  chipText: { fontWeight: "600", fontSize: 13, color: "#2B3340" },
  chipTextOn: { color: "#fff" },
  list: { padding: 12 },
  empty: { textAlign: "center", marginTop: 40, color: "#8A94A3" },
});
