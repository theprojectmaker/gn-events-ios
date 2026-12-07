import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useMyShuls } from "../../data/favorites";
import { canRemind, remind, unremind, useReminderIds } from "../../data/reminders";
import { isoDay, places } from "../../data/schedule";
import { loadMinyanim, loadZmanim, siteDays, useSiteDay } from "../../data/site";
import { DayStrip } from "../../components/DayStrip";
import { ZmanimList } from "../../components/ZmanimList";
import { Masthead } from "../../components/Masthead";
import { RoofCard } from "../../components/RoofCard";
import { Segments } from "../../components/Segments";
import { currentPrayer } from "../../data/prayer";
import { Day, Kind, kindsOf, loadDay, Minyan, prayerName } from "../../data/zmanim";
import { C, F, R } from "../../theme";

type View4 = Kind | "zmanim";
const LABEL: Record<View4, string> = { shacharit: "Shacharit", mincha: "Mincha", arvit: "Maariv", zmanim: "Zmanim" };
const KINDS: View4[] = ["shacharit", "mincha", "arvit", "zmanim"];

function until(at: number, now: number) {
  const m = Math.max(0, Math.round((at - now) / 60000));
  if (m < 1) return "now";
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  return `in ${h} hr${m % 60 ? ` ${m % 60} min` : ""}`;
}

const remId = (m: Minyan) => `minyan-${m.at}-${m.shul.replace(/[^a-z0-9]/gi, "").slice(0, 24)}`;
const placeOf = (shul: string) => places.find((p) => p.name.toLowerCase() === shul.toLowerCase());

// Tapping a minyan: a reminder 10 minutes before, or directions to the shul.
function act(m: Minyan, reminded: boolean) {
  const p = placeOf(m.shul);
  const buttons: { text: string; style?: "cancel" | "destructive"; onPress?: () => void }[] = [];
  if (canRemind && m.at > Date.now()) {
    buttons.push(
      reminded
        ? { text: "Cancel the reminder", style: "destructive", onPress: () => unremind(remId(m)) }
        : {
            text: "Remind me 10 min before",
            onPress: async () => {
              const r = await remind(remId(m), new Date(m.at - 10 * 60000), `${prayerName(m)} at ${m.time}`, `${m.shul} in 10 minutes`);
              if (r === "denied") Alert.alert("Notifications are off", "Turn them on for GN Events in Settings to get reminders.");
              if (r === "past") Alert.alert("Too late for a reminder", "This minyan starts in less than 10 minutes.");
            },
          },
    );
  }
  if (p) buttons.push({ text: "All times at this shul", onPress: () => router.push(`/shul/${p.slug}`) });
  if (p?.address) buttons.push({ text: "Directions", onPress: () => Linking.openURL(`https://maps.apple.com/?daddr=${encodeURIComponent(p.address)}`) });
  if (p?.website) buttons.push({ text: "Shul website", onPress: () => Linking.openURL(p.website!) });
  buttons.push({ text: "Close", style: "cancel" });
  Alert.alert(m.shul, [p?.address, `${prayerName(m)} · ${m.time}${m.detail ? ` · ${m.detail}` : ""}`].filter(Boolean).join("\n"), buttons);
}

const split = (t: string) => [t.split(" ")[0], t.split(" ")[1] ?? ""];

export default function MinyanTab() {
  const [day, setDay] = useState<Day | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const params = useLocalSearchParams<{ view?: string; n?: string }>();
  const [seg, setSeg] = useState<View4>(() => (params.view === "zmanim" ? "zmanim" : currentPrayer()));
  const [tick, setTick] = useState(0);
  const days = siteDays(new Date(now));
  const [picked, setPicked] = useState(() => isoDay(new Date()));
  const reminders = useReminderIds();
  const my = useMyShuls();
  const [onlyMine, setOnlyMine] = useState(false);
  const mineOn = onlyMine && my.list.length > 0;
  const isToday = picked === days[0];
  const dayList = useSiteDay(loadMinyanim, picked, tick);
  const zList = useSiteDay(loadZmanim, picked, tick);
  // "All zmanim" on Home opens this tab on the Zmanim view
  const [seenN, setSeenN] = useState(params.n);
  if (params.n !== seenN) {
    setSeenN(params.n);
    if (params.view === "zmanim") setSeg("zmanim");
  }

  const load = useCallback(async () => {
    setBusy(true);
    const d = await loadDay();
    setDay(d);
    setTick((t) => t + 1);
    setNow(Date.now());
    setBusy(false);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [load]);

  const next = (day?.list ?? []).find((m) => m.at > now && (!mineOn || my.has(m.shul)));
  const all = useMemo(() => dayList?.data ?? [], [dayList]);
  const rows = useMemo(() => (seg === "zmanim" ? [] : all.filter((m) => kindsOf(m).includes(seg) && (!mineOn || my.has(m.shul)))), [all, seg, mineOn, my]);
  const nextInList = isToday ? rows.find((m) => m.at > now) : undefined;

  const [n, ap] = next ? split(next.time) : ["", ""];

  return (
    <View style={s.screen}>
      <Masthead title="Minyan" sub="Every shul and zman in Great Neck" />
      <ScrollView
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={load} tintColor={C.teal} />}
      >
        <DayStrip days={days} value={picked} onChange={setPicked} />
        <View style={{ height: 16 }} />
        {!isToday ? null : next ? (
          <RoofCard>
            <Text style={s.eyebrow}>NEXT MINYAN{mineOn ? " AT YOUR SHULS" : ""}{day?.tomorrow ? " · TOMORROW" : ""}</Text>
            <Text style={s.heroTime}>
              {n}
              <Text style={s.heroAmpm}> {ap}</Text>
            </Text>
            <Text style={s.heroShul}>{next.shul}</Text>
            <Text style={s.heroSub}>
              {prayerName(next)}
              {next.detail ? ` · ${next.detail}` : ""}
            </Text>
            <View style={s.until}>
              <Text style={s.untilText}>{until(next.at, now)}</Text>
            </View>
          </RoofCard>
        ) : (
          <Text style={s.empty}>{day ? "No minyanim found. Pull down to try again." : "Loading..."}</Text>
        )}

        <View style={s.seg}>
          <Segments options={KINDS.map((k) => LABEL[k])} value={LABEL[seg]} onChange={(l) => setSeg(KINDS.find((k) => LABEL[k] === l)!)} />
        </View>
        {seg !== "zmanim" ? (
          my.list.length ? (
            <View style={s.mineRow}>
              <Pressable style={[s.mineChip, !mineOn && s.mineChipOn]} onPress={() => setOnlyMine(false)} accessibilityRole="button">
                <Text style={[s.mineText, !mineOn && { color: "#000" }]}>All shuls</Text>
              </Pressable>
              <Pressable style={[s.mineChip, mineOn && s.mineChipOn]} onPress={() => setOnlyMine(true)} accessibilityRole="button">
                <Text style={[s.mineText, mineOn && { color: "#000" }]}>★ My shuls · {my.list.length}</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={s.tip}>Tip: star your shul on its page to see only its times.</Text>
          )
        ) : null}
        {seg === "zmanim" ? (
          <View style={{ marginTop: 16 }}>
            <ZmanimList iso={picked} list={zList?.data ?? null} now={now} live={!!zList?.live} />
          </View>
        ) : !dayList ? (
          <Text style={s.empty}>Loading…</Text>
        ) : !rows.length ? (
          <Text style={s.empty}>{all.length ? `No ${LABEL[seg]} listed${mineOn ? " at your shuls" : ""} for this day.` : "Can't load this day's minyanim. Pull down to try again."}</Text>
        ) : (
          <>
            <View style={s.list}>
              {rows.map((m: Minyan, i) => {
                const past = m.at <= now;
                const hot = m === nextInList;
                const [t1, t2] = split(m.time);
                return (
                  <Pressable
                    key={`${m.at}-${m.shul}-${i}`}
                    onPress={() => act(m, reminders.has(remId(m)))}
                    style={[s.row, hot && s.rowHot, past && { opacity: 0.4 }]}
                    accessibilityRole="button"
                  >
                    <Text style={[s.time, hot && s.timeHot]}>
                      {t1}
                      <Text style={s.ampm}> {t2}</Text>
                    </Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.shul, hot && { color: "#000" }]}>
                        {my.has(m.shul) ? "★ " : ""}
                        {m.shul}
                      </Text>
                      {m.detail ? (
                        <Text style={[s.sub, hot && { color: "#2A6670" }]}>
                          {m.detail}
                        </Text>
                      ) : null}
                    </View>
                    {!past && isToday ? (
                      <Text style={[s.when, hot && { color: "#2A6670" }]}>
                        {reminders.has(remId(m)) ? "🔔 " : ""}
                        {until(m.at, now)}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {seg !== "zmanim" && rows.length ? <Text style={s.note}>{"Tap a minyan for a reminder, directions, or that shul's times."}</Text> : null}
        {seg !== "zmanim" && dayList && !dayList.live && all.length ? <Text style={s.note}>{"Showing saved times. Pull down to refresh when you're online."}</Text> : null}

        <Text style={s.shulsTitle}>Shuls</Text>
        <View style={s.shuls}>
          {[...places]
            .sort((a, b) => Number(my.has(b.name)) - Number(my.has(a.name)) || a.name.localeCompare(b.name))
            .map((p, i) => (
              <Pressable key={p.slug} style={[s.shulRow, i > 0 && s.shulLine]} onPress={() => router.push(`/shul/${p.slug}`)} accessibilityRole="button">
                <View style={{ flex: 1 }}>
                  <Text style={s.shulName}>
                    {my.has(p.name) ? <Text style={{ color: C.teal }}>★ </Text> : null}
                    {p.name}
                  </Text>
                  <Text style={s.shulAddr} numberOfLines={1}>
                    {p.address.replace(/, NY \d{5}$/, "")}
                  </Text>
                </View>
                <Text style={s.chev}>›</Text>
              </Pressable>
            ))}
        </View>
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
  shulsTitle: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1.3, color: C.sub, textTransform: "uppercase", marginTop: 30, marginBottom: 10, marginLeft: 6 },
  shuls: { backgroundColor: C.card, borderRadius: 22, overflow: "hidden", borderWidth: 1, borderColor: C.line },
  shulRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 13 },
  shulLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  shulName: { fontFamily: F.semi, fontSize: 15, color: C.ink },
  shulAddr: { fontFamily: F.reg, fontSize: 12, color: C.sub, marginTop: 1 },
  chev: { fontFamily: F.bold, fontSize: 20, color: C.sub },
  note: { fontFamily: F.reg, fontSize: 12, color: C.sub, textAlign: "center", marginTop: 16 },
  mineRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  mineChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: R.pill, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  mineChipOn: { backgroundColor: C.teal, borderColor: C.teal },
  mineText: { fontFamily: F.bold, fontSize: 13, color: C.ink },
  tip: { fontFamily: F.reg, fontSize: 12, color: C.sub, marginTop: 12, marginLeft: 6 },
});
