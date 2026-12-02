import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useStore } from "../data/store";
import { C, F, R } from "../theme";

export default function Add() {
  const { addPost } = useStore();
  const [image, setImage] = useState<{ uri: string; ratio: number } | undefined>();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("");
  const [url, setUrl] = useState("");

  const dateOk = !date || /^\d{4}-\d{2}-\d{2}$/.test(date);
  const canSave = title.trim().length > 0 && dateOk;

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (!r.canceled) {
      const a = r.assets[0];
      setImage({ uri: a.uri, ratio: a.width && a.height ? a.width / a.height : 0.82 });
    }
  };

  const save = () => {
    addPost({
      title: title.trim(),
      body: body.trim(),
      image: image?.uri,
      ratio: image?.ratio,
      date: date || undefined,
      time: time.trim() || undefined,
      location: location.trim() || undefined,
      url: url.trim() || undefined,
    });
    router.back();
  };

  const field = { placeholderTextColor: C.sub, style: s.input };
  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Pressable onPress={pick} style={s.pick}>
        {image ? (
          <Image source={{ uri: image.uri }} style={{ width: "100%", aspectRatio: image.ratio }} resizeMode="cover" />
        ) : (
          <Text style={s.pickText}>Choose the poster picture</Text>
        )}
      </Pressable>
      <TextInput {...field} placeholder="Title" value={title} onChangeText={setTitle} />
      <TextInput
        placeholderTextColor={C.sub}
        style={[s.input, !dateOk && s.bad]}
        placeholder="Date on the poster (YYYY-MM-DD)"
        value={date}
        onChangeText={setDate}
        autoCapitalize="none"
      />
      <TextInput {...field} placeholder="Time (e.g. 7:30 PM)" value={time} onChangeText={setTime} />
      <TextInput {...field} placeholder="Location" value={location} onChangeText={setLocation} />
      <TextInput {...field} placeholder="Link (optional)" value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" />
      <TextInput
        placeholderTextColor={C.sub}
        style={[s.input, { height: 100, textAlignVertical: "top" }]}
        placeholder="Details"
        value={body}
        onChangeText={setBody}
        multiline
      />
      <Pressable style={[s.save, !canSave && { opacity: 0.4 }]} disabled={!canSave} onPress={save}>
        <Text style={s.saveText}>Post it</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, gap: 10 },
  pick: { minHeight: 150, backgroundColor: C.card, borderRadius: R.card, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1.5, borderColor: C.deep, borderStyle: "dashed" },
  pickText: { fontFamily: F.bold, fontSize: 16, color: C.teal },
  input: { backgroundColor: C.card, color: C.ink, fontFamily: F.reg, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 13, fontSize: 15, minWidth: 0 },
  bad: { borderWidth: 1, borderColor: C.danger },
  save: { backgroundColor: C.teal, borderRadius: R.pill, paddingVertical: 15, alignItems: "center", marginTop: 6 },
  saveText: { fontFamily: F.black, fontSize: 17, color: "#000" },
});
