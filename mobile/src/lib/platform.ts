import { Platform } from "react-native";

// Различия платформ, которые влияют на продукт (а не только на вёрстку).
// iOS: по правилам App Store (3.1.1) цифровое (Pro) внутри приложения нельзя продавать мимо покупок Apple и нельзя
// вести на внешнюю оплату — оплаты картой, цен и ссылок на неё на iPhone нет, остаётся Pro за UniCoins.
export const EXTERNAL_PAY = Platform.OS !== "ios";
// Обновление скачиванием APK — только Android; на iPhone обновления ставит App Store / TestFlight.
export const APK_UPDATES = Platform.OS === "android";
