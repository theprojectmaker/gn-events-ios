import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useLayoutEffect, useState } from "react";
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { DayStrip } from "../../components/DayStrip";
import { toggleMyShul, useMyShuls } from "../../data/favorites";
import { canRemind, remind, unremind, useReminderIds } from "../../data/reminders";
import { isoDay, places } from "../../data/schedule";
import { hoursUntil, loadMinyanim, siteDays, useSiteDay } from "../../data/site";
import { prayerName, type Minyan } from "../../data/zmanim";
import { C, F, R } from "../../theme";

const remId = (m: Minyan) => `minyan-${m.at}-${m.shul.replace(/[^a-z0-9]/gi, "").slice(0, 24)}`;
const split = (t: string) => [t.split(" ")[0], t.split(" ")[1] ?? ""];

// One shul: where it is, its website, and every minyan it has on each day the site publishes.
export default function Shul() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const nav = useNavigation();
  const place = places.find((p) => p.slug === slug);
  const [now, setNow] = useState(() => Date.now());
  const days = siteDays(new Date(now));
  const [picked, setPicked] = useState(() => isoDay(new Date()));
  const got = useSiteDay(loadMinyanim, picked);
  const reminders = useReminderIds();
  const my = useMyShuls();

  useLayoutEffect(() => nav.setOptions({ title: place?.name ?? "Shul" }), [nav, place?.name]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  if (!place) {
    return (
      <View style={[s.screen, { alignItems: "center", justifyContent: "center" }]}>
        <Text style={s.empty}>{"This shul isn't on gnzmanim.com anymore."}</Text>
      </View>
    );
  }

  const name = place.name.toLowerCase();
  const list = (got?.data ?? []).filter((m) => m.shul.toLowerCase() === name);
  const isToday = picked === days[0];
  const next = isToday ? list.find((m) => m.at > now) : undefined;
  const maps = () =>
    Linking.openURL(Platform.OS === "ios" ? `https://maps.apple.com/?daddr=${encodeURIComponent(place.address)}` : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place.address)}`);

  const tap = (m: Minyan) => {
    if (!canRemind || m.at <= now) return;
    const on = reminders.has(remId(m));
    Alert.alert(`${prayerName(m)} · ${m.time}`, m.detail || place.name, [
      on
        ? { text: "Cancel the reminder", style: "destructive", onPress: () => unremind(remId(m)) }
        : {
            text: "Remind me 10 min before",
            onPress: async () => {
              const r = await remind(remId(m), new Date(m.at - 10 * 60000), `${prayerName(m)} at ${m.time}`, `${place.name} in 10 minutes`);
              if (r === "denied") Alert.alert("Notifications are off", "Turn them on for GN Events in Settings to get reminders.");
              if (r === "past") Alert.alert("Too late for a reminder", "This minyan starts in less than 10 minutes.");
            },
          },
      { text: "Close", style: "cancel" },
    ]);
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <View style={s.card}>
        <Text style={s.name}>{place.name}</Text>
        <Text style={s.addr}>{place.address}</Text>
        <View style={s.btns}>
          <Pressable style={[s.btn, s.btnMain]} onPress={maps} accessibilityRole="button">
            <Ionicons name="navigate" size={16} color="#000" />
            <Text style={[s.btnText, { color: "#000" }]}>Directions</Text>
          </Pressable>
          <Pressable style={[s.btn, my.has(place.name) && s.btnOn]} onPress={() => toggleMyShul(place.name)} accessibilityRole="button" accessibilityLabel={my.has(place.name) ? "Remove from my shuls" : "Add to my shuls"}>
            <Ionicons name={my.has(place.name) ? "star" : "star-outline"} size={16} color={my.has(place.name) ? C.teal : C.ink} />
            <Text style={s.btnText}>{my.has(place.name) ? "My shul" : "Add to my shuls"}</Text>
          </Pressable>
          {place.website ? (
            <Pressable style={s.btn} onPress={() => Linking.openURL(place.website!)} accessibilityRole="button">
              <Ionicons name="globe-outline" size={16} color={C.ink} />
              <Text style={s.btnText}>Website</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <DayStrip days={days} value={picked} onChange={setPicked} />

      {next ? (
        <View style={s.next}>
          <Text style={s.nextLabel}>NEXT HERE</Text>
          <Text style={s.nextTime}>
            {prayerName(next)} · {next.time}
          </Text>
          <Text style={s.nextSub}>
            {hoursUntil(next.at, now)}
            {next.detail ? ` · ${next.detail}` : ""}
          </Text>
        </View>
      ) : null}

      {!got ? (
        <Text style={s.empty}>Loading…</Text>
      ) : !list.length ? (
        <Text style={s.empty}>{got.data.length ? "No minyanim listed here this day." : "Can't load this day right now."}</Text>
      ) : (
        <View style={s.list}>
          {list.map((m, i) => {
            const past = m.at <= now;
            const [t1, t2] = split(m.time);
            return (
              <Pressable key={`${m.at}-${i}`} style={[s.row, i > 0 && s.line, past && { opacity: 0.4 }, m === next && s.hot]} onPress={() => tap(m)}>
                <View style={[s.pill, { backgroundColor: m.color + "33" }]}>
                  <Text style={[s.pillText, { color: m === next ? "#000" : C.ink }]}>{prayerName(m)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  {m.detail ? <Text style={[s.detail, m === next && { color: "#1d4a50" }]}>{m.detail}</Text> : null}
                </View>
                {reminders.has(remId(m)) ? <Ionicons name="notifications" size={14} color={m === next ? "#000" : C.teal} /> : null}
                <Text style={[s.time, m === next && { color: "#000" }]}>
                  {t1}
                  <Text style={s.ampm}> {t2}</Text>
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Text style={s.note}>From gnzmanim.com · tap a minyan for a reminder</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, gap: 16, paddingBottom: 60 },
  card: { backgroundColor: C.card, borderRadius: R.card, padding: 18, borderWidth: 1, borderColor: C.line },
  name: { fontFamily: F.black, fontSize: 24, letterSpacing: -0.4, color: C.ink },
  addr: { fontFamily: F.reg, fontSize: 14, color: C.sub, marginTop: 4 },
  btns: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  btnOn: { borderWidth: 1, borderColor: C.teal },
  btn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: R.pill, backgroundColor: "#16262A" },
  btnMain: { backgroundColor: C.teal },
  btnText: { fontFamily: F.bold, fontSize: 14, color: C.ink },
  next: { backgroundColor: C.teal, borderRadius: 22, padding: 16 },
  nextLabel: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.5, color: "#1d4a50" },
  nextTime: { fontFamily: F.black, fontSize: 22, color: "#000", marginTop: 2 },
  nextSub: { fontFamily: F.semi, fontSize: 13, color: "#1d4a50", marginTop: 2 },
  list: { backgroundColor: C.card, borderRadius: 22, overflow: "hidden", borderWidth: 1, borderColor: C.line },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 13 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  hot: { backgroundColor: C.teal },
  pill: { borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontFamily: F.bold, fontSize: 12 },
  detail: { fontFamily: F.reg, fontSize: 13, color: C.sub },
  time: { fontFamily: F.wide, fontSize: 15, letterSpacing: -0.6, color: C.teal },
  ampm: { fontFamily: F.bold, fontSize: 10, letterSpacing: 0, color: C.sub },
  empty: { fontFamily: F.reg, color: C.sub, textAlign: "center", marginTop: 20, fontSize: 15 },
  note: { fontFamily: F.reg, fontSize: 12, color: C.sub, textAlign: "center" },
});
