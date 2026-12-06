import { Link } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Board } from "../../components/Board";
import { Masthead } from "../../components/Masthead";
import { TodayCard } from "../../components/TodayCard";
import { useStore } from "../../data/store";
import { C, F } from "../../theme";

export default function Home() {
  const { posts, ready } = useStore();
  const newest = [...posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <View style={s.screen}>
      <Masthead
        title="GN Events"
        sub="New in the group"
        right={
          <Link href="/add" asChild>
            <Pressable style={s.add} accessibilityRole="button" accessibilityLabel="Add a post">
              <Text style={s.addText}>+</Text>
            </Pressable>
          </Link>
        }
      />
      <ScrollView contentContainerStyle={s.content}>
        <TodayCard />
        {newest.length ? (
          <Board posts={newest} />
        ) : (
          <Text style={s.empty}>{ready ? "No posts yet. Tap + to add the first poster." : "Loading..."}</Text>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingTop: 8, paddingBottom: 130 },
  empty: { fontFamily: F.reg, color: C.sub, textAlign: "center", marginTop: 40, fontSize: 15 },
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.teal, alignItems: "center", justifyContent: "center" },
  addText: { fontFamily: F.bold, fontSize: 28, lineHeight: 30, color: "#000" },
});
