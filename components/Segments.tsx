import { Pressable, StyleSheet, Text, View } from "react-native";
import { C, F, R } from "../theme";

export function Segments({
  options,
  value,
  onChange,
  hebrew,
  dark,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
  hebrew?: boolean;
  dark?: boolean;
}) {
  return (
    <View style={[s.row, dark && { backgroundColor: "#000" }]}>
      {options.map((o) => (
        <Pressable
          key={o}
          onPress={() => onChange(o)}
          style={[s.seg, { flex: Math.max(1, o.length / 6) }, value === o && s.on]}
          accessibilityRole="button"
          accessibilityState={{ selected: value === o }}
        >
          <Text style={[s.text, hebrew && s.heText, value === o && s.textOn]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
            {o}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", gap: 2, padding: 4, borderRadius: R.pill, backgroundColor: C.card },
  seg: { flex: 1, minWidth: 0, alignItems: "center", paddingVertical: 9, borderRadius: R.pill },
  on: { backgroundColor: C.teal },
  text: { fontFamily: F.bold, fontSize: 13.5, color: C.sub },
  heText: { fontFamily: F.he, fontSize: 18 },
  textOn: { color: "#000" },
});
