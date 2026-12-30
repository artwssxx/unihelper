import Constants from "expo-constants";
import * as ImagePicker from "expo-image-picker";
import { siteEquivalent } from "@/lib/appRoutes";
import { checkShot, type ShotType, type SupportKind, type SupportTicket } from "@/lib/support";
import { api } from "~/lib/data";

// Поддержка — те же запросы, что у сайта (app/(app)/support): GET /api/support — мои обращения с ответами,
// POST /api/support — новое (multipart: kind, text, path, platform=app, appVersion, file — скриншот до 4 МБ, тип по байтам),
// POST /api/support/reply — дописать в своё обращение. Заголовок x-uh-app — запрос из приложения.

export type Shot = { uri: string; name: string; type: ShotType; size: number };
const EXT: Record<ShotType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const APP = { "x-uh-app": "1" };

export async function loadTickets(): Promise<SupportTicket[] | null> {
  const r = await api("/api/support", { headers: APP }).catch(() => null);
  if (!r?.ok) return null;
  const j = (await r.json().catch(() => null)) as { items?: SupportTicket[] } | null;
  return j?.items ?? null;
}

/** Скриншот из галереи, проверенный как на сервере (картинка JPG/PNG/WEBP до 4 МБ). null — передумал. */
export async function pickShot(): Promise<{ shot?: Shot; error?: string } | null> {
  let res: ImagePicker.ImagePickerResult;
  try {
    res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsEditing: false, base64: false, exif: false });
  } catch {
    return { error: "Не получилось открыть галерею." };
  }
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await (await fetch(a.uri)).arrayBuffer());
  } catch {
    return { error: "Не получилось прочитать файл. Выбери скриншот ещё раз." };
  }
  const c = checkShot(bytes);
  if (!c.ok) return { error: c.error };
  return { shot: { uri: a.uri, name: (a.fileName ?? "").trim() || `screenshot.${EXT[c.type]}`, type: c.type, size: bytes.byteLength } };
}

/** Отправить обращение. from — экран приложения, откуда пришли (в обращение — адрес сайта-аналога, без ID). */
export async function sendTicket(p: { kind: SupportKind; text: string; shot: Shot | null; from: string }): Promise<{ ok: true; ticket: SupportTicket } | { ok: false; error: string }> {
  const fd = new FormData();
  fd.append("kind", p.kind);
  fd.append("text", p.text.trim());
  fd.append("path", siteEquivalent(p.from));
  fd.append("platform", "app");
  fd.append("appVersion", Constants.expoConfig?.version ?? "");
  // Файл в React Native — ссылка на него, имя и тип (тип уже проверен по байтам).
  if (p.shot) fd.append("file", { uri: p.shot.uri, name: p.shot.name, type: p.shot.type } as unknown as Blob);
  const r = await api("/api/support", { method: "POST", headers: APP, body: fd }).catch(() => null);
  if (!r) return { ok: false, error: "network" };
  const j = (await r.json().catch(() => null)) as { ticket?: SupportTicket; error?: string } | null;
  if (!r.ok || !j?.ticket) return { ok: false, error: j?.error ?? (r.status === 401 ? "unauthorized" : "network") };
  return { ok: true, ticket: j.ticket };
}

export async function sendFollowUp(id: string, text: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await api("/api/support/reply", { method: "POST", headers: { ...APP, "content-type": "application/json" }, body: JSON.stringify({ id, text: text.trim() }) }).catch(() => null);
  if (!r) return { ok: false, error: "network" };
  if (r.ok) return { ok: true };
  const j = (await r.json().catch(() => null)) as { error?: string } | null;
  return { ok: false, error: j?.error ?? "network" };
}
