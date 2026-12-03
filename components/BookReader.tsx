import AsyncStorage from "@react-native-async-storage/async-storage";
import { ReactNode, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, LayoutChangeEvent, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { captureRef } from "react-native-view-shot";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import type { Part } from "../data/siddur";
import { BOOK as K, F } from "../theme";

const CHUNK = 80;
const PAD_X = 30;
const NATIVE = Platform.OS !== "web";

export type BookPart = Part & { big?: boolean };

type Item =
  | { k: "title"; part: number; ht: string; big: boolean }
  | { k: "he"; part: number; runs: Run[]; note: boolean; first: boolean };

type Page = { idx: number[]; part: number };

// A line is a few runs of text; <b> and <small> in the source become bold and small print.
type Run = { t: string; b?: boolean; s?: boolean };

function runsOf(h: string): Run[] {
  const out: Run[] = [];
  let b = false;
  let s = false;
  for (const piece of h.split(/(<\/?(?:b|small)>)/)) {
    if (piece === "<b>") b = true;
    else if (piece === "</b>") b = false;
    else if (piece === "<small>") s = true;
    else if (piece === "</small>") s = false;
    else if (piece) out.push({ t: piece, ...(b ? { b } : null), ...(s ? { s } : null) });
  }
  return out;
}

// Cut long lines into chunks at word breaks so a page can break inside them; styles carry across.
function splitRuns(runs: Run[], max: number): Run[][] {
  const chunks: Run[][] = [];
  let cur: Run[] = [];
  let len = 0;
  const push = (t: string, r: Run) => {
    const last = cur[cur.length - 1];
    if (last && !!last.b === !!r.b && !!last.s === !!r.s) last.t += t;
    else cur.push({ t, ...(r.b ? { b: true } : null), ...(r.s ? { s: true } : null) });
  };
  for (const r of runs) {
    for (const w of r.t.match(/[^ ]+ ?| /g) ?? []) {
      if (len > 0 && len + w.length > max) {
        chunks.push(cur);
        cur = [];
        len = 0;
      }
      push(w, r);
      len += w.length;
    }
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

function buildItems(parts: BookPart[]): Item[] {
  const out: Item[] = [];
  parts.forEach((p, pi) => {
    out.push({ k: "title", part: pi, ht: p.ht, big: !!p.big });
    for (const l of p.lines) {
      const runs: Run[] = l.n ? [{ t: l.h }] : runsOf(l.h);
      splitRuns(runs, 170).forEach((r, i) => out.push({ k: "he", part: pi, runs: r, note: !!l.n, first: i === 0 }));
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

function RowInner({ item, size }: { item: Item; size: number }) {
  if (item.k === "title") {
    return (
      <View style={{ alignItems: "center", paddingTop: item.big ? 40 : 22, paddingBottom: item.big ? 18 : 10 }}>
        <Text style={[s.title, { fontSize: item.big ? size + 18 : size + 4 }]}>{item.ht}</Text>
      </View>
    );
  }
  return (
    <View style={{ paddingTop: item.first ? 10 : 0, paddingBottom: 4 }}>
      <Text
        selectable
        style={
          item.note
            ? [s.he, { fontSize: 14, lineHeight: 21, color: K.mute, textAlign: "right" }]
            : [s.he, { fontSize: size, lineHeight: size * 1.75 }]
        }
      >
        {item.runs.map((r, i) =>
          r.b || r.s ? (
            <Text key={i} style={r.b ? s.bold : { fontSize: size * 0.64, color: K.mute }}>
              {r.t}
            </Text>
          ) : (
            r.t
          ),
        )}
      </Text>
    </View>
  );
}

const Row = memo(RowInner);

type Dim = { w: number; h: number; top: number; bottom: number };

function FaceInner({ page, items, size, number, dim, head }: { page?: Page; items: Item[]; size: number; number: number; dim: Dim; head: string }) {
  const { w, h, top } = dim;
  return (
    <View style={{ width: w, height: h, backgroundColor: K.paper, overflow: "hidden" }}>
      <View style={{ paddingHorizontal: PAD_X, paddingTop: top }}>
        {page?.idx.map((i) => <Row key={i} item={items[i]} size={size} />)}
      </View>
      <Text style={s.running} numberOfLines={1}>{head}</Text>
      <Text style={s.number}>{heNum(number)}</Text>
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id="gutter" x1="1" y1="0" x2="0" y2="0">
            <Stop offset="0" stopColor="#000" stopOpacity={0.35} />
            <Stop offset="1" stopColor="#000" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={w - 22} y={0} width={22} height={h} fill="url(#gutter)" />
      </Svg>
    </View>
  );
}

const Face = memo(FaceInner);

// ---- the page turn ----
// The leaf is cut into thin strips. A bend travels from the free edge (left) toward the spine
// (right): strips behind it are folded back over the page, strips ahead are still flat. Each
// strip's position, squash, lift and shade are laid out ahead of time for every point of the turn,
// so the animation only slides one number and runs entirely on the native side.
const STRIPS = 16;
const SAMPLES = 60;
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
      t.shade.push(0.13 * Math.pow(sn, 1.3));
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

function Curl({ p, dir, W, H, face, uri }: { p: Animated.Value; dir: "fwd" | "back"; W: number; H: number; face: () => ReactNode; uri?: string }) {
  const sw = W / STRIPS;
  const { anim, foldX, foldOpacity, tilt } = useMemo(() => {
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
      foldX: ip(turn.foldX.map((x) => x - 70)),
      foldOpacity: ip(turn.lift.map((z) => Math.min(1, z / 40) * 0.9)),
      tilt: p.interpolate({ inputRange, outputRange: turn.tilt.map((d) => d.toFixed(2) + "deg") }),
    };
  }, [p, dir, W]);

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: W }, { rotate: tilt }, { translateX: -W }] }]}>
      <Animated.View style={{ position: "absolute", top: 0, left: 0, width: 70, height: H, opacity: foldOpacity, transform: [{ translateX: foldX }] }}>
        <Svg width={70} height={H}>
          <Defs>
            <LinearGradient id="cast" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#000" stopOpacity={0} />
              <Stop offset="1" stopColor="#000" stopOpacity={0.6} />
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
            transform: [{ translateX: a.x }, { translateX: sw / 2 }, { scaleX: a.sx }, { translateX: -sw / 2 }, { scaleY: a.sy }],
          }}
        >
          <Animated.View style={[s.clip, { opacity: a.front }]}>
            <View style={s.clip} shouldRasterizeIOS renderToHardwareTextureAndroid>
              <View style={{ position: "absolute", top: 0, left: -(W - (k + 1) * sw), width: W, height: H }}>
                {uri ? <Image source={{ uri }} style={{ width: W, height: H }} resizeMode="stretch" fadeDuration={0} /> : face()}
              </View>
            </View>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: K.shade, opacity: a.shade }]} />
          </Animated.View>
          <Animated.View style={[s.clip, { opacity: a.back, backgroundColor: K.back }]}>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: K.shade, opacity: a.shade }]} />
          </Animated.View>
        </Animated.View>
      ))}
    </Animated.View>
  );
}

// An arrow that slides across the page in the direction you swipe to turn it.
function SwipeHint() {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.cubic), useNativeDriver: NATIVE }),
        Animated.delay(500),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: NATIVE }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  const x = t.interpolate({ inputRange: [0, 1], outputRange: [-70, 70] });
  const o = t.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] });
  return (
    <View pointerEvents="none" style={s.hint}>
      <Animated.Text style={[s.hintArrow, { opacity: o, transform: [{ translateX: x }] }]}>→</Animated.Text>
      <Text style={s.hintText}>החליקו ימינה להפוך דף</Text>
    </View>
  );
}

// One service as a book, full width. Remembers the exact page, and measures each page off screen.
export function BookReader({
  parts,
  cacheKey,
  startItem,
  size,
  head,
  flat,
  onItem,
}: {
  parts: BookPart[];
  cacheKey: string;
  startItem: number;
  size: number;
  head: string;
  flat?: boolean;
  onItem: (item: number) => void;
}) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onBox = (e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  // If the screen never reports its size (it has happened on a phone), fall back to the window's size.
  const win = useWindowDimensions();
  const [noBox, setNoBox] = useState(false);
  useEffect(() => {
    if (box.w > 0 && box.h > 100) {
      setNoBox(false);
      return;
    }
    const t = setTimeout(() => setNoBox(true), 2500);
    return () => clearTimeout(t);
  }, [box.w, box.h]);
  const bx = box.w > 0 && box.h > 100 ? box : noBox ? { w: win.width, h: Math.max(320, win.height - 300) } : box;
  const dim: Dim = { w: bx.w, h: bx.h, top: 50, bottom: 56 };
  const textW = bx.w - PAD_X * 2;
  const H = bx.h - dim.top - dim.bottom;

  const items = useMemo(() => buildItems(parts), [parts]);
  const [heights, setHeights] = useState<number[]>([]);
  const [cur, setCur] = useState(0);
  const [placed, setPlaced] = useState(false);
  const target = useRef(startItem);
  const ready = bx.w > 0 && H > 100;

  // New text size or page size: forget the measurements, but come back to the same place.
  const sig = `${size}|${Math.round(textW)}|${Math.round(H)}|${items.length}`;
  const storeKey = `gnevents.h.${cacheKey}.${sig}`;
  useEffect(() => {
    if (!ready) return;
    setHeights([]);
    setPlaced(false);
    let live = true;
    AsyncStorage.getItem(storeKey)
      .then((v) => {
        if (!live || !v) return;
        const h = JSON.parse(v) as number[];
        if (h.length === items.length) setHeights(h);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [sig, ready]);

  const complete = heights.length === items.length;
  const text = useMemo(() => (ready ? pack(items, heights, H, complete) : []), [ready, items, heights, H, complete]);
  const count = text.length;

  // measured pages are saved, so the next time the book opens at once
  useEffect(() => {
    if (complete && ready) AsyncStorage.setItem(storeKey, JSON.stringify(heights)).catch(() => {});
  }, [complete, ready]);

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
  const onChunkItem = (key: string, i: number, hh: number) => {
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

  // Open on the page that was being read; the page is not shown until it is found.
  useEffect(() => {
    if (placed || !count) return;
    // a saved place past the end of the text (or stale) must never leave the book empty
    const want = target.current < items.length ? target.current : 0;
    if (want <= 0) {
      setCur(0);
      setPlaced(true);
      return;
    }
    const pi = text.findIndex((pg) => pg.idx[pg.idx.length - 1] >= want);
    if (pi >= 0 && (pi < count - 1 || complete)) {
      setCur(pi);
      setPlaced(true);
    } else if (pi < 0 && complete) {
      setCur(0);
      setPlaced(true);
    }
  }, [text, placed, count, complete]);

  useEffect(() => {
    const pg = text[cur];
    if (pg && placed) {
      target.current = pg.idx[0];
      onItem(pg.idx[0]);
    }
  }, [cur, placed]);

  // ---- turning ----
  const p = useRef(new Animated.Value(0)).current;
  const pv = useRef(0);
  const [flip, setFlip] = useState<null | "fwd" | "back">(null);
  const flipRef = useRef<null | "fwd" | "back">(null);
  const live = useRef({ cur: 0, count: 0, w: 0 });
  live.current = { cur, count, w: bx.w };
  // If the pages cannot be set within nine seconds, show the plain text instead of an empty screen.
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (placed) {
      setStuck(false);
      return;
    }
    const t = setTimeout(() => setStuck(true), 9000);
    return () => clearTimeout(t);
  }, [placed, sig]);
  const [touched, setTouched] = useState(false);
  const [hint, setHint] = useState(false);

  // If the first page is left alone for 15 seconds, show how to turn it.
  useEffect(() => {
    if (!placed || touched || cur > 0) {
      setHint(false);
      return;
    }
    const t = setTimeout(() => setHint(true), 15000);
    return () => clearTimeout(t);
  }, [placed, touched, cur]);

  // A picture of each page once it is on screen: the page turn then slides one cheap picture
  // instead of redrawing the whole page for every strip.
  const faceRef = useRef<View>(null);
  const shots = useRef<Record<number, string>>({});
  useEffect(() => {
    shots.current = {};
  }, [sig]);
  useEffect(() => {
    if (!placed || flip || !ready || shots.current[cur] || !text[cur]) return;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const uri = await captureRef(faceRef, { format: "jpg", quality: 0.92, result: "tmpfile" });
        if (!alive) return;
        shots.current[cur] = uri;
        Image.prefetch(uri).catch(() => {});
      } catch {}
    }, 180);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [cur, placed, flip, ready, text]);

  const canGo = (dir: "fwd" | "back") => (dir === "fwd" ? live.current.cur < live.current.count - 1 : live.current.cur > 0);

  const settle = useCallback(
    (dir: "fwd" | "back", to: 0 | 1) => {
      Animated.timing(p, {
        toValue: to,
        duration: to === 1 ? 700 : 240,
        easing: to === 1 ? Easing.inOut(Easing.cubic) : Easing.out(Easing.cubic),
        useNativeDriver: NATIVE,
      }).start(() => {
        if (to === 1) setCur((c) => c + (dir === "fwd" ? 1 : -1));
        p.setValue(0);
        pv.current = 0;
        flipRef.current = null;
        setFlip(null);
      });
    },
    [p],
  );

  const go = useCallback(
    (dir: "fwd" | "back") => {
      setTouched(true);
      if (flipRef.current || !canGo(dir)) return;
      flipRef.current = dir;
      setFlip(dir);
      p.setValue(0);
      pv.current = 0;
      settle(dir, 1);
    },
    [p, settle],
  );

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderGrant: () => setTouched(true),
      onPanResponderMove: (_, g) => {
        const dir = g.dx > 0 ? "fwd" : "back";
        if (!canGo(dir)) return;
        if (flipRef.current !== dir) {
          flipRef.current = dir;
          setFlip(dir);
        }
        const v = Math.min(1, Math.abs(g.dx) / (live.current.w * 0.85));
        pv.current = v;
        p.setValue(v);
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

  const face = (index: number) => <Face page={text[index]} items={items} size={size} number={index + 1} dim={dim} head={head} />;
  const base = flip === "fwd" ? cur + 1 : cur;
  const top = flip === "fwd" ? cur : flip === "back" ? cur - 1 : -1;
  const curlFace = useCallback(() => face(top), [top, text, items, size, dim.w, dim.h, dim.top, dim.bottom, head]);

  if (stuck && !placed) {
    return (
      <ScrollView
        style={[s.stage, bx.h <= 100 && { flex: 0, height: Math.max(320, win.height - 300) }]}
        contentContainerStyle={{ paddingHorizontal: PAD_X, paddingTop: 20, paddingBottom: 80 }}
      >
        <Text style={s.diag}>
          {`עמוד ${Math.round(box.w)}×${Math.round(box.h)} · ${items.length} שורות · נמדדו ${heights.length}`}
        </Text>
        {items.map((it, i) => (
          <Row key={i} item={it} size={size} />
        ))}
      </ScrollView>
    );
  }

  return (
    <View style={[s.stage, flat && { borderRadius: 0 }, box.h <= 100 && noBox && { flex: 0, height: bx.h }]} onLayout={onBox} {...pan.panHandlers}>
      {ready && placed ? (
        <View style={{ width: bx.w, height: bx.h }}>
          {base >= 0 && base < count ? (
            <View ref={faceRef} collapsable={false} style={{ width: bx.w, height: bx.h }}>
              {face(base)}
            </View>
          ) : null}
          {flip && top >= 0 && top < count ? <Curl p={p} dir={flip} W={bx.w} H={bx.h} face={curlFace} uri={shots.current[top]} /> : null}
          <Pressable style={[s.tap, { left: 0 }]} onPress={() => go("fwd")} accessibilityLabel="Next page" />
          <Pressable style={[s.tap, { right: 0 }]} onPress={() => go("back")} accessibilityLabel="Previous page" />
          {hint && !flip ? <SwipeHint /> : null}
        </View>
      ) : null}

      {ready && chunk.length ? (
        <View key={chunkKey} pointerEvents="none" style={[s.measure, { width: textW }]}>
          {chunk.map((it, i) => (
            <View key={start + i} onLayout={(e) => onChunkItem(chunkKey, i, e.nativeEvent.layout.height)}>
              <Row item={it} size={size} />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  stage: { flex: 1, backgroundColor: K.paper, overflow: "hidden", borderRadius: 26 },
  tap: { position: "absolute", top: 0, bottom: 0, width: "30%" },
  clip: { ...StyleSheet.absoluteFill, overflow: "hidden" },
  number: { position: "absolute", left: 0, right: 0, bottom: 18, textAlign: "center", fontFamily: F.he, fontSize: 15, color: K.mute },
  running: { position: "absolute", top: 18, left: 0, right: 0, textAlign: "center", fontFamily: F.he, fontSize: 14, letterSpacing: 0.4, color: K.mute },
  measure: { position: "absolute", top: 0, left: 0, opacity: 0 },
  title: { fontFamily: F.heBold, color: K.accent, textAlign: "center" },
  he: { fontFamily: F.he, color: K.ink, textAlign: "right", writingDirection: "rtl" },
  bold: { fontFamily: F.heBold },
  diag: { fontFamily: F.he, fontSize: 11, color: K.mute, textAlign: "center", paddingBottom: 10 },
  hint: { position: "absolute", left: 0, right: 0, bottom: 90, alignItems: "center" },
  hintArrow: { fontFamily: F.bold, fontSize: 54, color: K.accent },
  hintText: { fontFamily: F.he, fontSize: 18, color: K.mute, marginTop: 2 },
});
