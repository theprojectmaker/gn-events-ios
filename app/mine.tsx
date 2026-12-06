import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { ask, Button, Pill, tell, ui } from "../components/SettingsUI";
import { myPosts } from "../data/account";
import { dateRange, kindOf } from "../data/posts";
import { API_ORIGIN, ServerPost, useStore } from "../data/store";
import { C, F } from "../theme";

// The posts you sent, live or still waiting for an admin.
export default function Mine() {
  const [list, setList] = useState<ServerPost[] | null>(null);
  const [failed, setFailed] = useState(false);
  const { api, refresh } = useStore();
  const load = useCallback(async () => {
    const l = await myPosts();
    setFailed(!l);
    if (l) setList(l.map((p: ServerPost) => (p.image?.startsWith("/") ? { ...p, image: API_ORIGIN + p.image } : p)));
  }, []);
  const del = (p: ServerPost) =>
    ask("Delete this post?", "It's removed for everyone.", "Delete", async () => {
      const r = await api(`/posts/${p.id}`, { method: "DELETE" }).catch(() => null);
      if (!r?.ok) return tell("Not deleted", "Check your connection and try again.");
      refresh();
      load();
    });
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <ScrollView style={ui.screen} contentContainerStyle={[ui.content, { gap: 10 }]} refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.teal} />}>
      <Button title="+  New post" onPress={() => router.push("/add")} />
      {list === null ? (
        <Text style={s.empty}>{failed ? "Can't load your posts right now. Pull down to try again." : "Loading…"}</Text>
      ) : list.length === 0 ? (
        <Text style={s.empty}>{"You haven't posted yet."}</Text>
      ) : (
        list.map((p) => (
          <Pressable key={p.id} style={s.row} onPress={() => p.status === "live" && router.push(`/post/${p.id}`)}>
            {p.image ? <Image source={{ uri: p.image }} style={s.thumb} /> : <View style={[s.thumb, { backgroundColor: "#16262A" }]} />}
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.title} numberOfLines={2}>
                {p.title}
              </Text>
              <Text style={s.sub}>{kindOf(p) === "event" ? dateRange(p) : "Announcement"}</Text>
              <Pill text={p.status === "live" ? "Live" : "Waiting for an admin"} color={p.status === "live" ? C.teal : C.coral} />
              <View style={s.acts}>
                <Text style={s.act} onPress={() => router.push(`/add?id=${p.id}`)}>Edit</Text>
                <Text style={[s.act, { color: C.danger }]} onPress={() => del(p)}>Delete</Text>
              </View>
            </View>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  empty: { fontFamily: F.reg, color: C.sub, textAlign: "center", marginTop: 30, fontSize: 15 },
  row: { flexDirection: "row", gap: 12, backgroundColor: C.card, borderRadius: 20, padding: 12, borderWidth: 1, borderColor: C.line },
  thumb: { width: 64, height: 64, borderRadius: 14 },
  title: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  sub: { fontFamily: F.reg, fontSize: 13, color: C.sub },
  acts: { flexDirection: "row", gap: 18, marginTop: 4 },
  act: { fontFamily: F.bold, fontSize: 14, color: C.teal, paddingVertical: 4 },
});
