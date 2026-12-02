import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useStore } from "../data/store";
import { C } from "../theme";

export default function Add() {
  const { addPost } = useStore();
  const [image, setImage] = useState<string | undefined>();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("");

  const dateOk = !date || /^\d{4}-\d{2}-\d{2}$/.test(date);
  const canSave = title.trim().length > 0 && dateOk;

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (!r.canceled) setImage(r.assets[0].uri);
  };

  const save = () => {
    addPost({
      title: title.trim(),
      body: body.trim(),
      image,
      date: date || undefined,
      time: time.trim() || undefined,
      location: location.trim() || undefined,
    });
    router.back();
  };

  const input = { placeholderTextColor: C.sub, style: s.input };
  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Pressable onPress={pick} style={s.pick}>
        {image ? (
          <Image source={{ uri: image }} style={s.preview} resizeMode="cover" />
        ) : (
          <Text style={s.pickText}>Choose the flyer picture</Text>
        )}
      </Pressable>
      <TextInput {...input} placeholder="Title" value={title} onChangeText={setTitle} />
      <TextInput
        placeholderTextColor={C.sub}
        style={[s.input, !dateOk && s.bad]}
        placeholder="Date (YYYY-MM-DD)"
        value={date}
        onChangeText={setDate}
        autoCapitalize="none"
      />
      <TextInput {...input} placeholder="Time (e.g. 7:30 PM)" value={time} onChangeText={setTime} />
      <TextInput {...input} placeholder="Location" value={location} onChangeText={setLocation} />
      <TextInput
        placeholderTextColor={C.sub}
        style={[s.input, { height: 100, textAlignVertical: "top" }]}
        placeholder="Details"
        value={body}
        onChangeText={setBody}
        multiline
      />
      <Pressable style={[s.save, !canSave && { opacity: 0.4 }]} disabled={!canSave} onPress={save}>
        <Text style={s.saveText}>Post</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, gap: 10 },
  pick: { height: 180, borderRadius: 14, backgroundColor: C.card, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  pickText: { color: C.teal, fontWeight: "700" },
  preview: { width: "100%", height: "100%" },
  input: { backgroundColor: C.card, color: C.ink, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, minWidth: 0 },
  bad: { borderWidth: 1, borderColor: C.danger },
  save: { backgroundColor: C.deep, borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 6 },
  saveText: { color: "#000", fontWeight: "800", fontSize: 16 },
});
