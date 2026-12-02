import { Alert, Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useStore } from "../../data/store";
import { whenLabel } from "../../components/PosterCard";
import { C, F, R } from "../../theme";

export default function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { posts, removePost } = useStore();
  const post = posts.find((p) => p.id === id);

  if (!post) {
    return (
      <View style={s.center}>
        <Text style={s.muted}>Post not found.</Text>
      </View>
    );
  }
  const when = whenLabel(post);

  const share = () =>
    Share.share({ message: [post.title, when, post.location ?? "", post.body, post.url ?? ""].filter(Boolean).join("\n") });
  const openMaps = () =>
    Linking.openURL(`https://maps.apple.com/?q=${encodeURIComponent(post.location + ", Great Neck, NY")}`);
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
    <ScrollView style={s.scroll} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      {post.image ? (
        <Image source={{ uri: post.image }} style={[s.poster, { aspectRatio: post.ratio ?? 0.82 }]} resizeMode="cover" />
      ) : (
        <View style={[s.poster, s.text]}>
          <Text style={s.textTitle}>{post.title}</Text>
        </View>
      )}
      {when ? (
        <View style={s.pill}>
          <Text style={s.pillText}>{when}</Text>
        </View>
      ) : null}
      <Text style={s.title}>{post.title}</Text>
      {post.location ? <Text style={s.place}>{post.location}</Text> : null}
      {post.body ? <Text style={s.body}>{post.body}</Text> : null}

      <View style={s.row}>
        <Pressable style={[s.btn, s.btnOn]} onPress={share}>
          <Text style={[s.btnText, { color: "#000" }]}>Share</Text>
        </Pressable>
        {post.location ? (
          <Pressable style={s.btn} onPress={openMaps}>
            <Text style={s.btnText}>Map</Text>
          </Pressable>
        ) : null}
        {post.url ? (
          <Pressable style={s.btn} onPress={() => Linking.openURL(post.url!)}>
            <Text style={s.btnText}>Open link</Text>
          </Pressable>
        ) : null}
      </View>
      {post.source !== "seed" ? (
        <Pressable onPress={del} style={{ marginTop: 28 }}>
          <Text style={s.del}>Delete post</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg },
  muted: { fontFamily: F.reg, color: C.sub },
  poster: { width: "100%", borderRadius: R.card, backgroundColor: C.card },
  text: { aspectRatio: 0.82, backgroundColor: "#1F5E6B", padding: 24, justifyContent: "flex-end" },
  textTitle: { fontFamily: F.black, fontSize: 42, lineHeight: 44, letterSpacing: -1, color: "#fff" },
  pill: { alignSelf: "flex-start", backgroundColor: C.teal, borderRadius: R.pill, paddingHorizontal: 14, paddingVertical: 6, marginTop: 18 },
  pillText: { fontFamily: F.bold, fontSize: 14, color: "#000" },
  title: { fontFamily: F.black, fontSize: 26, lineHeight: 30, letterSpacing: -0.6, color: C.ink, marginTop: 12 },
  place: { fontFamily: F.reg, fontSize: 15, color: C.sub, marginTop: 4 },
  body: { fontFamily: F.reg, fontSize: 15, lineHeight: 22, color: C.sub, marginTop: 14 },
  row: { flexDirection: "row", gap: 10, marginTop: 22 },
  btn: { paddingHorizontal: 22, paddingVertical: 12, borderRadius: R.pill, backgroundColor: C.card },
  btnOn: { backgroundColor: C.teal },
  btnText: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  del: { fontFamily: F.semi, fontSize: 15, color: C.danger },
});
