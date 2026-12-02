import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold, Outfit_800ExtraBold } from "@expo-google-fonts/outfit";
import { Unbounded_700Bold, Unbounded_800ExtraBold } from "@expo-google-fonts/unbounded";
import { FrankRuhlLibre_500Medium } from "@expo-google-fonts/frank-ruhl-libre";
import { StoreProvider } from "../data/store";
import { C, F } from "../theme";

export default function RootLayout() {
  const [loaded] = useFonts({
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
    Unbounded_700Bold,
    Unbounded_800ExtraBold,
    FrankRuhlLibre_500Medium,
  });
  if (!loaded) return null;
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
        <Stack.Screen name="siddur/[service]" options={{ title: "Siddur" }} />
        <Stack.Screen name="siddur/read" options={{ title: "Siddur" }} />
        <Stack.Screen name="add" options={{ title: "Add a post", presentation: "modal" }} />
      </Stack>
    </StoreProvider>
  );
}
