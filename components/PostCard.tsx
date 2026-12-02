import { Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { KIND_COLOR, KIND_LABEL, Post } from "../data/posts";
import { useStore } from "../data/store";

export function dateLabel(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function PostCard({ post }: { post: Post }) {
  const { saved, toggleSaved } = useStore();
  const isSaved = saved.includes(post.id);
  const color = KIND_COLOR[post.kind];
  return (
    <Link href={`/post/${post.id}`} asChild>
      <Pressable style={styles.card}>
        <View style={[styles.bar, { backgroundColor: color }]} />
        <View style={styles.body}>
          <Text style={[styles.kind, { color }]}>
            {KIND_LABEL[post.kind]}
            {post.date ? `  ·  ${dateLabel(post.date)}` : ""}
            {post.time ? `, ${post.time}` : ""}
          </Text>
          <Text style={styles.title}>{post.title}</Text>
          {post.location ? (
            <Text style={styles.meta}>{post.location}</Text>
          ) : null}
          {post.body ? (
            <Text style={styles.snippet} numberOfLines={2}>
              {post.body}
            </Text>
          ) : null}
        </View>
        <Pressable hitSlop={10} onPress={() => toggleSaved(post.id)}>
          <Ionicons
            name={isSaved ? "bookmark" : "bookmark-outline"}
            size={22}
            color={isSaved ? color : "#9AA3B0"}
          />
        </Pressable>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    alignItems: "flex-start",
    gap: 10,
  },
  bar: { width: 4, alignSelf: "stretch", borderRadius: 2 },
  body: { flex: 1 },
  kind: { fontSize: 11, fontWeight: "800", textTransform: "uppercase" },
  title: { fontSize: 16, fontWeight: "700", color: "#1B2430", marginTop: 3 },
  meta: { fontSize: 13, color: "#5B6572", marginTop: 2 },
  snippet: { fontSize: 13, color: "#3A4250", marginTop: 4 },
});
