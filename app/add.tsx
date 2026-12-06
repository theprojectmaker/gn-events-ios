import { useState } from "react";
import { ActivityIndicator, Alert, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useStore } from "../data/store";
import { C, F, R } from "../theme";

export default function Add() {
  const { submit, admin, signIn, signOut } = useStore();
  const [image, setImage] = useState<{ uri: string; ratio: number; base64?: string } | undefined>();
  const [busy, setBusy] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("");
  const [url, setUrl] = useState("");

  const dateOk = !date || /^\d{4}-\d{2}-\d{2}$/.test(date);
  const canSave = title.trim().length > 0 && dateOk;

  const pick = async () => {
    // the picture is sent as a compressed JPEG so the feed stays quick to load
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.45, base64: true });
    if (!r.canceled) {
      const a = r.assets[0];
      let b64 = a.base64 ?? undefined;
      if (!b64 && a.uri.startsWith("data:")) b64 = a.uri.split(",")[1];
      setImage({ uri: a.uri, ratio: a.width && a.height ? a.width / a.height : 0.82, base64: b64 });
    }
  };

  const tell = (t: string, m?: string) => (Platform.OS === "web" ? window.alert([t, m].filter(Boolean).join("\n")) : Alert.alert(t, m));

  const save = async () => {
    setBusy(true);
    const r = await submit({
      title: title.trim(),
      body: body.trim(),
      imageBase64: image?.base64,
      ratio: image?.ratio,
      date: date || undefined,
      time: time.trim() || undefined,
      location: location.trim() || undefined,
      url: url.trim() || undefined,
    });
    setBusy(false);
    if (!r.ok) return tell("Not sent", r.error);
    tell(r.live ? "Posted" : "Sent for approval", r.live ? "Everyone can see it now." : "It will show up for everyone once an admin approves it.");
    router.back();
  };

  const tryCode = async () => {
    const ok = await signIn(code);
    if (ok) {
      setCodeOpen(false);
      setCode("");
      tell("Signed in as admin", "New posts waiting for approval now show at the top of Home.");
    } else tell("That code didn't work");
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
      <Pressable style={[s.save, (!canSave || busy) && { opacity: 0.4 }]} disabled={!canSave || busy} onPress={save}>
        {busy ? <ActivityIndicator color="#000" /> : <Text style={s.saveText}>{admin ? "Post it" : "Send for approval"}</Text>}
      </Pressable>
      <Text style={s.hint}>{admin ? "You're an admin: your posts go live right away." : "Posts show up for everyone after an admin approves them."}</Text>

      {admin ? (
        <Pressable onPress={signOut} style={s.adminLink}>
          <Text style={s.adminText}>Sign out of admin</Text>
        </Pressable>
      ) : codeOpen ? (
        <View style={s.codeRow}>
          <TextInput
            placeholderTextColor={C.sub}
            style={[s.input, { flex: 1 }]}
            placeholder="Admin code"
            value={code}
            onChangeText={setCode}
            autoCapitalize="characters"
            autoCorrect={false}
            secureTextEntry
            onSubmitEditing={tryCode}
          />
          <Pressable style={s.codeBtn} onPress={tryCode}>
            <Text style={s.saveText}>Go</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => setCodeOpen(true)} style={s.adminLink}>
          <Text style={s.adminText}>Admin sign-in</Text>
        </Pressable>
      )}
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
  hint: { fontFamily: F.reg, fontSize: 13, color: C.sub, textAlign: "center" },
  adminLink: { alignSelf: "center", padding: 10, marginTop: 10 },
  adminText: { fontFamily: F.semi, fontSize: 14, color: C.deep },
  codeRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  codeBtn: { backgroundColor: C.teal, borderRadius: R.pill, paddingHorizontal: 22, justifyContent: "center" },
  saveText: { fontFamily: F.black, fontSize: 17, color: "#000" },
});
