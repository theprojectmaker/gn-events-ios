import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, AppState, Dimensions, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookPart, BookReader } from "../../components/BookReader";
import { chanukahCandlesNow, currentPrayer, hallelToday } from "../../data/prayer";
import { HE_SERVICE, NUSACHOT, book, savePlace, setSiddur, useSiddur } from "../../data/siddur";
import { C, F, R } from "../../theme";

const HANDLE = 42;
const ROW = 56;
const NUSACH_ROW = 64;
const SIZE = 26;

// The prayer for right now is the book. Everything else is in a panel at the bottom.
export default function Siddur() {
  const { nusach, place, loaded } = useSiddur();
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(() => new Date());
  const [picked, setPicked] = useState<string>();
  const [open, setOpen] = useState(false);
  const stamp = useRef(Date.now());

  // Coming back to the app much later: go to the prayer for that time.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active" && Date.now() - stamp.current > 30 * 60000) {
        stamp.current = Date.now();
        setNow(new Date());
        setPicked(undefined);
      }
    });
    return () => sub.remove();
  }, []);

  const current = currentPrayer(now);
  const services = book(nusach).services;
  const sv = services.find((x) => x.id === (picked ?? current)) ?? services[0];

  const parts = useMemo<BookPart[]>(
    () => [{ t: sv.label, ht: HE_SERVICE[sv.id] ?? sv.label, hs: "", es: "", lines: [], big: true }, ...sv.parts],
    [nusach, sv.id],
  );

  // What can be prayed now besides the book: the other times of day, blessings, and holiday prayers.
  const others = services.filter((x) => {
    if (x.id === sv.id) return false;
    if (x.id === "hallel") return hallelToday(now);
    if (x.id === "chanukah") return chanukahCandlesNow(now);
    if (x.id === "bedtime") return current === "arvit";
    return true;
  });

  const panelH = HANDLE + NUSACH_ROW + others.length * ROW + 52;
  const h = useRef(new Animated.Value(HANDLE)).current;
  const toggle = (to: boolean) => {
    setOpen(to);
    Animated.timing(h, { toValue: to ? panelH : HANDLE, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  };

  // Keep clear of the tab bar, wherever it sits: measure how much room is already below this screen.
  const root = useRef<View>(null);
  const [below, setBelow] = useState(0);
  const measure = () =>
    root.current?.measureInWindow((_x, y, _w, hh) => setBelow(Math.max(0, Dimensions.get("window").height - (y + hh))));
  const need = Platform.OS === "web" ? Math.max(insets.bottom, 12) + 8 + 68 + 12 : insets.bottom + 49 + 16;
  const reserve = Math.max(0, need - below);

  return (
    <View ref={root} onLayout={measure} style={s.screen}>
      <View style={[s.book, { marginTop: insets.top + 6, marginBottom: reserve + HANDLE + 12 }]}>
        {loaded ? (
          <BookReader
            key={`${nusach}.${sv.id}`}
            parts={parts}
            cacheKey={`${nusach}.${sv.id}`}
            startItem={place[`${nusach}.${sv.id}.v2`] ?? 0}
            size={SIZE}
            head={`${HE_SERVICE[sv.id] ?? sv.label} · ${NUSACHOT.find((n) => n.id === nusach)!.label}`}
            onItem={(i) => savePlace(`${nusach}.${sv.id}.v2`, i)}
          />
        ) : null}
      </View>

      <Animated.View style={[s.panel, { bottom: reserve + 6, height: h }]}>
        <Pressable style={s.handle} onPress={() => toggle(!open)} accessibilityRole="button" accessibilityLabel="Other prayers">
          <View style={s.grab} />
          <Text style={s.handleText}>{open ? "סגור" : "תפילות נוספות"}</Text>
        </Pressable>
        <View style={s.nusach}>
          {NUSACHOT.map((n) => (
            <Pressable key={n.id} style={[s.nTab, n.id === nusach && s.nTabOn]} onPress={() => setSiddur({ nusach: n.id })}>
              <Text style={[s.nText, n.id === nusach && { color: "#000" }]}>{n.label}</Text>
            </Pressable>
          ))}
        </View>
        {others.map((x) => (
          <Pressable
            key={x.id}
            style={s.row}
            onPress={() => {
              setPicked(x.id);
              toggle(false);
            }}
          >
            {x.id === current ? (
              <View style={s.now}>
                <Text style={s.nowText}>עכשיו</Text>
              </View>
            ) : (
              <View />
            )}
            <Text style={s.he}>{HE_SERVICE[x.id] ?? x.label}</Text>
          </Pressable>
        ))}
        <Text style={s.credit}>הטקסט מבוסס על ספריא, באמצעות OnlineSiddur.com, בהרשאה</Text>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  book: { flex: 1, marginHorizontal: 10 },
  panel: { position: "absolute", left: 10, right: 10, backgroundColor: C.card, borderRadius: 26, overflow: "hidden", borderWidth: 1, borderColor: C.line },
  handle: { height: HANDLE, alignItems: "center", justifyContent: "center" },
  grab: { width: 38, height: 4, borderRadius: 2, backgroundColor: C.line, marginBottom: 3 },
  handleText: { fontFamily: F.he, fontSize: 15, color: C.sub },
  nusach: { height: NUSACH_ROW, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  nTab: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: R.pill, backgroundColor: "#182123" },
  nTabOn: { backgroundColor: C.teal },
  nText: { fontFamily: F.he, fontSize: 18, color: C.sub },
  row: { height: ROW, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  he: { fontFamily: F.he, fontSize: 24, color: C.ink },
  credit: { fontFamily: F.he, fontSize: 12, color: C.sub, textAlign: "center", paddingTop: 14 },
  now: { backgroundColor: C.teal, borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 3 },
  nowText: { fontFamily: F.he, fontSize: 14, color: "#000" },
});
