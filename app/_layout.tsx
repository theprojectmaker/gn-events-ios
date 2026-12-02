import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { StoreProvider } from "../data/store";
import { C } from "../theme";

export default function RootLayout() {
  return (
    <StoreProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: C.bg },
          headerTintColor: C.teal,
          headerTitleStyle: { color: C.ink, fontWeight: "700" },
          contentStyle: { backgroundColor: C.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="post/[id]" options={{ title: "Flyer" }} />
        <Stack.Screen name="siddur/[service]" options={{ title: "Siddur" }} />
        <Stack.Screen name="siddur/read" options={{ title: "Siddur" }} />
        <Stack.Screen name="add" options={{ title: "Add a flyer", presentation: "modal" }} />
      </Stack>
    </StoreProvider>
  );
}
