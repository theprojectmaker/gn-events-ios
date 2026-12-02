import { FlatList, StyleSheet, Text, View } from "react-native";
import { useStore } from "../../data/store";
import { PostCard } from "../../components/PostCard";

export default function Saved() {
  const { posts, saved } = useStore();
  const list = posts.filter((p) => saved.includes(p.id));
  return (
    <View style={styles.screen}>
      <FlatList
        data={list}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => <PostCard post={item} />}
        ListEmptyComponent={
          <Text style={styles.empty}>
            Tap the bookmark on a post to keep it here.
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F5F7FA" },
  list: { padding: 12 },
  empty: { textAlign: "center", marginTop: 40, color: "#8A94A3" },
});
