import { Tabs } from "expo-router";
import { TabBar } from "../../components/TabBar";
import { C } from "../../theme";

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(p) => <TabBar {...p} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="calendar" options={{ title: "Calendar" }} />
      <Tabs.Screen name="minyan" options={{ title: "Minyan" }} />
      <Tabs.Screen name="siddur" options={{ title: "Siddur" }} />
    </Tabs>
  );
}
