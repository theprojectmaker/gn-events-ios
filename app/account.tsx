import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { ask, Button, Field, tell, ui } from "../components/SettingsUI";
import { createAccount, deleteAccount, updateAccount, useAccount } from "../data/account";
import { C, F } from "../theme";

// Make or edit your account. No password: the account is kept on this phone.
export default function AccountScreen() {
  const { account } = useAccount();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [name, setName] = useState(account?.name ?? "");
  const [email, setEmail] = useState(account?.email ?? "");
  const [phone, setPhone] = useState(account?.phone ?? "");
  const [busy, setBusy] = useState(false);
  const changed = !account || name !== account.name || email !== account.email || phone !== (account.phone ?? "");

  const save = async () => {
    if (!name.trim()) return tell("Add your name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return tell("That email doesn't look right");
    setBusy(true);
    const r = account ? await updateAccount({ name: name.trim(), email: email.trim(), phone: phone.trim() }) : await createAccount(name.trim(), email.trim(), phone.trim() || undefined);
    setBusy(false);
    if (!r.ok) return tell("Not saved", r.error);
    if (next === "apply") router.replace("/apply");
    else router.back();
  };

  const remove = () =>
    ask("Delete your account?", "Your name, email and any posting approval are removed. Posts that are already live stay up.", "Delete", async () => {
      const r = await deleteAccount();
      if (!r.ok) return tell("Not deleted", r.error);
      router.back();
    });

  return (
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[ui.content, { gap: 16 }]} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6 }}>
          <Text style={ui.h1}>{account ? "Your account" : "Make your account"}</Text>
          <Text style={ui.lead}>
            {account
              ? "Admins see this when you apply to post or send a post."
              : "Just your name and email. Admins see them when you apply to post. There's no password: the account stays on this phone."}
          </Text>
        </View>
        <Field label="Name" value={name} onChangeText={setName} placeholder="First and last name" autoComplete="name" textContentType="name" />
        <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        <Field label="Phone (optional)" value={phone} onChangeText={setPhone} placeholder="So an admin can reach you" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
        <Button title={account ? "Save" : next === "apply" ? "Next: apply to post" : "Make account"} onPress={save} busy={busy} disabled={!changed} />
        {account ? (
          <View style={{ marginTop: 24, gap: 6 }}>
            <Text style={{ fontFamily: F.reg, fontSize: 12, color: C.sub, textAlign: "center" }}>Member since {new Date(account.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })}</Text>
            <Button title="Delete account" kind="danger" onPress={remove} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
