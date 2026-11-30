// Язык сообщения ученика (для ответа ИИ на том же языке): узбекский (латиница или кириллица), русский, английский.
// Простая эвристика по алфавиту и частым словам; не уверены — null (тогда язык интерфейса).

import type { Lang } from "./i18n/translate";

const UZ_LATIN = /[oOgG][‘'ʻ`’]|\b(men|sen|siz|biz|qaysi|qanday|qancha|nima|nega|qachon|qayerda?|uchun|kerak|bilan|bo['‘ʻ`’]?l\w*|qil\w*|mumkin|haqida|yoki|lekin|hozir|yaxshi|ham|shu|bormi|yo['‘ʻ`’]q|ha|rahmat|salom|o['‘ʻ`’]qish\w*|topshir\w*|grantga|universitetga|kirish\w*)\b/gi;
const EN = /\b(the|and|what|how|which|is|are|can|my|i|you|to|for|should|do|does|with|about|want|need|university|scholarship)\b/gi;
const UZ_CYR = /[ўқғҳЎҚҒҲ]/;

export function detectLang(text: string): Lang | null {
  const t = text.slice(-600);
  const cyr = (t.match(/[а-яё]/gi) ?? []).length;
  const lat = (t.match(/[a-z]/gi) ?? []).length;
  if (cyr + lat < 3) return null;
  if (cyr > lat) return UZ_CYR.test(t) ? "uz" : "ru";
  const uz = (t.match(UZ_LATIN) ?? []).length;
  const en = (t.match(EN) ?? []).length;
  if (uz >= 1 && uz >= en) return "uz";
  if (en >= 2 || (en >= 1 && lat > 20)) return "en";
  return null;
}
