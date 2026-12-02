import { Component, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { C, F, R } from "../theme";

// If the book ever crashes, show what happened (and a retry) instead of an empty screen.
export class SafeBook extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={s.box}>
        <Text style={s.he}>לא ניתן להציג את הסידור כרגע</Text>
        <Text style={s.en}>{String(this.state.error.message).slice(0, 200)}</Text>
        <Pressable style={s.btn} onPress={() => this.setState({ error: null })}>
          <Text style={s.btnText}>נסו שוב</Text>
        </Pressable>
      </View>
    );
  }
}

const s = StyleSheet.create({
  box: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, padding: 28, backgroundColor: "#0F1517" },
  he: { fontFamily: F.he, fontSize: 22, color: C.ink, textAlign: "center" },
  en: { fontFamily: F.reg, fontSize: 12, color: C.sub, textAlign: "center" },
  btn: { backgroundColor: C.teal, borderRadius: R.pill, paddingHorizontal: 22, paddingVertical: 10 },
  btnText: { fontFamily: F.he, fontSize: 18, color: "#000" },
});
