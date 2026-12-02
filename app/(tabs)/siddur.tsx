import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookReader } from "../../components/BookReader";
import { HE_SERVICE, NUSACHOT, book, savePlace, setSiddur, useSiddur } from "../../data/siddur";
import { BOOK as K, F } from "../../theme";

// Opens straight onto a page. Page 0 is the contents; tap the middle of a page for the controls.
export default function Siddur() {
  const { nusach, size, service, place } = useSiddur();
  const insets = useSafeAreaInsets();
  const [bar, setBar] = useState(false);
  const services = book(nusach).services;
  const sv = services.find((x) => x.id === service);

  const contents = (
    <ScrollView contentContainerStyle={s.contents} showsVerticalScrollIndicator={false}>
      <Text style={s.book}>סידור</Text>
      <View style={s.list}>
        {services.map((x) => (
          <Pressable
            key={x.id}
            onPress={() => {
              setBar(false);
              setSiddur({ service: x.id });
            }}
          >
            <Text style={s.item}>{HE_SERVICE[x.id] ?? x.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.nusach}>
        {NUSACHOT.map((n) => (
          <Pressable key={n.id} onPress={() => setSiddur({ nusach: n.id, service: undefined })}>
            <Text style={[s.nItem, n.id === nusach && s.nOn]}>{n.label}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );

  return (
    <View style={s.screen}>
      <StatusBar style="dark" />
      <BookReader
        key={`${nusach}.${service ?? "contents"}`}
        parts={sv ? sv.parts : null}
        startPart={sv ? (place[`${nusach}.${sv.id}`] ?? 0) : 0}
        size={size}
        contents={contents}
        onPart={(i) => sv && savePlace(`${nusach}.${sv.id}`, i)}
        onCenterTap={() => setBar((b) => !b)}
      />
      {bar ? (
        <View style={[s.bar, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={() => router.navigate("/")} hitSlop={12}>
            <Text style={s.barBtn}>✕</Text>
          </Pressable>
          <Text style={s.barTitle}>{sv ? (HE_SERVICE[sv.id] ?? sv.label) : "סידור"}</Text>
          <Pressable onPress={() => setSiddur({ size: Math.max(18, size - 2) })} hitSlop={10}>
            <Text style={s.barBtn}>א−</Text>
          </Pressable>
          <Pressable onPress={() => setSiddur({ size: Math.min(40, size + 2) })} hitSlop={10}>
            <Text style={[s.barBtn, { fontSize: 24 }]}>א+</Text>
          </Pressable>
          <Pressable onPress={() => { setBar(false); setSiddur({ service: undefined }); }} hitSlop={10}>
            <Text style={s.barBtn}>תוכן</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: K.paper },
  contents: { paddingHorizontal: 40, paddingTop: 24, paddingBottom: 40, alignItems: "center" },
  book: { fontFamily: F.heBold, fontSize: 48, color: K.ink, marginTop: 28 },
  list: { marginTop: 36, alignItems: "center", gap: 6 },
  item: { fontFamily: F.he, fontSize: 28, color: K.ink, paddingVertical: 7 },
  nusach: { marginTop: 44, flexDirection: "row-reverse", gap: 22 },
  nItem: { fontFamily: F.he, fontSize: 17, color: K.mute },
  nOn: { color: K.ink, fontFamily: F.heBold },
  bar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 24,
    paddingHorizontal: 22,
    paddingBottom: 12,
    backgroundColor: "rgba(250,248,242,0.97)",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: K.rule,
  },
  barTitle: { flex: 1, fontFamily: F.heBold, fontSize: 20, color: K.ink, textAlign: "center" },
  barBtn: { fontFamily: F.he, fontSize: 19, color: "#3A372F" },
});
