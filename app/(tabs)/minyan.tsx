import { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Masthead } from "../../components/Masthead";
import { RoofCard } from "../../components/RoofCard";
import { Loaded, loadMinyanim } from "../../data/zmanim";
import { C, F, R } from "../../theme";

function until(at: number, now: number) {
  const m = Math.max(0, Math.round((at - now) / 60000));
  if (m < 1) return "now";
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  return `in ${h} hr${m % 60 ? ` ${m % 60} min` : ""}`;
}

export default function MinyanTab() {
  const [data, setData] = useState<Loaded | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setData(await loadMinyanim());
    setNow(Date.now());
    setBusy(false);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [load]);

  const list = (data?.list ?? []).filter((m) => m.at > now);
  const next = list[0];
  const rest = list.slice(1, 12);

  return (
    <View style={s.screen}>
      <Masthead title="Minyan" sub="Live from gnzmanim.com" />
      <ScrollView
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={load} tintColor={C.teal} />}
      >
        {next ? (
          <RoofCard>
            <Text style={s.eyebrow}>NEXT MINYAN{data?.tomorrow ? " · TOMORROW" : ""}</Text>
            <Text style={s.heroTime}>
              {next.time.split(" ")[0]}
              <Text style={s.heroAmpm}> {next.time.split(" ")[1]}</Text>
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
          <Text style={s.empty}>{data ? "No minyanim found. Pull down to try again." : "Loading..."}</Text>
        )}

        {rest.length ? (
          <View style={s.list}>
            {rest.map((m, i) => (
              <View key={`${m.at}-${m.shul}-${i}`} style={s.row}>
                <Text style={s.time}>
                  {m.time.split(" ")[0]}
                  <Text style={s.ampm}> {m.time.split(" ")[1]}</Text>
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.shul}>{m.shul}</Text>
                  <Text style={s.sub}>
                    {m.type}
                    {m.detail ? ` · ${m.detail}` : ""}
                  </Text>
                </View>
                <Text style={s.when}>{until(m.at, now)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {data && !data.fresh && list.length ? (
          <Text style={s.note}>Showing the last saved times. gnzmanim.com could not be reached.</Text>
        ) : null}
        <Pressable onPress={() => Linking.openURL("https://www.gnzmanim.com/")}>
          <Text style={s.link}>Open the full schedule at gnzmanim.com</Text>
        </Pressable>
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
  ampm: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0, color: C.sub },
  heroShul: { fontFamily: F.black, fontSize: 26, letterSpacing: -0.5, color: "#000", textAlign: "center", marginTop: 4 },
  heroSub: { fontFamily: F.semi, fontSize: 15, color: "#2A6670", marginTop: 2 },
  until: { backgroundColor: "#000", borderRadius: R.pill, paddingHorizontal: 16, paddingVertical: 7, marginTop: 16 },
  untilText: { fontFamily: F.bold, fontSize: 14, color: C.teal },
  list: { marginTop: 18, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: C.card, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 14 },
  time: { width: 92, fontFamily: F.wide, fontSize: 16, letterSpacing: -0.8, color: C.teal },
  shul: { fontFamily: F.semi, fontSize: 16, color: C.ink },
  sub: { fontFamily: F.reg, fontSize: 12, color: C.sub, marginTop: 1 },
  when: { fontFamily: F.semi, fontSize: 12, color: C.sub },
  empty: { fontFamily: F.reg, color: C.sub, textAlign: "center", marginTop: 40, fontSize: 15 },
  note: { fontFamily: F.reg, fontSize: 12, color: C.sub, textAlign: "center", marginTop: 16 },
  link: { fontFamily: F.semi, fontSize: 13, color: C.deep, textAlign: "center", marginTop: 18 },
});
