import AsyncStorage from "@react-native-async-storage/async-storage";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, AppState, Easing, PanResponder, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isoDay } from "../data/posts";
import { getPrefs, prefsReady } from "../data/prefs";
import { DailyMishnah, loadMishnah, previewOf, titleOf } from "../data/mishnah";
import { C, F } from "../theme";
import { Glass } from "./Glass";

const SEEN = "gnevents.mishnah.seen";
const NATIVE = Platform.OS !== "web";

// "Mishnah of the day": drops in from the top once a day. Swipe it away, or tap it to read.
export function MishnahBanner() {
  const insets = useSafeAreaInsets();
  const [m, setM] = useState<DailyMishnah | null>(null);
  const [shown, setShown] = useState(false);
  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(-260)).current;
  const doneRef = useRef(false);

  const hide = useCallback(
    (dx: number, dy: number, then?: () => void) => {
      if (doneRef.current) return;
      doneRef.current = true;
      AsyncStorage.setItem(SEEN, isoDay(new Date())).catch(() => {});
      Animated.parallel([
        Animated.timing(x, { toValue: dx, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: NATIVE }),
        Animated.timing(y, { toValue: dy, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: NATIVE }),
      ]).start(() => {
        setShown(false);
        then?.();
      });
    },
    [x, y],
  );

  const show = useCallback(async () => {
    const today = isoDay(new Date());
    await prefsReady;
    if (!getPrefs().mishnahBanner) return;
    if ((await AsyncStorage.getItem(SEEN).catch(() => null)) === today) return;
    const got = await loadMishnah(today);
    if (!got) return;
    doneRef.current = false;
    x.setValue(0);
    y.setValue(-260);
    setM(got);
    setShown(true);
    setTimeout(
      () =>
        Animated.spring(y, { toValue: 0, damping: 16, stiffness: 150, mass: 0.9, useNativeDriver: NATIVE }).start(),
      700,
    );
    // leave on its own after half a minute so it never sits on top of the page
    setTimeout(() => hide(0, -260), 30000);
  }, [hide, x, y]);

  useEffect(() => {
    show();
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active" && !shown) show();
    });
    return () => sub.remove();
  }, []);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 || g.dy < -6,
      onPanResponderMove: (_, g) => {
        x.setValue(g.dx);
        y.setValue(Math.min(0, g.dy));
      },
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > 70 || g.dy < -40 || Math.abs(g.vx) > 0.8)
          hide(g.dx >= 0 ? 500 : -500, Math.min(0, g.dy));
        else
          Animated.parallel([
            Animated.spring(x, { toValue: 0, useNativeDriver: NATIVE }),
            Animated.spring(y, { toValue: 0, useNativeDriver: NATIVE }),
          ]).start();
      },
    }),
  ).current;

  if (!shown || !m) return null;
  const open = () => hide(0, -260, () => router.navigate({ pathname: "/siddur", params: { view: "mishnayot", n: String(Date.now()) } }));

  return (
    <View pointerEvents="box-none" style={[s.wrap, { top: insets.top + 8 }]}>
      <Animated.View style={{ transform: [{ translateX: x }, { translateY: y }] }} {...pan.panHandlers}>
        <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Mishnah of the day, tap to read">
          <Glass style={s.card}>
            <View style={s.top}>
              <Ionicons name="book" size={15} color={C.teal} />
              <Text style={s.eyebrow}>MISHNAH OF THE DAY</Text>
              <View style={{ flex: 1 }} />
              <Text style={s.he}>משנה יומית</Text>
            </View>
            <Text style={s.title}>{titleOf(m)}</Text>
            <Text style={s.preview} numberOfLines={2}>
              {previewOf(m)}
            </Text>
            <View style={s.bottom}>
              <Text style={s.hint}>Tap to read  ·  swipe to close</Text>
            </View>
          </Glass>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: "absolute", left: 12, right: 12, zIndex: 100 },
  card: { borderRadius: 26, padding: 16, overflow: "hidden" },
  top: { flexDirection: "row", alignItems: "center", gap: 7 },
  eyebrow: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.4, color: C.teal },
  he: { fontFamily: F.he, fontSize: 14, color: C.sub },
  title: { fontFamily: F.black, fontSize: 21, letterSpacing: -0.4, color: C.ink, marginTop: 8 },
  preview: { fontFamily: F.reg, fontSize: 14, lineHeight: 20, color: C.sub, marginTop: 4 },
  bottom: { marginTop: 10 },
  hint: { fontFamily: F.semi, fontSize: 12, color: C.deep },
});
