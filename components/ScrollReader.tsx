import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, Text, View, ViewToken } from "react-native";
import type { BookPart } from "./BookReader";
import type { LineMark, PartMark } from "../data/occasions";
import { BOOK as K, F } from "../theme";

// A plain, smooth scrolling prayer text. Replaces the page-flip book, which stuttered on phones.
type Run = { t: string; b?: boolean; s?: boolean };
type Item =
  | { k: "title"; ht: string; big: boolean; key: string; state?: "on" | "off"; sub?: string; minor?: boolean }
  | { k: "line"; runs: Run[]; note: boolean; key: string; mark?: LineMark; dim?: boolean };

function runsOf(h: string): Run[] {
  const out: Run[] = [];
  let b = false;
  let s = false;
  for (const piece of h.split(/(<\/?(?:b|small)>)/)) {
    if (piece === "<b>") b = true;
    else if (piece === "</b>") b = false;
    else if (piece === "<small>") s = true;
    else if (piece === "</small>") s = false;
    else if (piece) out.push({ t: piece, b, s });
  }
  return out;
}

const Row = memo(function Row({ item, size, ltr }: { item: Item; size: number; ltr: boolean }) {
  const dir = ltr ? s.ltr : s.rtl;
  if (item.k === "title" && item.minor) {
    return (
      <View style={[s.minorBox, item.state === "off" && s.dim]}>
        <Text style={[s.minor, { fontSize: size * 0.72 }]}>{item.ht}</Text>
      </View>
    );
  }
  if (item.k === "title") {
    return (
      <View style={[s.titleBox, item.big && { paddingTop: 30 }, item.state === "off" && s.dim]}>
        {item.state === "on" ? <Text style={s.tag}>אומרים היום</Text> : item.state === "off" ? <Text style={s.tagOff}>לא אומרים היום</Text> : null}
        <Text style={[s.title, { fontSize: item.big ? size * 1.6 : size * 0.95 }]}>{item.ht}</Text>
        {item.big ? null : <View style={s.rule} />}
        {item.sub ? <Text style={s.sub}>{item.sub}</Text> : null}
      </View>
    );
  }
  const m = item.mark;
  const hot = !!m?.on;
  const body = item.note ? (
    <Text style={[s.note, dir, { fontSize: size * 0.6, lineHeight: size * 0.95 }, hot && s.noteOn, m && { marginBottom: 0 }]}>{item.runs.map((r) => r.t).join("")}</Text>
  ) : (
    <Text style={[ltr ? s.en : s.he, dir, { fontSize: ltr ? size * 0.75 : size, lineHeight: ltr ? size * 1.15 : size * 1.55 }, hot && (ltr ? s.enBold : s.bold), m && { marginBottom: 0 }]}>
      {item.runs.map((r, i) => (
        <Text key={i} style={[r.b && (ltr ? s.enBold : s.bold), r.s && { fontSize: size * 0.7, color: K.mute }]}>
          {r.t}
        </Text>
      ))}
    </Text>
  );
  if (!m) return item.dim ? <View style={s.dim}>{body}</View> : body;
  // Said today: one box around the whole addition. Not today: grayed out.
  if (!hot) return <View style={[s.dim, { paddingBottom: m.last ? 10 : 6 }]}>{body}</View>;
  return (
    <View style={[s.box, m.first && s.boxFirst, m.last && s.boxLast]}>
      {m.first ? <Text style={[s.tag, { alignSelf: ltr ? "flex-start" : "flex-end" }]}>אומרים היום</Text> : null}
      {body}
    </View>
  );
});

export function ScrollReader({
  parts,
  startItem,
  size,
  head,
  ltr = false,
  onItem,
  marks,
  note,
  jump,
}: {
  parts: BookPart[];
  startItem: number;
  size: number;
  head: string;
  ltr?: boolean;
  onItem: (item: number) => void;
  marks?: PartMark[] | null;
  note?: string;
  jump?: { item: number; n: number };
}) {
  const items = useMemo(() => {
    const out: Item[] = [];
    parts.forEach((p, pi) => {
      const pm = marks?.[pi];
      const off = pm?.part === "off";
      out.push({ k: "title", ht: p.ht, big: !!p.big, key: `t${pi}`, state: pm?.part, sub: p.big && note ? note : undefined });
      p.lines.forEach((l, li) => {
        const key = `l${pi}.${li}`;
        if (HEAD.test(l.h)) out.push({ k: "title", ht: l.h.replace(HEAD, ""), big: false, minor: true, key, state: off ? "off" : undefined });
        else out.push({ k: "line", runs: l.n ? [{ t: l.h }] : runsOf(l.h), note: !!l.n, key, mark: off ? undefined : pm?.lines[li], dim: off });
      });
    });
    return out;
  }, [parts, marks, note]);
  // Read the saved place once. Later saves must not move the list while someone is scrolling.
  const [start] = useState(() => Math.min(Math.max(0, startItem), Math.max(0, items.length - 1)));
  const list = useRef<FlatList<Item>>(null);
  const [placed, setPlaced] = useState(start === 0);
  const save = useRef(onItem);
  useEffect(() => {
    save.current = onItem;
  }, [onItem]);

  // Jump back to where the reader left off, once the list has drawn.
  useEffect(() => {
    if (start === 0) return;
    const t = setTimeout(() => {
      list.current?.scrollToIndex({ index: start, animated: false, viewPosition: 0 });
      setPlaced(true);
    }, 60);
    return () => clearTimeout(t);
  }, [start]);

  // Remember the top line, but only write it once scrolling has settled.
  const top = useRef(start);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onView = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable && v.index != null);
    if (first?.index == null || first.index === top.current) return;
    top.current = first.index;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save.current(top.current), 1200);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      save.current(top.current);
    },
    []
  );

  // The contents list asked to go somewhere.
  useEffect(() => {
    if (!jump) return;
    const index = Math.min(Math.max(0, jump.item), items.length - 1);
    list.current?.scrollToIndex({ index, animated: false, viewPosition: 0 });
    top.current = index;
    save.current(index);
  }, [jump, items.length]);

  const render = useCallback(({ item }: { item: Item }) => <Row item={item} size={size} ltr={ltr} />, [size, ltr]);

  return (
    <View style={s.wrap}>
      <Text style={s.head} numberOfLines={1}>
        {head}
      </Text>
      <FlatList
        ref={list}
        data={items}
        renderItem={render}
        keyExtractor={(i) => i.key}
        initialNumToRender={Math.min(items.length, start + 20)}
        maxToRenderPerBatch={20}
        updateCellsBatchingPeriod={30}
        windowSize={21}
        onViewableItemsChanged={onView}
        viewabilityConfig={VIEW}
        onScrollToIndexFailed={(e) => {
          list.current?.scrollToOffset({ offset: e.averageItemLength * e.index, animated: false });
          setTimeout(() => list.current?.scrollToIndex({ index: e.index, animated: false }), 120);
        }}
        contentContainerStyle={s.content}
        style={{ opacity: placed ? 1 : 0 }}
        showsVerticalScrollIndicator
        indicatorStyle="white"
        decelerationRate="normal"
      />
    </View>
  );
}

const HEAD = /^\s*#{2,}\s*/;

// Every section and its small headings, with where each starts in the list.
export function contentsOf(parts: BookPart[]) {
  const out: { label: string; item: number; part: number; minor: boolean }[] = [];
  let n = 0;
  parts.forEach((p, pi) => {
    if (!p.big) out.push({ label: p.ht || p.t, item: n, part: pi, minor: false });
    n++;
    p.lines.forEach((l) => {
      if (HEAD.test(l.h)) out.push({ label: l.h.replace(HEAD, ""), item: n, part: pi, minor: true });
      n++;
    });
  });
  return out;
}

const VIEW = { itemVisiblePercentThreshold: 50, minimumViewTime: 250 };

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: K.paper },
  head: { fontFamily: F.semi, fontSize: 12, color: K.mute, textAlign: "center", paddingVertical: 8, letterSpacing: 0.5 },
  content: { paddingHorizontal: 22, paddingBottom: 160 },
  titleBox: { alignItems: "center", paddingTop: 22, paddingBottom: 10 },
  title: { fontFamily: F.heBold, color: K.accent, textAlign: "center" },
  rule: { width: 36, height: 2, borderRadius: 1, backgroundColor: K.accent, opacity: 0.4, marginTop: 8 },
  rtl: { textAlign: "right", writingDirection: "rtl" },
  ltr: { textAlign: "left", writingDirection: "ltr" },
  he: { fontFamily: F.he, color: K.ink, marginBottom: 10 },
  bold: { fontFamily: F.heBold },
  en: { fontFamily: F.reg, color: K.ink, marginBottom: 10 },
  enBold: { fontFamily: F.bold },
  note: { fontFamily: F.reg, color: K.mute, marginBottom: 8, fontStyle: "italic" },
  noteOn: { fontFamily: F.bold, color: K.accent, fontStyle: "normal" },
  dim: { opacity: 0.3 },
  box: { borderLeftWidth: 1.5, borderRightWidth: 1.5, borderColor: K.accent, backgroundColor: "rgba(165,212,218,0.08)", paddingHorizontal: 12, paddingBottom: 6 },
  boxFirst: { borderTopWidth: 1.5, borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingTop: 8, marginTop: 4 },
  boxLast: { borderBottomWidth: 1.5, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, paddingBottom: 10, marginBottom: 12 },
  tag: { fontFamily: F.bold, fontSize: 10, letterSpacing: 0.8, color: "#000", backgroundColor: K.accent, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, overflow: "hidden", marginBottom: 6, alignSelf: "center" },
  tagOff: { fontFamily: F.semi, fontSize: 10, color: K.mute, marginBottom: 4 },
  minorBox: { alignItems: "center", paddingTop: 14, paddingBottom: 6 },
  minor: { fontFamily: F.heBold, color: K.accent, opacity: 0.85, textAlign: "center" },
  sub: { fontFamily: F.semi, fontSize: 12, color: K.accent, textAlign: "center", marginTop: 10, lineHeight: 18 },
});
