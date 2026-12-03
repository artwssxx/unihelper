import { NextResponse } from "next/server";
import { eventJoinPath, isEventId } from "@/lib/eventLinks";

// Короткая ссылка на запись на ивент: /e/<id> → лента ивентов с открытой записью.
// Без входа кабинет сам предложит регистрацию (с карточкой ивента) и вернёт к записи после анкеты.
export function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return params.then(({ id }) => NextResponse.redirect(new URL(isEventId(id) ? eventJoinPath(id) : "/events", req.url), 307));
}
