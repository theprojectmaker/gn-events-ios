import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Masthead } from "../../components/Masthead";
import { RoofCard } from "../../components/RoofCard";
import { Segments } from "../../components/Segments";
import { currentPrayer, PrayerId } from "../../data/prayer";
import { Day, Kind, kindsOf, loadDay, Minyan } from "../../data/zmanim";
import { C, F, R } from "../../theme";

const LABEL: Record<Kind, string> = { shacharit: "Shacharit", mincha: "Mincha", arvit: "Arvit" };
const KINDS: Kind[] = ["shacharit", "mincha", "arvit"];

function until(at: number, now: number) {
  const m = Math.max(0, Math.round((at - now) / 60000));
  if (m < 1) return "now";
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  return `in ${h} hr${m % 60 ? ` ${m % 60} min` : ""}`;
}

const split = (t: string) => [t.split(" ")[0], t.split(" ")[1] ?? ""];

export default function MinyanTab() {
  const [day, setDay] = useState<Day | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [seg, setSeg] = useState<PrayerId>(() => currentPrayer());

  const load = useCallback(async () => {
    setBusy(true);
    const d = await loadDay();
    setDay(d);
    if (d.tomorrow) setSeg("shacharit");
    setNow(Date.now());
    setBusy(false);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [load]);

  const all = day?.list ?? [];
  const next = all.find((m) => m.at > now);
  const rows = useMemo(() => all.filter((m) => kindsOf(m).includes(seg)), [all, seg]);
  const nextInList = rows.find((m) => m.at > now);

  const [n, ap] = next ? split(next.time) : ["", ""];

  return (
    <View style={s.screen}>
      <Masthead title="Minyan" sub={day?.tomorrow ? "Tomorrow's minyanim" : "Every shul in Great Neck"} />
      <ScrollView
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={load} tintColor={C.teal} />}
      >
        {next ? (
          <RoofCard>
            <Text style={s.eyebrow}>NEXT MINYAN{day?.tomorrow ? " · TOMORROW" : ""}</Text>
            <Text style={s.heroTime}>
              {n}
              <Text style={s.heroAmpm}> {ap}</Text>
            </Text>
            <Text style={s.heroShul}>{next.shul}</Text>
            <Text style={s.heroSub}>
              {next.type}
              {next.detail ? ` · ${next.detail}` : ""}
            </Text>
            <View style={s.until}>
              <Text style={s.untilText}>{until(next.at, now)}</Text>
            </View>
          </RoofCard>
        ) : (
          <Text style={s.empty}>{day ? "No minyanim found. Pull down to try again." : "Loading..."}</Text>
        )}

        {all.length ? (
          <>
            <View style={s.seg}>
              <Segments
                options={KINDS.map((k) => LABEL[k])}
                value={LABEL[seg]}
                onChange={(l) => setSeg(KINDS.find((k) => LABEL[k] === l)!)}
              />
            </View>
            <View style={s.list}>
              {rows.map((m: Minyan, i) => {
                const past = m.at <= now;
                const hot = m === nextInList;
                const [t1, t2] = split(m.time);
                return (
                  <View key={`${m.at}-${m.shul}-${i}`} style={[s.row, hot && s.rowHot, past && { opacity: 0.4 }]}>
                    <Text style={[s.time, hot && s.timeHot]}>
                      {t1}
                      <Text style={s.ampm}> {t2}</Text>
                    </Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.shul, hot && { color: "#000" }]}>{m.shul}</Text>
                      {m.detail ? <Text style={[s.sub, hot && { color: "#2A6670" }]}>{m.detail}</Text> : null}
                    </View>
                    {!past ? <Text style={[s.when, hot && { color: "#2A6670" }]}>{until(m.at, now)}</Text> : null}
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {day && !day.fresh && all.length ? (
          <Text style={s.note}>Showing saved times. Pull down to refresh when you're online.</Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingBottom: 130 },
  eyebrow: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1.6, color: "#2A6670" },
  heroTime: { fontFamily: F.wideX, fontSize: 60, letterSpacing: -3, color: "#000", marginTop: 8 },
  heroAmpm: { fontFamily: F.black, fontSize: 22, letterSpacing: 0, color: "#2A6670" },
  heroShul: { fontFamily: F.black, fontSize: 26, letterSpacing: -0.5, color: "#000", textAlign: "center", marginTop: 4 },
  heroSub: { fontFamily: F.semi, fontSize: 15, color: "#2A6670", marginTop: 2 },
  until: { backgroundColor: "#000", borderRadius: R.pill, paddingHorizontal: 16, paddingVertical: 7, marginTop: 16 },
  untilText: { fontFamily: F.bold, fontSize: 14, color: C.teal },
  seg: { marginTop: 22 },
  list: { marginTop: 14, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: C.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 14 },
  rowHot: { backgroundColor: C.teal },
  time: { width: 92, fontFamily: F.wide, fontSize: 16, letterSpacing: -0.8, color: C.teal },
  timeHot: { color: "#000" },
  ampm: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0, color: C.sub },
  shul: { fontFamily: F.semi, fontSize: 16, color: C.ink },
  sub: { fontFamily: F.reg, fontSize: 12, color: C.sub, marginTop: 1 },
  when: { fontFamily: F.semi, fontSize: 12, color: C.sub },
  empty: { fontFamily: F.reg, color: C.sub, textAlign: "center", marginTop: 40, fontSize: 15 },
  note: { fontFamily: F.reg, fontSize: 12, color: C.sub, textAlign: "center", marginTop: 16 },
});
