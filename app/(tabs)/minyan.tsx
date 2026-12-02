import { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Loaded, Minyan, loadMinyanim } from "../../data/zmanim";
import { C } from "../../theme";

function until(at: number, now: number) {
  const m = Math.max(0, Math.round((at - now) / 60000));
  if (m < 1) return "now";
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  return `in ${h} hr${m % 60 ? ` ${m % 60} min` : ""}`;
}

function Row({ m, now, last }: { m: Minyan; now: number; last: boolean }) {
  return (
    <View style={[s.row, !last && s.rule]}>
      <View style={{ flex: 1 }}>
        <Text style={s.shul}>{m.shul}</Text>
        <Text style={s.sub}>
          <Text style={{ color: m.color }}>{m.type}</Text>
          {m.detail ? `  ·  ${m.detail}` : ""}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={s.time}>{m.time}</Text>
        <Text style={s.sub}>{until(m.at, now)}</Text>
      </View>
    </View>
  );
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

  const upcoming = (data?.list ?? []).filter((m) => m.at > now);
  const next = upcoming[0];
  const rest = upcoming.slice(1, 12);

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={load} tintColor={C.teal} />}
    >
      {next ? (
        <View style={s.hero}>
          <Text style={s.eyebrow}>
            NEXT MINYAN{data?.tomorrow ? " · TOMORROW" : ""}
          </Text>
          <Text style={s.heroTime}>{next.time}</Text>
          <Text style={s.heroShul}>{next.shul}</Text>
          <Text style={s.heroSub}>
            <Text style={{ color: next.color }}>{next.type}</Text>
            {next.detail ? `  ·  ${next.detail}` : ""}  ·  {until(next.at, now)}
          </Text>
        </View>
      ) : (
        <View style={s.hero}>
          <Text style={s.heroShul}>{data ? "No minyanim found." : "Loading..."}</Text>
          {data && !data.fresh ? (
            <Text style={s.heroSub}>Can't reach gnzmanim.com. Pull down to retry.</Text>
          ) : null}
        </View>
      )}

      {rest.length ? (
        <>
          <Text style={s.section}>LATER</Text>
          <View style={s.list}>
            {rest.map((m, i) => (
              <Row key={`${m.at}-${m.shul}-${i}`} m={m} now={now} last={i === rest.length - 1} />
            ))}
          </View>
        </>
      ) : null}

      {data && !data.fresh && next ? (
        <Text style={s.note}>Showing the last saved times; gnzmanim.com could not be reached.</Text>
      ) : null}
      <Pressable onPress={() => Linking.openURL("https://www.gnzmanim.com/")}>
        <Text style={s.link}>Times from gnzmanim.com. Open the full schedule</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingBottom: 40 },
  hero: { backgroundColor: C.card, borderRadius: 18, padding: 22, alignItems: "center" },
  eyebrow: { color: C.deep, fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  heroTime: { color: C.teal, fontSize: 56, fontWeight: "800", marginTop: 6 },
  heroShul: { color: C.ink, fontSize: 22, fontWeight: "700", textAlign: "center", marginTop: 4 },
  heroSub: { color: C.sub, fontSize: 14, marginTop: 6, textAlign: "center" },
  section: { color: C.sub, fontSize: 12, fontWeight: "800", letterSpacing: 1, marginTop: 24, marginBottom: 8, marginLeft: 4 },
  list: { backgroundColor: C.card, borderRadius: 14 },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 13, gap: 12 },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.rule },
  shul: { color: C.ink, fontSize: 16, fontWeight: "600" },
  sub: { color: C.sub, fontSize: 13, marginTop: 2 },
  time: { color: C.teal, fontSize: 18, fontWeight: "700" },
  note: { color: C.sub, fontSize: 12, marginTop: 16, textAlign: "center" },
  link: { color: C.deep, fontSize: 13, marginTop: 18, textAlign: "center" },
});
