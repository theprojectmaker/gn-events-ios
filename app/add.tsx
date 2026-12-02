import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { KIND_COLOR, KIND_LABEL, PostKind } from "../data/posts";
import { useStore } from "../data/store";

const KINDS: PostKind[] = ["event", "shiur", "news", "tzedaka"];

export default function Add() {
  const { addPost } = useStore();
  const [kind, setKind] = useState<PostKind>("event");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("");

  const dated = kind === "event" || kind === "shiur" || kind === "tzedaka";
  const dateOk = !date || /^\d{4}-\d{2}-\d{2}$/.test(date);
  const canSave = title.trim().length > 0 && dateOk;

  const save = () => {
    addPost({
      kind,
      title: title.trim(),
      body: body.trim(),
      date: dated && date ? date : undefined,
      time: dated && time.trim() ? time.trim() : undefined,
      location: location.trim() || undefined,
    });
    router.back();
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.kinds}>
        {KINDS.map((k) => (
          <Pressable
            key={k}
            onPress={() => setKind(k)}
            style={[styles.kind, kind === k && { backgroundColor: KIND_COLOR[k] }]}
          >
            <Text style={[styles.kindText, kind === k && { color: "#fff" }]}>{KIND_LABEL[k]}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput style={styles.input} placeholder="Title" value={title} onChangeText={setTitle} />
      {dated ? (
        <>
          <TextInput
            style={[styles.input, !dateOk && styles.bad]}
            placeholder="Date (YYYY-MM-DD)"
            value={date}
            onChangeText={setDate}
            autoCapitalize="none"
          />
          <TextInput style={styles.input} placeholder="Time (e.g. 7:30 PM)" value={time} onChangeText={setTime} />
        </>
      ) : null}
      <TextInput style={styles.input} placeholder="Location" value={location} onChangeText={setLocation} />
      <TextInput
        style={[styles.input, { height: 110, textAlignVertical: "top" }]}
        placeholder="Details"
        value={body}
        onChangeText={setBody}
        multiline
      />
      <Pressable style={[styles.save, !canSave && { opacity: 0.4 }]} disabled={!canSave} onPress={save}>
        <Text style={styles.saveText}>Post</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: "#F5F7FA" },
  content: { padding: 16, gap: 10 },
  kinds: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kind: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: "#E7ECF3" },
  kindText: { fontWeight: "700", fontSize: 13, color: "#2B3340" },
  input: { backgroundColor: "#fff", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, minWidth: 0 },
  bad: { borderWidth: 1, borderColor: "#C62828" },
  save: { backgroundColor: "#0B3D91", borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 6 },
  saveText: { color: "#fff", fontWeight: "800", fontSize: 16 },
});
