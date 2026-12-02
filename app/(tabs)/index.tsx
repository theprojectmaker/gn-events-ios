import { FlatList, StyleSheet, Text, View } from "react-native";
import { Post } from "../../data/posts";
import { useStore } from "../../data/store";
import { PostCard } from "../../components/PostCard";
import { C } from "../../theme";

function todayIso() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// Date order: soonest upcoming flyer first; flyers whose date passed drop off; undated ones go last.
function order(posts: Post[]) {
  const today = todayIso();
  const dated = posts
    .filter((p) => p.date && p.date >= today)
    .sort((a, b) => a.date!.localeCompare(b.date!) || (a.time ?? "").localeCompare(b.time ?? ""));
  const undated = posts
    .filter((p) => !p.date)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return [...dated, ...undated];
}

export default function Flyers() {
  const { posts, ready } = useStore();
  return (
    <View style={s.screen}>
      <FlatList
        data={order(posts)}
        keyExtractor={(p) => p.id}
        contentContainerStyle={s.list}
        renderItem={({ item }) => <PostCard post={item} />}
        ListEmptyComponent={<Text style={s.empty}>{ready ? "No upcoming flyers." : "Loading..."}</Text>}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  list: { padding: 16 },
  empty: { textAlign: "center", marginTop: 40, color: C.sub },
});
