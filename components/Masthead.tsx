import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "../data/account";
import { useStore } from "../data/store";
import { C, F } from "../theme";

const icon = require("../assets/logo-small.png");

// The settings button sits in the same corner of every tab. A dot means something needs you there.
export function SettingsButton() {
  const { admin, posts } = useStore();
  const { account } = useAccount();
  const dot = (admin && posts.some((p) => p.status === "pending")) || account?.app?.status === "denied";
  return (
    <Pressable onPress={() => router.push("/settings")} style={s.gear} hitSlop={8} accessibilityRole="button" accessibilityLabel="Settings">
      <Ionicons name="settings-outline" size={22} color={C.teal} />
      {dot ? <View style={s.dot} /> : null}
    </Pressable>
  );
}

export function Masthead({ title, sub, right, hebrew, logo }: { title: string; sub?: string; right?: React.ReactNode; hebrew?: boolean; logo?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.wrap, { paddingTop: insets.top + 10 }]}>
      {logo ? <Image source={icon} style={s.icon} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[s.title, hebrew && s.heTitle]} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={[s.sub, hebrew && s.heSub]} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {right ?? <SettingsButton />}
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
  gear: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", top: 1, right: 1, width: 11, height: 11, borderRadius: 6, backgroundColor: C.coral, borderWidth: 2, borderColor: C.bg },
});
