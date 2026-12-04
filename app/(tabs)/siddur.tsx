import { ComponentType, useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";

// The real screen is loaded inside a guard: if loading or drawing it fails, the reason is shown here.
export default function SiddurRoute() {
  const [Screen, setScreen] = useState<ComponentType | null>(null);
  const [err, setErr] = useState("");
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const m = require("../../components/SiddurScreen");
        setScreen(() => m.default);
      } catch (e: any) {
        setErr(String(e?.stack || e?.message || e).slice(0, 1200));
      }
    }, 60);
    return () => clearTimeout(id);
  }, []);
  if (Screen) return <Screen />;
  return (
    <View style={{ flex: 1, backgroundColor: "#0F1517", paddingTop: 80, paddingHorizontal: 24 }}>
      <ScrollView>
        <Text style={{ color: "#fff", fontSize: 20, textAlign: "center" }}>{err ? "Siddur failed to load" : `Loading the Siddur… ${sec}s`}</Text>
        {err ? <Text style={{ color: "#9aa", fontSize: 12, marginTop: 14 }}>{err}</Text> : null}
      </ScrollView>
    </View>
  );
}
