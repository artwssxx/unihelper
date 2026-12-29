import { useLocalSearchParams } from "expo-router";
import { AddForm } from "~/features/unis/AddForm";

// Свой вуз вручную (?name=&country=&web= — когда данных о вузе нет) или правка своего (?id=custom-…).
export default function AddUniScreen() {
  const p = useLocalSearchParams<{ id?: string; name?: string; country?: string; web?: string }>();
  return <AddForm id={p.id ? String(p.id) : undefined} name={p.name ? String(p.name) : undefined} country={p.country ? String(p.country) : undefined} web={p.web ? String(p.web) : undefined} />;
}
