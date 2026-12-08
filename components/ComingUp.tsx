import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { isPast, isoDay, kindOf, minutesOf, timeRange } from "../data/posts";
import type { ServerPost as Post } from "../data/store";
import { C, F } from "../theme";

const at = (iso: string) => new Date(iso + "T00:00:00");

// A short agenda of the next dated events, so you see what's on without scrolling past every flyer.
export function ComingUp({ posts, max = 4 }: { posts: Post[]; max?: number }) {
  const today = isoDay(new Date());
  const tm = at(today);
  tm.setDate(tm.getDate() + 1);
  const tom = isoDay(tm);
  const first = (p: Post) => (p.date! < today ? today : p.date!);
  const list = posts
    .filter((p) => p.status !== "pending" && kindOf(p) === "event" && p.date && !isPast(p))
    .sort((a, b) => first(a).localeCompare(first(b)) || (minutesOf(a.time) ?? -1) - (minutesOf(b.time) ?? -1));
  if (!list.length) return null;
  return (
    <View style={s.box}>
      <View style={s.head}>
        <Text style={s.title}>Coming up</Text>
        <Pressable onPress={() => router.navigate("/calendar")} hitSlop={10} accessibilityRole="button">
          <Text style={s.more}>Calendar ›</Text>
        </Pressable>
      </View>
      {list.slice(0, max).map((p, i) => {
        const d = p.date! < today ? today : p.date!;
        const label = d === today ? "Today" : d === tom ? "Tomorrow" : at(d).toLocaleDateString("en-US", { weekday: "long" });
        const where = [timeRange(p), p.location].filter(Boolean).join(" · ");
        return (
          <Pressable key={p.id} onPress={() => router.push(`/post/${p.id}`)} style={[s.row, i > 0 && s.rule]} accessibilityRole="button" accessibilityLabel={`${p.title}, ${label}`}>
            <View style={[s.tile, d === today && s.tileToday]}>
              <Text style={[s.mon, d === today && s.ink]} maxFontSizeMultiplier={1.2}>{at(d).toLocaleDateString("en-US", { month: "short" }).toUpperCase()}</Text>
              <Text style={[s.day, d === today && s.ink]} maxFontSizeMultiplier={1.2}>{at(d).getDate()}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.when} numberOfLines={1}>{label}</Text>
              <Text style={s.name} numberOfLines={1}>{p.title}</Text>
              {where ? <Text style={s.where} numberOfLines={1}>{where}</Text> : null}
            </View>
            <Text style={s.chev}>›</Text>
          </Pressable>
        );
      })}
      {list.length > max ? <Text style={s.extra}>+{list.length - max} more below</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: { backgroundColor: C.card, borderRadius: 24, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 22, borderWidth: 1, borderColor: C.line },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  title: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1.3, color: C.sub, textTransform: "uppercase" },
  more: { fontFamily: F.bold, fontSize: 13, color: C.teal },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  rule: { borderTopWidth: 1, borderTopColor: C.line },
  tile: { width: 48, height: 52, borderRadius: 14, backgroundColor: "#000", alignItems: "center", justifyContent: "center" },
  tileToday: { backgroundColor: C.teal },
  mon: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1, color: C.coral },
  day: { fontFamily: F.black, fontSize: 20, lineHeight: 23, color: C.ink },
  ink: { color: "#000" },
  when: { fontFamily: F.semi, fontSize: 12, color: C.teal },
  name: { fontFamily: F.bold, fontSize: 16, color: C.ink, marginTop: 1 },
  where: { fontFamily: F.reg, fontSize: 13, color: C.sub, marginTop: 1 },
  chev: { fontFamily: F.bold, fontSize: 22, color: C.sub },
  extra: { fontFamily: F.semi, fontSize: 12, color: C.sub, textAlign: "center", paddingTop: 6 },
});
