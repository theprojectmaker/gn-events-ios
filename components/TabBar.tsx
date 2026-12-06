import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, F } from "../theme";
import { Glass } from "./Glass";

const ICON: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  index: ["home", "home-outline"],
  news: ["megaphone", "megaphone-outline"],
  calendar: ["calendar", "calendar-outline"],
  minyan: ["time", "time-outline"],
  siddur: ["book", "book-outline"],
};

// Floating liquid-glass pill; the open tab is a lit capsule behind its icon.
export function TabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: Math.max(insets.bottom, 12) + 8 }]}>
      <Glass style={s.bar}>
        {state.routes.map((r: any, i: number) => {
          const on = state.index === i;
          const label = descriptors[r.key].options.title ?? r.name;
          const [filled, outline] = ICON[r.name] ?? ["ellipse", "ellipse-outline"];
          return (
            <Pressable
              key={r.key}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: on }}
              style={[s.item, on && s.on]}
              onPress={() => {
                const e = navigation.emit({ type: "tabPress", target: r.key, canPreventDefault: true });
                if (!on && !e.defaultPrevented) navigation.navigate(r.name, r.params);
              }}
            >
              <View>
                <Ionicons name={on ? filled : outline} size={23} color={on ? C.teal : C.sub} />
                {descriptors[r.key].options.tabBarBadge ? (
                  <View style={s.badge}>
                    <Text style={s.badgeText}>{descriptors[r.key].options.tabBarBadge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[s.text, on && s.textOn]}>{label}</Text>
            </Pressable>
          );
        })}
      </Glass>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16 },
  bar: { flexDirection: "row", height: 68, padding: 5, gap: 2, borderRadius: 34, overflow: "hidden" },
  item: { flex: 1, borderRadius: 29, alignItems: "center", justifyContent: "center", gap: 2 },
  on: { backgroundColor: "rgba(165,212,218,0.20)" },
  text: { fontFamily: F.semi, fontSize: 10.5, color: C.sub },
  textOn: { color: C.teal },
  badge: { position: "absolute", top: -4, right: -10, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.coral, alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: F.bold, fontSize: 10.5, color: "#000" },
});
