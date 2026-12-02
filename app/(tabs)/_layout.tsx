import { Link, Tabs } from "expo-router";
import { Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { C } from "../../theme";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: C.bg },
        headerTintColor: C.teal,
        headerTitleStyle: { color: C.ink, fontWeight: "700" },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: C.bg },
        tabBarActiveTintColor: C.teal,
        tabBarInactiveTintColor: C.sub,
        tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.rule },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Flyers",
          tabBarIcon: ({ color, size }) => <Ionicons name="newspaper" size={size} color={color} />,
          headerRight: () => (
            <Link href="/add" asChild>
              <Pressable hitSlop={10} style={{ marginRight: 14 }} accessibilityLabel="Add a flyer">
                <Ionicons name="add-circle" size={28} color={C.teal} />
              </Pressable>
            </Link>
          ),
        }}
      />
      <Tabs.Screen
        name="minyan"
        options={{
          title: "Minyan",
          tabBarIcon: ({ color, size }) => <Ionicons name="time" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="siddur"
        options={{
          title: "Siddur",
          tabBarIcon: ({ color, size }) => <Ionicons name="book" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
