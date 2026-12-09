import Constants from "expo-constants";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Segments } from "../components/Segments";
import { Button, Group, Pill, Row, SwitchRow, tell, ui } from "../components/SettingsUI";
import { Account, useAccount } from "../data/account";
import { setPrefs, usePrefs } from "../data/prefs";
import { useCandleReminders } from "../data/reminders";
import { NUSACHOT, setSiddur, useSiddur } from "../data/siddur";
import { useStore } from "../data/store";
import { C, F, R } from "../theme";

const ago = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

export default function Settings() {
  const { account } = useAccount();
  const { admin, signIn, signOut, api, posts } = useStore();
  const prefs = usePrefs();
  const [candles, setCandles] = useCandleReminders();
  const { nusach } = useSiddur();
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState("");
  const [waitingApps, setWaitingApps] = useState(0);
  const canPost = admin || account?.role === "poster";
  const pendingPosts = posts.filter((p) => p.status === "pending").length;

  useFocusEffect(
    useCallback(() => {
      if (!admin) return;
      api("/admin/applications")
        .then((r) => r.json())
        .then((l: Account[]) => setWaitingApps(l.filter((a) => a.app?.status === "pending").length))
        .catch(() => {});
    }, [admin, api]),
  );

  const tryCode = async () => {
    if (await signIn(code)) {
      setCodeOpen(false);
      setCode("");
    } else tell("That code didn't work");
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
      {/* who you are */}
      <Pressable style={s.me} onPress={() => router.push("/account")} accessibilityRole="button">
        <View style={s.avatar}>
          <Text style={s.avatarText}>{account ? account.name.trim()[0]?.toUpperCase() : "?"}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.meName}>{account ? account.name : "Make your account"}</Text>
          <Text style={s.meSub} numberOfLines={1}>
            {account ? account.email : "Your name and email, so you can apply to post"}
          </Text>
        </View>
        {account ? <Pill text={account.role === "poster" ? "Poster" : "Member"} color={account.role === "poster" ? C.teal : C.sub} /> : null}
      </Pressable>

      {/* posting */}
      <Group title="Posting" foot={canPost ? "Every post is checked by an admin before it shows up for everyone." : undefined}>
        {canPost ? (
          <View style={s.postBox}>
            <Button title="+  New post" onPress={() => router.push("/add")} />
          </View>
        ) : null}
        {canPost ? <Row icon="documents-outline" label="My posts" sub="See what's live and what's waiting" onPress={() => router.push("/mine")} last={!admin} /> : null}
        {!canPost ? <PostingStatus account={account} /> : null}
      </Group>

      {admin ? (
        <Group title="Admin">
          <Row icon="people-outline" label="Posting applications" value={waitingApps ? `${waitingApps} new` : undefined} onPress={() => router.push("/review")} />
          <Row icon="time-outline" label="Posts waiting" value={pendingPosts ? String(pendingPosts) : "None"} sub="Approve them at the top of Home" onPress={() => router.navigate("/")} />
          <Row icon="log-out-outline" label="Sign out of admin" onPress={signOut} last />
        </Group>
      ) : null}

      {/* Siddur */}
      <Group title="Siddur">
        <View style={s.block}>
          <Text style={s.blockLabel}>Nusach</Text>
          <Segments dark options={NUSACHOT.map((n) => n.en)} value={NUSACHOT.find((n) => n.id === nusach)?.en ?? ""} onChange={(en) => setSiddur({ nusach: NUSACHOT.find((n) => n.en === en)!.id })} />
        </View>
        <View style={[s.block, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }]}>
          <Text style={s.blockLabel}>Text size</Text>
          <View style={s.segs}>
            {(["s", "m", "l"] as const).map((k) => (
              <Pressable key={k} onPress={() => setPrefs({ textSize: k })} style={[s.seg, s.sizeSeg, prefs.textSize === k && s.segOn]}>
                <Text style={[s.segHe, { fontSize: k === "s" ? 15 : k === "m" ? 19 : 24 }, prefs.textSize === k && { color: "#000" }]}>אבג</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Group>

      {/* what shows up */}
      <Group title="Pop-ups">
        <SwitchRow icon="book-outline" label="Mishnah of the day" sub="A card that drops in once a day" value={prefs.mishnahBanner} onChange={(v) => setPrefs({ mishnahBanner: v })} />
        <SwitchRow icon="megaphone-outline" label="Missed announcements" sub="A pop-up when you open the app and there's news" value={prefs.missedBanner} onChange={(v) => setPrefs({ missedBanner: v })} last />
      </Group>

      {Platform.OS !== "web" ? (
        <Group title="Notifications" foot="Minyan and event reminders are set from the bell on each one.">
          <SwitchRow icon="flame-outline" label="Candle lighting" sub="Before Shabbat and each Chanukah night" value={candles} onChange={setCandles} />
          <Row icon="notifications-outline" label="Notification settings" sub="Allow or stop reminders in iPhone Settings" onPress={() => Linking.openSettings()} last />
        </Group>
      ) : null}

      <Group title="About">
        <Row icon="calendar-outline" label="Minyan times" value="gnzmanim.com" onPress={() => Linking.openURL("https://gnzmanim.com")} />
        <Row icon="library-outline" label="Siddur and Mishnah text" sub="Sefaria and OnlineSiddur, under open licences" onPress={() => Linking.openURL("https://www.sefaria.org")} />
        <Row icon="information-circle-outline" label="Version" value={Constants.expoConfig?.version ?? "1.0"} last />
      </Group>

      {!admin ? (
        codeOpen ? (
          <View style={s.codeRow}>
            <TextInput
              placeholder="Admin code"
              placeholderTextColor="#5E7479"
              style={s.codeInput}
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
              autoCorrect={false}
              secureTextEntry
              onSubmitEditing={tryCode}
              autoFocus
            />
            <Pressable style={s.codeBtn} onPress={tryCode}>
              <Text style={s.codeBtnText}>Go</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => setCodeOpen(true)} style={s.adminLink}>
            <Text style={s.adminText}>Admin sign-in</Text>
          </Pressable>
        )
      ) : null}
    </ScrollView>
  );
}

// What a member sees under Posting, depending on where their application stands.
function PostingStatus({ account }: { account: Account | null }) {
  const app = account?.app;
  if (!account)
    return <Row icon="create-outline" label="Apply to post" sub="Make an account first, then apply" onPress={() => router.push("/account?next=apply")} last />;
  if (app?.status === "pending")
    return (
      <Row
        icon="hourglass-outline"
        label="Application sent"
        sub={`For ${app.org} · sent ${ago(app.at)}. An admin will look at it soon; the New post button shows up here once you're approved.`}
        right={<Pill text="Waiting" color={C.coral} />}
        last
      />
    );
  if (app?.status === "denied" || app?.status === "revoked")
    return (
      <>
        <Row icon="close-circle-outline" tint={C.danger} label={app.status === "denied" ? "Not approved this time" : "Posting was turned off"} sub={app.note || "You can send a new application."} />
        <Row icon="refresh-outline" label="Apply again" onPress={() => router.push("/apply")} last />
      </>
    );
  return <Row icon="create-outline" label="Apply to post" sub="Shuls, schools and groups can share events and announcements" onPress={() => router.push("/apply")} last />;
}

const s = StyleSheet.create({
  me: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: C.card, borderRadius: R.card, padding: 16, borderWidth: 1, borderColor: C.line, marginTop: 4 },
  avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: C.teal, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: F.black, fontSize: 24, color: "#000" },
  meName: { fontFamily: F.bold, fontSize: 19, color: C.ink },
  meSub: { fontFamily: F.reg, fontSize: 13, color: C.sub, marginTop: 2 },
  postBox: { padding: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  block: { padding: 14, gap: 10 },
  blockLabel: { fontFamily: F.semi, fontSize: 16, color: C.ink },
  segs: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  seg: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: R.pill, backgroundColor: "#16262A" },
  sizeSeg: { flex: 1, alignItems: "center", paddingVertical: 6, minHeight: 44, justifyContent: "center" },
  segOn: { backgroundColor: C.teal },
  segText: { fontFamily: F.bold, fontSize: 14, color: C.ink },
  segHe: { fontFamily: F.heBold, color: C.ink },
  adminLink: { alignSelf: "center", padding: 14, marginTop: 10 },
  adminText: { fontFamily: F.semi, fontSize: 14, color: C.deep },
  codeRow: { flexDirection: "row", gap: 10, marginTop: 20 },
  codeInput: { flex: 1, backgroundColor: C.card, color: C.ink, fontFamily: F.reg, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 13, fontSize: 15, minWidth: 0 },
  codeBtn: { backgroundColor: C.teal, borderRadius: R.pill, paddingHorizontal: 22, justifyContent: "center" },
  codeBtnText: { fontFamily: F.black, fontSize: 16, color: "#000" },
});
