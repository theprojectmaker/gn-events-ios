import { router, Stack, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { book, useSiddur } from "../../data/siddur";
import { C, F } from "../../theme";

export default function ServicePage() {
  const { service } = useLocalSearchParams<{ service: string }>();
  const { nusach, place } = useSiddur();
  const sv = book(nusach).services.find((x) => x.id === service);
  if (!sv) {
    return (
      <View style={s.screen}>
        <Text style={s.note}>Not available in this nusach.</Text>
      </View>
    );
  }
  const open = (i: number) => router.push(`/siddur/read?service=${sv.id}&part=${i}`);
  const at = place[`${nusach}.${sv.id}`];
  const sources = [...new Set(sv.parts.flatMap((p) => [p.hs, p.es]))].filter(Boolean);
  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: sv.label }} />
      <View style={s.list}>
        {at && sv.parts[at] ? (
          <Pressable style={[s.row, s.rule]} onPress={() => open(at)}>
            <View style={{ flex: 1 }}>
              <Text style={[s.pt, { color: C.teal }]}>Continue</Text>
              <Text style={s.sub}>{sv.parts[at].t}</Text>
            </View>
          </Pressable>
        ) : null}
        {sv.parts.map((p, i) => (
          <Pressable key={i} style={[s.row, i < sv.parts.length - 1 && s.rule]} onPress={() => open(i)}>
            <Text style={[s.pt, { flex: 1 }]}>{p.t}</Text>
            <Text style={s.he}>{p.ht}</Text>
          </Pressable>
        ))}
      </View>
      {sv.missing.length ? <Text style={s.note}>Not included (no openly licensed text): {sv.missing.join(", ")}.</Text> : null}
      <Text style={s.note}>
        Text from Sefaria: {sources.join("; ")}. CC-BY: creativecommons.org/licenses/by/4.0. Formatting was removed for
        this app.
      </Text>
      <Text style={s.note}>Not yet reviewed by a rabbi.</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  list: { backgroundColor: C.card, borderRadius: 26 },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 15, gap: 10 },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  pt: { fontFamily: F.semi, fontSize: 16, color: C.ink },
  sub: { fontFamily: F.reg, fontSize: 13, color: C.sub, marginTop: 1 },
  he: { fontFamily: F.he, fontSize: 16, color: C.sub, maxWidth: 150, textAlign: "right", writingDirection: "rtl" },
  note: { fontFamily: F.reg, color: C.sub, fontSize: 12, lineHeight: 17, marginTop: 16, paddingHorizontal: 4 },
});
