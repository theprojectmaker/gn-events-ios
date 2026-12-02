import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookPart, BookReader } from "../../components/BookReader";
import { Masthead } from "../../components/Masthead";
import { Segments } from "../../components/Segments";
import { HE_SERVICE, NUSACHOT, book, savePlace, setSiddur, useSiddur } from "../../data/siddur";
import { C, F } from "../../theme";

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
      {services.map((x, i) => (
        <Pressable key={x.id} style={[s.row, i < services.length - 1 && s.rule]} onPress={() => setJump({ part: starts[x.id], n: Date.now() })}>
          <Text style={s.chev}>‹</Text>
          <Text style={s.he}>{HE_SERVICE[x.id] ?? x.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );

  // leave room for the floating tab bar so it never covers the page
  const barSpace = Math.max(insets.bottom, 12) + 8 + 62 + 12;
  return (
    <View style={s.screen}>
      <Masthead title="Siddur" sub="Prayer book" />
      <View style={s.nusach}>
        <Segments
          options={NUSACHOT.map((n) => n.en)}
          value={NUSACHOT.find((n) => n.id === nusach)!.en}
          onChange={(l) => setSiddur({ nusach: NUSACHOT.find((n) => n.en === l)!.id })}
        />
      </View>
      <View style={[s.book, { marginBottom: barSpace }]}>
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
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  nusach: { paddingHorizontal: 16, paddingBottom: 12 },
  book: { flex: 1, marginHorizontal: 16 },
  contents: { paddingHorizontal: 22, paddingBottom: 20 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 17 },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  he: { flex: 1, textAlign: "right", fontFamily: F.he, fontSize: 28, color: C.ink },
  chev: { fontFamily: F.reg, fontSize: 26, color: C.sub, marginRight: 12 },
});
