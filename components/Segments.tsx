import { Pressable, StyleSheet, Text, View } from "react-native";
import { C, F, R } from "../theme";

export function Segments({
  options,
  value,
  onChange,
  hebrew,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
  hebrew?: boolean;
}) {
  return (
    <View style={s.row}>
      {options.map((o) => (
        <Pressable
          key={o}
          onPress={() => onChange(o)}
          style={[s.seg, value === o && s.on]}
          accessibilityRole="button"
          accessibilityState={{ selected: value === o }}
        >
          <Text style={[s.text, hebrew && s.heText, value === o && s.textOn]} numberOfLines={1}>
            {o}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  seg: { paddingHorizontal: 15, paddingVertical: 9, borderRadius: R.pill, backgroundColor: C.card },
  on: { backgroundColor: C.teal },
  text: { fontFamily: F.bold, fontSize: 14, color: C.sub },
  heText: { fontFamily: F.he, fontSize: 18 },
  textOn: { color: "#000" },
});
