import { ReactNode, useState } from "react";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { C } from "../theme";

const ROOF = 54;
const R = 28;

// The house roof from the logo, used once: the top edge of the next-minyan card.
export function RoofCard({ children, color = C.teal }: { children: ReactNode; color?: string }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const { w, h } = box;
  const d = `M0 ${ROOF} L${w / 2} 0 L${w} ${ROOF} L${w} ${h - R} Q${w} ${h} ${w - R} ${h} L${R} ${h} Q0 ${h} 0 ${h - R} Z`;
  return (
    <View onLayout={onLayout}>
      {w > 0 ? (
        <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
          <Path d={d} fill={color} />
        </Svg>
      ) : null}
      <View style={{ paddingTop: ROOF + 22, paddingBottom: 26, paddingHorizontal: 22, alignItems: "center" }}>{children}</View>
    </View>
  );
}
