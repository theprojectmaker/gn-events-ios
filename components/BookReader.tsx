import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, LayoutChangeEvent, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import type { Part } from "../data/siddur";
import { BOOK as K } from "../theme";
import { F } from "../theme";

const CHUNK = 30;
const PAD_X = 28;
const PAD_TOP = 44;
const PAD_BOTTOM = 46;

type Item =
  | { k: "title"; part: number; t: string; ht: string }
  | { k: "he"; part: number; h: string; note: boolean; first: boolean }
  | { k: "en"; part: number; e: string; last: boolean };

type Page = { idx: number[]; part: number; head: string };

function splitWords(text: string, max: number) {
  if (text.length <= max) return [text];
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(" ")) {
    if (cur && (cur + " " + w).length > max) {
      out.push(cur);
      cur = w;
    } else cur = cur ? cur + " " + w : w;
  }
  if (cur) out.push(cur);
  return out;
}

function buildItems(parts: Part[], english: boolean): Item[] {
  const out: Item[] = [];
  parts.forEach((p, pi) => {
    out.push({ k: "title", part: pi, t: p.t, ht: p.ht });
    for (const l of p.lines) {
      splitWords(l.h, 170).forEach((h, i) => out.push({ k: "he", part: pi, h, note: !!l.n, first: i === 0 }));
      if (english && l.e) {
        const pieces = splitWords(l.e, 260);
        pieces.forEach((e, i) => out.push({ k: "en", part: pi, e, last: i === pieces.length - 1 }));
      }
    }
  });
  return out;
}

const L1 = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"];
const L10 = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"];
const L100 = ["", "ק", "ר", "ש", "ת"];
export function heNum(n: number) {
  let s = "";
  let h = Math.floor(n / 100);
  n %= 100;
  while (h > 4) {
    s += "ת";
    h -= 4;
  }
  s += L100[h];
  s += n === 15 ? "טו" : n === 16 ? "טז" : L10[Math.floor(n / 10)] + L1[n % 10];
  return s.length === 1 ? s + "׳" : s.slice(0, -1) + "״" + s.slice(-1);
}

// Greedy fill; a section title always travels with the line after it.
function pack(items: Item[], heights: number[], H: number, complete: boolean): Page[] {
  const pages: Page[] = [];
  let cur: number[] = [];
  let used = 0;
  const headFor = (first: number) => {
    for (let i = first; i >= 0; i--) if (items[i].k === "title") return (items[i] as any).ht as string;
    return "";
  };
  const flush = () => {
    if (cur.length) pages.push({ idx: cur, part: items[cur[0]].part, head: headFor(cur[0]) });
    cur = [];
    used = 0;
  };
  // Until everything is measured, hold back the last item: a title needs the next item's height to
  // decide where it goes, and earlier pages must never shift once shown.
  const upto = complete ? heights.length : heights.length - 1;
  for (let i = 0; i < upto; i++) {
    const h = heights[i];
    const need = items[i].k === "title" && heights[i + 1] != null ? h + heights[i + 1] : h;
    if (cur.length && used + need > H) flush();
    cur.push(i);
    used += h;
  }
  if (complete) flush();
  return pages;
}

function Row({ item, size, english }: { item: Item; size: number; english: boolean }) {
  if (item.k === "title") {
    return (
      <View style={s.titleWrap}>
        <Text style={[s.titleHe, { fontSize: size + 3 }]}>{item.ht}</Text>
        {english ? <Text style={s.titleEn}>{item.t}</Text> : null}
        <View style={s.rule1} />
        <View style={s.rule2} />
      </View>
    );
  }
  if (item.k === "he") {
    return (
      <View style={{ paddingTop: item.first ? 7 : 0, paddingBottom: 2 }}>
        <Text
          selectable
          style={
            item.note
              ? [s.he, { fontSize: 14, lineHeight: 21, color: K.mute, textAlign: "right" }]
              : [s.he, { fontSize: size, lineHeight: size * 1.62 }]
          }
        >
          {item.h}
        </Text>
      </View>
    );
  }
  return (
    <View style={{ paddingBottom: item.last ? 12 : 0 }}>
      <Text style={s.en}>{item.e}</Text>
    </View>
  );
}

function Face({
  page,
  items,
  size,
  english,
  number,
  w,
  h,
  spine = true,
}: {
  page?: Page;
  items: Item[];
  size: number;
  english: boolean;
  number: number;
  w: number;
  h: number;
  spine?: boolean;
}) {
  return (
    <View style={[s.paper, { width: w, height: h }]}>
      <Text style={s.running} numberOfLines={1}>
        {page?.head ?? ""}
      </Text>
      <View style={{ paddingHorizontal: PAD_X, paddingTop: 16 }}>
        {page?.idx.map((i) => <Row key={i} item={items[i]} size={size} english={english} />)}
      </View>
      <Text style={s.number}>{heNum(number)}</Text>
      {spine ? (
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id="gutter" x1="1" y1="0" x2="0" y2="0">
              <Stop offset="0" stopColor="#000" stopOpacity={0.16} />
              <Stop offset="1" stopColor="#000" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={w - 34} y={0} width={34} height={h} fill="url(#gutter)" />
        </Svg>
      ) : null}
    </View>
  );
}

// ---- the page turn ----
// The leaf is cut into thin strips. A bend travels from the free edge (left) toward the spine
// (right): strips behind it are folded back over the page, strips ahead are still flat. Each frame
// the strips are laid out end to end along that bent line, squashed by how far they have turned,
// scaled a little for height above the page, and shaded. Only flat 2D pieces are drawn.
const STRIPS = 24;
const SAMPLES = 64;
const BEND = 0.55;
const EYE = 1500;

type StripTable = { x: number[]; sx: number[]; sy: number[]; front: number[]; shade: number[] };
type Turn = { strips: StripTable[]; foldX: number[]; lift: number[]; tilt: number[] };

function buildTurn(dir: "fwd" | "back", W: number): Turn {
  const sw = W / STRIPS;
  const strips: StripTable[] = Array.from({ length: STRIPS }, () => ({ x: [], sx: [], sy: [], front: [], shade: [] }));
  const foldX: number[] = [];
  const lift: number[] = [];
  const tilt: number[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const pin = i / SAMPLES;
    const P = dir === "fwd" ? pin : 1 - pin;
    let X = W;
    let Z = 0;
    let minX = W;
    let maxZ = 0;
    for (let k = 0; k < STRIPS; k++) {
      const u = (STRIPS - 1 - k) / (STRIPS - 1);
      const g = Math.min(1, Math.max(0, (P * (1 + BEND) - u) / BEND));
      const a = Math.PI * g * g * (3 - 2 * g);
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const zEnd = Z + sw * sn;
      const zMid = (Z + zEnd) / 2;
      const t = strips[k];
      t.x.push(X - sw);
      t.sx.push(Math.abs(c) < 0.02 ? (c < 0 ? -0.02 : 0.02) : c);
      t.sy.push(EYE / (EYE - zMid));
      t.front.push(c >= 0 ? 1 : 0);
      t.shade.push(0.4 * Math.pow(sn, 1.25));
      minX = Math.min(minX, X - sw * c, X);
      maxZ = Math.max(maxZ, zEnd);
      X -= sw * c;
      Z = zEnd;
    }
    foldX.push(minX);
    lift.push(maxZ);
    tilt.push(-2.4 * Math.sin(Math.PI * Math.min(1, Math.max(0, P))));
  }
  return { strips, foldX, lift, tilt };
}

type TurnAnim = {
  x: Animated.AnimatedInterpolation<number>;
  sx: Animated.AnimatedInterpolation<number>;
  sy: Animated.AnimatedInterpolation<number>;
  front: Animated.AnimatedInterpolation<number>;
  back: Animated.AnimatedInterpolation<number>;
  shade: Animated.AnimatedInterpolation<number>;
}[];

function Curl({
  p,
  dir,
  W,
  H,
  face,
}: {
  p: Animated.Value;
  dir: "fwd" | "back";
  W: number;
  H: number;
  face: (k: number) => React.ReactNode;
}) {
  const sw = W / STRIPS;
  const { anim, foldLeft, foldOpacity, tilt } = useMemo(() => {
    const turn = buildTurn(dir, W);
    const inputRange = Array.from({ length: SAMPLES + 1 }, (_, i) => i / SAMPLES);
    const ip = (out: number[]) => p.interpolate({ inputRange, outputRange: out });
    const anim: TurnAnim = turn.strips.map((t) => ({
      x: ip(t.x),
      sx: ip(t.sx),
      sy: ip(t.sy),
      front: ip(t.front),
      back: ip(t.front.map((f) => 1 - f)),
      shade: ip(t.shade),
    }));
    return {
      anim,
      foldLeft: ip(turn.foldX.map((x) => x - 64)),
      foldOpacity: ip(turn.lift.map((z) => Math.min(1, z / 40) * 0.9)),
      tilt: p.interpolate({ inputRange, outputRange: turn.tilt.map((d) => d.toFixed(2) + "deg") }),
    };
  }, [p, dir, W]);

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: W }, { rotate: tilt }, { translateX: -W }] }]}>
      <Animated.View style={{ position: "absolute", top: 0, width: 64, height: H, left: foldLeft, opacity: foldOpacity }}>
        <Svg width={64} height={H}>
          <Defs>
            <LinearGradient id="cast" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#000" stopOpacity={0} />
              <Stop offset="1" stopColor="#000" stopOpacity={0.34} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={64} height={H} fill="url(#cast)" />
        </Svg>
      </Animated.View>
      {anim.map((a, k) => (
        <Animated.View
          key={k}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: sw + 1.5,
            height: H,
            transform: [
              { translateX: a.x },
              { translateX: sw / 2 },
              { scaleX: a.sx },
              { translateX: -sw / 2 },
              { scaleY: a.sy },
            ],
          }}
        >
          <Animated.View style={[s.clip, { opacity: a.front }]}>
            <View style={{ position: "absolute", top: 0, left: -(W - (k + 1) * sw), width: W, height: H }}>{face(k)}</View>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#000", opacity: a.shade }]} />
          </Animated.View>
          <Animated.View style={[s.clip, { opacity: a.back, backgroundColor: K.back }]}>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#000", opacity: a.shade }]} />
          </Animated.View>
        </Animated.View>
      ))}
    </Animated.View>
  );
}

export function BookReader({
  parts,
  startPart,
  size,
  english,
  onPart,
}: {
  parts: Part[];
  startPart: number;
  size: number;
  english: boolean;
  onPart: (part: number) => void;
}) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onBox = (e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const pageW = Math.max(0, Math.min(box.w - 36, 560));
  const pageH = Math.max(0, box.h - 24);
  const textW = pageW - PAD_X * 2;
  const H = pageH - PAD_TOP - PAD_BOTTOM;

  const items = useMemo(() => buildItems(parts, english), [parts, english]);
  const [heights, setHeights] = useState<number[]>([]);
  const [cur, setCur] = useState(0);
  const target = useRef(startPart);
  const jumped = useRef(false);
  const ready = pageW > 0 && H > 100;

  // Any change to text size, translation or page size means re-measuring from the top.
  const sig = `${size}|${english}|${Math.round(textW)}|${Math.round(H)}|${items.length}`;
  useEffect(() => {
    setHeights([]);
    jumped.current = false;
  }, [sig]);

  const complete = heights.length === items.length && items.length > 0;
  const pages = useMemo(() => (ready ? pack(items, heights, H, complete) : []), [ready, items, heights, H, complete]);

  // Measure the next chunk off screen; the book is usable as soon as the first pages exist.
  const start = heights.length;
  const chunk = ready ? items.slice(start, start + CHUNK) : [];
  const buf = useRef<number[]>([]);
  const chunkKey = `${sig}|${start}`;
  const keyRef = useRef(chunkKey);
  keyRef.current = chunkKey;
  useEffect(() => {
    buf.current = [];
  }, [chunkKey]);
  const onItem = (key: string, i: number, hh: number) => {
    if (key !== keyRef.current) return;
    buf.current[i] = hh;
    let n = 0;
    for (let j = 0; j < chunk.length; j++) if (buf.current[j] !== undefined) n++;
    if (n === chunk.length) {
      const add = buf.current.slice(0, chunk.length);
      buf.current = [];
      setHeights((prev) => (prev.length === start ? [...prev, ...add] : prev));
    }
  };

  useEffect(() => {
    if (jumped.current || !pages.length) return;
    const ti = items.findIndex((it) => it.k === "title" && it.part === target.current);
    const pi = ti < 0 ? 0 : pages.findIndex((p) => p.idx.includes(ti));
    if (pi >= 0) {
      jumped.current = true;
      setCur(pi);
    }
  }, [pages, items]);

  useEffect(() => {
    const p = pages[cur];
    if (p && jumped.current) {
      target.current = p.part;
      onPart(p.part);
    }
  }, [cur, pages]);

  // ---- turning ----
  const p = useRef(new Animated.Value(0)).current;
  const pv = useRef(0);
  useEffect(() => {
    const id = p.addListener(({ value }) => (pv.current = value));
    return () => p.removeListener(id);
  }, [p]);
  const [flip, setFlip] = useState<null | "fwd" | "back">(null);
  const flipRef = useRef<null | "fwd" | "back">(null);
  const live = useRef({ cur: 0, count: 0, w: 0 });
  live.current = { cur, count: pages.length, w: pageW };

  const canGo = (dir: "fwd" | "back") =>
    dir === "fwd" ? live.current.cur < live.current.count - 1 : live.current.cur > 0;

  const settle = useCallback(
    (dir: "fwd" | "back", to: 0 | 1) => {
      Animated.timing(p, {
        toValue: to,
        duration: to === 1 ? 850 : 260,
        easing: to === 1 ? Easing.inOut(Easing.cubic) : Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(() => {
        if (to === 1) setCur((c) => c + (dir === "fwd" ? 1 : -1));
        p.setValue(0);
        flipRef.current = null;
        setFlip(null);
      });
    },
    [p],
  );

  const go = useCallback(
    (dir: "fwd" | "back") => {
      if (flipRef.current || !canGo(dir)) return;
      flipRef.current = dir;
      setFlip(dir);
      p.setValue(0);
      settle(dir, 1);
    },
    [p, settle],
  );

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderMove: (_, g) => {
        const dir = g.dx > 0 ? "fwd" : "back";
        if (!canGo(dir)) return;
        if (flipRef.current !== dir) {
          flipRef.current = dir;
          setFlip(dir);
        }
        p.setValue(Math.min(1, Math.abs(g.dx) / (live.current.w * 0.85)));
      },
      onPanResponderRelease: (_, g) => {
        const dir = flipRef.current;
        if (!dir) return;
        settle(dir, pv.current > 0.3 || Math.abs(g.vx) > 0.6 ? 1 : 0);
      },
      onPanResponderTerminate: () => {
        const dir = flipRef.current;
        if (dir) settle(dir, 0);
      },
    }),
  ).current;

  const face = (index: number) => (
    <Face page={pages[index]} items={items} size={size} english={english} number={index + 1} w={pageW} h={pageH} />
  );

  const base = flip === "fwd" ? cur + 1 : cur;
  const top = flip === "fwd" ? cur : flip === "back" ? cur - 1 : -1;
  const curlFace = useCallback(
    (k: number) => (
      <Face page={pages[top]} items={items} size={size} english={english} number={top + 1} w={pageW} h={pageH} spine={k <= 1} />
    ),
    [pages, top, items, size, english, pageW, pageH],
  );

  const total = complete ? pages.length : 0;

  return (
    <View style={s.root}>
      <View style={s.stage} onLayout={onBox} {...pan.panHandlers}>
        {ready && pages.length ? (
          <View style={{ width: pageW, height: pageH }}>
            <View style={[s.edge, { width: pageW, height: pageH, left: -5 }]} />
            <View style={[s.edge, { width: pageW, height: pageH, left: -2.5 }]} />
            {base >= 0 && base < pages.length ? <View style={s.lift}>{face(base)}</View> : null}
            {flip && top >= 0 && top < pages.length ? <Curl p={p} dir={flip} W={pageW} H={pageH} face={curlFace} /> : null}
            <Pressable style={[s.tap, { left: 0 }]} onPress={() => go("fwd")} accessibilityLabel="Next page" />
            <Pressable style={[s.tap, { right: 0 }]} onPress={() => go("back")} accessibilityLabel="Previous page" />
          </View>
        ) : (
          <Text style={s.wait}>{ready ? "Setting the pages…" : ""}</Text>
        )}

        {ready && chunk.length ? (
          <View key={chunkKey} pointerEvents="none" style={[s.measure, { width: textW }]}>
            {chunk.map((it, i) => (
              <View key={start + i} onLayout={(e) => onItem(chunkKey, i, e.nativeEvent.layout.height)}>
                <Row item={it} size={size} english={english} />
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View style={s.nav}>
        <Pressable onPress={() => go("fwd")} hitSlop={14} accessibilityLabel="Next page" style={cur >= pages.length - 1 && s.off}>
          <Text style={s.arrow}>‹</Text>
        </Pressable>
        <Text style={s.pageNo}>
          {pages.length ? heNum(cur + 1) : ""}
          {total ? `   ·   ${cur + 1} / ${total}` : ""}
        </Text>
        <Pressable onPress={() => go("back")} hitSlop={14} accessibilityLabel="Previous page" style={cur <= 0 && s.off}>
          <Text style={s.arrow}>›</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  wait: { fontFamily: F.he, color: K.mute, fontSize: 16 },
  edge: { position: "absolute", top: 3, backgroundColor: K.paper, borderWidth: StyleSheet.hairlineWidth, borderColor: "#B9BFC9", borderTopLeftRadius: 3, borderBottomLeftRadius: 3 },
  lift: {
    ...StyleSheet.absoluteFill,
    shadowColor: "#1A2233",
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  tap: { position: "absolute", top: 0, bottom: 0, width: "22%" },
  clip: { ...StyleSheet.absoluteFill, overflow: "hidden" },
  paper: { backgroundColor: K.paper, borderTopLeftRadius: 3, borderBottomLeftRadius: 3, overflow: "hidden" },
  running: { fontFamily: F.he, fontSize: 13, color: K.mute, textAlign: "center", paddingTop: 20, paddingHorizontal: PAD_X },
  number: { position: "absolute", bottom: 17, left: 0, right: 0, textAlign: "center", fontFamily: F.he, fontSize: 14, color: K.mute },
  measure: { position: "absolute", top: 0, left: 0, opacity: 0 },
  titleWrap: { alignItems: "center", paddingTop: 20, paddingBottom: 12 },
  titleHe: { fontFamily: F.he, color: K.rubric, textAlign: "center" },
  titleEn: { fontFamily: F.semi, fontSize: 11, letterSpacing: 1.6, color: K.mute, textTransform: "uppercase", marginTop: 3 },
  rule1: { width: 96, height: 1, backgroundColor: K.rubric, marginTop: 9, opacity: 0.8 },
  rule2: { width: 96, height: 1, backgroundColor: K.rubric, marginTop: 2, opacity: 0.8 },
  he: { fontFamily: F.he, color: K.ink, textAlign: "justify", writingDirection: "rtl" },
  en: { fontFamily: F.reg, fontSize: 13.5, lineHeight: 19, color: "#5B616B" },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 28, paddingBottom: 12 },
  arrow: { fontFamily: F.reg, fontSize: 40, lineHeight: 42, color: "#6B7280" },
  pageNo: { fontFamily: F.he, fontSize: 15, color: "#6B7280" },
  off: { opacity: 0.25 },
});
