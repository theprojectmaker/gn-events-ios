import Ionicons from "@expo/vector-icons/Ionicons";
import { router, usePathname } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AppState, Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePrefs } from "../data/prefs";
import { markAnnouncementsSeen, useMissed } from "../data/seen";
import { useStore } from "../data/store";
import { useWelcomed } from "../data/welcome";
import { C, F, R } from "../theme";

const AWAY = 20 * 60 * 1000; // coming back after 20 minutes counts as opening the app again

const ago = (iso: string) => {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
  if (h < 1) return "Just now";
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "Yesterday" : `${d} days ago`;
};

// "You missed 3 announcements": slides up when the app opens and there's something new.
export function MissedSheet() {
  const { ready } = useStore();
  const missed = useMissed();
  const prefs = usePrefs();
  const welcomed = useWelcomed();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const [show, setShow] = useState(false);
  const [checkTick, setCheckTick] = useState(1); // >0 = should check on the next chance
  const leftAt = useRef(0);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "background") leftAt.current = Date.now();
      if (st === "active" && leftAt.current && Date.now() - leftAt.current > AWAY) setCheckTick((t) => t + 1);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!checkTick || !ready || !prefs.missedBanner || !welcomed) return;
    const t = setTimeout(() => {
      setCheckTick(0);
      if (missed.length && path !== "/news") setShow(true);
    }, 1400);
    return () => clearTimeout(t);
  }, [checkTick, ready, prefs.missedBanner, welcomed, missed.length, path]);

  const newest = missed.map((p) => p.createdAt).sort().pop();
  const close = () => {
    setShow(false);
    markAnnouncementsSeen(newest);
  };
  const go = (to: string) => {
    setShow(false);
    if (to !== "/news") markAnnouncementsSeen(newest);
    router.navigate(to as never);
  };
  const list = [...missed].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <Modal visible={show && list.length > 0} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <Pressable style={s.backdrop} onPress={close} accessibilityLabel="Close" />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 18 }]}>
        <View style={s.grab} />
        <View style={s.head}>
          <View style={s.badge}>
            <Ionicons name="megaphone" size={20} color="#000" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>
              {list.length} new announcement{list.length === 1 ? "" : "s"}
            </Text>
            <Text style={s.sub}>Since you last checked</Text>
          </View>
          <Pressable onPress={close} hitSlop={12} accessibilityLabel="Close">
            <Ionicons name="close" size={24} color={C.sub} />
          </Pressable>
        </View>
        <View style={s.list}>
          {list.slice(0, 3).map((p, i) => (
            <Pressable key={p.id} style={[s.row, i > 0 && s.rowLine]} onPress={() => go(`/post/${p.id}`)}>
              <View style={{ flex: 1 }}>
                <Text style={s.meta} numberOfLines={1}>
                  {[ago(p.createdAt), p.host].filter(Boolean).join(" · ")}
                </Text>
                <Text style={s.rowTitle} numberOfLines={2}>
                  {p.title}
                </Text>
                {p.body ? (
                  <Text style={s.body} numberOfLines={1}>
                    {p.body}
                  </Text>
                ) : null}
              </View>
              {p.image ? <Image source={{ uri: p.image }} style={s.thumb} /> : <Ionicons name="chevron-forward" size={18} color={C.sub} />}
            </Pressable>
          ))}
        </View>
        <Pressable style={s.main} onPress={() => go("/news")} accessibilityRole="button">
          <Text style={s.mainText}>{list.length > 3 ? `See all ${list.length}` : "Open announcements"}</Text>
        </Pressable>
        <Pressable onPress={close} style={s.later} accessibilityRole="button">
          <Text style={s.laterText}>Got it</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.6)" },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "#0B1214", borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 18, paddingTop: 10, borderWidth: 1, borderColor: C.line, borderBottomWidth: 0 },
  grab: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  badge: { width: 44, height: 44, borderRadius: 15, backgroundColor: C.coral, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: F.black, fontSize: 21, color: C.ink, letterSpacing: -0.3 },
  sub: { fontFamily: F.reg, fontSize: 13, color: C.sub },
  list: { backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.line, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  meta: { fontFamily: F.semi, fontSize: 12, color: C.coral },
  rowTitle: { fontFamily: F.bold, fontSize: 16, lineHeight: 20, color: C.ink, marginTop: 2 },
  body: { fontFamily: F.reg, fontSize: 13, color: C.sub, marginTop: 2 },
  thumb: { width: 50, height: 50, borderRadius: 12 },
  main: { backgroundColor: C.coral, borderRadius: R.pill, paddingVertical: 15, alignItems: "center", marginTop: 14 },
  mainText: { fontFamily: F.black, fontSize: 16, color: "#000" },
  later: { alignItems: "center", paddingVertical: 12 },
  laterText: { fontFamily: F.bold, fontSize: 15, color: C.sub },
});
