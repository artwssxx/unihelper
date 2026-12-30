import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { parseFriendCode } from "@/lib/friends";
import { useAuth } from "~/lib/auth";

/** Ссылка друга (unihelper.net/f/<код>) — экран «Друзья» с карточкой «добавить в друзья». Без входа — откроем после входа. */
export default function FriendLink() {
  const { code: raw } = useLocalSearchParams<{ code: string }>();
  const { session } = useAuth();
  const code = parseFriendCode(raw);
  useEffect(() => { if (!session && code) AsyncStorage.setItem("uh-pending-link", `/community/friends?add=${code}`).catch(() => {}); }, [session, code]);
  if (!code) return <Redirect href="/" />;
  return session ? <Redirect href={{ pathname: "/community/friends", params: { add: code } }} /> : <Redirect href="/login" />;
}
