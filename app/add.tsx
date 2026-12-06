import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { ReactNode, useState } from "react";
import { ActivityIndicator, Alert, Image, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { DatePick } from "../components/DatePick";
import { isoDay, PostKind } from "../data/posts";
import { useStore } from "../data/store";
import { C, F, R } from "../theme";

const tell = (t: string, m?: string) => (Platform.OS === "web" ? window.alert([t, m].filter(Boolean).join("\n")) : Alert.alert(t, m));

function Toggle({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable style={s.toggle} onPress={() => onChange(!value)}>
      <View style={{ flex: 1 }}>
        <Text style={s.toggleLabel}>{label}</Text>
        {sub ? <Text style={s.toggleSub}>{sub}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.teal, false: "#26353A" }} thumbColor="#fff" />
    </Pressable>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <View style={s.section}>
    <Text style={s.sectionTitle}>{title}</Text>
    <View style={{ gap: 10 }}>{children}</View>
  </View>
);

export default function Add() {
  const { submit, admin, signIn, signOut } = useStore();
  const [kind, setKind] = useState<PostKind>("event");
  const [image, setImage] = useState<{ uri: string; ratio: number; base64?: string } | undefined>();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState<string>();
  const [multi, setMulti] = useState(false);
  const [endDate, setEndDate] = useState<string>();
  const [timed, setTimed] = useState(false);
  const [time, setTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [location, setLocation] = useState("");
  const [host, setHost] = useState("");
  const [cost, setCost] = useState("");
  const [signup, setSignup] = useState(false);
  const [signupUrl, setSignupUrl] = useState("");
  const [signupContact, setSignupContact] = useState("");
  const [signupBy, setSignupBy] = useState<string>();
  const [url, setUrl] = useState("");
  const [openPick, setOpenPick] = useState<"" | "start" | "end" | "by">("");
  const [busy, setBusy] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState("");

  const event = kind === "event";
  const linkOk = (u: string) => !u.trim() || /^https?:\/\//i.test(u.trim());
  const problems = [
    !title.trim() && "Add a title",
    event && !date && "Choose the date",
    event && multi && !endDate && "Choose the last day",
    !linkOk(url) && "The more-info link must start with http",
    signup && !linkOk(signupUrl) && "The sign-up link must start with http",
    signup && event && !signupUrl.trim() && !signupContact.trim() && "Add a sign-up link or a contact",
  ].filter(Boolean) as string[];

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

  const save = async () => {
    if (problems.length) return tell(problems[0]);
    setBusy(true);
    const t = (v: string) => v.trim() || undefined;
    const r = await submit({
      kind,
      title: title.trim(),
      body: body.trim(),
      imageBase64: image?.base64,
      ratio: image?.ratio,
      url: t(url),
      ...(event
        ? {
            date,
            endDate: multi ? endDate : undefined,
            time: timed ? t(time) : undefined,
            endTime: timed ? t(endTime) : undefined,
            location: t(location),
            host: t(host),
            cost: t(cost),
            signup: signup || undefined,
            signupUrl: signup ? t(signupUrl) : undefined,
            signupContact: signup ? t(signupContact) : undefined,
            signupBy: signup ? signupBy : undefined,
          }
        : { host: t(host) }),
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

  const input = (v: string, set: (s: string) => void, placeholder: string, extra?: object) => (
    <TextInput placeholderTextColor={C.sub} style={s.input} placeholder={placeholder} value={v} onChangeText={set} {...extra} />
  );

  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <View style={s.kinds}>
        {(["event", "announcement"] as const).map((k) => (
          <Pressable key={k} style={[s.kind, kind === k && s.kindOn]} onPress={() => setKind(k)}>
            <Text style={[s.kindTitle, kind === k && { color: "#000" }]}>{k === "event" ? "Event" : "Announcement"}</Text>
            <Text style={[s.kindSub, kind === k && { color: "#1d4a50" }]}>{k === "event" ? "Happens on a date" : "News, notices, no date"}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable onPress={pick} style={s.pick}>
        {image ? (
          <Image source={{ uri: image.uri }} style={{ width: "100%", aspectRatio: image.ratio }} resizeMode="cover" />
        ) : (
          <>
            <Text style={s.pickText}>Add the flyer picture</Text>
            <Text style={s.pickSub}>Optional. Without one, the title is shown on a colored card.</Text>
          </>
        )}
      </Pressable>
      {image ? (
        <Pressable onPress={() => setImage(undefined)} style={{ alignSelf: "center" }}>
          <Text style={s.small}>Remove picture</Text>
        </Pressable>
      ) : null}

      {input(title, setTitle, event ? "Event name" : "Headline")}

      {event ? (
        <Section title="When">
          <DatePick label={multi ? "First day" : "Date"} value={date} onChange={setDate} min={isoDay(new Date())} open={openPick === "start"} onOpen={(o) => setOpenPick(o ? "start" : "")} />
          <Toggle label="Runs more than one day" value={multi} onChange={setMulti} />
          {multi ? <DatePick label="Last day" value={endDate} onChange={setEndDate} min={date} open={openPick === "end"} onOpen={(o) => setOpenPick(o ? "end" : "")} /> : null}
          <Toggle label="Has a start time" sub={timed ? undefined : "Off = shown as all day"} value={timed} onChange={setTimed} />
          {timed ? (
            <View style={s.pair}>
              <View style={{ flex: 1 }}>{input(time, setTime, "Starts (7:30 PM)")}</View>
              <View style={{ flex: 1 }}>{input(endTime, setEndTime, "Ends (optional)")}</View>
            </View>
          ) : null}
        </Section>
      ) : null}

      {event ? (
        <Section title="Where and who">
          {input(location, setLocation, "Place or address")}
          {input(host, setHost, "Hosted by (shul, school, group)")}
          {input(cost, setCost, "Cost (Free, $18, $36 per family)")}
        </Section>
      ) : (
        <Section title="From">{input(host, setHost, "Who it's from (optional)")}</Section>
      )}

      {event ? (
        <Section title="Sign-up">
          <Toggle label="People need to sign up" value={signup} onChange={setSignup} />
          {signup ? (
            <>
              {input(signupUrl, setSignupUrl, "Sign-up link (https://...)", { autoCapitalize: "none", keyboardType: "url" })}
              {input(signupContact, setSignupContact, "Or a phone / email to contact")}
              <DatePick label="Sign up by (optional)" value={signupBy} onChange={setSignupBy} min={isoDay(new Date())} open={openPick === "by"} onOpen={(o) => setOpenPick(o ? "by" : "")} />
            </>
          ) : null}
        </Section>
      ) : null}

      <Section title="Details">
        <TextInput
          placeholderTextColor={C.sub}
          style={[s.input, { minHeight: 110, textAlignVertical: "top" }]}
          placeholder={event ? "What to know: who it's for, what to bring... (optional)" : "The announcement"}
          value={body}
          onChangeText={setBody}
          multiline
        />
        {input(url, setUrl, "More-info link (optional)", { autoCapitalize: "none", keyboardType: "url" })}
      </Section>

      <Pressable style={[s.save, (problems.length > 0 || busy) && { opacity: 0.45 }]} disabled={busy} onPress={save}>
        {busy ? <ActivityIndicator color="#000" /> : <Text style={s.saveText}>{admin ? "Post it" : "Send for approval"}</Text>}
      </Pressable>
      <Text style={s.hint}>{problems[0] ?? (admin ? "You're an admin: your post goes live right away." : "Posts show up for everyone after an admin approves them.")}</Text>

      {admin ? (
        <Pressable onPress={signOut} style={s.adminLink}>
          <Text style={s.small}>Sign out of admin</Text>
        </Pressable>
      ) : codeOpen ? (
        <View style={s.pair}>
          <TextInput placeholderTextColor={C.sub} style={[s.input, { flex: 1 }]} placeholder="Admin code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} secureTextEntry onSubmitEditing={tryCode} />
          <Pressable style={s.codeBtn} onPress={tryCode}>
            <Text style={s.saveText}>Go</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => setCodeOpen(true)} style={s.adminLink}>
          <Text style={s.small}>Admin sign-in</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, gap: 12, paddingBottom: 60 },
  kinds: { flexDirection: "row", gap: 10 },
  kind: { flex: 1, backgroundColor: C.card, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: C.line },
  kindOn: { backgroundColor: C.teal, borderColor: C.teal },
  kindTitle: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  kindSub: { fontFamily: F.reg, fontSize: 12, color: C.sub, marginTop: 2 },
  pick: { minHeight: 120, backgroundColor: C.card, borderRadius: R.card, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1.5, borderColor: C.deep, borderStyle: "dashed", padding: 0 },
  pickText: { fontFamily: F.bold, fontSize: 16, color: C.teal },
  pickSub: { fontFamily: F.reg, fontSize: 12, color: C.sub, marginTop: 4, textAlign: "center", paddingHorizontal: 20 },
  section: { marginTop: 8 },
  sectionTitle: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1.4, color: C.sub, textTransform: "uppercase", marginBottom: 8, marginLeft: 4 },
  input: { backgroundColor: C.card, color: C.ink, fontFamily: F.reg, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 13, fontSize: 15, minWidth: 0 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.card, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10 },
  toggleLabel: { fontFamily: F.semi, fontSize: 15, color: C.ink },
  toggleSub: { fontFamily: F.reg, fontSize: 12, color: C.sub, marginTop: 1 },
  pair: { flexDirection: "row", gap: 10 },
  save: { backgroundColor: C.teal, borderRadius: R.pill, paddingVertical: 15, alignItems: "center", marginTop: 14 },
  saveText: { fontFamily: F.black, fontSize: 17, color: "#000" },
  hint: { fontFamily: F.reg, fontSize: 13, color: C.sub, textAlign: "center" },
  adminLink: { alignSelf: "center", padding: 10, marginTop: 6 },
  small: { fontFamily: F.semi, fontSize: 14, color: C.deep },
  codeBtn: { backgroundColor: C.teal, borderRadius: R.pill, paddingHorizontal: 22, justifyContent: "center" },
});
