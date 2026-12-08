import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { canRemind, useCandleReminders } from "../data/reminders";
import { finishWelcome, useWelcomed } from "../data/welcome";
import { C, F, R } from "../theme";

const ROWS: [keyof typeof Ionicons.glyphMap, string, string][] = [
  ["megaphone-outline", "Events and announcements", "Flyers from shuls and groups in Great Neck, all in one feed."],
  ["time-outline", "Every minyan in town", "Shacharit, Mincha and Maariv times for each shul, updated daily."],
  ["sunny-outline", "Zmanim and candle lighting", "Today's times on the Home screen, and on the calendar for Shabbat and Yom Tov."],
  ["book-outline", "A Siddur that knows the day", "Al Hanisim, Yaaleh Veyavo and the rest are marked when you say them."],
];

// Shown once, the first time the app opens.
export function Welcome() {
  const welcomed = useWelcomed();
  const insets = useSafeAreaInsets();
  const [candles, setCandles] = useCandleReminders();
  if (welcomed !== false) return null;
  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={finishWelcome}>
      <View style={[s.screen, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 16 }]}>
        <ScrollView contentContainerStyle={s.content}>
          <Image source={require("../assets/logo-small.png")} style={s.logo} />
          <Text style={s.h1}>Welcome to{"\n"}GN Events</Text>
          <Text style={s.lead}>{"What's happening in Great Neck, and the times you need, in one app."}</Text>
          <View style={s.list}>
            {ROWS.map(([icon, title, body]) => (
              <View key={title} style={s.row}>
                <View style={s.icon}>
                  <Ionicons name={icon} size={22} color={C.teal} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.title}>{title}</Text>
                  <Text style={s.body}>{body}</Text>
                </View>
              </View>
            ))}
          </View>
          {canRemind ? (
            <Pressable style={s.toggle} onPress={() => setCandles(!candles)} accessibilityRole="switch" accessibilityState={{ checked: candles }}>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>Candle-lighting reminders</Text>
                <Text style={s.body}>A note before Shabbat and each Chanukah night.</Text>
              </View>
              <Switch value={candles} onValueChange={setCandles} trackColor={{ true: C.deep, false: "#26353A" }} thumbColor="#fff" />
            </Pressable>
          ) : null}
        </ScrollView>
        <Pressable style={s.go} onPress={finishWelcome} accessibilityRole="button">
          <Text style={s.goText}>Get started</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            finishWelcome();
            router.push("/settings");
          }}
          style={s.alt}
          accessibilityRole="button"
        >
          <Text style={s.altText}>Run a shul or group? Sign up to post</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 22 },
  content: { paddingBottom: 20 },
  logo: { width: 64, height: 64, borderRadius: 16, marginBottom: 18 },
  h1: { fontFamily: F.black, fontSize: 34, lineHeight: 38, letterSpacing: -0.8, color: C.ink },
  lead: { fontFamily: F.reg, fontSize: 16, lineHeight: 22, color: C.sub, marginTop: 10 },
  list: { marginTop: 26, gap: 18 },
  row: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  body: { fontFamily: F.reg, fontSize: 14, lineHeight: 19, color: C.sub, marginTop: 2 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.card, borderRadius: 20, padding: 14, marginTop: 26, borderWidth: 1, borderColor: C.line },
  go: { backgroundColor: C.teal, borderRadius: R.pill, paddingVertical: 16, alignItems: "center" },
  goText: { fontFamily: F.bold, fontSize: 17, color: "#000" },
  alt: { alignItems: "center", paddingTop: 14, paddingBottom: 2 },
  altText: { fontFamily: F.semi, fontSize: 14, color: C.teal },
});
