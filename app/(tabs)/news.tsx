import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from "react-native";
import { Masthead } from "../../components/Masthead";
import { dateRange, isPast, kindOf, Post } from "../../data/posts";
import { markAnnouncementsSeen, useSeenAt } from "../../data/seen";
import { useStore } from "../../data/store";
import { C, F, R } from "../../theme";

const ago = (iso: string) => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d <= 0) return "Today";
  if (d === 1) return "Yesterday";
  if (d < 7) return `${d} days ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

// The announcements library: what's new since your last visit, then older ones, then events that already happened.
export default function News() {
  const { posts, refresh, ready } = useStore();
  const seen = useSeenAt();
  const [since, setSince] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const hasSeen = seen !== null;
  const newestRef = useRef<string | undefined>(undefined);

  // Keep the "New" marks for this visit, then count everything as read.
  useFocusEffect(
    useCallback(() => {
      if (!seen) return;
      setSince((s) => s ?? seen);
      markAnnouncementsSeen(newestRef.current);
      return () => setSince(null);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasSeen])
  );

  const live = posts.filter((p) => p.status !== "pending");
  const ann = live.filter((p) => kindOf(p) === "announcement").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  useEffect(() => {
    newestRef.current = ann[0]?.createdAt;
    if (since && ann[0] && seen && ann[0].createdAt > seen) markAnnouncementsSeen(ann[0].createdAt);
  });
  const fresh = since ? ann.filter((p) => p.createdAt > since) : [];
  const older = ann.filter((p) => !fresh.includes(p));
  const past = live
    .filter((p) => kindOf(p) === "event" && isPast(p))
    .sort((a, b) => (b.endDate ?? b.date ?? "").localeCompare(a.endDate ?? a.date ?? ""));

  const sections = [
    { title: fresh.length ? `New since your last visit · ${fresh.length}` : "", data: fresh, kind: "new" as const },
    { title: older.length ? (fresh.length ? "Earlier" : "Announcements") : "", data: older, kind: "old" as const },
    { title: past.length ? "Past events" : "", data: past, kind: "past" as const },
  ].filter((s) => s.data.length);

  const pull = async () => {
    setPulling(true);
    await refresh();
    setPulling(false);
  };

  return (
    <View style={s.screen}>
      <Masthead title="Announcements" sub="Newest first" />
      <SectionList
        sections={sections}
        keyExtractor={(p) => p.id}
        contentContainerStyle={s.content}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={C.teal} />}
        renderSectionHeader={({ section }) => <Text style={[s.section, section.kind === "new" && { color: C.coral }]}>{section.title}</Text>}
        renderItem={({ item, section }) => (section.kind === "past" ? <PastRow post={item} /> : <AnnRow post={item} isNew={section.kind === "new"} />)}
        ListEmptyComponent={<Text style={s.empty}>{ready ? "No announcements yet. When someone posts one, it shows up here." : "Loading..."}</Text>}
      />
    </View>
  );
}

function AnnRow({ post, isNew }: { post: Post; isNew: boolean }) {
  return (
    <Pressable style={[s.card, isNew && s.cardNew]} onPress={() => router.push(`/post/${post.id}`)}>
      <View style={s.top}>
        {isNew ? <View style={s.dot} /> : null}
        <Text style={s.meta} numberOfLines={1}>
          {[ago(post.createdAt), post.host].filter(Boolean).join(" · ")}
        </Text>
      </View>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{post.title}</Text>
          {post.body ? (
            <Text style={s.body} numberOfLines={2}>
              {post.body}
            </Text>
          ) : null}
        </View>
        {post.image ? <Image source={{ uri: post.image }} style={s.thumb} /> : null}
      </View>
    </Pressable>
  );
}

function PastRow({ post }: { post: Post }) {
  return (
    <Pressable style={s.past} onPress={() => router.push(`/post/${post.id}`)}>
      <Text style={s.pastDate}>{dateRange(post)}</Text>
      <Text style={s.pastTitle} numberOfLines={1}>
        {post.title}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingTop: 4, paddingBottom: 130 },
  section: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1.3, color: C.sub, textTransform: "uppercase", marginTop: 14, marginBottom: 10 },
  card: { backgroundColor: C.card, borderRadius: R.card, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: C.line },
  cardNew: { borderColor: C.deep },
  top: { flexDirection: "row", alignItems: "center", gap: 7 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.coral },
  meta: { fontFamily: F.semi, fontSize: 12, color: C.sub, flexShrink: 1 },
  row: { flexDirection: "row", gap: 12, marginTop: 6 },
  title: { fontFamily: F.bold, fontSize: 18, lineHeight: 22, color: C.ink },
  body: { fontFamily: F.reg, fontSize: 14, lineHeight: 20, color: C.sub, marginTop: 4 },
  thumb: { width: 64, height: 64, borderRadius: 12 },
  past: { flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  pastDate: { fontFamily: F.semi, fontSize: 13, color: C.sub, width: 92 },
  pastTitle: { fontFamily: F.semi, fontSize: 15, color: C.sub, flex: 1 },
  empty: { fontFamily: F.reg, color: C.sub, textAlign: "center", marginTop: 40, fontSize: 15, lineHeight: 21 },
});
