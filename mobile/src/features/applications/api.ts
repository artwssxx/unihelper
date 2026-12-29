import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import type { ApplyBody, UploadedFile } from "@/lib/applicationSteps";
import { checkFile } from "@/lib/applicationSteps";
import { MAX_FILE, type AppStatus, type FILE_TYPES } from "@/lib/eventForms";
import { api } from "~/lib/data";

// Заявка на ивент — те же запросы, что у сайта (components/events/ApplicationForm.tsx):
// файл — POST /api/events/apply/upload (multipart: eventId, field, file; JPG/PNG/WEBP/PDF до 4 МБ, тип по байтам),
// заявка — POST /api/events/apply ({ eventId, answers, consents, files }). Файл проверяем на телефоне так же, как сервер.

export type FileType = (typeof FILE_TYPES)[number];
export type Picked = { uri: string; name: string; type: FileType; size: number };
export type PickSource = "gallery" | "files";

const EXT: Record<FileType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/** Прочитать выбранный файл и проверить его как сервер: тип по первым байтам, не больше 4 МБ. */
async function inspect(uri: string, name: string | null | undefined, size: number | null | undefined): Promise<{ file?: Picked; error?: string }> {
  if (size && size > MAX_FILE) return { error: "too_big" };
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await (await fetch(uri)).arrayBuffer());
  } catch {
    return { error: "read" };
  }
  const c = checkFile(bytes);
  if (!c.ok) return { error: c.error };
  const base = (name ?? "").trim() || `file.${EXT[c.type]}`;
  return { file: { uri, name: base, type: c.type, size: bytes.byteLength } };
}

/**
 * Выбрать файл: фото или скриншот из галереи (пережимаем чуть-чуть — снимки камеры бывают больше 4 МБ)
 * или документ (PDF, картинка) из файлов телефона. null — ученик передумал.
 */
export async function pickFile(source: PickSource): Promise<{ file?: Picked; error?: string } | null> {
  if (source === "gallery") {
    let res: ImagePicker.ImagePickerResult;
    try {
      res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, allowsEditing: false, base64: false, exif: false });
    } catch {
      return { error: "open" };
    }
    if (res.canceled || !res.assets?.length) return null;
    const a = res.assets[0];
    return inspect(a.uri, a.fileName, a.fileSize);
  }
  let res: DocumentPicker.DocumentPickerResult;
  try {
    res = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/jpeg", "image/png", "image/webp"], copyToCacheDirectory: true, multiple: false });
  } catch {
    return { error: "open" };
  }
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  return inspect(a.uri, a.name, a.size);
}

/** Загрузить файл заявки. Ответ сервера: { file: { field, path, name, size } } или { error }. */
export async function uploadFile(eventId: string, field: string, p: Picked): Promise<{ ok: true; file: UploadedFile } | { ok: false; error: string }> {
  const fd = new FormData();
  fd.append("eventId", eventId);
  fd.append("field", field);
  // Файл в React Native — ссылка на него, имя и тип (тип уже проверен по байтам).
  fd.append("file", { uri: p.uri, name: p.name, type: p.type } as unknown as Blob);
  const r = await api("/api/events/apply/upload", { method: "POST", body: fd }).catch(() => null);
  if (!r) return { ok: false, error: "network" };
  const j = (await r.json().catch(() => null)) as { file?: UploadedFile; error?: string } | null;
  if (!r.ok || !j?.file) return { ok: false, error: j?.error ?? "upload" };
  return { ok: true, file: j.file };
}

export type SendResult = { ok: true; id: string; status: AppStatus } | { ok: false; error: string; fields: Record<string, string> | null };

/** Подать или изменить заявку. */
export async function sendApplication(body: ApplyBody): Promise<SendResult> {
  const r = await api("/api/events/apply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) return { ok: false, error: "network", fields: null };
  const j = (await r.json().catch(() => null)) as { ok?: boolean; id?: string; status?: AppStatus; error?: string; fields?: Record<string, string> | null } | null;
  if (r.ok && j?.ok) return { ok: true, id: j.id ?? "", status: j.status ?? "submitted" };
  return { ok: false, error: j?.error ?? (r.status === 401 ? "unauthorized" : "invalid"), fields: j?.fields ?? null };
}

/** «3,2 МБ» / «840 КБ». */
export const fmtSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`);
