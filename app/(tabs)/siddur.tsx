import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Segments } from "../../components/Segments";
import { NUSACHOT, book, setSiddur, useSiddur } from "../../data/siddur";
import { C } from "../../theme";

export default function Siddur() {
  const { nusach, place } = useSiddur();
  const services = book(nusach).services;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Segments
        options={NUSACHOT.map((n) => n.label)}
        value={NUSACHOT.find((n) => n.id === nusach)!.label}
        onChange={(l) => setSiddur({ nusach: NUSACHOT.find((n) => n.label === l)!.id })}
      />
      <View style={s.list}>
        {services.map((sv, i) => {
          const at = place[`${nusach}.${sv.id}`];
          return (
            <Pressable
              key={sv.id}
              style={[s.row, i < services.length - 1 && s.rule]}
              onPress={() => router.push(`/siddur/${sv.id}`)}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{sv.label}</Text>
                {at && sv.parts[at] ? <Text style={s.sub}>Last read: {sv.parts[at].t}</Text> : null}
              </View>
              <Text style={s.chev}>›</Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16 },
  list: { marginTop: 16, backgroundColor: C.card, borderRadius: 14 },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 16 },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.rule },
  title: { color: C.ink, fontSize: 17, fontWeight: "600" },
  sub: { color: C.sub, fontSize: 13, marginTop: 2 },
  chev: { color: C.sub, fontSize: 22 },
});
