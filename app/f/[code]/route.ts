import { NextResponse } from "next/server";
import { friendsPath, parseFriendCode } from "@/lib/friends";

// Короткая ссылка «добавь меня в друзья»: /f/<код> → страница друзей с карточкой этого человека.
// Без входа кабинет сам предложит регистрацию (и скажет, что тебя зовут в друзья) и вернёт сюда после анкеты.
export function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return params.then(({ code }) => NextResponse.redirect(new URL(friendsPath(parseFriendCode(code)), req.url), 307));
}
