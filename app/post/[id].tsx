import Ionicons from "@expo/vector-icons/Ionicons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ReactNode } from "react";
import { Alert, Image, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { isNew, tint } from "../../components/PosterCard";
import { dateRange, isoDay, kindOf, minutesOf, timeRange, whenLabel } from "../../data/posts";
import { canRemind, remind, unremind, useReminderIds } from "../../data/reminders";
import { useAccount } from "../../data/account";
import { addToCalendar, toggleSaved, useSaved } from "../../data/saved";
import { useStore } from "../../data/store";
import { C, F, R } from "../../theme";

const tell = (t: string, m?: string) => (Platform.OS === "web" ? window.alert([t, m].filter(Boolean).join("\n")) : Alert.alert(t, m));
const longDay = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

function Row({ icon, label, value, sub, action, onAction }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; sub?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={s.row}>
      <View style={s.icon}>
        <Ionicons name={icon} size={18} color={C.teal} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.rowLabel}>{label}</Text>
        <Text style={s.rowValue} selectable>{value}</Text>
        {sub ? <Text style={s.rowSub}>{sub}</Text> : null}
      </View>
      {action ? (
        <Pressable style={s.rowBtn} onPress={onAction} hitSlop={6}>
          <Text style={s.rowBtnText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const Btn = ({ label, onPress, primary, icon }: { label: string; onPress: () => void; primary?: boolean; icon?: keyof typeof Ionicons.glyphMap }): ReactNode => (
  <Pressable style={[s.btn, primary && s.btnOn]} onPress={onPress}>
    {icon ? <Ionicons name={icon} size={17} color={primary ? "#000" : C.ink} /> : null}
    <Text style={[s.btnText, primary && { color: "#000" }]}>{label}</Text>
  </Pressable>
);

export default function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { posts, remove, approve, admin } = useStore();
  const { account } = useAccount();
  const reminders = useReminderIds();
  const savedIds = useSaved();
  const post = posts.find((p) => p.id === id);

  if (!post) {
    return (
      <View style={s.center}>
        <Text style={s.muted}>This post was removed.</Text>
      </View>
    );
  }
  const event = kindOf(post) === "event";
  const when = whenLabel(post);
  const today = isoDay(new Date());

  // reminder: an hour before a readable start time, otherwise 9 AM on the first day
  const startAt = () => {
    if (!post.date) return null;
    const [y, m, d] = post.date.split("-").map(Number);
    const min = minutesOf(post.time);
    return min == null ? new Date(y, m - 1, d, 9, 0) : new Date(y, m - 1, d, 0, min - 60);
  };
  const rid = `post-${post.id}`;
  const reminded = reminders.has(rid);
  const toggleRemind = async () => {
    if (reminded) return unremind(rid);
    const at = startAt();
    if (!at) return;
    const r = await remind(rid, at, post.title, [when, post.location].filter(Boolean).join(" · "));
    if (r === "denied") tell("Notifications are off", "Turn them on for GN Events in Settings to get reminders.");
    if (r === "past") tell("Too late for a reminder", "This event has already started or is about to.");
    if (r === "set") tell("Reminder set", post.time ? "You'll get a notification an hour before." : "You'll get a notification at 9 AM that day.");
  };

  const isSaved = savedIds.includes(post.id);
  const toCalendar = async () => {
    const r = await addToCalendar(post);
    if (r === "denied") tell("Calendar access is off", "Allow GN Events to add events in iPhone Settings › GN Events › Calendars.");
    if (r === "failed") tell("Couldn't open the calendar", "Try again in a moment.");
  };

  const share = () =>
    Share.share({
      message: [post.title, when, post.location, post.body, post.signupUrl ? `Sign up: ${post.signupUrl}` : "", post.url].filter(Boolean).join("\n"),
    });
  const directions = () => Linking.openURL(`https://maps.apple.com/?daddr=${encodeURIComponent(post.location + ", Great Neck, NY")}`);
  const contact = post.signupContact?.trim();
  const isEmail = !!contact && /@/.test(contact);
  const phone = contact && !isEmail ? contact.replace(/[^\d+]/g, "") : "";
  const closed = !!post.signupBy && post.signupBy < today;
  const soon = !!post.signupBy && !closed && (new Date(post.signupBy + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / 86400000 < 3;

  const del = () => {
    const go = () => {
      remove(post.id);
      router.back();
    };
    if (Platform.OS === "web") return window.confirm("Delete this post for everyone?") && go();
    Alert.alert("Delete this post for everyone?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: go },
    ]);
  };

  return (
    <ScrollView style={s.scroll} contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: event ? "Event" : "Announcement" }} />
      {post.image ? (
        <Image source={{ uri: post.image }} style={[s.poster, { aspectRatio: post.ratio ?? 0.82 }]} resizeMode="cover" />
      ) : (
        // No picture: a thin color band instead of repeating the title on a big card.
        <View style={[s.band, { backgroundColor: event ? tint(post.id) : C.teal }]} />
      )}

      <View style={s.chips}>
        {post.status === "pending" ? (
          <View style={[s.chip, { backgroundColor: "#3A2A12" }]}>
            <Text style={[s.chipText, { color: "#FFC56B" }]}>Waiting for approval</Text>
          </View>
        ) : null}
        {isNew(post) ? (
          <View style={s.chip}>
            <Text style={[s.chipText, { color: C.coral }]}>New</Text>
          </View>
        ) : null}
        {post.signup ? (
          <View style={s.chip}>
            <Text style={s.chipText}>Sign-up needed</Text>
          </View>
        ) : null}
        {post.cost ? (
          <View style={s.chip}>
            <Text style={s.chipText}>{post.cost}</Text>
          </View>
        ) : null}
      </View>

      <Text style={s.title}>{post.title}</Text>
      {post.host ? <Text style={s.host}>{event ? "Hosted by " : "From "}{post.host}</Text> : null}

      {event && (post.date || post.location) ? (
        <View style={s.card}>
          {post.date ? (
            <Row
              icon="calendar-outline"
              label="When"
              value={post.endDate ? `${dateRange(post)}` : longDay(post.date)}
              sub={timeRange(post)}
              action={canRemind && (post.endDate ?? post.date) >= today ? (reminded ? "Reminder ✓" : "Remind me") : undefined}
              onAction={toggleRemind}
            />
          ) : null}
          {post.location ? <Row icon="location-outline" label="Where" value={post.location} action="Directions" onAction={directions} /> : null}
        </View>
      ) : null}

      {post.signup ? (
        <View style={[s.card, s.signup]}>
          <Text style={s.signupTitle}>{closed ? "Sign-up has closed" : "Sign up to come"}</Text>
          {post.signupBy ? <Text style={[s.signupBy, soon && { color: C.coral }]}>{closed ? `It closed ${longDay(post.signupBy)}.` : `Sign up by ${longDay(post.signupBy)}`}</Text> : null}
          {contact ? <Text style={s.signupContact} selectable>{contact}</Text> : null}
          {!closed ? (
            <View style={s.btns}>
              {post.signupUrl ? <Btn label="Sign up" icon="open-outline" primary onPress={() => Linking.openURL(post.signupUrl!)} /> : null}
              {phone ? <Btn label="Call" icon="call-outline" primary={!post.signupUrl} onPress={() => Linking.openURL(`tel:${phone}`)} /> : null}
              {phone ? <Btn label="Text" icon="chatbubble-outline" onPress={() => Linking.openURL(`sms:${phone}`)} /> : null}
              {isEmail ? <Btn label="Email" icon="mail-outline" primary={!post.signupUrl} onPress={() => Linking.openURL(`mailto:${contact}?subject=${encodeURIComponent(post.title)}`)} /> : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {post.body ? (
        <View style={s.section}>
          <Text style={s.sectionTitle}>{event ? "About" : "Details"}</Text>
          <Text style={s.body} selectable>{post.body}</Text>
        </View>
      ) : null}

      <View style={[s.btns, { marginTop: 22 }]}>
        {post.url ? <Btn label="More info" icon="globe-outline" primary onPress={() => Linking.openURL(post.url!)} /> : null}
        {event && post.date && (post.endDate ?? post.date) >= today ? <Btn label="Add to calendar" icon="calendar-outline" primary={!post.url} onPress={toCalendar} /> : null}
      </View>
      <View style={[s.btns, { marginTop: 10 }]}>
        <Btn label={isSaved ? "Saved" : "Save"} icon={isSaved ? "bookmark" : "bookmark-outline"} onPress={() => toggleSaved(post.id)} />
        <Btn label="Share" icon="share-outline" onPress={share} />
      </View>

      <Text style={s.posted}>Posted {new Date(post.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric" })}</Text>

      {admin || (account && post.by === account.id) ? (
        <View style={s.admin}>
          <Text style={s.sectionTitle}>{admin ? "Admin" : "Your post"}</Text>
          <View style={s.btns}>
            {admin && post.status === "pending" ? <Btn label="Approve" icon="checkmark" primary onPress={() => approve(post.id)} /> : null}
            <Btn label="Edit" icon="create-outline" onPress={() => router.push(`/add?id=${post.id}`)} />
            <Pressable style={[s.btn, { borderColor: "#4A2523" }]} onPress={del}>
              <Text style={[s.btnText, { color: C.danger }]}>Delete for everyone</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg },
  muted: { fontFamily: F.reg, color: C.sub },
  poster: { width: "100%", borderRadius: R.card, backgroundColor: C.card },
  band: { height: 6, width: 64, borderRadius: 3, marginTop: 6 },
  textPoster: { width: "100%", aspectRatio: 1.25, borderRadius: R.card, padding: 22, justifyContent: "flex-end" },
  notice: { aspectRatio: undefined, minHeight: 150, borderWidth: 1, borderColor: C.line },
  noticeEyebrow: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.6, color: C.teal, marginBottom: 8 },
  textTitle: { fontFamily: F.black, fontSize: 36, lineHeight: 38, letterSpacing: -1, color: "#fff" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 },
  chip: { backgroundColor: C.card, borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 5 },
  chipText: { fontFamily: F.bold, fontSize: 13, color: C.teal },
  title: { fontFamily: F.black, fontSize: 28, lineHeight: 32, letterSpacing: -0.7, color: C.ink, marginTop: 10 },
  host: { fontFamily: F.semi, fontSize: 15, color: C.sub, marginTop: 4 },
  card: { backgroundColor: C.card, borderRadius: 22, marginTop: 18, borderWidth: 1, borderColor: C.line, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  icon: { width: 36, height: 36, borderRadius: 12, backgroundColor: "#000", alignItems: "center", justifyContent: "center" },
  rowLabel: { fontFamily: F.semi, fontSize: 12, color: C.sub },
  rowValue: { fontFamily: F.bold, fontSize: 16, color: C.ink, marginTop: 1 },
  rowSub: { fontFamily: F.semi, fontSize: 14, color: C.teal, marginTop: 1 },
  rowBtn: { backgroundColor: "#000", borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 7 },
  rowBtnText: { fontFamily: F.bold, fontSize: 13, color: C.teal },
  signup: { padding: 16, borderColor: C.deep },
  signupTitle: { fontFamily: F.black, fontSize: 19, color: C.ink },
  signupBy: { fontFamily: F.semi, fontSize: 14, color: C.teal, marginTop: 3 },
  signupContact: { fontFamily: F.semi, fontSize: 15, color: C.ink, marginTop: 8 },
  btns: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  btn: { flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 18, paddingVertical: 11, borderRadius: R.pill, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  btnOn: { backgroundColor: C.teal, borderColor: C.teal },
  btnText: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  section: { marginTop: 22 },
  sectionTitle: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1.4, color: C.sub, textTransform: "uppercase", marginBottom: 6 },
  body: { fontFamily: F.reg, fontSize: 16, lineHeight: 24, color: C.ink },
  posted: { fontFamily: F.reg, fontSize: 12, color: C.sub, marginTop: 22 },
  admin: { marginTop: 26, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
});
