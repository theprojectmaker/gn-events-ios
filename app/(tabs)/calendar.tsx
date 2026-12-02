import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Board } from "../../components/Board";
import { Masthead } from "../../components/Masthead";
import { isoDay } from "../../data/posts";
import { useStore } from "../../data/store";
import { C, F } from "../../theme";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];

export default function CalendarTab() {
  const { posts } = useStore();
  const today = isoDay(new Date());
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [picked, setPicked] = useState(today);

  const byDay = useMemo(() => {
    const m: Record<string, number> = {};
    for (const p of posts) if (p.date) m[p.date] = (m[p.date] ?? 0) + 1;
    return m;
  }, [posts]);

  const cells: (string | null)[] = [];
  const lead = month.getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(isoDay(new Date(month.getFullYear(), month.getMonth(), d)));
  while (cells.length % 7) cells.push(null);

  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const dayPosts = posts.filter((p) => p.date === picked);
  const pickedLabel = new Date(picked + "T00:00:00").toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <View style={s.screen}>
      <Masthead title="Calendar" sub="Posters by the date on them" />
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
          {DOW.map((d, i) => (
            <Text key={i} style={s.dow}>
              {d}
            </Text>
          ))}
          {cells.map((iso, i) => {
            if (!iso) return <View key={i} style={s.cell} />;
            const on = iso === picked;
            return (
              <Pressable key={i} style={s.cell} onPress={() => setPicked(iso)}>
                <View style={[s.day, on && s.dayOn, iso === today && !on && s.dayToday]}>
                  <Text style={[s.dayText, on && { color: "#000" }]}>{Number(iso.slice(8))}</Text>
                </View>
                <View style={[s.dot, byDay[iso] ? { backgroundColor: on ? "#000" : C.teal } : null]} />
              </Pressable>
            );
          })}
        </View>

        <Text style={s.heading}>{pickedLabel}</Text>
        {dayPosts.length ? <Board posts={dayPosts} /> : <Text style={s.empty}>Nothing posted for this day.</Text>}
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
  grid: { flexDirection: "row", flexWrap: "wrap", backgroundColor: C.card, borderRadius: 26, padding: 8 },
  dow: { width: `${100 / 7}%`, textAlign: "center", fontFamily: F.semi, fontSize: 12, color: C.sub, paddingVertical: 8 },
  cell: { width: `${100 / 7}%`, alignItems: "center", paddingVertical: 3 },
  day: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  dayOn: { backgroundColor: C.teal },
  dayToday: { borderWidth: 1.5, borderColor: C.teal },
  dayText: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 2, backgroundColor: "transparent" },
  heading: { fontFamily: F.black, fontSize: 22, letterSpacing: -0.4, color: C.ink, marginTop: 26, marginBottom: 16 },
  empty: { fontFamily: F.reg, color: C.sub, fontSize: 15 },
});
