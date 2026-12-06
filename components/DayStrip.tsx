import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { zmanimFor } from "../data/schedule";
import { C, F } from "../theme";

// The seven days gnzmanim.com publishes, as a row of day buttons (like the site's own strip).
export function DayStrip({ days, value, onChange }: { days: string[]; value: string; onChange: (iso: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
      {days.map((iso, i) => {
        const d = new Date(iso + "T00:00:00");
        const on = iso === value;
        const z = zmanimFor(iso);
        const tag = z?.yomTov ?? (d.getDay() === 6 && z?.parsha ? z.parsha : "");
        return (
          <Pressable key={iso} onPress={() => onChange(iso)} style={[s.day, on && s.on]} accessibilityRole="button" accessibilityState={{ selected: on }}>
            <Text style={[s.dow, on && s.onSub]}>{i === 0 ? "Today" : d.getDay() === 6 ? "Shabbat" : d.toLocaleDateString("en-US", { weekday: "short" })}</Text>
            <Text style={[s.num, on && s.onText]}>{d.getDate()}</Text>
            <View style={{ height: 14, justifyContent: "center" }}>
              {tag ? (
                <Text style={[s.tag, on && s.onSub]} numberOfLines={1}>
                  {tag}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  row: { gap: 8, paddingRight: 8 },
  day: { width: 70, alignItems: "center", paddingVertical: 9, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  on: { backgroundColor: C.teal, borderColor: C.teal },
  dow: { fontFamily: F.semi, fontSize: 11, color: C.sub },
  num: { fontFamily: F.wide, fontSize: 20, color: C.ink, marginTop: 1 },
  tag: { fontFamily: F.semi, fontSize: 9.5, color: C.coral, paddingHorizontal: 4 },
  onText: { color: "#000" },
  onSub: { color: "#1d4a50" },
});
