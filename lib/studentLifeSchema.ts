// Схема ответа ИИ для «Студенческой жизни» (только сервер и тесты: zod не должен попадать в браузер).
// Чистка и проверка «без цифр» — cleanLife в lib/studentLife.ts.
import { z } from "zod";

export const StudentLifeSchema = z.object({
  known: z.boolean().describe("true, если вуз реально существует и ты уверенно знаешь, как там живут студенты"),
  confidence: z.enum(["low", "medium", "high"]),
  housing: z.array(z.string()).describe("варианты жилья и как их обычно ищут — без цен и цифр"),
  campus: z.string().nullable().describe("2–3 предложения: кампус и город для студента — транспорт, чем заняться; без цифр"),
  clubs: z.array(z.string()).describe("студенческие клубы и организации: типы; название — только если уверен, что оно существует"),
  climate: z.string().nullable().describe("коротко про климат и что взять из одежды; без температур"),
  safety: z.array(z.string()).describe("практичные советы по безопасности в этом городе"),
  community: z.string().nullable().describe("есть ли студенты из Узбекистана и Центральной Азии, землячества; не знаешь надёжно — null"),
  work: z.array(z.string()).describe("какую подработку обычно находят студенты — виды работы, без часов, сумм и правил визы"),
});
export type StudentLifeRaw = z.infer<typeof StudentLifeSchema>;
