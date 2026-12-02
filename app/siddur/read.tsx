import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { book, savePlace, setSiddur, useSiddur, type Line } from "../../data/siddur";
import { C, F, R } from "../../theme";

type Item = { key: string; title: string; ht: string } | { key: string; line: Line };

// Continuous reading from the chosen section to the end of the service.
export default function Read() {
  const { service, part } = useLocalSearchParams<{ service: string; part: string }>();
  const { nusach, size, english } = useSiddur();
  const sv = book(nusach).services.find((x) => x.id === service);
  const from = Math.max(0, Math.min(Number(part) || 0, (sv?.parts.length ?? 1) - 1));

  useEffect(() => {
    if (sv) savePlace(`${nusach}.${sv.id}`, from);
  }, [nusach, service, from]);

  const items = useMemo<Item[]>(
    () =>
      (sv?.parts ?? []).slice(from).flatMap((p, pi) => [
        { key: `t${pi}`, title: p.t, ht: p.ht },
        ...p.lines.map((line, i) => ({ key: `${pi}.${i}`, line })),
      ]),
    [sv, from],
  );

  return (
    <View style={s.root}>
      <Stack.Screen options={{ title: sv?.label ?? "Siddur" }} />
      <View style={s.bar}>
        <Pressable style={s.chip} onPress={() => setSiddur({ size: Math.max(18, size - 2) })}>
          <Text style={s.chipText}>A-</Text>
        </Pressable>
        <Pressable style={s.chip} onPress={() => setSiddur({ size: Math.min(44, size + 2) })}>
          <Text style={s.chipText}>A+</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        {["Hebrew", "+ English"].map((o) => {
          const on = (english ? "+ English" : "Hebrew") === o;
          return (
            <Pressable key={o} onPress={() => setSiddur({ english: o !== "Hebrew" })} style={[s.chip, on && s.chipOn]}>
              <Text style={[s.chipText, on && { color: "#000" }]}>{o}</Text>
            </Pressable>
          );
        })}
      </View>
      <FlatList
        style={s.page}
        data={items}
        keyExtractor={(i) => i.key}
        initialNumToRender={12}
        contentContainerStyle={s.list}
        renderItem={({ item }) =>
          "title" in item ? (
            <View style={s.head}>
              <Text style={s.section}>{item.title}</Text>
              <Text style={s.heSection}>{item.ht}</Text>
            </View>
          ) : (
            <View style={{ marginBottom: 18 }}>
              <Text
                selectable
                style={[
                  s.he,
                  item.line.n
                    ? { fontSize: 15, lineHeight: 22, color: C.sub, fontFamily: F.reg }
                    : { fontSize: size, lineHeight: size * 1.6, color: C.ink },
                ]}
              >
                {item.line.h}
              </Text>
              {english && item.line.e ? (
                <Text
                  selectable
                  style={{
                    fontFamily: F.reg,
                    color: C.sub,
                    marginTop: 6,
                    fontSize: Math.max(14, size * 0.62),
                    lineHeight: Math.max(20, size * 0.92),
                  }}
                >
                  {item.line.e}
                </Text>
              ) : null}
            </View>
          )
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  bar: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: R.pill, backgroundColor: C.card },
  chipOn: { backgroundColor: C.teal },
  chipText: { fontFamily: F.bold, fontSize: 14, color: C.sub },
  page: { backgroundColor: C.card, marginHorizontal: 12, marginBottom: 12, borderRadius: 26 },
  list: { paddingHorizontal: 22, paddingTop: 10, paddingBottom: 60, width: "100%", maxWidth: 640, alignSelf: "center" },
  head: { flexDirection: "row", gap: 12, marginTop: 22, marginBottom: 12 },
  section: { flex: 1, fontFamily: F.bold, fontSize: 12, letterSpacing: 1.4, color: C.teal, textTransform: "uppercase" },
  heSection: { fontFamily: F.he, fontSize: 15, color: C.teal, textAlign: "right", writingDirection: "rtl", flexShrink: 1 },
  he: { fontFamily: F.he, textAlign: "right", writingDirection: "rtl" },
});
