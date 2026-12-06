import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, Text, View, ViewToken } from "react-native";
import type { BookPart } from "./BookReader";
import { BOOK as K, F } from "../theme";

// A plain, smooth scrolling prayer text. Replaces the page-flip book, which stuttered on phones.
type Run = { t: string; b?: boolean; s?: boolean };
type Item = { k: "title"; ht: string; big: boolean; key: string } | { k: "line"; runs: Run[]; note: boolean; key: string };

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
  if (item.k === "title") {
    return (
      <View style={[s.titleBox, item.big && { paddingTop: 30 }]}>
        <Text style={[s.title, { fontSize: item.big ? size * 1.6 : size * 0.95 }]}>{item.ht}</Text>
        {item.big ? null : <View style={s.rule} />}
      </View>
    );
  }
  if (item.note) return <Text style={[s.note, dir, { fontSize: size * 0.6, lineHeight: size * 0.95 }]}>{item.runs.map((r) => r.t).join("")}</Text>;
  return (
    <Text style={[ltr ? s.en : s.he, dir, { fontSize: ltr ? size * 0.75 : size, lineHeight: ltr ? size * 1.15 : size * 1.55 }]}>
      {item.runs.map((r, i) => (
        <Text key={i} style={[r.b && (ltr ? s.enBold : s.bold), r.s && { fontSize: size * 0.7, color: K.mute }]}>
          {r.t}
        </Text>
      ))}
    </Text>
  );
});

export function ScrollReader({
  parts,
  startItem,
  size,
  head,
  ltr = false,
  onItem,
}: {
  parts: BookPart[];
  startItem: number;
  size: number;
  head: string;
  ltr?: boolean;
  onItem: (item: number) => void;
}) {
  const items = useMemo(() => {
    const out: Item[] = [];
    parts.forEach((p, pi) => {
      out.push({ k: "title", ht: p.ht, big: !!p.big, key: `t${pi}` });
      p.lines.forEach((l, li) => out.push({ k: "line", runs: l.n ? [{ t: l.h }] : runsOf(l.h), note: !!l.n, key: `l${pi}.${li}` }));
    });
    return out;
  }, [parts]);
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
});
