import { Image, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, F } from "../theme";

const icon = require("../assets/logo-small.png");

export function Masthead({ title, sub, right, hebrew }: { title: string; sub?: string; right?: React.ReactNode; hebrew?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.wrap, { paddingTop: insets.top + 10 }]}>
      <Image source={icon} style={s.icon} />
      <View style={{ flex: 1 }}>
        <Text style={[s.title, hebrew && s.heTitle]}>{title}</Text>
        {sub ? <Text style={[s.sub, hebrew && s.heSub]}>{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
}

const s = StyleSheet.create({
  heTitle: { fontFamily: F.heBold, fontSize: 34, letterSpacing: 0, lineHeight: 40 },
  heSub: { fontFamily: F.he, fontSize: 16, marginTop: -2 },
  wrap: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingBottom: 14 },
  icon: { width: 44, height: 44, borderRadius: 14 },
  title: { fontFamily: F.black, fontSize: 28, letterSpacing: -0.6, color: C.ink },
  sub: { fontFamily: F.reg, fontSize: 13, color: C.sub, marginTop: -2 },
});
