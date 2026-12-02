import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HE_SERVICE, NUSACHOT, book, setSiddur, useSiddur } from "../../data/siddur";
import { BOOK as K, F } from "../../theme";

export default function Siddur() {
  const { nusach, place } = useSiddur();
  const insets = useSafeAreaInsets();
  const services = book(nusach).services;
  return (
    <View style={s.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={[s.content, { paddingTop: insets.top + 18 }]}>
        <Text style={s.title}>סידור</Text>
        <Text style={s.sub}>Siddur</Text>

        <View style={s.nusach}>
          {NUSACHOT.map((n) => {
            const on = n.id === nusach;
            return (
              <Pressable key={n.id} onPress={() => setSiddur({ nusach: n.id })} style={[s.nTab, on && s.nTabOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Text style={[s.nHe, on && { color: K.rubric }]}>{n.label}</Text>
                <Text style={[s.nEn, on && { color: K.rubric }]}>{n.en}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={s.list}>
          {services.map((sv, i) => {
            const at = place[`${nusach}.${sv.id}`];
            return (
              <Pressable key={sv.id} style={[s.row, i < services.length - 1 && s.rule]} onPress={() => router.push(`/siddur/${sv.id}`)}>
                <Text style={s.chev}>‹</Text>
                <View style={{ flex: 1, alignItems: "flex-end" }}>
                  <Text style={s.he}>{HE_SERVICE[sv.id] ?? sv.label}</Text>
                  <Text style={s.en}>{sv.label}</Text>
                  {at && sv.parts[at] ? <Text style={s.last}>Continue: {sv.parts[at].t}</Text> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: K.bg },
  content: { paddingHorizontal: 20, paddingBottom: 130 },
  title: { fontFamily: F.he, fontSize: 44, color: K.ink, textAlign: "right" },
  sub: { fontFamily: F.semi, fontSize: 12, letterSpacing: 1.6, color: K.mute, textTransform: "uppercase", textAlign: "right", marginTop: -4 },
  nusach: { flexDirection: "row-reverse", marginTop: 22, borderBottomWidth: 1, borderBottomColor: K.rule },
  nTab: { flex: 1, alignItems: "center", paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: "transparent", marginBottom: -1 },
  nTabOn: { borderBottomColor: K.rubric },
  nHe: { fontFamily: F.he, fontSize: 20, color: "#3B4048" },
  nEn: { fontFamily: F.reg, fontSize: 11, color: K.mute, marginTop: -1 },
  list: { marginTop: 18, backgroundColor: K.paper, borderRadius: 4, shadowColor: "#1A2233", shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 16 },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: K.rule },
  he: { fontFamily: F.he, fontSize: 26, color: K.ink },
  en: { fontFamily: F.reg, fontSize: 12.5, color: K.mute, marginTop: -2 },
  last: { fontFamily: F.reg, fontSize: 12, color: K.rubric, marginTop: 3 },
  chev: { fontFamily: F.reg, fontSize: 28, color: "#9AA1AB", marginRight: 12 },
});
