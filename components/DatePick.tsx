import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { isoDay } from "../data/posts";
import { C, F } from "../theme";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];
const nice = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

// A tappable field that opens a small month calendar right under it.
export function DatePick({ label, value, onChange, min, open, onOpen }: { label: string; value?: string; onChange: (iso: string | undefined) => void; min?: string; open: boolean; onOpen: (o: boolean) => void }) {
  const start = value ?? min ?? isoDay(new Date());
  const [month, setMonth] = useState(() => {
    const d = new Date(start + "T00:00:00");
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const cells: (string | null)[] = [];
  for (let i = 0; i < month.getDay(); i++) cells.push(null);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let d = 1; d <= days; d++) cells.push(isoDay(new Date(month.getFullYear(), month.getMonth(), d)));
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const today = isoDay(new Date());
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <View>
      <Pressable style={[s.field, open && { borderColor: C.teal }]} onPress={() => onOpen(!open)} accessibilityRole="button">
        <Text style={s.label}>{label}</Text>
        <Text style={[s.value, !value && { color: C.sub }]}>{value ? nice(value) : "Choose a date"}</Text>
      </Pressable>
      {open ? (
        <View style={s.cal}>
          <View style={s.bar}>
            <Pressable onPress={() => shift(-1)} hitSlop={10} style={s.arrow}>
              <Text style={s.arrowText}>‹</Text>
            </Pressable>
            <Text style={s.month}>{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</Text>
            <Pressable onPress={() => shift(1)} hitSlop={10} style={s.arrow}>
              <Text style={s.arrowText}>›</Text>
            </Pressable>
          </View>
          <View style={s.week}>
            {DOW.map((d, i) => (
              <Text key={i} style={s.dow} maxFontSizeMultiplier={1.2} numberOfLines={1}>{d}</Text>
            ))}
          </View>
          {weeks.map((wk, w) => (
          <View key={w} style={s.week}>
            {wk.map((iso, i) => {
              if (!iso) return <View key={i} style={s.cell} />;
              const off = !!min && iso < min;
              const on = iso === value;
              return (
                <Pressable
                  key={i}
                  style={s.cell}
                  disabled={off}
                  onPress={() => {
                    onChange(iso);
                    onOpen(false);
                  }}
                >
                  <View style={[s.day, iso === today && !on && s.dayToday, on && s.dayOn]}>
                    <Text style={[s.dayText, on && { color: "#000" }, off && { opacity: 0.25 }]} maxFontSizeMultiplier={1.2} numberOfLines={1}>{Number(iso.slice(8))}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          ))}
          {value ? (
            <Pressable
              onPress={() => {
                onChange(undefined);
                onOpen(false);
              }}
              style={s.clear}
            >
              <Text style={s.clearText}>Clear date</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  field: { backgroundColor: C.card, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 11, borderWidth: 1, borderColor: "transparent" },
  label: { fontFamily: F.semi, fontSize: 12, color: C.sub },
  value: { fontFamily: F.semi, fontSize: 16, color: C.ink, marginTop: 2 },
  cal: { backgroundColor: C.card, borderRadius: 20, padding: 10, marginTop: 6 },
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4, marginBottom: 4 },
  arrow: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "#000" },
  arrowText: { fontFamily: F.bold, fontSize: 20, lineHeight: 22, color: C.teal },
  month: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  week: { flexDirection: "row" },
  dow: { flex: 1, minWidth: 0, textAlign: "center", fontFamily: F.semi, fontSize: 11, color: C.sub, paddingVertical: 6 },
  cell: { flex: 1, minWidth: 0, alignItems: "center", paddingVertical: 2, overflow: "hidden" },
  day: { width: "100%", maxWidth: 38, aspectRatio: 1, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  dayOn: { backgroundColor: C.teal },
  dayToday: { borderWidth: 1.5, borderColor: C.teal },
  dayText: { fontFamily: F.semi, fontSize: 15, color: C.ink },
  clear: { alignSelf: "center", padding: 8 },
  clearText: { fontFamily: F.semi, fontSize: 13, color: C.deep },
});
