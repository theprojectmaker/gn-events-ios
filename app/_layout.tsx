import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Outfit_500Medium } from "@expo-google-fonts/outfit/500Medium";
import { Outfit_600SemiBold } from "@expo-google-fonts/outfit/600SemiBold";
import { Outfit_700Bold } from "@expo-google-fonts/outfit/700Bold";
import { Outfit_800ExtraBold } from "@expo-google-fonts/outfit/800ExtraBold";
import { Unbounded_700Bold } from "@expo-google-fonts/unbounded/700Bold";
import { Unbounded_800ExtraBold } from "@expo-google-fonts/unbounded/800ExtraBold";
import { NotoSerifHebrew_500Medium } from "@expo-google-fonts/noto-serif-hebrew/500Medium";
import { NotoSerifHebrew_700Bold } from "@expo-google-fonts/noto-serif-hebrew/700Bold";
import { MishnahBanner } from "../components/MishnahBanner";
import { MissedSheet } from "../components/MissedSheet";
import { Welcome } from "../components/Welcome";
import { useOtaUpdate } from "../data/ota";
import "../data/siddur";
import { topUpReminders } from "../data/reminders";
import { refreshSiteWeek } from "../data/site";
import { AppState } from "react-native";
import { useEffect } from "react";
import { StoreProvider } from "../data/store";
import { C, F } from "../theme";

export default function RootLayout() {
  useOtaUpdate();
  useEffect(() => topUpReminders(), []);
  // fresh times from gnzmanim.com every day
  useEffect(() => {
    refreshSiteWeek();
    const sub = AppState.addEventListener("change", (st) => st === "active" && refreshSiteWeek());
    return () => sub.remove();
  }, []);
  const [loaded, fontError] = useFonts({
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
    Unbounded_700Bold,
    Unbounded_800ExtraBold,
    NotoSerifHebrew_500Medium,
    NotoSerifHebrew_700Bold,
  });
  if (!loaded && !fontError) return null;
  return (
    <StoreProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: C.bg },
          headerShadowVisible: false,
          headerTintColor: C.teal,
          headerTitleStyle: { fontFamily: F.bold, fontSize: 17, color: C.ink },
          contentStyle: { backgroundColor: C.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="post/[id]" options={{ title: "" }} />
        <Stack.Screen name="shul/[slug]" options={{ title: "", headerBackTitle: "Back" }} />
        <Stack.Screen name="add" options={{ title: "New post", presentation: "modal" }} />
        <Stack.Screen name="settings" options={{ title: "Settings", headerBackTitle: "Back" }} />
        <Stack.Screen name="account" options={{ title: "Account" }} />
        <Stack.Screen name="apply" options={{ title: "Apply to post" }} />
        <Stack.Screen name="mine" options={{ title: "My posts" }} />
        <Stack.Screen name="review" options={{ title: "Posting applications" }} />
      </Stack>
      <MissedSheet />
      <Welcome />
      <MishnahBanner />
    </StoreProvider>
  );
}
