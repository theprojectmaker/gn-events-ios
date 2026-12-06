import { Link } from "expo-router";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useState } from "react";
import { Board } from "../../components/Board";
import { Masthead } from "../../components/Masthead";
import { TodayCard } from "../../components/TodayCard";
import { useStore } from "../../data/store";
import { C, F } from "../../theme";

export default function Home() {
  const { posts, ready, online, refresh, admin, approve, remove } = useStore();
  const [pulling, setPulling] = useState(false);
  const live = posts.filter((p) => p.status !== "pending");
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
        title="GN Events"
        sub="New in the group"
        right={
          <Link href="/add" asChild>
            <Pressable style={s.add} accessibilityRole="button" accessibilityLabel="Add a post">
              <Text style={s.addText}>+</Text>
            </Pressable>
          </Link>
        }
      />
      <ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={C.teal} />}>
        <TodayCard />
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
        {newest.length ? (
          <Board posts={newest} />
        ) : (
          <Text style={s.empty}>
            {!ready ? "Loading..." : online ? "No flyers yet. Tap + to send the first one." : "Can't reach the flyers right now. Pull down to try again."}
          </Text>
        )}
        {ready && !online && newest.length ? <Text style={s.empty}>Offline: showing the flyers saved on your phone.</Text> : null}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingTop: 8, paddingBottom: 130 },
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
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.teal, alignItems: "center", justifyContent: "center" },
  addText: { fontFamily: F.bold, fontSize: 28, lineHeight: 30, color: "#000" },
});
