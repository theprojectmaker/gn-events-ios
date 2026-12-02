import { Image, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, F } from "../theme";

const icon = require("../assets/icon.png");

export function Masthead({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.wrap, { paddingTop: insets.top + 10 }]}>
      <Image source={icon} style={s.icon} />
      <View style={{ flex: 1 }}>
        <Text style={s.title}>{title}</Text>
        {sub ? <Text style={s.sub}>{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingBottom: 14 },
  icon: { width: 44, height: 44, borderRadius: 14 },
  title: { fontFamily: F.black, fontSize: 28, letterSpacing: -0.6, color: C.ink },
  sub: { fontFamily: F.reg, fontSize: 13, color: C.sub, marginTop: -2 },
});
