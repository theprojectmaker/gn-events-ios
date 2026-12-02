import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Segments } from "../../components/Segments";
import { book, savePlace, setSiddur, useSiddur, type Line } from "../../data/siddur";
import { C } from "../../theme";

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
        <Pressable onPress={() => setSiddur({ size: Math.max(18, size - 2) })} hitSlop={10}>
          <Text style={s.link}>A-</Text>
        </Pressable>
        <Pressable onPress={() => setSiddur({ size: Math.min(44, size + 2) })} hitSlop={10}>
          <Text style={s.link}>A+</Text>
        </Pressable>
        <View style={{ flex: 1, maxWidth: 190 }}>
          <Segments
            options={["Hebrew", "+ English"]}
            value={english ? "+ English" : "Hebrew"}
            onChange={(v) => setSiddur({ english: v !== "Hebrew" })}
          />
        </View>
      </View>
      <FlatList
        data={items}
        keyExtractor={(i) => i.key}
        initialNumToRender={12}
        contentContainerStyle={s.list}
        renderItem={({ item }) =>
          "title" in item ? (
            <View style={s.head}>
              <Text style={[s.section, { flex: 1 }]}>{item.title}</Text>
              <Text style={[s.section, s.he, { flexShrink: 1 }]}>{item.ht}</Text>
            </View>
          ) : (
            <View style={{ marginBottom: 16 }}>
              <Text
                selectable
                style={[
                  s.he,
                  item.line.n
                    ? { fontSize: 15, lineHeight: 22, color: C.sub }
                    : { fontSize: size, lineHeight: size * 1.6, color: C.ink },
                ]}
              >
                {item.line.h}
              </Text>
              {english && item.line.e ? (
                <Text
                  selectable
                  style={{
                    color: C.sub,
                    marginTop: 6,
                    fontSize: Math.max(14, size * 0.65),
                    lineHeight: Math.max(20, size * 0.95),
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
  bar: { flexDirection: "row", alignItems: "center", gap: 18, paddingHorizontal: 16, paddingVertical: 10 },
  link: { fontSize: 17, color: C.teal, fontWeight: "600" },
  list: { paddingHorizontal: 16, paddingBottom: 60, width: "100%", maxWidth: 640, alignSelf: "center" },
  head: { flexDirection: "row", gap: 12, marginTop: 22, marginBottom: 12 },
  section: { color: C.teal, fontSize: 13, fontWeight: "800", textTransform: "uppercase" },
  he: { textAlign: "right", writingDirection: "rtl" },
});
