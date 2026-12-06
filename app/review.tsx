import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { ask, Pill, ui } from "../components/SettingsUI";
import { Account } from "../data/account";
import { useStore } from "../data/store";
import { C, F, R } from "../theme";

const when = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

// Admins approve or turn down people who asked to post.
export default function Review() {
  const { api } = useStore();
  const [list, setList] = useState<Account[] | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await api("/admin/applications");
      setList(r.ok ? await r.json() : []);
    } catch {
      setList([]);
    }
  }, [api]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  const decide = async (a: Account, how: "approve" | "deny" | "revoke") => {
    await api(`/admin/applications/${a.id}/${how}`, { method: "POST", body: "{}" }).catch(() => {});
    load();
  };

  const waiting = list?.filter((a) => a.app?.status === "pending") ?? [];
  const posters = list?.filter((a) => a.role === "poster") ?? [];
  const other = list?.filter((a) => a.app?.status === "denied" || a.app?.status === "revoked") ?? [];

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.teal} />}>
      {list === null ? <Text style={s.empty}>Loading…</Text> : null}
      {list && !list.length ? <Text style={s.empty}>No one has applied yet.</Text> : null}

      {waiting.length ? <Text style={s.section}>Waiting · {waiting.length}</Text> : null}
      {waiting.map((a) => (
        <View key={a.id} style={s.card}>
          <Who a={a} />
          <Text style={s.reason}>“{a.app?.reason}”</Text>
          <View style={s.btns}>
            <Pressable style={[s.btn, { backgroundColor: C.teal }]} onPress={() => decide(a, "approve")}>
              <Text style={[s.btnText, { color: "#000" }]}>Approve</Text>
            </Pressable>
            <Pressable style={s.btn} onPress={() => ask("Turn down?", `${a.name} can apply again later.`, "Turn down", () => decide(a, "deny"))}>
              <Text style={[s.btnText, { color: C.danger }]}>Turn down</Text>
            </Pressable>
          </View>
        </View>
      ))}

      {posters.length ? <Text style={s.section}>Can post · {posters.length}</Text> : null}
      {posters.map((a) => (
        <View key={a.id} style={s.card}>
          <Who a={a} />
          <Pressable onPress={() => ask("Stop posting?", `${a.name} won't be able to send new posts.`, "Stop", () => decide(a, "revoke"))} style={s.link}>
            <Text style={[s.linkText, { color: C.danger }]}>Turn off posting</Text>
          </Pressable>
        </View>
      ))}

      {other.length ? <Text style={s.section}>Turned down</Text> : null}
      {other.map((a) => (
        <View key={a.id} style={s.card}>
          <Who a={a} />
          <Pressable onPress={() => decide(a, "approve")} style={s.link}>
            <Text style={s.linkText}>Approve after all</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

function Who({ a }: { a: Account }) {
  const st = a.app?.status;
  return (
    <View style={{ gap: 3 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={s.name}>{a.name}</Text>
        {st ? <Pill text={st === "pending" ? "New" : st === "approved" ? "Poster" : st} color={st === "pending" ? C.coral : st === "approved" ? C.teal : C.sub} /> : null}
      </View>
      <Text style={s.org}>
        {[a.app?.org, a.app?.role].filter(Boolean).join(" · ")} · applied {when(a.app?.at)}
      </Text>
      <Text style={s.contact} onPress={() => Linking.openURL(`mailto:${a.email}`)}>
        {a.email}
        {a.phone ? `  ·  ${a.phone}` : ""}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  empty: { fontFamily: F.reg, color: C.sub, textAlign: "center", marginTop: 30, fontSize: 15 },
  section: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1.3, color: C.sub, textTransform: "uppercase", marginTop: 16, marginBottom: 8, marginLeft: 6 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 16, marginBottom: 10, gap: 10, borderWidth: 1, borderColor: C.line },
  name: { fontFamily: F.bold, fontSize: 17, color: C.ink },
  org: { fontFamily: F.semi, fontSize: 13, color: C.teal },
  contact: { fontFamily: F.reg, fontSize: 13, color: C.sub },
  reason: { fontFamily: F.reg, fontSize: 15, lineHeight: 21, color: C.ink },
  btns: { flexDirection: "row", gap: 8 },
  btn: { flex: 1, alignItems: "center", paddingVertical: 11, borderRadius: R.pill, backgroundColor: "#000" },
  btnText: { fontFamily: F.bold, fontSize: 14 },
  link: { alignSelf: "flex-start" },
  linkText: { fontFamily: F.semi, fontSize: 14, color: C.teal },
});
