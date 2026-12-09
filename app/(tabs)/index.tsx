import Ionicons from "@expo/vector-icons/Ionicons";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useState } from "react";
import { Board } from "../../components/Board";
import { ComingUp } from "../../components/ComingUp";
import { Masthead } from "../../components/Masthead";
import { TodayCard } from "../../components/TodayCard";
import { useAccount } from "../../data/account";
import { useSaved } from "../../data/saved";
import { useStore } from "../../data/store";
import { isPast, kindOf } from "../../data/posts";
import { C, F } from "../../theme";

export default function Home() {
  const { posts, ready, online, refresh, admin, approve, remove } = useStore();
  const { account } = useAccount();
  const hour = new Date().getHours();
  const hello = account ? `Good ${hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}, ${account.name.split(" ")[0]}` : undefined;
  const [pulling, setPulling] = useState(false);
  const [show, setShow] = useState<"all" | "event" | "announcement" | "saved">("all");
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const saved = useSaved();
  const savedCount = posts.filter((p) => p.status !== "pending" && saved.includes(p.id)).length;
  const query = q.trim().toLowerCase();
  // Searching looks through everything, past events too; Saved shows your bookmarks.
  const live = posts.filter((p) => {
    if (p.status === "pending") return false;
    if (searching && query) return [p.title, p.body, p.host, p.location].some((x) => x?.toLowerCase().includes(query));
    if (show === "saved") return saved.includes(p.id);
    return !isPast(p) && (show === "all" || kindOf(p) === show);
  });
  const pending = posts.filter((p) => p.status === "pending");
  const newest = [...live].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pull = async () => {
    setPulling(true);
    await refresh();
    setPulling(false);
  };
  return (
    <View style={s.screen}>
      <Masthead
        logo
        title="GN Events"
        sub={hello}
      />
      <ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={C.teal} />}>
        <TodayCard />
        {searching ? (
          <View style={s.search}>
            <Ionicons name="search" size={18} color={C.sub} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search events and announcements"
              placeholderTextColor="#5E7479"
              style={s.searchInput}
              autoFocus
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
            <Pressable onPress={() => (setSearching(false), setQ(""))} hitSlop={10} accessibilityRole="button">
              <Text style={s.searchCancel}>Cancel</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} style={{ flexGrow: 0, marginBottom: 16, marginTop: 4 }}>
            <Pressable onPress={() => setSearching(true)} style={[s.chip, s.searchChip]} accessibilityRole="button" accessibilityLabel="Search">
              <Ionicons name="search" size={17} color={C.ink} />
            </Pressable>
            {(
              [
                ["all", "All"],
                ["event", "Events"],
                ["announcement", "Announcements"],
                ["saved", savedCount ? `Saved · ${savedCount}` : "Saved"],
              ] as const
            ).map(([k, label]) => (
              <Pressable key={k} onPress={() => setShow(k)} style={[s.chip, show === k && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: show === k }}>
                <Text style={[s.chipText, show === k && { color: "#000" }]}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        {admin && pending.length ? (
          <View style={s.pending}>
            <Text style={s.pendingTitle}>Waiting for approval ({pending.length})</Text>
            {pending.map((p) => (
              <View key={p.id} style={s.pRow}>
                <Pressable style={s.pMain} onPress={() => router.push(`/post/${p.id}`)}>
                  {p.image ? <Image source={{ uri: p.image }} style={s.pThumb} /> : <View style={[s.pThumb, { backgroundColor: "#1F5E6B" }]} />}
                  <View style={{ flex: 1 }}>
                    <Text style={s.pName} numberOfLines={2}>{p.title}</Text>
                    {p.date ? <Text style={s.pSub}>{[p.date, p.time].filter(Boolean).join(" · ")}</Text> : null}
                  </View>
                </Pressable>
                <View style={s.pBtns}>
                  <Pressable style={[s.pBtn, { backgroundColor: C.teal }]} onPress={() => approve(p.id)}>
                    <Text style={[s.pBtnText, { color: "#000" }]}>Approve</Text>
                  </Pressable>
                  <Pressable style={s.pBtn} onPress={() => remove(p.id)}>
                    <Text style={[s.pBtnText, { color: C.danger }]}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : null}
        {show === "all" && !searching ? <ComingUp posts={posts} /> : null}
        {newest.length ? (
          <Board posts={newest} />
        ) : (
          <Text style={s.empty}>
            {!ready ? "Loading..." : searching && query ? `Nothing matches "${q.trim()}".` : show === "saved" ? "Nothing saved yet. Tap Save on any post to keep it here." : online ? (show === "all" ? "Nothing coming up right now." : show === "event" ? "No upcoming events." : "No announcements right now.") : "Can't reach the flyers right now. Pull down to try again."}
          </Text>
        )}
        {ready && !online && newest.length ? <Text style={s.empty}>Offline: showing the flyers saved on your phone.</Text> : null}
        {ready && !searching ? (
          <Pressable style={s.postCard} onPress={() => router.push(admin || account?.role === "poster" ? "/add" : "/apply")} accessibilityRole="button">
            <View style={s.postIcon}>
              <Ionicons name="add" size={26} color="#000" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.postTitle}>{admin || account?.role === "poster" ? "Post an event or announcement" : "Have something to share?"}</Text>
              <Text style={s.postSub}>{admin || account?.role === "poster" ? "An admin checks it before it goes up." : account?.app?.status === "pending" ? "Your request to post is waiting for an admin." : "Shuls and groups can sign up to post here."}</Text>
            </View>
            <Text style={s.postChev}>›</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingTop: 8, paddingBottom: 130 },
  chips: { flexDirection: "row", gap: 8, paddingRight: 8 },
  searchChip: { paddingHorizontal: 13, justifyContent: "center" },
  search: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 16, marginTop: 4, marginBottom: 16, borderWidth: 1, borderColor: C.line },
  searchInput: { flex: 1, minWidth: 0, color: C.ink, fontFamily: F.reg, fontSize: 15, paddingVertical: 11 },
  searchCancel: { fontFamily: F.bold, fontSize: 14, color: C.teal },
  chip: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: 999, backgroundColor: C.card },
  chipOn: { backgroundColor: C.teal },
  chipText: { fontFamily: F.semi, fontSize: 14, color: C.ink },
  postCard: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 30, padding: 16, borderRadius: 24, borderWidth: 1.5, borderStyle: "dashed", borderColor: C.deep },
  postIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.teal, alignItems: "center", justifyContent: "center" },
  postTitle: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  postSub: { fontFamily: F.reg, fontSize: 13, color: C.sub, marginTop: 2 },
  postChev: { fontFamily: F.bold, fontSize: 22, color: C.sub },
  empty: { fontFamily: F.reg, color: C.sub, textAlign: "center", marginTop: 40, fontSize: 15 },
  pending: { backgroundColor: C.card, borderRadius: 22, padding: 14, marginBottom: 18, borderWidth: 1, borderColor: C.deep, gap: 10 },
  pendingTitle: { fontFamily: F.bold, fontSize: 15, color: C.teal },
  pRow: { gap: 8 },
  pMain: { flexDirection: "row", gap: 12, alignItems: "center" },
  pThumb: { width: 54, height: 54, borderRadius: 12 },
  pName: { fontFamily: F.semi, fontSize: 15, color: C.ink },
  pSub: { fontFamily: F.reg, fontSize: 12, color: C.sub, marginTop: 2 },
  pBtns: { flexDirection: "row", gap: 8 },
  pBtn: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 999, backgroundColor: "#000" },
  pBtnText: { fontFamily: F.bold, fontSize: 14 },
});
