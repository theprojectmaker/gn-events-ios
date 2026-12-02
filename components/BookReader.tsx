import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, LayoutChangeEvent, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import type { Part } from "../data/siddur";
import { BOOK as K, F } from "../theme";

const CHUNK = 80;
const PAD_X = 30;

export type BookPart = Part & { big?: boolean };

type Item =
  | { k: "title"; part: number; ht: string; big: boolean }
  | { k: "he"; part: number; h: string; note: boolean; first: boolean };

type Page = { idx: number[]; part: number };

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

function buildItems(parts: BookPart[]): Item[] {
  const out: Item[] = [];
  parts.forEach((p, pi) => {
    out.push({ k: "title", part: pi, ht: p.ht, big: !!p.big });
    for (const l of p.lines) {
      splitWords(l.h, 170).forEach((h, i) => out.push({ k: "he", part: pi, h, note: !!l.n, first: i === 0 }));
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
  const flush = () => {
    if (cur.length) pages.push({ idx: cur, part: items[cur[0]].part });
    cur = [];
    used = 0;
  };
  // Until everything is measured, hold back the last item: a title needs the next item's height to
  // decide where it goes, and earlier pages must never shift once shown.
  const upto = complete ? heights.length : heights.length - 1;
  for (let i = 0; i < upto; i++) {
    const h = heights[i];
    const it = items[i];
    const need = it.k === "title" && heights[i + 1] != null ? h + heights[i + 1] : h;
    if (cur.length && (used + need > H || (it.k === "title" && it.big))) flush();
    cur.push(i);
    used += h;
  }
  if (complete) flush();
  return pages;
}

function Row({ item, size }: { item: Item; size: number }) {
  if (item.k === "title") {
    return (
      <View style={{ alignItems: "center", paddingTop: item.big ? 40 : 22, paddingBottom: item.big ? 18 : 10 }}>
        <Text style={[s.title, { fontSize: item.big ? size + 18 : size + 4 }]}>{item.ht}</Text>
      </View>
    );
  }
  return (
    <View style={{ paddingTop: item.first ? 6 : 0, paddingBottom: 2 }}>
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

type Dim = { w: number; h: number; top: number; bottom: number };

function Face({
  page,
  items,
  size,
  number,
  dim,
  contents,
  spine = true,
}: {
  page?: Page;
  items: Item[];
  size: number;
  number: number;
  dim: Dim;
  contents?: ReactNode;
  spine?: boolean;
}) {
  const { w, h, top, bottom } = dim;
  return (
    <View style={{ width: w, height: h, backgroundColor: K.paper, overflow: "hidden" }}>
      {contents ? (
        <View style={{ flex: 1, paddingTop: top, paddingBottom: bottom }}>{contents}</View>
      ) : (
        <>
          <View style={{ paddingHorizontal: PAD_X, paddingTop: top }}>
            {page?.idx.map((i) => <Row key={i} item={items[i]} size={size} />)}
          </View>
          <Text style={[s.number, { bottom: 14 }]}>{heNum(number)}</Text>
          <Text style={s.toc}>תוכן</Text>
        </>
      )}
      {spine ? (
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id="gutter" x1="1" y1="0" x2="0" y2="0">
              <Stop offset="0" stopColor="#000" stopOpacity={0.1} />
              <Stop offset="1" stopColor="#000" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={w - 26} y={0} width={26} height={h} fill="url(#gutter)" />
        </Svg>
      ) : null}
    </View>
  );
}

// ---- the page turn ----
// The leaf is cut into thin strips. A bend travels from the free edge (left) toward the spine
// (right): strips behind it are folded back over the page, strips ahead are still flat. Each frame
// the strips are laid out end to end along that bent line, squashed by how far they have turned,
// scaled a little for height above the page, and shaded like a cylinder. Only flat 2D pieces are drawn.
const STRIPS = 28;
const SAMPLES = 72;
const BEND = 0.6;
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
      t.shade.push(0.34 * Math.pow(sn, 1.3));
      minX = Math.min(minX, X - sw * c, X);
      maxZ = Math.max(maxZ, zEnd);
      X -= sw * c;
      Z = zEnd;
    }
    foldX.push(minX);
    lift.push(maxZ);
    tilt.push(-2 * Math.sin(Math.PI * Math.min(1, Math.max(0, P))));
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
  face: (k: number) => ReactNode;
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
      foldLeft: ip(turn.foldX.map((x) => x - 70)),
      foldOpacity: ip(turn.lift.map((z) => Math.min(1, z / 40) * 0.9)),
      tilt: p.interpolate({ inputRange, outputRange: turn.tilt.map((d) => d.toFixed(2) + "deg") }),
    };
  }, [p, dir, W]);

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: W }, { rotate: tilt }, { translateX: -W }] }]}>
      <Animated.View style={{ position: "absolute", top: 0, width: 70, height: H, left: foldLeft, opacity: foldOpacity }}>
        <Svg width={70} height={H}>
          <Defs>
            <LinearGradient id="cast" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#000" stopOpacity={0} />
              <Stop offset="1" stopColor="#000" stopOpacity={0.3} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={70} height={H} fill="url(#cast)" />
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

// The book: page 0 is the contents page, then the pages of one service, full screen.
export function BookReader({
  parts,
  startPart,
  size,
  contents,
  onPart,
  jumpTo,
}: {
  parts: BookPart[];
  startPart: number;
  size: number;
  contents: ReactNode;
  onPart: (part: number) => void;
  jumpTo?: { part: number; n: number };
}) {
  const insets = useSafeAreaInsets();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onBox = (e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const dim: Dim = { w: box.w, h: box.h, top: insets.top + 26, bottom: 52 };
  const textW = box.w - PAD_X * 2;
  const H = box.h - dim.top - dim.bottom;

  const items = useMemo(() => buildItems(parts), [parts]);
  const [heights, setHeights] = useState<number[]>([]);
  const [cur, setCur] = useState(0);
  const target = useRef(startPart);
  const jumped = useRef(false);
  const ready = box.w > 0 && H > 100;

  const sig = `${size}|${Math.round(textW)}|${Math.round(H)}|${items.length}`;
  useEffect(() => {
    setHeights([]);
    jumped.current = target.current <= 0;
  }, [sig]);

  const complete = heights.length === items.length;
  const text = useMemo(() => (ready && items.length ? pack(items, heights, H, complete) : []), [ready, items, heights, H, complete]);
  // page 0 = contents; text pages follow
  const count = 1 + text.length;

  // Measure the next chunk off screen; the book is usable as soon as the first pages exist.
  const start = heights.length;
  const chunk = ready && start < items.length ? items.slice(start, start + CHUNK) : [];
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

  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!jumpTo) return;
    target.current = jumpTo.part;
    jumped.current = false;
    setTick((t) => t + 1);
  }, [jumpTo?.n]);

  // Open on the section that was being read, or the one picked from the contents.
  useEffect(() => {
    if (jumped.current || !text.length) return;
    const ti = items.findIndex((it) => it.k === "title" && it.part === target.current);
    const pi = ti < 0 ? 0 : text.findIndex((p) => p.idx.includes(ti));
    if (pi >= 0) {
      jumped.current = true;
      setCur(pi + 1);
    }
  }, [text, items, tick]);

  useEffect(() => {
    const p = cur > 0 ? text[cur - 1] : undefined;
    if (p && jumped.current) {
      target.current = p.part;
      onPart(p.part);
    }
  }, [cur, text]);

  // ---- turning ----
  const p = useRef(new Animated.Value(0)).current;
  const pv = useRef(0);
  useEffect(() => {
    const id = p.addListener(({ value }) => (pv.current = value));
    return () => p.removeListener(id);
  }, [p]);
  const [flip, setFlip] = useState<null | "fwd" | "back">(null);
  const flipRef = useRef<null | "fwd" | "back">(null);
  const live = useRef({ cur: 0, count: 1, w: 0 });
  live.current = { cur, count, w: box.w };

  const canGo = (dir: "fwd" | "back") => (dir === "fwd" ? live.current.cur < live.current.count - 1 : live.current.cur > 0);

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

  const face = (index: number, spine = true) =>
    index === 0 ? (
      <Face items={items} size={size} number={0} dim={dim} contents={contents} spine={spine} />
    ) : (
      <Face page={text[index - 1]} items={items} size={size} number={index} dim={dim} spine={spine} />
    );

  const base = flip === "fwd" ? cur + 1 : cur;
  const top = flip === "fwd" ? cur : flip === "back" ? cur - 1 : -1;
  const curlFace = useCallback((k: number) => face(top, k <= 1), [top, text, items, size, dim.w, dim.h, dim.top, dim.bottom, contents]);

  return (
    <View style={s.stage} onLayout={onBox} {...pan.panHandlers}>
      {ready ? (
        <View style={{ width: box.w, height: box.h }}>
          {base >= 0 && base < count ? face(base) : null}
          {flip && top >= 0 && top < count ? <Curl p={p} dir={flip} W={box.w} H={box.h} face={curlFace} /> : null}
          <Pressable style={[s.tap, { left: 0, width: cur === 0 ? "14%" : "30%" }]} onPress={() => go("fwd")} accessibilityLabel="Next page" />
          <Pressable style={[s.tap, { right: 0, width: cur === 0 ? "14%" : "30%" }]} onPress={() => go("back")} accessibilityLabel="Previous page" />
          {cur > 0 ? <Pressable style={s.tocTap} onPress={() => setCur(0)} accessibilityLabel="Contents" /> : null}
        </View>
      ) : null}

      {ready && chunk.length ? (
        <View key={chunkKey} pointerEvents="none" style={[s.measure, { width: textW }]}>
          {chunk.map((it, i) => (
            <View key={start + i} onLayout={(e) => onItem(chunkKey, i, e.nativeEvent.layout.height)}>
              <Row item={it} size={size} />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  stage: { flex: 1, backgroundColor: K.paper, overflow: "hidden" },
  tap: { position: "absolute", top: 0, bottom: 0, width: "26%" },
  clip: { ...StyleSheet.absoluteFill, overflow: "hidden" },
  number: { position: "absolute", left: 0, right: 0, textAlign: "center", fontFamily: F.he, fontSize: 14, color: K.mute },
  toc: { position: "absolute", left: 24, bottom: 14, fontFamily: F.he, fontSize: 14, color: K.mute },
  tocTap: { position: "absolute", left: 0, bottom: 0, width: 90, height: 48 },
  measure: { position: "absolute", top: 0, left: 0, opacity: 0 },
  title: { fontFamily: F.heBold, color: K.ink, textAlign: "center" },
  he: { fontFamily: F.he, color: K.ink, textAlign: "justify", writingDirection: "rtl" },
});
