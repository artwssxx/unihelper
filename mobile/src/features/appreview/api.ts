import type { AppReview } from "@/lib/appReview";
import { api, patchMe, saveData, type UserData } from "~/lib/data";
import { requestBody, type ReviewData } from "./model";

// Разбор через /api/ai/review — как на сайте: 3 разбора в день, без ИИ или сверх лимита сервер возвращает сводку
// по оценкам разделов (source: "rules", limited: true). Результат хранится в аккаунте одним полем `appReview`.

export async function runReview(d: ReviewData): Promise<{ review: AppReview; limited: boolean }> {
  const r = await api("/api/ai/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(requestBody(d)) });
  const j = (await r.json().catch(() => ({}))) as { review?: AppReview; limited?: boolean };
  if (!r.ok || !j.review || !Array.isArray(j.review.sections)) throw new Error(`review ${r.status}`);
  return { review: j.review, limited: Boolean(j.limited) };
}

/** Сразу на экране, затем в аккаунт (свежие данные → поле appReview → сохранение целиком). */
export async function saveReview(review: AppReview): Promise<boolean> {
  const put = (d: UserData) => ({ ...d, appReview: review }) as UserData;
  patchMe(put);
  const ok = await saveData((d) => ({ ...d, appReview: review }));
  // Ответ сервера мог прийти из более раннего запроса — показываем ровно то, что сохранили.
  if (ok) patchMe(put);
  return ok;
}
