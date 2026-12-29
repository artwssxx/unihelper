import * as Haptics from "expo-haptics";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { tr, useLang } from "~/i18n";

const APress = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle>; scale?: number; haptic?: "light" | "medium" | "select" | false };

/** Нажатие с пружинкой и лёгкой вибрацией — у всех кнопок и карточек приложения. */
export function Press({ style, scale = 0.96, haptic = "light", onPressIn, onPressOut, onPress, accessibilityLabel, ...rest }: Props) {
  const s = useSharedValue(1);
  const lang = useLang();
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <APress
      {...rest}
      accessibilityLabel={accessibilityLabel && tr(accessibilityLabel, lang)}
      onPressIn={(e) => { s.set(withSpring(scale, { damping: 18, stiffness: 420 })); onPressIn?.(e); }}
      onPressOut={(e) => { s.set(withSpring(1, { damping: 12, stiffness: 260 })); onPressOut?.(e); }}
      onPress={(e) => {
        if (haptic === "select") Haptics.selectionAsync().catch(() => {});
        else if (haptic) Haptics.impactAsync(haptic === "medium" ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.(e);
      }}
      style={[style, anim]}
    />
  );
}
