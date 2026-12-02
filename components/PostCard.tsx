import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { Post } from "../data/posts";
import { C } from "../theme";

export function dateLabel(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

export function PostCard({ post }: { post: Post }) {
  return (
    <Link href={`/post/${post.id}`} asChild>
      <Pressable style={s.card}>
        {post.image ? <Image source={{ uri: post.image }} style={s.image} resizeMode="cover" /> : null}
        <View style={s.body}>
          {post.date ? (
            <Text style={s.when}>
              {dateLabel(post.date)}
              {post.time ? `  ·  ${post.time}` : ""}
            </Text>
          ) : null}
          <Text style={s.title}>{post.title}</Text>
          {post.location ? <Text style={s.meta}>{post.location}</Text> : null}
          {post.body ? (
            <Text style={s.snippet} numberOfLines={2}>
              {post.body}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </Link>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 14, marginBottom: 12, overflow: "hidden" },
  image: { width: "100%", height: 220, backgroundColor: C.rule },
  body: { padding: 14 },
  when: { color: C.teal, fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
  title: { color: C.ink, fontSize: 17, fontWeight: "700", marginTop: 3 },
  meta: { color: C.sub, fontSize: 13, marginTop: 2 },
  snippet: { color: C.sub, fontSize: 13, marginTop: 6 },
});
