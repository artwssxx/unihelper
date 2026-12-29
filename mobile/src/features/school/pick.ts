import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { prepareUpload, UPLOAD_ERROR, type UploadFile } from "@/lib/certUpload";

// Файл на проверку (фото табеля, сертификат IELTS/SAT): фото или скриншот из галереи или документ из файлов телефона.
// Читаем байты, проверяем как сервер (тип по первым байтам, лимит) и сразу удаляем временную копию, которую сделал
// выбор файла: на телефоне ничего не остаётся, на сервере файл тоже не сохраняется — только распознанные оценки или баллы.

export type PickSource = "gallery" | "files";
export type Picked = { file: UploadFile; name: string; size: number };
export type PickOutcome = { ok: true; picked: Picked } | { ok: false; error: string } | null;

/** Удалить копию файла, только если она во временной папке приложения (оригинал ученика не трогаем). */
function dropCopy(uri: string) {
  try {
    if (!uri.startsWith(Paths.cache.uri)) return;
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}

async function read(uri: string, name: string): Promise<PickOutcome> {
  let bytes: Uint8Array;
  try {
    bytes = await new File(uri).bytes();
  } catch {
    dropCopy(uri);
    return { ok: false, error: UPLOAD_ERROR.read };
  }
  dropCopy(uri);
  const r = prepareUpload(bytes);
  if (!r.ok) return { ok: false, error: UPLOAD_ERROR[r.error] };
  return { ok: true, picked: { file: r.file, name, size: bytes.byteLength } };
}

/**
 * Выбрать файл. Фото чуть пережимаем (снимки камеры бывают больше лимита сервера ~3 МБ), документ — как есть.
 * null — ученик передумал.
 */
export async function pickUpload(source: PickSource): Promise<PickOutcome> {
  if (source === "gallery") {
    let res: ImagePicker.ImagePickerResult;
    try {
      res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6, allowsEditing: false, base64: false, exif: false });
    } catch {
      return { ok: false, error: "Не получилось открыть галерею." };
    }
    if (res.canceled || !res.assets?.length) return null;
    const a = res.assets[0];
    return read(a.uri, a.fileName?.trim() || "photo.jpg");
  }
  let res: DocumentPicker.DocumentPickerResult;
  try {
    res = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/jpeg", "image/png", "image/webp"], copyToCacheDirectory: true, multiple: false });
  } catch {
    return { ok: false, error: "Не получилось открыть файлы телефона." };
  }
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  if (a.size && a.size > 8_000_000) { dropCopy(a.uri); return { ok: false, error: UPLOAD_ERROR.too_big }; }
  return read(a.uri, a.name?.trim() || "file.pdf");
}
