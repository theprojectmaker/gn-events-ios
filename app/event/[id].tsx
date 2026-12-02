import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { EVENTS } from "../../data/events";

export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const event = EVENTS.find((e) => e.id === id);

  if (!event) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFound}>Event not found.</Text>
      </View>
    );
  }

  const date = new Date(event.date + "T00:00:00").toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <Text style={styles.category}>{event.category}</Text>
      <Text style={styles.title}>{event.title}</Text>
      <Text style={styles.detail}>{date}</Text>
      <Text style={styles.detail}>{event.time}</Text>
      <Text style={styles.detail}>{event.location}</Text>
      <Text style={styles.description}>{event.description}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: "#F5F7FA" },
  content: { padding: 20 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  notFound: { color: "#8A94A3", fontSize: 16 },
  category: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0B3D91",
    textTransform: "uppercase",
    marginBottom: 6,
  },
  title: { fontSize: 24, fontWeight: "800", color: "#1B2430", marginBottom: 14 },
  detail: { fontSize: 15, color: "#2B3340", marginBottom: 4 },
  description: { fontSize: 15, color: "#3A4250", marginTop: 16, lineHeight: 22 },
});
