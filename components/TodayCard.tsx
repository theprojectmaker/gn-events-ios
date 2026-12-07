import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { useMyShuls } from "../data/favorites";
import { canRemind, useCandleReminders } from "../data/reminders";
import { clock, isoDay, zmanimFor } from "../data/schedule";
import { Day, loadDay, prayerName } from "../data/zmanim";
import { C, F, R } from "../theme";

function until(at: number, now: number) {
  const m = Math.max(0, Math.round((at - now) / 60000));
  if (m < 1) return "now";
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  return `in ${h} hr${m % 60 ? ` ${m % 60} min` : ""}`;
}

// The top of Home: today's Hebrew date, what's special about it, the next minyan, and the times
// people actually look up. Everything comes from data already on the phone except the live minyanim.
export function TodayCard() {
  const [now, setNow] = useState(Date.now());
  const [day, setDay] = useState<Day | null>(null);
  const [candles, setCandles] = useCandleReminders();
  const my = useMyShuls();
  useEffect(() => {
    loadDay().then(setDay).catch(() => {});
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const d = new Date(now);
  const z = zmanimFor(isoDay(d));
  const tm = zmanimFor(isoDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)));
  const t = (label: string) => z?.times.find((x) => x.label === label)?.min;
  const sunset = t("Shekiah");
  const nowMin = d.getHours() * 60 + d.getMinutes();
  const friday = d.getDay() === 5;
  const tonightChanukah = tm?.chanukah ?? 0;

  const special = z?.yomTov ?? (z?.parsha ? `Parshat ${z.parsha}` : "");
  // With starred shuls, the next minyan at one of them (if there is one left today); otherwise any.
  const mineNext = my.list.length ? day?.list.find((m) => m.at > now && my.has(m.shul)) : undefined;
  const next = mineNext ?? day?.list.find((m) => m.at > now);

  const times: [string, number | undefined][] = [
    ["Sunrise", t("Sunrise")],
    ["Latest Shema", t("Latest Shema (Gra)")],
    ["Sunset", sunset],
    ["Nightfall", t("Tzet Hakokhavim")],
  ];

  return (
    <View style={s.card}>
      <View style={s.top}>
        <Text style={s.date}>{d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</Text>
        {z ? <Text style={s.he}>{z.hebrewHe}</Text> : null}
      </View>
      {special ? <Text style={s.special}>{special}</Text> : null}

      {friday && sunset ? (
        <View style={s.big}>
          <Text style={s.bigLabel}>Candle lighting</Text>
          <Text style={s.bigTime}>{clock(sunset - 18)}</Text>
        </View>
      ) : tonightChanukah > 0 && sunset ? (
        <View style={s.big}>
          <Text style={s.bigLabel}>{nowMin < sunset ? "Tonight" : "Now"}: light {tonightChanukah} candle{tonightChanukah > 1 ? "s" : ""}</Text>
          <Text style={s.bigTime}>{clock(sunset)}</Text>
        </View>
      ) : null}

      {next ? (
        <Pressable style={s.next} onPress={() => router.navigate("/minyan")} accessibilityRole="button">
          <View style={{ flex: 1 }}>
            <Text style={s.nextLabel}>{mineNext ? "NEXT AT YOUR SHUL" : "NEXT MINYAN"}</Text>
            <Text style={s.nextLine} numberOfLines={1}>
              {prayerName(next)} · {next.time}
            </Text>
            <Text style={s.nextShul} numberOfLines={1}>{next.shul}</Text>
          </View>
          <View style={s.pill}>
            <Text style={s.pillText}>{until(next.at, now)}</Text>
          </View>
        </Pressable>
      ) : null}

      {z ? (
        <View style={s.times}>
          {times.map(([label, min]) =>
            min ? (
              <View key={label} style={[s.time, min < nowMin && { opacity: 0.45 }]}>
                <Text style={s.timeLabel}>{label}</Text>
                <Text style={s.timeVal}>{clock(min)}</Text>
              </View>
            ) : null,
          )}
        </View>
      ) : null}
      {z ? (
        <Pressable onPress={() => router.navigate(`/minyan?view=zmanim&n=${Date.now()}`)} style={s.allZ} accessibilityRole="button">
          <Text style={s.allZText}>All {z.times.length} zmanim for today ›</Text>
        </Pressable>
      ) : null}

      {canRemind ? (
        <View style={s.remind}>
          <Text style={s.remindText}>Remind me before Shabbat and Chanukah candles</Text>
          <Switch value={candles} onValueChange={setCandles} trackColor={{ true: C.teal, false: "#26353A" }} thumbColor="#fff" />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  allZ: { alignSelf: "center", paddingVertical: 10, paddingHorizontal: 14, marginTop: 6 },
  allZText: { fontFamily: F.bold, fontSize: 14, color: C.teal },
  card: { backgroundColor: C.card, borderRadius: R.card, padding: 18, marginBottom: 18, borderWidth: 1, borderColor: C.line },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 10 },
  date: { fontFamily: F.semi, fontSize: 14, color: C.sub },
  he: { fontFamily: F.he, fontSize: 17, color: C.ink },
  special: { fontFamily: F.black, fontSize: 24, letterSpacing: -0.5, color: C.ink, marginTop: 6 },
  big: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: C.teal, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, marginTop: 14 },
  bigLabel: { fontFamily: F.bold, fontSize: 15, color: "#000", flexShrink: 1 },
  bigTime: { fontFamily: F.wide, fontSize: 20, letterSpacing: -0.8, color: "#000" },
  next: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  nextLabel: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.4, color: C.sub },
  nextLine: { fontFamily: F.wide, fontSize: 16, letterSpacing: -0.6, color: C.teal, marginTop: 3 },
  nextShul: { fontFamily: F.semi, fontSize: 15, color: C.ink, marginTop: 2 },
  pill: { backgroundColor: "#000", borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 6 },
  pillText: { fontFamily: F.bold, fontSize: 13, color: C.teal },
  times: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  time: { flexGrow: 1, flexBasis: "45%", backgroundColor: "#000", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  timeLabel: { fontFamily: F.semi, fontSize: 12, color: C.sub },
  timeVal: { fontFamily: F.bold, fontSize: 16, color: C.ink, marginTop: 1 },
  remind: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 14 },
  remindText: { fontFamily: F.reg, fontSize: 13, color: C.sub, flex: 1 },
});
