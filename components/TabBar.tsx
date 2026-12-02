import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, F } from "../theme";

// Floating pill; the open tab is the light-teal segment.
export function TabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();
  // The Siddur is a full-screen book with no app chrome on top of the page.
  if (state.routes[state.index].name === "siddur") return null;
  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: Math.max(insets.bottom, 12) + 8 }]}>
      <View style={s.bar}>
        {state.routes.map((r: any, i: number) => {
          const on = state.index === i;
          const label = descriptors[r.key].options.title ?? r.name;
          return (
            <Pressable
              key={r.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[s.item, on && s.on]}
              onPress={() => {
                const e = navigation.emit({ type: "tabPress", target: r.key, canPreventDefault: true });
                if (!on && !e.defaultPrevented) navigation.navigate(r.name, r.params);
              }}
            >
              <Text style={[s.text, on && s.textOn]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16 },
  bar: {
    flexDirection: "row",
    height: 62,
    padding: 6,
    gap: 4,
    borderRadius: 31,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
  },
  item: { flex: 1, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  on: { backgroundColor: C.teal },
  text: { fontFamily: F.bold, fontSize: 14, color: C.sub },
  textOn: { color: "#000" },
});
