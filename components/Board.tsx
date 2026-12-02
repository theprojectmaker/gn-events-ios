import { StyleSheet, View } from "react-native";
import { Post } from "../data/posts";
import { PosterCard } from "./PosterCard";

// One poster per row at full width: posters carry their own text, so they stay big and uncropped.
export function Board({ posts }: { posts: Post[] }) {
  return (
    <View style={s.col}>
      {posts.map((p) => (
        <PosterCard key={p.id} post={p} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({ col: { gap: 30 } });
