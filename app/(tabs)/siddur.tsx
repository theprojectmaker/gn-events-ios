import { StatusBar } from "expo-status-bar";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookPart, BookReader } from "../../components/BookReader";
import { HE_SERVICE, NUSACHOT, book, savePlace, setSiddur, useSiddur } from "../../data/siddur";
import { BOOK as K, F } from "../../theme";

// One siddur per nusach: a contents page, then every service in order. Flip through it.
export default function Siddur() {
  const { nusach, size, place } = useSiddur();
  const insets = useSafeAreaInsets();
  const [jump, setJump] = useState<{ part: number; n: number }>();

  const { parts, starts, services } = useMemo(() => {
    const services = book(nusach).services;
    const parts: BookPart[] = [];
    const starts: Record<string, number> = {};
    for (const sv of services) {
      starts[sv.id] = parts.length;
      parts.push({ t: sv.label, ht: HE_SERVICE[sv.id] ?? sv.label, hs: "", es: "", lines: [], big: true });
      parts.push(...sv.parts);
    }
    return { parts, starts, services };
  }, [nusach]);

  const contents = (
    <ScrollView contentContainerStyle={s.contents} showsVerticalScrollIndicator={false}>
      <Text style={s.book}>סידור</Text>
      <View style={s.list}>
        {services.map((x) => (
          <Pressable key={x.id} onPress={() => setJump({ part: starts[x.id], n: Date.now() })}>
            <Text style={s.item}>{HE_SERVICE[x.id] ?? x.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.nusach}>
        {NUSACHOT.map((n) => (
          <Pressable key={n.id} onPress={() => setSiddur({ nusach: n.id })}>
            <Text style={[s.nItem, n.id === nusach && s.nOn]}>{n.label}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );

  // leave room for the tab bar so it never covers the page
  const barSpace = Math.max(insets.bottom, 12) + 8 + 62 + 6;
  return (
    <View style={[s.screen, { paddingBottom: barSpace }]}>
      <StatusBar style="dark" />
      <BookReader
        key={nusach}
        parts={parts}
        startPart={place[`${nusach}.book`] ?? 0}
        size={size}
        contents={contents}
        onPart={(i) => savePlace(`${nusach}.book`, i)}
        jumpTo={jump}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: K.paper },
  contents: { paddingHorizontal: 40, paddingTop: 24, paddingBottom: 30, alignItems: "center" },
  book: { fontFamily: F.heBold, fontSize: 48, color: K.ink, marginTop: 16 },
  list: { marginTop: 26, alignItems: "center", gap: 2 },
  item: { fontFamily: F.he, fontSize: 28, color: K.ink, paddingVertical: 6 },
  nusach: { marginTop: 34, flexDirection: "row-reverse", gap: 22 },
  nItem: { fontFamily: F.he, fontSize: 17, color: K.mute },
  nOn: { color: K.ink, fontFamily: F.heBold },
});
