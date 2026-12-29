import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { useAuth } from "~/lib/auth";

/** Приглашение родителя (unihelper.net/join/<код>) — сразу экран принятия. Без входа — запоминаем и откроем после входа. */
export default function JoinLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session } = useAuth();
  const to = code ? `/profile/join?code=${encodeURIComponent(code)}` : "/";
  useEffect(() => { if (!session && code) AsyncStorage.setItem("uh-pending-link", to).catch(() => {}); }, [session, code, to]);
  if (!code) return <Redirect href="/" />;
  return session ? <Redirect href={{ pathname: "/profile/join", params: { code } }} /> : <Redirect href="/login" />;
}
