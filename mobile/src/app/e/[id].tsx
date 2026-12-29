import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { useAuth } from "~/lib/auth";

export const PENDING_LINK = "uh-pending-link";

/** Ссылка на ивент с сайта (unihelper.net/e/<id>) — сразу экран ивента. Без входа — запоминаем и откроем после входа. */
export default function EventLink() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  useEffect(() => { if (!session && id) AsyncStorage.setItem(PENDING_LINK, `/event/${id}`).catch(() => {}); }, [session, id]);
  if (!id) return <Redirect href="/" />;
  return session ? <Redirect href={{ pathname: "/event/[id]", params: { id } }} /> : <Redirect href="/login" />;
}
