import { Alert, Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useStore } from "../../data/store";
import { dateLabel } from "../../components/PostCard";
import { C } from "../../theme";

export default function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { posts, removePost } = useStore();
  const post = posts.find((p) => p.id === id);

  if (!post) {
    return (
      <View style={s.center}>
        <Text style={{ color: C.sub }}>Flyer not found.</Text>
      </View>
    );
  }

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
    Linking.openURL(`https://maps.apple.com/?q=${encodeURIComponent(post.location + ", Great Neck, NY")}`);

  const del = () =>
    Alert.alert("Delete this flyer?", undefined, [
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
    <ScrollView style={s.scroll} contentContainerStyle={{ paddingBottom: 40 }}>
      {post.image ? <Image source={{ uri: post.image }} style={s.image} resizeMode="contain" /> : null}
      <View style={{ padding: 20 }}>
        <Text style={s.title}>{post.title}</Text>
        {post.date ? (
          <Text style={s.line}>
            {dateLabel(post.date)}
            {post.time ? `, ${post.time}` : ""}
          </Text>
        ) : null}
        {post.location ? <Text style={s.line}>{post.location}</Text> : null}
        {post.body ? <Text style={s.body}>{post.body}</Text> : null}
        <View style={s.row}>
          <Pressable style={s.btn} onPress={share}>
            <Text style={s.btnText}>Share</Text>
          </Pressable>
          {post.location ? (
            <Pressable style={s.btnGhost} onPress={openMaps}>
              <Text style={s.btnGhostText}>Map</Text>
            </Pressable>
          ) : null}
        </View>
        {post.source !== "seed" ? (
          <Pressable onPress={del} style={{ marginTop: 28 }}>
            <Text style={{ color: C.danger, fontWeight: "600" }}>Delete flyer</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg },
  image: { width: "100%", height: 420, backgroundColor: C.card },
  title: { color: C.ink, fontSize: 24, fontWeight: "800", marginBottom: 8 },
  line: { color: C.teal, fontSize: 15, marginBottom: 3 },
  body: { color: C.sub, fontSize: 15, marginTop: 14, lineHeight: 22 },
  row: { flexDirection: "row", gap: 10, marginTop: 24 },
  btn: { paddingHorizontal: 22, paddingVertical: 11, borderRadius: 12, backgroundColor: C.deep },
  btnText: { color: "#000", fontWeight: "700" },
  btnGhost: { paddingHorizontal: 22, paddingVertical: 11, borderRadius: 12, backgroundColor: C.card },
  btnGhostText: { color: C.ink, fontWeight: "700" },
});
