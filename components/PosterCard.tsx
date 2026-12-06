import { Link } from "expo-router";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { kindOf, Post, whenLabel } from "../data/posts";
import { C, F, R } from "../theme";

export { whenLabel };

const TEXT_BG = ["#1F5E6B", "#5B2A63", "#233B7A", "#2F5A3F", "#7A4A1E"];
export const tint = (id: string) => TEXT_BG[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TEXT_BG.length];

export function isNew(post: Post) {
  return Date.now() - new Date(post.createdAt).getTime() < 2 * 86400000;
}

// Feed card. Events show the whole flyer (never cropped); announcements are a compact notice.
export function PosterCard({ post }: { post: Post }) {
  const when = whenLabel(post);
  if (kindOf(post) === "announcement") {
    return (
      <Link href={`/post/${post.id}`} asChild>
        <Pressable style={s.notice}>
          <View style={s.noticeTop}>
            <Text style={s.eyebrow}>ANNOUNCEMENT{post.host ? ` · ${post.host.toUpperCase()}` : ""}</Text>
            {isNew(post) ? <Text style={s.new}>New</Text> : null}
          </View>
          {post.image ? <Image source={{ uri: post.image }} style={[s.noticeImg, { aspectRatio: post.ratio ?? 1.5 }]} resizeMode="cover" /> : null}
          <Text style={s.noticeTitle}>{post.title}</Text>
          {post.body ? (
            <Text style={s.noticeBody} numberOfLines={3}>
              {post.body}
            </Text>
          ) : null}
          <Text style={s.more}>Read more ›</Text>
        </Pressable>
      </Link>
    );
  }
  const tags = [post.signup ? "Sign-up needed" : "", post.cost ?? ""].filter(Boolean);
  return (
    <Link href={`/post/${post.id}`} asChild>
      <Pressable>
        {post.image ? (
          <Image source={{ uri: post.image }} style={[s.poster, { aspectRatio: post.ratio ?? 0.82 }]} resizeMode="cover" />
        ) : (
          <View style={[s.text, { backgroundColor: tint(post.id) }]}>
            <Text style={s.textTitle}>{post.title}</Text>
          </View>
        )}
        <View style={s.meta}>
          {when ? (
            <View style={s.pill}>
              <Text style={s.pillText}>{when}</Text>
            </View>
          ) : null}
          {tags.map((t) => (
            <Text key={t} style={s.tag}>
              {t}
            </Text>
          ))}
          {isNew(post) ? <Text style={s.new}>New</Text> : null}
        </View>
        {post.image ? <Text style={s.title}>{post.title}</Text> : null}
        {post.location ? <Text style={s.place}>{post.location}</Text> : null}
      </Pressable>
    </Link>
  );
}

const s = StyleSheet.create({
  poster: { width: "100%", borderRadius: R.card, backgroundColor: C.card },
  text: { width: "100%", aspectRatio: 1.3, borderRadius: R.card, padding: 22, justifyContent: "flex-end" },
  textTitle: { fontFamily: F.black, fontSize: 34, lineHeight: 36, letterSpacing: -1, color: "#fff" },
  meta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 12, paddingHorizontal: 2 },
  pill: { backgroundColor: C.teal, borderRadius: R.pill, paddingHorizontal: 13, paddingVertical: 5 },
  pillText: { fontFamily: F.bold, fontSize: 13, color: "#000" },
  tag: { fontFamily: F.semi, fontSize: 13, color: C.teal, backgroundColor: C.card, borderRadius: R.pill, paddingHorizontal: 11, paddingVertical: 5, overflow: "hidden" },
  new: { fontFamily: F.bold, fontSize: 13, color: C.coral },
  title: { fontFamily: F.bold, fontSize: 17, color: C.ink, marginTop: 8, paddingHorizontal: 2 },
  place: { fontFamily: F.reg, fontSize: 14, color: C.sub, marginTop: 3, paddingHorizontal: 2 },
  notice: { backgroundColor: C.card, borderRadius: R.card, padding: 18, borderWidth: 1, borderColor: C.line },
  noticeTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  eyebrow: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.4, color: C.teal, flexShrink: 1 },
  noticeImg: { width: "100%", borderRadius: 16, marginTop: 12 },
  noticeTitle: { fontFamily: F.black, fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: C.ink, marginTop: 8 },
  noticeBody: { fontFamily: F.reg, fontSize: 15, lineHeight: 21, color: C.sub, marginTop: 6 },
  more: { fontFamily: F.semi, fontSize: 14, color: C.teal, marginTop: 10 },
});
