import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Board } from "../../components/Board";
import { Masthead } from "../../components/Masthead";
import { isoDay, occursOn } from "../../data/posts";
import { zmanimFor } from "../../data/schedule";
import { useStore } from "../../data/store";
import { C, F, R } from "../../theme";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];

// Name of the day's holiday, if any (fasts and Rosh Chodesh included).
function holidayOf(iso: string) {
  const z = zmanimFor(iso);
  if (!z) return undefined;
  if (z.yomTov) return z.yomTov;
  if (z.roshChodesh) return "Rosh Chodesh";
  return undefined;
}

const candle = (iso: string) => zmanimFor(iso)?.times.find((t) => t.label === "Candle Lighting");
const shabbatEnds = (iso: string) => zmanimFor(iso)?.times.find((t) => t.label.startsWith("Tzet Lekhumra"));

export default function CalendarTab() {
  const posts = useStore().posts.filter((p) => p.status !== "pending");
  const today = isoDay(new Date());
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [picked, setPicked] = useState(today);

  const byDay = useMemo(() => {
    const m: Record<string, number> = {};
    for (const p of posts) {
      if (!p.date) continue;
      const last = p.endDate && p.endDate > p.date ? p.endDate : p.date;
      for (let d = new Date(p.date + "T12:00:00"); isoDay(d) <= last; d.setDate(d.getDate() + 1)) m[isoDay(d)] = (m[isoDay(d)] ?? 0) + 1;
    }
    return m;
  }, [posts]);

  const cells: (string | null)[] = [];
  const lead = month.getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(isoDay(new Date(month.getFullYear(), month.getMonth(), d)));
  while (cells.length % 7) cells.push(null);

  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const dayPosts = posts.filter((p) => occursOn(p, picked));
  const pickedLabel = new Date(picked + "T00:00:00").toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const z = zmanimFor(picked);
  const holiday = holidayOf(picked);
  const cl = candle(picked);
  const end = new Date(picked + "T12:00:00").getDay() === 6 ? shabbatEnds(picked) : undefined;

  return (
    <View style={s.screen}>
      <Masthead title="Calendar" sub="Holidays, Shabbat and posters" />
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.monthBar}>
          <Pressable onPress={() => shift(-1)} style={s.arrow} accessibilityLabel="Previous month">
            <Text style={s.arrowText}>‹</Text>
          </Pressable>
          <Text style={s.month}>{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</Text>
          <Pressable onPress={() => shift(1)} style={s.arrow} accessibilityLabel="Next month">
            <Text style={s.arrowText}>›</Text>
          </Pressable>
        </View>
        <View style={s.grid}>
          {/* One row per week, always 7 equal cells, so a day can never wrap into the wrong column. */}
          <View style={s.week}>
            {DOW.map((d, i) => (
              <Text key={i} style={s.dow} maxFontSizeMultiplier={1.2}>
                {d}
              </Text>
            ))}
          </View>
          {Array.from({ length: cells.length / 7 }, (_, w) => (
            <View key={w} style={s.week}>
          {cells.slice(w * 7, w * 7 + 7).map((iso, j) => {
            const i = w * 7 + j;
            if (!iso) return <View key={i} style={s.cell} />;
            const on = iso === picked;
            const c = candle(iso);
            const hol = holidayOf(iso);
            return (
              <Pressable key={i} style={s.cell} onPress={() => setPicked(iso)}>
                <View style={[s.day, on && s.dayOn, iso === today && !on && s.dayToday]}>
                  <Text style={[s.dayText, on && { color: "#000" }]} maxFontSizeMultiplier={1.2}>{Number(iso.slice(8))}</Text>
                </View>
                <View style={s.under}>
                  {c ? (
                    <Text style={[s.candle, on && { color: C.ink }]} maxFontSizeMultiplier={1.1} numberOfLines={1}>{c.time.replace(" PM", "")}</Text>
                  ) : (
                    <>
                      {hol ? <View style={[s.dot, { backgroundColor: C.coral }]} /> : null}
                      {byDay[iso] ? <View style={[s.dot, { backgroundColor: on ? "#000" : C.teal }]} /> : null}
                    </>
                  )}
                </View>
              </Pressable>
            );
          })}
            </View>
          ))}
        </View>
        <View style={s.legend}>
          <View style={s.legendItem}>
            <View style={[s.dot, { backgroundColor: C.coral }]} />
            <Text style={s.legendText}>Holiday</Text>
          </View>
          <View style={s.legendItem}>
            <Text style={s.candleLegend}>4:09</Text>
            <Text style={s.legendText}>Candle lighting</Text>
          </View>
          <View style={s.legendItem}>
            <View style={[s.dot, { backgroundColor: C.teal }]} />
            <Text style={s.legendText}>Poster</Text>
          </View>
        </View>

        <Text style={s.heading}>{pickedLabel}</Text>
        {z ? (
          <View style={s.info}>
            <Text style={s.hebrewDate}>{z.hebrewHe}</Text>
            <Text style={s.englishDate}>{z.hebrew}</Text>
            <View style={s.chips}>
              {holiday ? (
                <View style={[s.chip, s.chipHoliday]}>
                  <Text style={[s.chipText, { color: C.coral }]}>{holiday}</Text>
                </View>
              ) : null}
              {z.chanukah && !holiday?.startsWith("Chanukah") ? (
                <View style={[s.chip, s.chipHoliday]}>
                  <Text style={[s.chipText, { color: C.coral }]}>{`Chanukah ${z.chanukah}`}</Text>
                </View>
              ) : null}
              {z.parsha ? (
                <View style={s.chip}>
                  <Text style={s.chipText}>{`Parashat ${z.parsha}`}</Text>
                </View>
              ) : null}
              {cl ? (
                <View style={[s.chip, s.chipShabbat]}>
                  <Text style={[s.chipText, { color: "#000" }]}>{`Shabbat starts ${cl.time}`}</Text>
                </View>
              ) : null}
              {end ? (
                <View style={s.chip}>
                  <Text style={s.chipText}>{`Shabbat ends ${end.time}`}</Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}
        {dayPosts.length ? <Board posts={dayPosts} /> : <Text style={s.empty}>No posters for this day.</Text>}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingBottom: 130 },
  monthBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  month: { fontFamily: F.black, fontSize: 24, letterSpacing: -0.5, color: C.ink },
  arrow: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  arrowText: { fontFamily: F.bold, fontSize: 24, lineHeight: 26, color: C.teal },
  grid: { backgroundColor: C.card, borderRadius: 26, padding: 8 },
  week: { flexDirection: "row" },
  dow: { flex: 1, minWidth: 0, textAlign: "center", fontFamily: F.semi, fontSize: 12, color: C.sub, paddingVertical: 8 },
  cell: { flex: 1, minWidth: 0, alignItems: "center", paddingVertical: 3, overflow: "hidden" },
  day: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  dayOn: { backgroundColor: C.teal },
  dayToday: { borderWidth: 1.5, borderColor: C.teal },
  dayText: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  under: { flexDirection: "row", gap: 3, height: 12, alignItems: "center", justifyContent: "center", marginTop: 1 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  candle: { fontFamily: F.semi, fontSize: 10, color: C.teal },
  legend: { flexDirection: "row", justifyContent: "center", gap: 18, marginTop: 12 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendText: { fontFamily: F.reg, fontSize: 12, color: C.sub },
  candleLegend: { fontFamily: F.semi, fontSize: 10, color: C.teal },
  heading: { fontFamily: F.black, fontSize: 22, letterSpacing: -0.4, color: C.ink, marginTop: 24 },
  info: { marginTop: 10, marginBottom: 20, backgroundColor: C.card, borderRadius: R.card, padding: 18 },
  hebrewDate: { fontFamily: F.he, fontSize: 26, color: C.ink, textAlign: "right" },
  englishDate: { fontFamily: F.reg, fontSize: 13, color: C.sub, marginTop: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  chip: { paddingHorizontal: 13, paddingVertical: 6, borderRadius: R.pill, backgroundColor: "#182123" },
  chipHoliday: { backgroundColor: "#2A1B17" },
  chipShabbat: { backgroundColor: C.teal },
  chipText: { fontFamily: F.bold, fontSize: 13, color: C.ink },
  empty: { fontFamily: F.reg, color: C.sub, fontSize: 15, marginTop: 4 },
});
