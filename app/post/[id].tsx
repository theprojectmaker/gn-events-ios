import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { KIND_COLOR, KIND_LABEL } from "../../data/posts";
import { useStore } from "../../data/store";
import { dateLabel } from "../../components/PostCard";

export default function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { posts, saved, toggleSaved, removePost } = useStore();
  const post = posts.find((p) => p.id === id);

  if (!post) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Post not found.</Text>
      </View>
    );
  }
  const color = KIND_COLOR[post.kind];
  const isSaved = saved.includes(post.id);

  const share = () =>
    Share.share({
      message: [
        post.title,
        post.date ? `${dateLabel(post.date)}${post.time ? ", " + post.time : ""}` : "",
        post.location ?? "",
        post.body,
      ]
        .filter(Boolean)
        .join("\n"),
    });

  const openMaps = () =>
    Linking.openURL(
      `https://maps.apple.com/?q=${encodeURIComponent(post.location + ", Great Neck, NY")}`,
    );

  const del = () =>
    Alert.alert("Delete this post?", undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          removePost(post.id);
          router.back();
        },
      },
    ]);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <Text style={[styles.kind, { color }]}>{KIND_LABEL[post.kind]}</Text>
      <Text style={styles.title}>{post.title}</Text>
      {post.date ? (
        <Text style={styles.line}>
          {dateLabel(post.date)}
          {post.time ? `, ${post.time}` : ""}
        </Text>
      ) : null}
      {post.location ? <Text style={styles.line}>{post.location}</Text> : null}
      {post.body ? <Text style={styles.body}>{post.body}</Text> : null}

      <View style={styles.row}>
        <Pressable style={[styles.btn, { backgroundColor: color }]} onPress={() => toggleSaved(post.id)}>
          <Text style={styles.btnText}>{isSaved ? "Saved" : "Save"}</Text>
        </Pressable>
        <Pressable style={styles.btnGhost} onPress={share}>
          <Text style={styles.btnGhostText}>Share</Text>
        </Pressable>
        {post.location ? (
          <Pressable style={styles.btnGhost} onPress={openMaps}>
            <Text style={styles.btnGhostText}>Map</Text>
          </Pressable>
        ) : null}
      </View>
      {post.source !== "seed" ? (
        <Pressable onPress={del} style={{ marginTop: 28 }}>
          <Text style={styles.delete}>Delete post</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: "#F5F7FA" },
  content: { padding: 20 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  muted: { color: "#8A94A3" },
  kind: { fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
  title: { fontSize: 24, fontWeight: "800", color: "#1B2430", marginVertical: 8 },
  line: { fontSize: 15, color: "#2B3340", marginBottom: 3 },
  body: { fontSize: 15, color: "#3A4250", marginTop: 14, lineHeight: 22 },
  row: { flexDirection: "row", gap: 10, marginTop: 24 },
  btn: { paddingHorizontal: 20, paddingVertical: 11, borderRadius: 12 },
  btnText: { color: "#fff", fontWeight: "700" },
  btnGhost: { paddingHorizontal: 20, paddingVertical: 11, borderRadius: 12, backgroundColor: "#E7ECF3" },
  btnGhostText: { color: "#1B2430", fontWeight: "700" },
  delete: { color: "#C62828", fontWeight: "600" },
});
