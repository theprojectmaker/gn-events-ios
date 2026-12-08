import { Pressable, StyleSheet, Text, View } from "react-native";
import { C, F, R } from "../theme";

// Tap-to-pick time: hours, minutes, AM/PM. Stores the time the way flyers write it ("7:30 PM").
const HOURS = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];
const MINS = ["00", "15", "30", "45"];

export function parseTime(t?: string): { h: number; m: string; pm: boolean } | null {
  const x = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec((t ?? "").trim());
  if (!x) return null;
  const h = Number(x[1]);
  if (h < 1 || h > 12) return null;
  return { h, m: x[2] ?? "00", pm: x[3] ? x[3].toLowerCase() === "pm" : h < 7 || h === 12 };
}
const fmt = (h: number, m: string, pm: boolean) => `${h}:${m} ${pm ? "PM" : "AM"}`;

export function TimePick({ label, value, onChange, open, onOpen, clearable }: { label: string; value?: string; onChange: (v: string | undefined) => void; open: boolean; onOpen: (o: boolean) => void; clearable?: boolean }) {
  const cur = parseTime(value) ?? { h: 7, m: "30", pm: true };
  const set = (p: Partial<typeof cur>) => {
    const n = { ...cur, ...p };
    onChange(fmt(n.h, n.m, n.pm));
  };
  return (
    <View>
      <Pressable style={[s.field, open && { borderColor: C.teal }]} onPress={() => onOpen(!open)} accessibilityRole="button">
        <Text style={s.label}>{label}</Text>
        <Text style={[s.value, !value && { color: C.sub }]}>{value || "Choose a time"}</Text>
      </Pressable>
      {open ? (
        <View style={s.panel}>
          {[HOURS.slice(0, 6), HOURS.slice(6)].map((row, r) => (
          <View key={r} style={s.row}>
            {row.map((h) => (
              <Pressable key={h} style={[s.chip, value && cur.h === h && s.on]} onPress={() => set({ h, pm: h === 12 || h < 7 ? true : cur.pm })}>
                <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[s.chipText, value && cur.h === h && s.onText]}>{h}</Text>
              </Pressable>
            ))}
          </View>
          ))}
          <View style={s.row}>
            {MINS.map((m) => (
              <Pressable key={m} style={[s.chip, s.wide, value && cur.m === m && s.on]} onPress={() => set({ m })}>
                <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[s.chipText, value && cur.m === m && s.onText]}>:{m}</Text>
              </Pressable>
            ))}
          </View>
          <View style={s.row}>
            {[false, true].map((pm) => (
              <Pressable key={String(pm)} style={[s.chip, s.wide, value && cur.pm === pm && s.on]} onPress={() => set({ pm })}>
                <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[s.chipText, value && cur.pm === pm && s.onText]}>{pm ? "PM" : "AM"}</Text>
              </Pressable>
            ))}
            <Pressable style={[s.chip, s.wide, s.done]} onPress={() => (value ? onOpen(false) : (set({}), onOpen(false)))}>
              <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[s.chipText, { color: "#000" }]}>Done</Text>
            </Pressable>
          </View>
          {clearable && value ? (
            <Pressable onPress={() => (onChange(undefined), onOpen(false))} style={{ alignSelf: "center", padding: 6 }}>
              <Text style={s.clear}>No end time</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  field: { backgroundColor: C.card, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderColor: C.card },
  label: { fontFamily: F.semi, fontSize: 12, color: C.sub },
  value: { fontFamily: F.bold, fontSize: 17, color: C.ink, marginTop: 2 },
  panel: { backgroundColor: C.card, borderRadius: 18, padding: 12, marginTop: 8, gap: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  row: { flexDirection: "row", gap: 6 },
  chip: { flex: 1, minWidth: 0, alignItems: "center", paddingVertical: 10, borderRadius: R.pill, backgroundColor: "#16262A" },
  wide: {},
  on: { backgroundColor: C.teal },
  done: { backgroundColor: C.deep },
  chipText: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  onText: { color: "#000" },
  clear: { fontFamily: F.semi, fontSize: 13, color: C.sub },
});
