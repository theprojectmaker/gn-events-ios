import { router, Stack, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { HE_SERVICE, book, useSiddur } from "../../data/siddur";
import { BOOK as K, F } from "../../theme";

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
      <StatusBar style="dark" />
      <Stack.Screen
        options={{
          title: HE_SERVICE[sv.id] ?? sv.label,
          headerStyle: { backgroundColor: K.bg },
          headerTintColor: "#2B2F36",
          headerTitleStyle: { fontFamily: F.he, fontSize: 22, color: K.ink },
        }}
      />
      <View style={s.list}>
        {at && sv.parts[at] ? (
          <Pressable style={[s.row, s.rule]} onPress={() => open(at)}>
            <Text style={s.chev}>‹</Text>
            <View style={{ flex: 1, alignItems: "flex-end" }}>
              <Text style={s.cont}>המשך</Text>
              <Text style={s.en}>Continue · {sv.parts[at].t}</Text>
            </View>
          </Pressable>
        ) : null}
        {sv.parts.map((p, i) => (
          <Pressable key={i} style={[s.row, i < sv.parts.length - 1 && s.rule]} onPress={() => open(i)}>
            <Text style={s.chev}>‹</Text>
            <View style={{ flex: 1, alignItems: "flex-end" }}>
              <Text style={s.he}>{p.ht}</Text>
              <Text style={s.en}>{p.t}</Text>
            </View>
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
  screen: { flex: 1, backgroundColor: K.bg },
  list: { backgroundColor: K.paper, borderRadius: 4, shadowColor: "#1A2233", shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 13 },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: K.rule },
  he: { fontFamily: F.he, fontSize: 22, color: K.ink },
  cont: { fontFamily: F.he, fontSize: 22, color: K.rubric },
  en: { fontFamily: F.reg, fontSize: 12.5, color: K.mute, marginTop: -2 },
  chev: { fontFamily: F.reg, fontSize: 26, color: "#9AA1AB", marginRight: 12 },
  note: { fontFamily: F.reg, color: K.mute, fontSize: 12, lineHeight: 17, marginTop: 16, paddingHorizontal: 4 },
});
