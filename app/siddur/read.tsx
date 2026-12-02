import { Stack, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookReader } from "../../components/BookReader";
import { HE_SERVICE, book, savePlace, setSiddur, useSiddur } from "../../data/siddur";
import { BOOK as K, F } from "../../theme";

// The service as a Hebrew book: pages turn right to left, translation is optional.
export default function Read() {
  const { service, part } = useLocalSearchParams<{ service: string; part: string }>();
  const { nusach, size, english } = useSiddur();
  const insets = useSafeAreaInsets();
  const sv = book(nusach).services.find((x) => x.id === service);
  if (!sv) return null;
  const from = Math.max(0, Math.min(Number(part) || 0, sv.parts.length - 1));

  return (
    <View style={[s.root, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <StatusBar style="dark" />
      <Stack.Screen
        options={{
          title: HE_SERVICE[sv.id] ?? sv.label,
          headerStyle: { backgroundColor: K.bg },
          headerTintColor: "#2B2F36",
          headerTitleStyle: { fontFamily: F.he, fontSize: 22, color: K.ink },
        }}
      />
      <View style={s.bar}>
        <Pressable onPress={() => setSiddur({ size: Math.max(18, size - 2) })} hitSlop={10} accessibilityLabel="Smaller text">
          <Text style={s.tool}>א−</Text>
        </Pressable>
        <Pressable onPress={() => setSiddur({ size: Math.min(40, size + 2) })} hitSlop={10} accessibilityLabel="Larger text">
          <Text style={[s.tool, { fontSize: 22 }]}>א+</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => setSiddur({ english: !english })} hitSlop={10}>
          <Text style={[s.toggle, english && s.toggleOn]}>Translation</Text>
        </Pressable>
      </View>
      <BookReader
        key={`${nusach}.${sv.id}`}
        parts={sv.parts}
        startPart={from}
        size={size}
        english={english}
        onPart={(i) => savePlace(`${nusach}.${sv.id}`, i)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: K.bg },
  bar: { flexDirection: "row", alignItems: "center", gap: 22, paddingHorizontal: 22, paddingBottom: 6 },
  tool: { fontFamily: F.he, fontSize: 18, color: "#4B5563" },
  toggle: { fontFamily: F.semi, fontSize: 13, color: "#6B7280", paddingBottom: 2, borderBottomWidth: 1, borderBottomColor: "transparent" },
  toggleOn: { color: K.rubric, borderBottomColor: K.rubric },
});
