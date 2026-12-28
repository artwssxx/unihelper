import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import { SUPABASE_ANON, SUPABASE_URL } from "./config";

// Сессия приложения — своя (не общая с браузером): хранится на телефоне и сама продлевается, пока приложение открыто.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: { storage: Platform.OS === "web" ? undefined : AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

if (Platform.OS !== "web") {
  AppState.addEventListener("change", (s) => (s === "active" ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));
}
