import AsyncStorage from "@react-native-async-storage/async-storage";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { DatePick } from "../components/DatePick";
import { PosterCard } from "../components/PosterCard";
import { tell } from "../components/SettingsUI";
import { TimePick } from "../components/TimePick";
import { myPosts, useAccount } from "../data/account";
import { dateRange, isoDay, Post, PostKind } from "../data/posts";
import { places } from "../data/schedule";
import { ServerPost, useStore } from "../data/store";
import { C, F, R } from "../theme";

// Posting in three steps: what kind of post, the details, then a preview of exactly how it will look.
type Icon = keyof typeof Ionicons.glyphMap;
type Template = { id: string; kind: PostKind; icon: Icon; label: string; sub: string; title: string; body: string };
const TEMPLATES: Template[] = [
  { id: "event", kind: "event", icon: "calendar", label: "Event", sub: "Anything on a date", title: "Event name", body: "What to know: who it's for, what to bring…" },
  { id: "shiur", kind: "event", icon: "book", label: "Shiur or class", sub: "Learning, lectures", title: "e.g. Weekly Gemara shiur", body: "Topic, who's teaching, level…" },
  { id: "kids", kind: "event", icon: "happy", label: "Kids & teens", sub: "Youth programs", title: "e.g. Chanukah carnival", body: "Ages, what's planned, pickup time…" },
  { id: "simcha", kind: "event", icon: "wine", label: "Kiddush & simcha", sub: "Celebrations", title: "e.g. Kiddush in honor of…", body: "Who's sponsoring, in honor of…" },
  { id: "tzedaka", kind: "event", icon: "heart", label: "Tzedaka & chesed", sub: "Drives, volunteering", title: "e.g. Coat drive", body: "What's needed and how to help…" },
  { id: "ann", kind: "announcement", icon: "megaphone", label: "Announcement", sub: "News, no date", title: "Headline", body: "The announcement" },
];
const DRAFT = "gnevents.draft.v1";
const RECENT = "gnevents.recentPlaces";

type Form = {
  tpl: string;
  title: string;
  body: string;
  date?: string;
  endDate?: string;
  time?: string;
  endTime?: string;
  location: string;
  host: string;
  cost: string;
  signup: boolean;
  signupUrl: string;
  signupContact: string;
  signupBy?: string;
  url: string;
  image?: { uri: string; ratio: number; base64?: string };
  removeImage?: boolean;
};
const blank = (host = ""): Form => ({ tpl: "", title: "", body: "", location: "", host, cost: "", signup: false, signupUrl: "", signupContact: "", url: "" });

function fromPost(p: ServerPost): Form {
  return {
    tpl: p.kind === "announcement" ? "ann" : "event",
    title: p.title,
    body: p.body ?? "",
    date: p.date,
    endDate: p.endDate,
    time: p.time,
    endTime: p.endTime,
    location: p.location ?? "",
    host: p.host ?? "",
    cost: p.cost ?? "",
    signup: !!p.signup,
    signupUrl: p.signupUrl ?? "",
    signupContact: p.signupContact ?? "",
    signupBy: p.signupBy,
    url: p.url ?? "",
    image: p.image ? { uri: p.image, ratio: p.ratio ?? 0.8 } : undefined,
  };
}

// Today, Tomorrow, the coming Friday and Shabbat.
function quickDays() {
  const out: { label: string; iso: string }[] = [];
  const d = new Date();
  const add = (n: number) => isoDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
  out.push({ label: "Today", iso: add(0) }, { label: "Tomorrow", iso: add(1) });
  const toFri = (5 - d.getDay() + 7) % 7;
  const toSat = (6 - d.getDay() + 7) % 7;
  if (toFri > 1) out.push({ label: "Friday", iso: add(toFri) });
  if (toSat > 1) out.push({ label: "Shabbat", iso: add(toSat) });
  out.push({ label: "Next week", iso: add(7) });
  return out;
}

export default function Add() {
  const { submit, admin, posts } = useStore();
  const { account, loaded } = useAccount();
  const { id: editId } = useLocalSearchParams<{ id?: string }>();
  const nav = useNavigation();
  const [step, setStep] = useState<1 | 2 | 3>(editId ? 2 : 1);
  const [f, setF] = useState<Form>(() => blank(account?.org ?? ""));
  const [restored, setRestored] = useState(false);
  const [open, setOpen] = useState<"" | "start" | "end" | "t1" | "t2" | "by">("");
  const [more, setMore] = useState(false);
  const [multi, setMulti] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [placeFocus, setPlaceFocus] = useState(false);
  const ready = useRef(false);
  const scroll = useRef<ScrollView>(null);

  const set = (p: Partial<Form>) => setF((o) => ({ ...o, ...p }));
  const tpl = TEMPLATES.find((t) => t.id === f.tpl) ?? TEMPLATES[0];
  const event = tpl.kind === "event";

  useLayoutEffect(() => {
    nav.setOptions({ title: editId ? "Edit post" : step === 1 ? "New post" : step === 2 ? tpl.label : "Preview" });
  }, [nav, step, tpl.label, editId]);

  // Load the post being edited, or the unfinished draft.
  useEffect(() => {
    AsyncStorage.getItem(RECENT)
      .then((v) => v && setRecent(JSON.parse(v)))
      .catch(() => {});
    if (editId) {
      const p = posts.find((x) => x.id === editId);
      const use = (q?: ServerPost) => {
        if (q) {
          setF(fromPost(q));
          setMulti(!!q.endDate);
          setMore(!!(q.cost || q.signup || q.url));
        }
        ready.current = true;
      };
      if (p) use(p);
      else myPosts().then((l) => use(l?.find((x: ServerPost) => x.id === editId)));
      return;
    }
    AsyncStorage.getItem(DRAFT)
      .then((v) => {
        if (v) {
          const d = JSON.parse(v) as Form;
          if (d.title || d.body || d.image) {
            setF({ ...d, image: d.image?.base64 ? d.image : undefined });
            setMulti(!!d.endDate);
            setRestored(true);
            if (d.tpl) setStep(2);
          }
        }
      })
      .catch(() => {})
      .finally(() => (ready.current = true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!editId && ready.current) AsyncStorage.setItem(DRAFT, JSON.stringify(f)).catch(() => {});
  }, [f, editId]);

  const linkOk = (u: string) => !u.trim() || /^https?:\/\//i.test(u.trim());
  const problems = [
    !f.title.trim() && (event ? "Add the event name" : "Add a headline"),
    event && !f.date && "Choose the date",
    event && multi && !f.endDate && "Choose the last day",
    !event && !f.body.trim() && "Write the announcement",
    !linkOk(f.url) && "The more-info link must start with http",
    f.signup && !linkOk(f.signupUrl) && "The sign-up link must start with http",
    f.signup && !f.signupUrl.trim() && !f.signupContact.trim() && "Add a sign-up link or a contact",
  ].filter(Boolean) as string[];

  const pick = async () => {
    // compressed JPEG so the feed stays quick
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.45, base64: true });
    if (!r.canceled) {
      const a = r.assets[0];
      let b64 = a.base64 ?? undefined;
      if (!b64 && a.uri.startsWith("data:")) b64 = a.uri.split(",")[1];
      set({ image: { uri: a.uri, ratio: a.width && a.height ? a.width / a.height : 0.82, base64: b64 }, removeImage: false });
    }
  };

  const placeList = useMemo(() => {
    const q = f.location.trim().toLowerCase();
    const all = [...recent, ...places.map((p) => p.name)].filter((v, i, a) => a.indexOf(v) === i);
    return (q ? all.filter((n) => n.toLowerCase().includes(q) && n.toLowerCase() !== q) : all).slice(0, 6);
  }, [f.location, recent]);

  const preview: Post = {
    id: editId ?? "preview",
    kind: tpl.kind,
    title: f.title.trim() || tpl.title,
    body: f.body.trim(),
    date: event ? f.date : undefined,
    endDate: event && multi ? f.endDate : undefined,
    time: event ? f.time : undefined,
    endTime: event && f.time ? f.endTime : undefined,
    location: event ? f.location.trim() || undefined : undefined,
    host: f.host.trim() || undefined,
    cost: event ? f.cost.trim() || undefined : undefined,
    signup: event && f.signup ? true : undefined,
    image: f.image?.uri,
    ratio: f.image?.ratio,
    source: "manual",
    createdAt: new Date().toISOString(),
  };

  const send = async () => {
    if (problems.length) return tell(problems[0]);
    setBusy(true);
    const t = (v: string) => v.trim() || undefined;
    const r = await submit(
      {
        kind: tpl.kind,
        title: f.title.trim(),
        body: f.body.trim(),
        imageBase64: f.image?.base64,
        removeImage: f.removeImage || undefined,
        ratio: f.image?.ratio,
        url: t(f.url),
        host: t(f.host),
        ...(event
          ? {
              date: f.date,
              endDate: multi ? f.endDate : undefined,
              time: f.time,
              endTime: f.time ? f.endTime : undefined,
              location: t(f.location),
              cost: t(f.cost),
              signup: f.signup || undefined,
              signupUrl: f.signup ? t(f.signupUrl) : undefined,
              signupContact: f.signup ? t(f.signupContact) : undefined,
              signupBy: f.signup ? f.signupBy : undefined,
            }
          : {}),
      },
      editId,
    );
    setBusy(false);
    if (!r.ok) return tell("Not sent", r.error);
    if (!editId) AsyncStorage.removeItem(DRAFT).catch(() => {});
    if (event && f.location.trim()) {
      const next = [f.location.trim(), ...recent.filter((x) => x !== f.location.trim())].slice(0, 5);
      AsyncStorage.setItem(RECENT, JSON.stringify(next)).catch(() => {});
    }
    tell(
      editId ? "Saved" : r.live ? "Posted" : "Sent to the admins",
      r.live ? "Everyone can see it now." : "It shows up for everyone once an admin approves it. You can follow it in Settings › My posts.",
    );
    router.back();
  };

  const startOver = () => {
    AsyncStorage.removeItem(DRAFT).catch(() => {});
    setF(blank(account?.org ?? ""));
    setMulti(false);
    setRestored(false);
    setStep(1);
  };

  if (loaded && !admin && account?.role !== "poster") {
    return (
      <View style={[s.screen, { padding: 24, justifyContent: "center", gap: 14 }]}>
        <Ionicons name="lock-closed-outline" size={34} color={C.teal} style={{ alignSelf: "center" }} />
        <Text style={s.lockTitle}>Posting is for approved posters</Text>
        <Text style={s.hint}>Apply in Settings. Once an admin approves you, you can post from here.</Text>
        <Pressable style={s.main} onPress={() => router.replace(account ? "/apply" : "/account?next=apply")}>
          <Text style={s.mainText}>Apply to post</Text>
        </Pressable>
      </View>
    );
  }

  // ---- step 1: what kind ----
  if (step === 1) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <Steps step={1} />
        <Text style={s.h1}>What are you posting?</Text>
        <View style={s.tiles}>
          {TEMPLATES.map((t) => (
            <Pressable
              key={t.id}
              style={({ pressed }) => [s.tile, f.tpl === t.id && s.tileOn, pressed && { opacity: 0.85 }]}
              onPress={() => {
                set({ tpl: t.id });
                setStep(2);
              }}
              accessibilityRole="button"
            >
              <View style={[s.tileIcon, t.kind === "announcement" && { backgroundColor: "#3A2219" }]}>
                <Ionicons name={t.icon} size={22} color={t.kind === "announcement" ? C.coral : C.teal} />
              </View>
              <Text style={s.tileLabel}>{t.label}</Text>
              <Text style={s.tileSub}>{t.sub}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    );
  }

  // ---- step 3: preview ----
  if (step === 3) {
    return (
      <View style={s.screen}>
        <ScrollView contentContainerStyle={s.content}>
          <Steps step={3} />
          <Text style={s.h1}>This is how it will look</Text>
          <Text style={[s.hint, { textAlign: "left", marginBottom: 6 }]}>On Home{event && f.date ? ` and on ${new Date(f.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} in the Calendar` : ""}.</Text>
          <View pointerEvents="none">
            <PosterCard post={preview} />
          </View>
          <View style={s.summary}>
            {event ? <Line icon="time-outline" text={[dateRange(preview), f.time ? (f.endTime ? `${f.time} – ${f.endTime}` : f.time) : "All day"].join(" · ")} /> : null}
            {event && f.location.trim() ? <Line icon="location-outline" text={f.location.trim()} /> : null}
            {f.host.trim() ? <Line icon="people-outline" text={f.host.trim()} /> : null}
            {event && f.signup ? <Line icon="create-outline" text={`Sign-up: ${f.signupUrl.trim() || f.signupContact.trim()}`} /> : null}
            {f.url.trim() ? <Line icon="link-outline" text={f.url.trim()} /> : null}
          </View>
        </ScrollView>
        <Footer>
          <Pressable style={s.back} onPress={() => setStep(2)}>
            <Text style={s.backText}>Edit</Text>
          </Pressable>
          <Pressable style={[s.main, { flex: 1 }]} onPress={send} disabled={busy}>
            {busy ? <ActivityIndicator color="#000" /> : <Text style={s.mainText}>{editId ? (admin ? "Save" : "Save and send") : admin ? "Post it" : "Send to admins"}</Text>}
          </Pressable>
        </Footer>
      </View>
    );
  }

  // ---- step 2: details ----
  const days = quickDays();
  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <ScrollView ref={scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        {!editId ? <Steps step={2} /> : null}
        {restored ? (
          <View style={s.restored}>
            <Ionicons name="document-text-outline" size={18} color={C.teal} />
            <Text style={s.restoredText}>Picked up where you left off</Text>
            <Pressable onPress={startOver} hitSlop={8}>
              <Text style={s.link}>Start over</Text>
            </Pressable>
          </View>
        ) : null}

        <Pressable onPress={pick} style={[s.flyer, f.image && { borderStyle: "solid", borderColor: C.line }]}>
          {f.image ? (
            <Image source={{ uri: f.image.uri }} style={{ width: "100%", aspectRatio: f.image.ratio }} resizeMode="cover" />
          ) : (
            <View style={s.flyerEmpty}>
              <Ionicons name="image-outline" size={30} color={C.teal} />
              <Text style={s.flyerText}>{event ? "Add the flyer" : "Add a picture"}</Text>
              <Text style={s.flyerSub}>Optional · without one, the title goes on a colored card</Text>
            </View>
          )}
        </Pressable>
        {f.image ? (
          <View style={s.flyerBtns}>
            <Pressable onPress={pick} hitSlop={6}>
              <Text style={s.link}>Change picture</Text>
            </Pressable>
            <Pressable onPress={() => set({ image: undefined, removeImage: true })} hitSlop={6}>
              <Text style={[s.link, { color: C.danger }]}>Remove</Text>
            </Pressable>
          </View>
        ) : null}

        <Label text={event ? "Name" : "Headline"} />
        <TextInput placeholderTextColor="#5E7479" style={[s.input, s.big]} placeholder={tpl.title} value={f.title} onChangeText={(v) => set({ title: v })} maxLength={120} />

        {event ? (
          <>
            <Label text="When" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
              {days.map((d) => (
                <Pressable key={d.label} style={[s.chip, f.date === d.iso && s.chipOn]} onPress={() => (set({ date: d.iso }), setOpen(""))}>
                  <Text style={[s.chipText, f.date === d.iso && { color: "#000" }]}>{d.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <DatePick label={multi ? "First day" : "Date"} value={f.date} onChange={(v) => set({ date: v })} min={isoDay(new Date())} open={open === "start"} onOpen={(o) => setOpen(o ? "start" : "")} />
            <Toggle label="Runs more than one day" value={multi} onChange={setMulti} />
            {multi ? <DatePick label="Last day" value={f.endDate} onChange={(v) => set({ endDate: v })} min={f.date} open={open === "end"} onOpen={(o) => setOpen(o ? "end" : "")} /> : null}
            <View style={s.pair}>
              <Pressable style={[s.chip, s.half, !f.time && s.chipOn]} onPress={() => (set({ time: undefined, endTime: undefined }), setOpen(""))}>
                <Text style={[s.chipText, !f.time && { color: "#000" }]}>All day</Text>
              </Pressable>
              <Pressable style={[s.chip, s.half, !!f.time && s.chipOn]} onPress={() => (f.time ? null : (set({ time: "7:30 PM" }), setOpen("t1")))}>
                <Text style={[s.chipText, !!f.time && { color: "#000" }]}>At a time</Text>
              </Pressable>
            </View>
            {f.time ? (
              <View style={{ gap: 10 }}>
                <TimePick label="Starts" value={f.time} onChange={(v) => set({ time: v })} open={open === "t1"} onOpen={(o) => setOpen(o ? "t1" : "")} />
                <TimePick label="Ends (optional)" value={f.endTime} onChange={(v) => set({ endTime: v })} open={open === "t2"} onOpen={(o) => setOpen(o ? "t2" : "")} clearable />
              </View>
            ) : null}

            <Label text="Where" />
            <TextInput
              placeholderTextColor="#5E7479"
              style={s.input}
              placeholder="Shul, school, or address"
              value={f.location}
              onChangeText={(v) => set({ location: v })}
              onFocus={() => setPlaceFocus(true)}
              onBlur={() => setTimeout(() => setPlaceFocus(false), 150)}
            />
            {placeFocus && placeList.length ? (
              <View style={s.suggest}>
                {placeList.map((n) => (
                  <Pressable key={n} style={s.suggestRow} onPress={() => (set({ location: n }), setPlaceFocus(false))}>
                    <Ionicons name={recent.includes(n) ? "time-outline" : "location-outline"} size={16} color={C.sub} />
                    <Text style={s.suggestText} numberOfLines={1}>
                      {n}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </>
        ) : null}

        <Label text={event ? "Hosted by" : "From"} />
        <TextInput placeholderTextColor="#5E7479" style={s.input} placeholder={event ? "Shul, school or group" : "Who it's from (optional)"} value={f.host} onChangeText={(v) => set({ host: v })} />

        <Label text={event ? "Details" : "Announcement"} />
        <TextInput placeholderTextColor="#5E7479" style={[s.input, s.area]} placeholder={tpl.body} value={f.body} onChangeText={(v) => set({ body: v })} multiline maxLength={2000} />

        <Pressable style={s.moreBtn} onPress={() => setMore(!more)} accessibilityRole="button">
          <Text style={s.moreText}>{event ? "Cost, sign-up and links" : "Add a link"}</Text>
          <Ionicons name={more ? "chevron-up" : "chevron-down"} size={18} color={C.teal} />
        </Pressable>
        {more ? (
          <View style={{ gap: 10 }}>
            {event ? <TextInput placeholderTextColor="#5E7479" style={s.input} placeholder="Cost (Free, $18, $36 per family)" value={f.cost} onChangeText={(v) => set({ cost: v })} /> : null}
            {event ? <Toggle label="People need to sign up" value={f.signup} onChange={(v) => set({ signup: v })} /> : null}
            {event && f.signup ? (
              <>
                <TextInput placeholderTextColor="#5E7479" style={s.input} placeholder="Sign-up link (https://…)" value={f.signupUrl} onChangeText={(v) => set({ signupUrl: v })} autoCapitalize="none" keyboardType="url" />
                <TextInput placeholderTextColor="#5E7479" style={s.input} placeholder="Or a phone / email to contact" value={f.signupContact} onChangeText={(v) => set({ signupContact: v })} />
                <DatePick label="Sign up by (optional)" value={f.signupBy} onChange={(v) => set({ signupBy: v })} min={isoDay(new Date())} open={open === "by"} onOpen={(o) => setOpen(o ? "by" : "")} />
              </>
            ) : null}
            <TextInput placeholderTextColor="#5E7479" style={s.input} placeholder="More-info link (https://…)" value={f.url} onChangeText={(v) => set({ url: v })} autoCapitalize="none" keyboardType="url" />
          </View>
        ) : null}
      </ScrollView>
      <Footer>
        {!editId ? (
          <Pressable style={s.back} onPress={() => setStep(1)}>
            <Text style={s.backText}>Back</Text>
          </Pressable>
        ) : null}
        <Pressable style={[s.main, { flex: 1 }, problems.length > 0 && { opacity: 0.5 }]} onPress={() => (problems.length ? tell(problems[0]) : setStep(3))}>
          <Text style={s.mainText}>{problems.length ? problems[0] : "Preview"}</Text>
        </Pressable>
      </Footer>
    </KeyboardAvoidingView>
  );
}

function Steps({ step }: { step: number }) {
  return (
    <View style={s.steps}>
      {["Type", "Details", "Preview"].map((l, i) => (
        <View key={l} style={{ flex: 1, gap: 6 }}>
          <View style={[s.stepBar, i < step && { backgroundColor: C.teal }]} />
          <Text style={[s.stepText, i + 1 === step && { color: C.ink }]}>{l}</Text>
        </View>
      ))}
    </View>
  );
}
const Label = ({ text }: { text: string }) => <Text style={s.label}>{text}</Text>;
const Footer = ({ children }: { children: ReactNode }) => <View style={s.footer}>{children}</View>;
function Line({ icon, text }: { icon: Icon; text: string }) {
  return (
    <View style={s.line}>
      <Ionicons name={icon} size={17} color={C.teal} />
      <Text style={s.lineText}>{text}</Text>
    </View>
  );
}
function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable style={s.toggle} onPress={() => onChange(!value)}>
      <Text style={s.toggleLabel}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.deep, false: "#26353A" }} thumbColor="#fff" />
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingBottom: 40, gap: 10 },
  h1: { fontFamily: F.black, fontSize: 26, letterSpacing: -0.5, color: C.ink, marginTop: 6, marginBottom: 4 },
  steps: { flexDirection: "row", gap: 8, marginBottom: 6 },
  stepBar: { height: 4, borderRadius: 2, backgroundColor: C.line },
  stepText: { fontFamily: F.semi, fontSize: 12, color: C.sub },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { width: "48%", flexGrow: 1, backgroundColor: C.card, borderRadius: 22, padding: 16, gap: 4, borderWidth: 1, borderColor: C.line, minHeight: 128 },
  tileOn: { borderColor: C.teal },
  tileIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#16262A", alignItems: "center", justifyContent: "center", marginBottom: 8 },
  tileLabel: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  tileSub: { fontFamily: F.reg, fontSize: 13, color: C.sub },
  restored: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#0F1E21", borderRadius: 16, padding: 12 },
  restoredText: { fontFamily: F.semi, fontSize: 14, color: C.ink, flex: 1 },
  link: { fontFamily: F.bold, fontSize: 14, color: C.teal },
  flyer: { backgroundColor: C.card, borderRadius: R.card, overflow: "hidden", borderWidth: 1.5, borderColor: C.deep, borderStyle: "dashed" },
  flyerEmpty: { alignItems: "center", justifyContent: "center", paddingVertical: 28, paddingHorizontal: 20, gap: 4 },
  flyerText: { fontFamily: F.bold, fontSize: 16, color: C.teal, marginTop: 4 },
  flyerSub: { fontFamily: F.reg, fontSize: 12, color: C.sub, textAlign: "center" },
  flyerBtns: { flexDirection: "row", justifyContent: "center", gap: 24 },
  label: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1.3, color: C.sub, textTransform: "uppercase", marginTop: 10, marginLeft: 4 },
  input: { backgroundColor: C.card, color: C.ink, fontFamily: F.reg, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 13, fontSize: 16, minWidth: 0 },
  big: { fontFamily: F.bold, fontSize: 19 },
  area: { minHeight: 110, textAlignVertical: "top" },
  chips: { gap: 8, paddingRight: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: R.pill, backgroundColor: C.card, alignItems: "center" },
  chipOn: { backgroundColor: C.teal },
  chipText: { fontFamily: F.bold, fontSize: 14, color: C.ink },
  pair: { flexDirection: "row", gap: 8 },
  half: { flex: 1 },
  suggest: { backgroundColor: C.card, borderRadius: 16, overflow: "hidden", marginTop: -4 },
  suggestRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  suggestText: { fontFamily: F.reg, fontSize: 15, color: C.ink, flex: 1 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.card, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10 },
  toggleLabel: { fontFamily: F.semi, fontSize: 15, color: C.ink, flex: 1 },
  moreBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12, marginTop: 6 },
  moreText: { fontFamily: F.bold, fontSize: 15, color: C.teal },
  footer: { flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Platform.OS === "ios" ? 30 : 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, backgroundColor: C.bg },
  main: { backgroundColor: C.teal, borderRadius: R.pill, paddingVertical: 15, paddingHorizontal: 20, alignItems: "center", justifyContent: "center", minHeight: 52 },
  mainText: { fontFamily: F.black, fontSize: 16, color: "#000" },
  back: { borderRadius: R.pill, paddingHorizontal: 22, alignItems: "center", justifyContent: "center", backgroundColor: C.card },
  backText: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  summary: { backgroundColor: C.card, borderRadius: 20, padding: 14, gap: 10, marginTop: 4 },
  line: { flexDirection: "row", gap: 10, alignItems: "center" },
  lineText: { fontFamily: F.reg, fontSize: 15, color: C.ink, flex: 1 },
  lockTitle: { fontFamily: F.black, fontSize: 20, color: C.ink, textAlign: "center" },
  hint: { fontFamily: F.reg, fontSize: 14, color: C.sub, textAlign: "center", lineHeight: 20 },
});
