import Ionicons from "@expo/vector-icons/Ionicons";
import { ReactNode } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Switch, Text, TextInput, TextInputProps, View } from "react-native";
import { C, F, R } from "../theme";

// Building blocks shared by Settings, Account, Apply and Review: grouped cards with plain rows.
type Icon = keyof typeof Ionicons.glyphMap;

export const tell = (t: string, m?: string) => (Platform.OS === "web" ? window.alert([t, m].filter(Boolean).join("\n")) : Alert.alert(t, m));

export function ask(title: string, msg: string, yes: string, run: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n${msg}`)) run();
  } else Alert.alert(title, msg, [{ text: "Cancel", style: "cancel" }, { text: yes, style: "destructive", onPress: run }]);
}

export function Group({ title, foot, children }: { title?: string; foot?: string; children: ReactNode }) {
  return (
    <View style={s.group}>
      {title ? <Text style={s.groupTitle}>{title}</Text> : null}
      <View style={s.card}>{children}</View>
      {foot ? <Text style={s.foot}>{foot}</Text> : null}
    </View>
  );
}

export function Row({
  icon,
  label,
  sub,
  value,
  onPress,
  tint,
  last,
  right,
}: {
  icon?: Icon;
  label: string;
  sub?: string;
  value?: string;
  onPress?: () => void;
  tint?: string;
  last?: boolean;
  right?: ReactNode;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [s.row, !last && s.rowLine, pressed && { backgroundColor: "#152024" }]} accessibilityRole={onPress ? "button" : undefined}>
      {icon ? (
        <View style={[s.iconBox, tint ? { backgroundColor: tint + "22" } : null]}>
          <Ionicons name={icon} size={18} color={tint ?? C.teal} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={[s.label, tint === C.danger && { color: C.danger }]}>{label}</Text>
        {sub ? <Text style={s.sub}>{sub}</Text> : null}
      </View>
      {value ? <Text style={s.value}>{value}</Text> : null}
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={17} color={C.sub} /> : null)}
    </Pressable>
  );
}

export function SwitchRow({ icon, label, sub, value, onChange, last }: { icon?: Icon; label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  return (
    <Row
      icon={icon}
      label={label}
      sub={sub}
      last={last}
      onPress={() => onChange(!value)}
      right={<Switch value={value} onValueChange={onChange} trackColor={{ true: C.deep, false: "#26353A" }} thumbColor="#fff" />}
    />
  );
}

export function Field({ label, hint, ...p }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput placeholderTextColor="#5E7479" style={[s.input, p.multiline && { minHeight: 96, textAlignVertical: "top" }]} {...p} />
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Button({ title, onPress, busy, kind = "main", disabled }: { title: string; onPress: () => void; busy?: boolean; kind?: "main" | "quiet" | "danger"; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      style={({ pressed }) => [s.btn, kind === "quiet" && s.btnQuiet, kind === "danger" && s.btnDanger, (disabled || busy) && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
      accessibilityRole="button"
    >
      {busy ? <ActivityIndicator color={kind === "main" ? "#000" : C.teal} /> : <Text style={[s.btnText, kind !== "main" && { color: kind === "danger" ? C.danger : C.teal }]}>{title}</Text>}
    </Pressable>
  );
}

export function Pill({ text, color }: { text: string; color: string }) {
  return (
    <View style={[s.pill, { backgroundColor: color + "22", borderColor: color + "55" }]}>
      <Text style={[s.pillText, { color }]}>{text}</Text>
    </View>
  );
}

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 16, paddingBottom: 60, gap: 4 },
  lead: { fontFamily: F.reg, fontSize: 15, lineHeight: 22, color: C.sub },
  h1: { fontFamily: F.black, fontSize: 26, letterSpacing: -0.5, color: C.ink },
});

const s = StyleSheet.create({
  group: { marginTop: 18 },
  groupTitle: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1.3, color: C.sub, textTransform: "uppercase", marginBottom: 8, marginLeft: 6 },
  card: { backgroundColor: C.card, borderRadius: 20, overflow: "hidden", borderWidth: 1, borderColor: C.line },
  foot: { fontFamily: F.reg, fontSize: 12, lineHeight: 17, color: C.sub, marginTop: 8, marginHorizontal: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 13, minHeight: 54 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  iconBox: { width: 32, height: 32, borderRadius: 10, backgroundColor: "#16262A", alignItems: "center", justifyContent: "center" },
  label: { fontFamily: F.semi, fontSize: 16, color: C.ink },
  sub: { fontFamily: F.reg, fontSize: 13, lineHeight: 18, color: C.sub, marginTop: 1 },
  value: { fontFamily: F.semi, fontSize: 14, color: C.sub },
  fieldLabel: { fontFamily: F.bold, fontSize: 13, color: C.sub, marginLeft: 4 },
  input: { backgroundColor: C.card, color: C.ink, fontFamily: F.reg, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 13, fontSize: 16, borderWidth: 1, borderColor: C.line, minWidth: 0 },
  hint: { fontFamily: F.reg, fontSize: 12, color: C.sub, marginLeft: 4 },
  btn: { backgroundColor: C.teal, borderRadius: R.pill, paddingVertical: 15, alignItems: "center", justifyContent: "center", minHeight: 52 },
  btnQuiet: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  btnDanger: { backgroundColor: "transparent" },
  btnText: { fontFamily: F.black, fontSize: 16, color: "#000" },
  pill: { borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, alignSelf: "flex-start" },
  pillText: { fontFamily: F.bold, fontSize: 12 },
});
