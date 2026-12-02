import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { Platform, StyleProp, View, ViewStyle } from "react-native";

// True on iOS 26 and later, where the system Liquid Glass material exists.
export const LIQUID = (() => {
  try {
    return Platform.OS === "ios" && isLiquidGlassAvailable();
  } catch {
    return false;
  }
})();

const web = (css: string) => ({ backdropFilter: css, WebkitBackdropFilter: css }) as unknown as ViewStyle;

// A floating surface: real Liquid Glass where the system has it. Elsewhere a dark frosted film with
// a hairline edge, blurred behind in the browser and nearly solid on phones that cannot blur.
export function Glass({ style, children }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  if (LIQUID) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme="dark" style={style}>
        {children}
      </GlassView>
    );
  }
  const fallback: ViewStyle = {
    backgroundColor: Platform.OS === "web" ? "rgba(20,28,30,0.55)" : "rgba(18,24,26,0.94)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    ...(Platform.OS === "web" ? web("blur(22px) saturate(160%)") : null),
  };
  return <View style={[style, fallback]}>{children}</View>;
}
