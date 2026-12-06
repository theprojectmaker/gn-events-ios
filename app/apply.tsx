import { router } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button, Field, tell, ui } from "../components/SettingsUI";
import { applyToPost, useAccount } from "../data/account";
import { C, F } from "../theme";

const STEPS = [
  ["Apply", "Tell the admins who you post for."],
  ["Get approved", "An admin checks it, usually within a day."],
  ["Post", "A New post button shows up in Settings. Each post is still checked before it goes live."],
];

export default function Apply() {
  const { account, loaded } = useAccount();
  const [org, setOrg] = useState(account?.app?.org ?? account?.org ?? "");
  const [role, setRole] = useState(account?.app?.role ?? "");
  const [reason, setReason] = useState("");
  const [phone, setPhone] = useState(account?.phone ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loaded && !account) router.replace("/account?next=apply");
  }, [loaded, account]);

  const send = async () => {
    if (!org.trim()) return tell("Say who you post for");
    if (!reason.trim()) return tell("Tell the admins what you'd post");
    setBusy(true);
    const r = await applyToPost({ org: org.trim(), role: role.trim() || undefined, reason: reason.trim(), phone: phone.trim() || undefined });
    setBusy(false);
    if (!r.ok) return tell("Not sent", r.error);
    tell("Application sent", "You'll see the New post button in Settings once an admin approves it.");
    router.back();
  };

  return (
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[ui.content, { gap: 16 }]} keyboardShouldPersistTaps="handled">
        <Text style={ui.h1}>Apply to post</Text>
        <View style={s.steps}>
          {STEPS.map(([t, d], i) => (
            <View key={t} style={s.step}>
              <View style={[s.num, i === 0 && { backgroundColor: C.teal }]}>
                <Text style={[s.numText, i === 0 && { color: "#000" }]}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.stepTitle}>{t}</Text>
                <Text style={s.stepSub}>{d}</Text>
              </View>
            </View>
          ))}
        </View>
        <Field label="Who do you post for?" value={org} onChangeText={setOrg} placeholder="A shul, school, organization, or just yourself" />
        <Field label="Your role (optional)" value={role} onChangeText={setRole} placeholder="Rabbi, gabbai, program director…" />
        <Field label="What would you post?" value={reason} onChangeText={setReason} placeholder="For example: weekly shiur times and youth events" multiline maxLength={800} />
        <Field label="Phone (optional)" value={phone} onChangeText={setPhone} placeholder="If an admin needs to check with you" keyboardType="phone-pad" />
        <Button title="Send application" onPress={send} busy={busy} />
        <Text style={s.note}>Sent as {account?.name} · {account?.email}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  steps: { backgroundColor: C.card, borderRadius: 20, padding: 16, gap: 14, borderWidth: 1, borderColor: C.line },
  step: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  num: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#16262A", alignItems: "center", justifyContent: "center" },
  numText: { fontFamily: F.black, fontSize: 14, color: C.teal },
  stepTitle: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  stepSub: { fontFamily: F.reg, fontSize: 13, lineHeight: 18, color: C.sub, marginTop: 1 },
  note: { fontFamily: F.reg, fontSize: 12, color: C.sub, textAlign: "center" },
});
