import { Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { Post } from "../data/posts";
import { C, F, R } from "../theme";

export function whenLabel(post: Post) {
  if (!post.date) return "";
  const d = new Date(post.date + "T00:00:00");
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - t.getTime()) / 86400000);
  const day =
    diff === 0
      ? "Today"
      : diff === 1
        ? "Tomorrow"
        : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return post.time ? `${day} · ${post.time}` : day;
}

const TEXT_BG = ["#1F5E6B", "#5B2A63", "#233B7A", "#2F5A3F", "#7A4A1E"];
const tint = (id: string) => TEXT_BG[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TEXT_BG.length];

// A post without a picture: a plain colored poster carrying the title.
function TextPoster({ post }: { post: Post }) {
  return (
    <View style={[s.text, { backgroundColor: tint(post.id) }]}>
      <Text style={s.textTitle}>{post.title}</Text>
    </View>
  );
}

export function isNew(post: Post) {
  return Date.now() - new Date(post.createdAt).getTime() < 2 * 86400000;
}

export function PosterCard({ post }: { post: Post }) {
  if (post.url && !post.image) {
    return (
      <Pressable style={s.link} onPress={() => post.url && Linking.openURL(post.url)}>
        <Text style={s.linkEyebrow}>LINK</Text>
        <Text style={s.linkTitle}>{post.title}</Text>
        {post.body ? <Text style={s.linkBody}>{post.body}</Text> : null}
        <Text style={s.linkUrl} numberOfLines={1}>
          {(post.url ?? "").replace(/^https?:\/\/(www\.)?/, "")}
        </Text>
      </Pressable>
    );
  }
  const when = whenLabel(post);
  return (
    <Link href={`/post/${post.id}`} asChild>
      <Pressable>
        {post.image ? (
          <Image source={{ uri: post.image }} style={[s.poster, { aspectRatio: post.ratio ?? 0.82 }]} resizeMode="cover" />
        ) : (
          <TextPoster post={post} />
        )}
        <View style={s.meta}>
          {when ? (
            <View style={s.pill}>
              <Text style={s.pillText}>{when}</Text>
            </View>
          ) : null}
          {isNew(post) ? <Text style={s.new}>New</Text> : null}
        </View>
        {post.location ? <Text style={s.place}>{post.location}</Text> : null}
      </Pressable>
    </Link>
  );
}

const s = StyleSheet.create({
  poster: { width: "100%", borderRadius: R.card, backgroundColor: C.card },
  text: { width: "100%", aspectRatio: 0.82, borderRadius: R.card, padding: 24, justifyContent: "flex-end" },
  textTitle: { fontFamily: F.black, fontSize: 38, lineHeight: 40, letterSpacing: -1, color: "#fff" },
  meta: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12, paddingHorizontal: 2 },
  pill: { backgroundColor: C.teal, borderRadius: R.pill, paddingHorizontal: 13, paddingVertical: 5 },
  pillText: { fontFamily: F.bold, fontSize: 13, color: "#000" },
  new: { fontFamily: F.bold, fontSize: 13, color: C.coral },
  place: { fontFamily: F.reg, fontSize: 14, color: C.sub, marginTop: 6, paddingHorizontal: 2 },
  link: { backgroundColor: C.card, borderRadius: R.card, padding: 20, borderWidth: 1, borderColor: C.line },
  linkEyebrow: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.6, color: C.deep },
  linkTitle: { fontFamily: F.black, fontSize: 24, letterSpacing: -0.4, color: C.ink, marginTop: 4 },
  linkBody: { fontFamily: F.reg, fontSize: 14, color: C.sub, marginTop: 4 },
  linkUrl: { fontFamily: F.semi, fontSize: 14, color: C.teal, marginTop: 12 },
});
