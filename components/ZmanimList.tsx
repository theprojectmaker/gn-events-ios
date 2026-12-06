import { useState } from "react";
import { LayoutAnimation, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { clock, zmanimFor } from "../data/schedule";
import { hoursUntil, Zman } from "../data/site";
import { C, F } from "../theme";

// Every zman for one day, in order. The next one is highlighted; tap any to see what it means
// and exactly how the site works it out.
export function ZmanimList({ iso, list, now, live }: { iso: string; list: Zman[] | null; now: number; live: boolean }) {
  const [openLabel, setOpenLabel] = useState<string | null>(null);
  const z = zmanimFor(iso);
  const d = new Date(iso + "T00:00:00");
  const sunset = z?.times.find((t) => t.label === "Shekiah")?.min;
  const next = list?.find((x) => x.at > now);

  if (!list) return <Text style={s.empty}>Loading the zmanim…</Text>;
  if (!list.length) return <Text style={s.empty}>No zmanim for this day.</Text>;

  return (
    <View style={{ gap: 12 }}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={s.date}>{d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</Text>
          {z?.yomTov || z?.parsha ? <Text style={s.special}>{z.yomTov ?? `Parshat ${z.parsha}`}</Text> : null}
        </View>
        {z ? <Text style={s.he}>{z.hebrewHe}</Text> : null}
      </View>

      {d.getDay() === 5 && sunset ? (
        <View style={s.candles}>
          <Text style={s.candlesLabel}>Shabbat candle lighting</Text>
          <Text style={s.candlesTime}>{clock(sunset - 18)}</Text>
        </View>
      ) : null}

      <View style={s.card}>
        {list.map((x, i) => {
          const past = x.at <= now;
          const hot = x === next;
          const open = openLabel === x.label;
          return (
            <Pressable
              key={x.label}
              onPress={() => {
                if (Platform.OS !== "web") LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setOpenLabel(open ? null : x.label);
              }}
              style={[s.row, i > 0 && s.line, hot && s.hot]}
              accessibilityRole="button"
              accessibilityHint="Shows what this time means"
            >
              <View style={s.top}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.name, past && !hot && s.past, hot && { color: "#000" }]}>{x.short}</Text>
                  <Text style={[s.heName, hot && { color: "#1d4a50" }]}>{x.he}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={[s.time, past && !hot && s.past, hot && { color: "#000" }]}>{x.time}</Text>
                  {hot ? <Text style={s.until}>{hoursUntil(x.at, now)}</Text> : null}
                </View>
              </View>
              {open ? (
                <View style={s.more}>
                  <Text style={[s.about, hot && { color: "#000" }]}>{x.about}</Text>
                  {x.how ? <Text style={[s.how, hot && { color: "#1d4a50" }]}>{"How it's worked out: "}{x.how}</Text> : null}
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Text style={s.note}>{live ? "Times from gnzmanim.com" : "Saved times · worked out the same way as gnzmanim.com"} · tap a time to see what it means</Text>
    </View>
  );
}

const s = StyleSheet.create({
  empty: { fontFamily: F.reg, color: C.sub, textAlign: "center", marginTop: 30, fontSize: 15 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  date: { fontFamily: F.bold, fontSize: 18, color: C.ink },
  special: { fontFamily: F.semi, fontSize: 14, color: C.coral, marginTop: 2 },
  he: { fontFamily: F.heBold, fontSize: 17, color: C.teal },
  candles: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#2A1A15", borderRadius: 20, paddingHorizontal: 18, paddingVertical: 14, borderWidth: 1, borderColor: "#5A3226" },
  candlesLabel: { fontFamily: F.bold, fontSize: 15, color: C.coral },
  candlesTime: { fontFamily: F.wide, fontSize: 20, color: C.coral },
  card: { backgroundColor: C.card, borderRadius: 22, overflow: "hidden", borderWidth: 1, borderColor: C.line },
  row: { paddingHorizontal: 16, paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  hot: { backgroundColor: C.teal },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { fontFamily: F.semi, fontSize: 16, color: C.ink },
  heName: { fontFamily: F.he, fontSize: 13, color: C.sub, marginTop: 1, textAlign: "left" },
  time: { fontFamily: F.wide, fontSize: 16, letterSpacing: -0.6, color: C.teal },
  past: { opacity: 0.45 },
  until: { fontFamily: F.bold, fontSize: 11, color: "#1d4a50", marginTop: 2 },
  more: { marginTop: 10, gap: 6 },
  about: { fontFamily: F.reg, fontSize: 14, lineHeight: 20, color: C.ink },
  how: { fontFamily: F.reg, fontSize: 12, lineHeight: 17, color: C.sub },
  note: { fontFamily: F.reg, fontSize: 12, color: C.sub, textAlign: "center" },
});
