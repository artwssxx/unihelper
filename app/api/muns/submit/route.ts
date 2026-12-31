import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/server/auth";
import { clientKey, takeQuota } from "@/lib/server/rateLimit";
import { supabaseAdmin } from "@/lib/server/supabase";
import { notifyAdmins } from "@/lib/server/telegram";

// «Добавить свой MUN» с сайта uniMUNs: сохраняем заявку и сообщаем команде в Telegram. Вход не обязателен.
const s = (max: number) => z.string().trim().max(max).default("");
const body = z.object({
  who: z.enum(["organizer", "participant"]),
  name: z.string().trim().min(2).max(120),
  dates: s(80),
  city: s(60),
  venue: s(200),
  price: s(80),
  deadline: s(60),
  link: s(300),
  committees: s(2000),
  contactName: z.string().trim().min(2).max(80),
  contact: z.string().trim().min(4).max(120),
  message: s(1500),
  consent: z.literal(true),
});

export async function POST(req: Request) {
  if (!takeQuota(clientKey(req) + ":mun-submit", 5).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const d = parsed.data;
  const user = await getUser(req).catch(() => null);
  const db = supabaseAdmin();
  if (db) {
    const { error } = await db.from("mun_submissions").insert({
      user_id: user?.id ?? null, who: d.who, name: d.name, dates: d.dates, city: d.city, venue: d.venue, price: d.price, deadline: d.deadline,
      link: d.link, committees: d.committees, contact_name: d.contactName, contact: d.contact, message: d.message,
    });
    if (error) {
      console.error("[mun-submit]", error.message);
      return NextResponse.json({ error: "db_error" }, { status: 500 });
    }
  }
  await notifyAdmins(
    [
      `uniMUNs: новый MUN от ${d.who === "organizer" ? "организатора" : "участника"}`,
      `Название: ${d.name}`,
      d.dates && `Даты: ${d.dates}`,
      [d.city, d.venue].filter(Boolean).join(", ") && `Место: ${[d.city, d.venue].filter(Boolean).join(", ")}`,
      d.price && `Цена: ${d.price}`,
      d.deadline && `Дедлайн: ${d.deadline}`,
      d.link && `Ссылка: ${d.link}`,
      d.committees && `Комитеты: ${d.committees.slice(0, 500)}`,
      `Контакт: ${d.contactName} — ${d.contact}`,
      d.message && `Комментарий: ${d.message.slice(0, 500)}`,
      "Добавить на сайт — админка → uniMUNs.",
    ].filter(Boolean).join("\n"),
  );
  return NextResponse.json({ ok: true });
}
