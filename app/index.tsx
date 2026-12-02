import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Link } from "expo-router";
import { EVENTS, EventCategory } from "../data/events";

const CATEGORIES: (EventCategory | "All")[] = [
  "All",
  "Library",
  "Community Center",
  "Synagogue",
  "School",
  "Town",
  "Business",
];

function formatDate(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export default function EventsList() {
  const [filter, setFilter] = useState<EventCategory | "All">("All");

  const events = useMemo(() => {
    const filtered =
      filter === "All" ? EVENTS : EVENTS.filter((e) => e.category === filter);
    return [...filtered].sort((a, b) => a.date.localeCompare(b.date));
  }, [filter]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipRow}
        contentContainerStyle={styles.chipRowContent}
      >
        {CATEGORIES.map((cat) => (
          <Pressable
            key={cat}
            onPress={() => setFilter(cat)}
            style={[styles.chip, filter === cat && styles.chipActive]}
          >
            <Text
              style={[styles.chipText, filter === cat && styles.chipTextActive]}
            >
              {cat}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <FlatList
        data={events}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>No events in this category yet.</Text>
        }
        renderItem={({ item }) => (
          <Link href={`/event/${item.id}`} asChild>
            <Pressable style={styles.card}>
              <View style={styles.dateBlock}>
                <Text style={styles.dateText}>{formatDate(item.date)}</Text>
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardMeta}>
                  {item.time} · {item.location}
                </Text>
                <Text style={styles.cardCategory}>{item.category}</Text>
              </View>
            </Pressable>
          </Link>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F5F7FA" },
  chipRow: { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: "#E3E7EC" },
  chipRowContent: { paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: "#EDF1F6",
    marginRight: 8,
  },
  chipActive: { backgroundColor: "#0B3D91" },
  chipText: { color: "#2B3340", fontWeight: "600", fontSize: 13 },
  chipTextActive: { color: "#fff" },
  list: { padding: 12, gap: 10 },
  empty: { textAlign: "center", marginTop: 40, color: "#8A94A3" },
  card: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  dateBlock: {
    width: 64,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    backgroundColor: "#0B3D91",
    borderRadius: 10,
    paddingVertical: 8,
  },
  dateText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 12,
    textAlign: "center",
  },
  cardBody: { flex: 1, justifyContent: "center" },
  cardTitle: { fontSize: 16, fontWeight: "700", color: "#1B2430" },
  cardMeta: { fontSize: 13, color: "#5B6572", marginTop: 2 },
  cardCategory: {
    fontSize: 11,
    color: "#0B3D91",
    fontWeight: "700",
    marginTop: 4,
    textTransform: "uppercase",
  },
});
