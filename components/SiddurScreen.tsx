import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Dimensions, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookPart, heNum } from "./BookReader";
import { SettingsButton } from "./Masthead";
import { contentsOf, ScrollReader } from "./ScrollReader";
import { SafeBook } from "./SafeBook";
import { DailyMishnah, loadMishnah, titleOf } from "../data/mishnah";
import { chanukahCandlesNow, currentPrayer, hallelToday } from "../data/prayer";
import { markParts, todayNote } from "../data/occasions";
import { HE_SERVICE, NUSACHOT, savePlace, setSiddur, useBook, useSiddur } from "../data/siddur";
import { TEXT_SIZE, usePrefs } from "../data/prefs";
import { BOOK as K, C, F, R } from "../theme";


type Open = null | { kind: "prayer"; id: string } | { kind: "mishnah" };

// The tab opens on a menu: pick a prayer (the one for right now is first), or the day's Mishnah.
export default function SiddurScreen() {
  return (
    <SafeBook>
      <SiddurBody />
    </SafeBook>
  );
}

function SiddurBody() {
  const { nusach, place, loaded } = useSiddur();
  const SIZE = TEXT_SIZE[usePrefs().textSize];
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(() => new Date());
  const [open, setOpen] = useState<Open>(null);
  const stamp = useRef(Date.now());

  // The Mishnah banner opens the tab straight onto the day's Mishnah.
  const { view: viewParam, n: viewTick } = useLocalSearchParams<{ view?: string; n?: string }>();
  useEffect(() => {
    if (viewParam === "mishnayot") setOpen({ kind: "mishnah" });
  }, [viewParam, viewTick]);

  const [mishnah, setMishnah] = useState<DailyMishnah | null | undefined>(undefined);
  useEffect(() => {
    if (open?.kind === "mishnah" && !mishnah) loadMishnah().then(setMishnah);
  }, [open?.kind]);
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

  // Coming back to the app much later: refresh which prayer is "now".
  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active" && Date.now() - stamp.current > 30 * 60000) {
        stamp.current = Date.now();
        setNow(new Date());
      }
    });
    return () => sub.remove();
  }, []);

  const current = currentPrayer(now);
  const { book: bk, failed, retry } = useBook(nusach);
  const services = useMemo(() => bk?.services ?? [], [bk]);
  // What can be prayed now: the prayer for this time first, then the rest that apply today.
  const list = useMemo(() => {
    const shown = services.filter((x) => {
      if (x.id === "hallel") return hallelToday(now);
      if (x.id === "chanukah") return chanukahCandlesNow(now);
      if (x.id === "bedtime") return current === "arvit";
      return true;
    });
    return [...shown.filter((x) => x.id === current), ...shown.filter((x) => x.id !== current)];
  }, [services, now, current]);

  // Keep clear of the tab bar, wherever it sits: measure how much room is already below this screen.
  const root = useRef<View>(null);
  const [below, setBelow] = useState(0);
  const measure = () =>
    root.current?.measureInWindow((_x, y, _w, hh) => setBelow(Math.max(0, Dimensions.get("window").height - (y + hh))));
  const need = Platform.OS === "web" ? Math.max(insets.bottom, 12) + 8 + 68 + 12 : insets.bottom + 49 + 16;
  const reserve = Math.max(0, need - below);

  const sv = open?.kind === "prayer" ? services.find((x) => x.id === open.id) : undefined;
  const parts = useMemo<BookPart[]>(
    () => (sv ? [{ t: sv.label, ht: HE_SERVICE[sv.id] ?? sv.label, hs: "", es: "", lines: [], big: true }, ...sv.parts] : []),
    [nusach, sv?.id],
  );
  // Day-only additions (Al Hanisim, Yaaleh Veyavo, ...): boxed when said today, grayed out when not.
  const marks = useMemo(() => (sv ? markParts(parts, sv.id, now) : null), [parts, sv, now]);
  const note = useMemo(() => (sv ? todayNote(sv.id, now) : ""), [sv, now]);
  const contents = useMemo(() => contentsOf(parts), [parts]);
  const [toc, setToc] = useState(false);
  const [jump, setJump] = useState<{ item: number; n: number } | undefined>(undefined);
  const go = (item: number) => {
    setToc(false);
    setJump((j) => ({ item, n: (j?.n ?? 0) + 1 }));
  };

  // ---- the book ----
  if (open) {
    return (
      <View ref={root} onLayout={measure} style={s.screen}>
        <View style={[s.bar, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={() => setOpen(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back to the menu">
            <Text style={s.back}>‹ תפריט</Text>
          </Pressable>
          {open.kind === "prayer" && contents.length > 1 ? (
            <Pressable onPress={() => setToc(true)} hitSlop={10} style={s.tocBtn} accessibilityRole="button" accessibilityLabel="Jump to a section">
              <Text style={s.tocBtnText}>☰ תוכן</Text>
            </Pressable>
          ) : null}
          <Text style={s.barTitle}>{open.kind === "mishnah" ? "משנה יומית" : HE_SERVICE[open.id] ?? open.id}</Text>
        </View>
        <Modal visible={toc} transparent animationType="slide" onRequestClose={() => setToc(false)}>
          <Pressable style={s.tocShade} onPress={() => setToc(false)} accessibilityLabel="Close" />
          <View style={[s.tocSheet, { paddingBottom: insets.bottom + 12 }]}>
            <View style={s.tocHead}>
              <Pressable onPress={() => setToc(false)} hitSlop={10} accessibilityRole="button">
                <Text style={s.back}>סגור</Text>
              </Pressable>
              <Text style={s.tocTitle}>תוכן · {open.kind === "prayer" ? HE_SERVICE[open.id] ?? open.id : ""}</Text>
            </View>
            <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
              {contents.map((c, i) => {
                const st = marks?.[c.part]?.part;
                return (
                  <Pressable key={i} style={[s.tocRow, c.minor && s.tocMinor, st === "off" && { opacity: 0.4 }]} onPress={() => go(c.item)} accessibilityRole="button">
                    {st === "on" && !c.minor ? <Text style={s.tocTag}>היום</Text> : <View />}
                    <Text style={[s.tocLabel, c.minor && s.tocLabelMinor]}>{c.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Modal>
        <View style={[s.book, { marginBottom: reserve }]}>
          {open.kind === "mishnah" ? (
            mishnah ? (
              <SafeBook>
                <ScrollReader key={`mishnah.${mishnah.date}`} parts={mParts} startItem={0} size={SIZE} head="משנה יומית" onItem={() => {}} />
              </SafeBook>
            ) : (
              <View style={s.msg}>
                <Text style={s.msgText}>{mishnah === null ? "לא ניתן לטעון את המשנה. בדקו חיבור לאינטרנט." : "טוען…"}</Text>
                {mishnah === null ? (
                  <Pressable
                    onPress={() => {
                      setMishnah(undefined);
                      loadMishnah().then(setMishnah);
                    }}
                    style={s.retry}
                  >
                    <Text style={s.retryText}>נסו שוב</Text>
                  </Pressable>
                ) : null}
              </View>
            )
          ) : loaded && sv ? (
            <SafeBook>
              <ScrollReader
                key={`${nusach}.${sv.id}`}
                parts={parts}
                startItem={place[`${nusach}.${sv.id}.v3`] ?? 0}
                size={SIZE}
                head={`${HE_SERVICE[sv.id] ?? sv.label} · ${NUSACHOT.find((n) => n.id === nusach)?.label ?? ""}`}
                onItem={(i) => savePlace(`${nusach}.${sv.id}.v3`, i)}
                marks={marks}
                note={note}
                jump={jump}
              />
            </SafeBook>
          ) : (
            <View style={s.msg}>
              <Text style={s.msgText}>טוען…</Text>
            </View>
          )}
        </View>
      </View>
    );
  }

  // ---- the menu ----
  return (
    <View ref={root} onLayout={measure} style={s.screen}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: reserve + 24, paddingHorizontal: 18 }}>
        <View style={s.topRow}>
          <SettingsButton />
          <Text style={[s.title, { flex: 1, marginBottom: 0 }]}>סידור</Text>
        </View>

        <View style={s.nusach}>
          {NUSACHOT.map((n) => (
            <Pressable key={n.id} style={[s.nTab, n.label.length > 6 && { flex: 1.6 }, n.id === nusach && s.nTabOn]} onPress={() => setSiddur({ nusach: n.id })}>
              <Text style={[s.nText, n.id === nusach && { color: "#000" }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{n.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={s.section}>תפילות</Text>
        <View style={s.card}>
          {!bk ? (
            <View style={s.wait}>
              <Text style={s.msgText}>{failed ? "צריך חיבור לאינטרנט כדי להוריד את הסידור בפעם הראשונה." : "מוריד את הסידור…"}</Text>
              {failed ? (
                <Pressable onPress={retry} style={s.retry}>
                  <Text style={s.retryText}>נסו שוב</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {list.map((x, i) => (
            <Pressable
              key={x.id}
              style={[s.row, i > 0 && s.rowLine]}
              onPress={() => setOpen({ kind: "prayer", id: x.id })}
              accessibilityRole="button"
            >
              {x.id === current ? (
                <View style={s.now}>
                  <Text style={s.nowText}>עכשיו</Text>
                </View>
              ) : (
                <Text style={s.chev}>‹</Text>
              )}
              <Text style={s.he}>{HE_SERVICE[x.id] ?? x.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={s.section}>לימוד</Text>
        <View style={s.card}>
          <Pressable style={s.row} onPress={() => setOpen({ kind: "mishnah" })} accessibilityRole="button">
            <Text style={s.chev}>‹</Text>
            <Text style={s.he}>משנה יומית</Text>
          </Pressable>
        </View>

        <Text style={s.credit}>הטקסט מבוסס על ספריא, באמצעות OnlineSiddur.com, בהרשאה</Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 18 },
  screen: { flex: 1, backgroundColor: K.paper },
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 22, paddingBottom: 8, backgroundColor: K.paper },
  back: { fontFamily: F.he, fontSize: 19, color: C.teal },
  barTitle: { fontFamily: F.he, fontSize: 19, color: C.ink },
  book: { flex: 1 },
  tocBtn: { backgroundColor: "#182123", borderRadius: R.pill, paddingHorizontal: 14, paddingVertical: 6 },
  tocBtnText: { fontFamily: F.he, fontSize: 16, color: C.teal },
  tocShade: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  tocSheet: { maxHeight: "75%", backgroundColor: "#141C1E", borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: C.line, paddingHorizontal: 18, paddingTop: 14 },
  tocHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  tocTitle: { fontFamily: F.heBold, fontSize: 20, color: C.ink },
  tocRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  tocMinor: { paddingVertical: 8, paddingRight: 18 },
  tocLabel: { fontFamily: F.he, fontSize: 20, color: C.ink, textAlign: "right" },
  tocLabelMinor: { fontSize: 16, color: C.sub },
  tocTag: { fontFamily: F.he, fontSize: 12, color: "#000", backgroundColor: C.teal, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" },
  title: { fontFamily: F.heBold, fontSize: 42, color: C.ink, textAlign: "right", marginBottom: 18 },
  nusach: { flexDirection: "row-reverse", gap: 2, padding: 4, borderRadius: R.pill, backgroundColor: "#141C1E", marginBottom: 6 },
  nTab: { flex: 1, minWidth: 0, alignItems: "center", paddingVertical: 8, borderRadius: R.pill },
  nTabOn: { backgroundColor: C.teal },
  nText: { fontFamily: F.he, fontSize: 16, color: C.sub },
  section: { fontFamily: F.he, fontSize: 15, color: C.sub, textAlign: "right", marginTop: 24, marginBottom: 8, paddingHorizontal: 6 },
  card: { backgroundColor: "#141C1E", borderRadius: 22, borderWidth: 1, borderColor: C.line, overflow: "hidden" },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 22 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  he: { fontFamily: F.he, fontSize: 25, color: C.ink },
  chev: { fontFamily: F.he, fontSize: 26, color: C.sub },
  now: { backgroundColor: C.teal, borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 3 },
  nowText: { fontFamily: F.he, fontSize: 14, color: "#000" },
  credit: { fontFamily: F.he, fontSize: 12, color: C.sub, textAlign: "center", marginTop: 28 },
  wait: { alignItems: "center", gap: 12, padding: 24 },
  msg: { flex: 1, borderRadius: 26, backgroundColor: C.card, alignItems: "center", justifyContent: "center", gap: 14, padding: 24 },
  msgText: { fontFamily: F.he, fontSize: 18, color: C.sub, textAlign: "center" },
  retry: { backgroundColor: C.teal, borderRadius: R.pill, paddingHorizontal: 20, paddingVertical: 9 },
  retryText: { fontFamily: F.he, fontSize: 17, color: "#000" },
});
