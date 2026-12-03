import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, AppState, Dimensions, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookPart, BookReader, heNum } from "../../components/BookReader";
import { SafeBook } from "../../components/SafeBook";
import { DailyMishnah, loadMishnah, titleOf } from "../../data/mishnah";
import { chanukahCandlesNow, currentPrayer, hallelToday } from "../../data/prayer";
import { HE_SERVICE, NUSACHOT, book, savePlace, setSiddur, useSiddur } from "../../data/siddur";
import { BOOK as K, C, F, R } from "../../theme";

const HANDLE = 42;
const ROW = 56;
const NUSACH_ROW = 64;
const SIZE = 26;

// The prayer for right now is the book. Everything else is in a panel at the bottom.
// Anything that goes wrong while building the screen is shown on the screen, never an empty page.
export default function Siddur() {
  return (
    <SafeBook>
      <SiddurBody />
    </SafeBook>
  );
}

function SiddurBody() {
  const { nusach, place, loaded } = useSiddur();
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(() => new Date());
  const [picked, setPicked] = useState<string>();
  const [open, setOpen] = useState(false);
  const stamp = useRef(Date.now());

  // Two views: the prayers, and the day's Mishnah (the banner opens straight onto it).
  const { view: viewParam, n: viewTick } = useLocalSearchParams<{ view?: string; n?: string }>();
  const [view, setView] = useState<"tefila" | "mishnayot">("tefila");
  useEffect(() => {
    if (viewParam === "mishnayot") setView("mishnayot");
  }, [viewParam, viewTick]);
  const [mishnah, setMishnah] = useState<DailyMishnah | null | undefined>(undefined);
  useEffect(() => {
    if (view === "mishnayot" && !mishnah) loadMishnah().then(setMishnah);
  }, [view]);
  const mParts = useMemo<BookPart[]>(
    () =>
      mishnah
        ? [
            { t: "Mishnah of the day", ht: "משנה יומית", hs: "", es: "", lines: [], big: true },
            {
              t: titleOf(mishnah),
              ht: mishnah.heRef,
              hs: "",
              es: "",
              lines: [
                ...mishnah.he.flatMap((h, i) => [{ h: `משנה ${heNum(i + 1)}`, n: 1 as const }, { h }]),
                { h: "הטקסט: משנה תורת אמת (CC BY-NC), דרך ספריא. התרגום לתצוגה המקדימה: Dr. Joshua Kulp (CC BY)", n: 1 as const },
              ],
            },
          ]
        : [],
    [mishnah],
  );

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

  const tefila = view === "tefila";
  return (
    <View ref={root} onLayout={measure} style={s.screen}>
      <View style={[s.modes, { paddingTop: insets.top + 8 }]}>
        {(["mishnayot", "tefila"] as const).map((v) => (
          <Pressable key={v} onPress={() => setView(v)} hitSlop={8} accessibilityRole="button" accessibilityState={{ selected: view === v }}>
            <Text style={[s.mode, view === v && s.modeOn]}>{v === "tefila" ? "תפילה" : "משניות"}</Text>
          </Pressable>
        ))}
      </View>
      <View style={[s.book, { marginBottom: tefila ? reserve + HANDLE : reserve }]}>
        {!tefila ? (
          mishnah ? (
            <SafeBook><BookReader
              key={`mishnah.${mishnah.date}`}
              parts={mParts}
              cacheKey={`mishnah.${mishnah.date}`}
              startItem={0}
              size={SIZE}
              head="משנה יומית"
              flat
              onItem={() => {}}
            /></SafeBook>
          ) : (
            <View style={s.msg}>
              <Text style={s.msgText}>{mishnah === null ? "לא ניתן לטעון את המשנה. בדקו חיבור לאינטרנט." : "טוען…"}</Text>
              {mishnah === null ? (
                <Pressable onPress={() => { setMishnah(undefined); loadMishnah().then(setMishnah); }} style={s.retry}>
                  <Text style={s.retryText}>נסו שוב</Text>
                </Pressable>
              ) : null}
            </View>
          )
        ) : loaded ? (
          <SafeBook><BookReader
            key={`${nusach}.${sv.id}`}
            parts={parts}
            cacheKey={`${nusach}.${sv.id}`}
            startItem={place[`${nusach}.${sv.id}.v2`] ?? 0}
            size={SIZE}
            head={`${HE_SERVICE[sv.id] ?? sv.label} · ${NUSACHOT.find((n) => n.id === nusach)!.label}`}
            flat
            onItem={(i) => savePlace(`${nusach}.${sv.id}.v2`, i)}
          /></SafeBook>
        ) : null}
      </View>

      {tefila ? (
      <Animated.View style={[s.panel, open && s.panelOpen, { bottom: reserve, height: h }]}>
        <Pressable style={s.handle} onPress={() => toggle(!open)} accessibilityRole="button" accessibilityLabel="Other prayers">
          <Text style={s.handleText}>{open ? "סגור  ⌄" : "תפילות נוספות  ⌃"}</Text>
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
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: K.paper },
  modes: { flexDirection: "row", justifyContent: "flex-end", gap: 22, paddingHorizontal: 22, paddingBottom: 6, backgroundColor: K.paper },
  mode: { fontFamily: F.he, fontSize: 19, color: C.sub, paddingBottom: 3, borderBottomWidth: 2, borderBottomColor: "transparent" },
  modeOn: { color: C.ink, borderBottomColor: C.teal },
  msg: { flex: 1, borderRadius: 26, backgroundColor: C.card, alignItems: "center", justifyContent: "center", gap: 14, padding: 24 },
  msgText: { fontFamily: F.he, fontSize: 18, color: C.sub, textAlign: "center" },
  retry: { backgroundColor: C.teal, borderRadius: R.pill, paddingHorizontal: 20, paddingVertical: 9 },
  retryText: { fontFamily: F.he, fontSize: 17, color: "#000" },
  book: { flex: 1 },
  panel: { position: "absolute", left: 0, right: 0, overflow: "hidden", backgroundColor: K.paper },
  panelOpen: { left: 10, right: 10, backgroundColor: "#141C1E", borderRadius: 26, borderWidth: 1, borderColor: C.line },
  handle: { height: HANDLE, alignItems: "center", justifyContent: "center" },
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
