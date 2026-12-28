import * as Haptics from "expo-haptics";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

const APress = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle>; scale?: number; haptic?: "light" | "medium" | "select" | false };

/** Нажатие с пружинкой и лёгкой вибрацией — у всех кнопок и карточек приложения. */
export function Press({ style, scale = 0.96, haptic = "light", onPressIn, onPressOut, onPress, ...rest }: Props) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <APress
      {...rest}
      onPressIn={(e) => { s.value = withSpring(scale, { damping: 18, stiffness: 420 }); onPressIn?.(e); }}
      onPressOut={(e) => { s.value = withSpring(1, { damping: 12, stiffness: 260 }); onPressOut?.(e); }}
      onPress={(e) => {
        if (haptic === "select") Haptics.selectionAsync().catch(() => {});
        else if (haptic) Haptics.impactAsync(haptic === "medium" ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.(e);
      }}
      style={[style, anim]}
    />
  );
}
