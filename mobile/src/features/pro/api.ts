import * as ImagePicker from "expo-image-picker";
import { api } from "~/lib/data";

// Оплата Pro — как страница сайта /pricing/buy (app/(app)/pricing/buy/page.tsx → app/api/plan/payments/route.ts):
// GET — карта для перевода и последний платёж; POST — сам скриншот чека телом запроса (PNG, JPEG или WebP, до 3 МБ).

export type Payment = { status: "pending" | "approved" | "rejected"; access_until: string | null };
export type Checkout = { card: string | null; payment: Payment | null };
export type Receipt = { uri: string; bytes: Uint8Array<ArrayBuffer>; type: "image/png" | "image/jpeg" | "image/webp"; size: number; width?: number; height?: number };

export const MAX_BYTES = 3 * 1024 * 1024;

/** Тексты ошибок — те же, что у сайта. */
export const ERRORS: Record<string, string> = {
  too_large: "Размер скриншота должен быть не больше 3 МБ.",
  invalid_image: "Прикрепи скриншот в формате PNG, JPEG или WebP.",
  duplicate: "Этот чек уже отправлен или у тебя есть чек на проверке.",
  active: "Pro уже оплачен.",
};
const SEND_FAILED = "Не удалось отправить чек. Попробуй ещё раз.";

export async function loadCheckout(): Promise<Checkout | null> {
  const r = await api("/api/plan/payments").catch(() => null);
  if (!r?.ok) return null;
  return (await r.json().catch(() => null)) as Checkout | null;
}

/**
 * Оплаченный Pro: GET /api/plan → { plan, expiresAt, earlyAccessUntil, source }. earlyAccessUntil — конец оплаченного
 * доступа по всем подтверждённым чекам (мс); подтверждение чека пишет его в pro_launch_payments, а не в user_state,
 * поэтому в /api/me/state его может не быть. Заодно сервер обновляет cookie оплаченного Pro.
 */
export async function loadPaidUntil(): Promise<number | null> {
  const r = await api("/api/plan").catch(() => null);
  if (!r?.ok) return null;
  const j = (await r.json().catch(() => null)) as { earlyAccessUntil?: number | null } | null;
  return typeof j?.earlyAccessUntil === "number" ? j.earlyAccessUntil : null;
}

/** Тип картинки по первым байтам — так же проверяет сервер. */
export function receiptType(b: Uint8Array): Receipt["type"] | null {
  const at = (i: number, ...xs: number[]) => xs.every((x, k) => b[i + k] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

/** Выбрать скриншот из галереи и сразу проверить размер и формат (без пережатия — сервер сверяет байты). */
export async function pickReceipt(): Promise<{ receipt?: Receipt; error?: string } | null> {
  let res: ImagePicker.ImagePickerResult;
  try {
    res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsEditing: false, base64: false, exif: false });
  } catch {
    return { error: "Не получилось открыть галерею." };
  }
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  if (a.fileSize && a.fileSize > MAX_BYTES) return { error: ERRORS.too_large };
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = new Uint8Array(await (await fetch(a.uri)).arrayBuffer());
  } catch {
    return { error: "Не получилось прочитать файл. Выбери скриншот ещё раз." };
  }
  if (!bytes.byteLength) return { error: ERRORS.invalid_image };
  if (bytes.byteLength > MAX_BYTES) return { error: ERRORS.too_large };
  const type = receiptType(bytes);
  if (!type) return { error: ERRORS.invalid_image };
  return { receipt: { uri: a.uri, bytes, type, size: bytes.byteLength, width: a.width, height: a.height } };
}

/** Отправить чек: POST /api/plan/payments, тело — байты картинки. 201 { ok } или { error: too_large | invalid_image | duplicate | active | unavailable }. */
export async function submitReceipt(rc: Receipt): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await api("/api/plan/payments", { method: "POST", headers: { "content-type": rc.type }, body: rc.bytes }).catch(() => null);
  if (!r) return { ok: false, error: SEND_FAILED };
  if (r.ok) return { ok: true };
  const j = (await r.json().catch(() => ({}))) as { error?: string };
  return { ok: false, error: (j.error && ERRORS[j.error]) || SEND_FAILED };
}

/** «3,2 МБ» / «840 КБ». */
export const fmtSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`);
