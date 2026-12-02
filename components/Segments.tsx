import { Pressable, StyleSheet, Text, View } from "react-native";
import { C } from "../theme";

export function Segments({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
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
          <Text style={[s.text, value === o && s.textOn]} numberOfLines={1}>
            {o}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", backgroundColor: C.card, borderRadius: 10, padding: 3 },
  seg: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: "center" },
  on: { backgroundColor: C.deep },
  text: { color: C.sub, fontWeight: "600", fontSize: 13 },
  textOn: { color: "#000" },
});
