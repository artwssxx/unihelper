import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { qrMatrix, qrPath } from "./qr";
import { tr } from "~/i18n";

/** QR билета: тёмные модули на белом (камера должна видеть контраст в обеих темах). */
export function QrCode({ value, size = 200, color, bg = "#ffffff" }: { value: string; size?: number; color: string; bg?: string }) {
  const m = useMemo(() => qrMatrix(value), [value]);
  if (!m) return null;
  const quiet = 2, n = m.length + quiet * 2;
  const px = Math.max(1, Math.floor(size / n)) * n; // целое число точек на модуль — края модулей ровные
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={tr("QR-код билета для отметки присутствия")}>
      <Svg width={px} height={px} viewBox={`0 0 ${n} ${n}`}>
        <Rect x={0} y={0} width={n} height={n} fill={bg} />
        <Path d={qrPath(m, quiet)} fill={color} />
      </Svg>
    </View>
  );
}
