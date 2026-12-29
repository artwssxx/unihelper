import { describe, expect, it } from "vitest";
import type { ChatSummary, Message, Org, Post, PublicProfile } from "./community";
import {
  cardDraft, cardPayload, chatRows, dayName, hasContact, initials, lastMessageId, mergeMessages, myOpenPosts, myOrgs, personMetaParts,
  reportText, splitList, tashkentDay, unreadTotal, visibleChats, withoutBlockedMessages, withoutBlockedPeople, withoutBlockedPosts,
} from "./communityView";

const msg = (id: number, userId: string | null, at: string, mine = false): Message => ({ id, userId, author: userId ?? "Участник", body: `m${id}`, createdAt: at, mine });
const person = (userId: string, name = "Азиз К."): PublicProfile => ({ userId, name, grade: 10, city: "Ташкент", major: "cs", bio: "", skills: [], lookingFor: "" });

describe("сообщения чата", () => {
  it("опрос добавляет новые без повторов и по порядку id", () => {
    const a = [msg(1, "u1", "2026-12-29T10:00:00Z"), msg(2, "u2", "2026-12-29T10:01:00Z")];
    const merged = mergeMessages(a, [msg(2, "u2", "2026-12-29T10:01:00Z"), msg(4, "u1", "2026-12-29T10:03:00Z"), msg(3, "u2", "2026-12-29T10:02:00Z")]);
    expect(merged.map((m) => m.id)).toEqual([1, 2, 3, 4]);
    expect(mergeMessages(null, [])).toEqual([]);
    expect(lastMessageId(merged)).toBe(4);
    expect(lastMessageId(null)).toBe(0);
  });

  it("день по Ташкенту: 20:30 UTC — уже следующий день", () => {
    expect(tashkentDay("2026-12-29T18:59:00Z")).toBe("2026-12-29");
    expect(tashkentDay("2026-12-29T19:00:00Z")).toBe("2026-12-30");
    expect(tashkentDay("мусор")).toBe("");
    const now = Date.parse("2026-12-29T12:00:00Z");
    expect(dayName("2026-12-29", now)).toBe("Сегодня");
    expect(dayName("2026-12-28", now)).toBe("Вчера");
    expect(dayName("2026-12-20", now)).toBeNull();
  });

  it("разделитель перед первым сообщением дня, группы одного автора в пределах 5 минут", () => {
    const rows = chatRows([
      msg(1, "u1", "2026-12-28T10:00:00Z"),
      msg(2, "u1", "2026-12-29T10:00:00Z"),
      msg(3, "u1", "2026-12-29T10:04:00Z"),
      msg(4, "u2", "2026-12-29T10:05:00Z"),
      msg(5, "u2", "2026-12-29T10:20:00Z"),
    ]);
    expect(rows.map((r) => (r.kind === "day" ? r.day : `${r.m.id}${r.head ? "h" : ""}${r.tail ? "t" : ""}`))).toEqual([
      "2026-12-28", "1ht", "2026-12-29", "2h", "3t", "4ht", "5ht",
    ]);
  });
});

describe("блокировка скрывает людей везде", () => {
  const chats: ChatSummary[] = [
    { id: "c1", kind: "direct", title: "Азиз", peerId: "u1", lastMessage: null, lastMessageAt: "2026-12-29T10:00:00Z", unread: 2 },
    { id: "c2", kind: "org", title: "Клуб", peerId: null, lastMessage: null, lastMessageAt: "2026-12-29T10:00:00Z", unread: 3 },
    { id: "c3", kind: "direct", title: "Мадина", peerId: "u2", lastMessage: null, lastMessageAt: "2026-12-29T10:00:00Z", unread: 0 },
  ];
  it("личный чат с заблокированным пропадает, общий чат организации остаётся", () => {
    const v = visibleChats(chats, ["u1"]);
    expect(v.map((c) => c.id)).toEqual(["c2", "c3"]);
    expect(unreadTotal(v)).toBe(3);
    expect(unreadTotal(chats)).toBe(5);
  });
  it("сообщения, проекты и карточки заблокированного не показываются", () => {
    expect(withoutBlockedMessages([msg(1, "u1", "2026-12-29T10:00:00Z"), msg(2, "u2", "2026-12-29T10:00:00Z"), msg(3, null, "2026-12-29T10:00:00Z")], ["u1"]).map((m) => m.id)).toEqual([2, 3]);
    const post = (id: string, author: PublicProfile | null): Post => ({ id, kind: "team", title: "t", body: "b", roles: [], tags: [], status: "open", createdAt: "", author, mine: false });
    expect(withoutBlockedPosts([post("p1", person("u1")), post("p2", person("u2")), post("p3", null)], ["u1"]).map((p) => p.id)).toEqual(["p2", "p3"]);
    expect(withoutBlockedPeople([person("u1"), person("u2")], ["u2"]).map((p) => p.userId)).toEqual(["u1"]);
  });
});

describe("карточка участника", () => {
  it("буквы аватара", () => {
    expect(initials("Азиз К.")).toBe("АК");
    expect(initials("  madina  ")).toBe("M");
    expect(initials("«Клуб» роботов")).toBe("КР");
    expect(initials("")).toBe("U");
  });

  it("подпись: класс, город (текст человека), направление", () => {
    expect(personMetaParts({ grade: 12, city: " Самарканд ", major: "cs" })).toEqual([
      { text: "1 курс", user: false },
      { text: "Самарканд", user: true },
      { text: "IT и Computer Science", user: false },
    ]);
    expect(personMetaParts({ grade: null, city: null, major: null })).toEqual([]);
    expect(personMetaParts({ grade: 9, city: "", major: "своё" })).toEqual([{ text: "9 класс", user: false }, { text: "своё", user: false }]);
  });

  it("черновик из анкеты: имя и первая буква фамилии; своя карточка важнее анкеты", () => {
    const d = cardDraft(null, { grade: 11, city: "Ташкент", major: "business" }, "Азиз Каримов");
    expect(d).toMatchObject({ name: "Азиз К.", grade: 11, city: "Ташкент", major: "business", visible: true, skills: "" });
    expect(cardDraft(null, null, "").name).toBe("");
    const mine = cardDraft({ ...person("me", "Мадина"), skills: ["Python", "MUN"], visible: false }, { grade: 8, city: "Бухара" }, "Другое Имя");
    expect(mine).toMatchObject({ name: "Мадина", grade: 10, city: "Ташкент", skills: "Python, MUN", visible: false });
  });

  it("тело запроса: пустое — null, навыки без повторов, как сохранит сервер", () => {
    const body = cardPayload({ name: " Азиз К. ", grade: null, city: " ", major: "", bio: " ", skills: "Python, python , , дизайн\nMUN", lookingFor: " команду ", visible: true });
    expect(body).toEqual({ name: "Азиз К.", grade: null, city: null, major: null, bio: "", skills: ["Python", "дизайн", "MUN"], lookingFor: "команду", visible: true });
    expect(splitList("frontend, дизайнер,  спикер ")).toEqual(["frontend", "дизайнер", "спикер"]);
  });

  it("предупреждение о контактах в карточке и публикации", () => {
    expect(hasContact("Пишите @aziz_dev в телеграме")).toBe(true);
    expect(hasContact("Python и дизайн", null, "+998 90 123 45 67")).toBe(true);
    expect(hasContact("Ищу команду на хакатон", "", undefined)).toBe(false);
  });
});

describe("жалобы и лимиты", () => {
  it("текст жалобы: причина и подробности; «Другое» — только своими словами", () => {
    expect(reportText("Спам или реклама", "")).toBe("Спам или реклама");
    expect(reportText("Оскорбления или травля", "  пишет  грубости ")).toBe("Оскорбления или травля. пишет грубости");
    expect(reportText("Другое", "")).toBeNull();
    expect(reportText("Другое", "ок")).toBeNull();
    expect(reportText(null, "просит фото паспорта")).toBe("просит фото паспорта");
    expect(reportText("Спам или реклама", "x".repeat(600))!.length).toBe(500);
  });

  it("занято в лимите тарифа: свои открытые проекты и свои организации", () => {
    const post = (mine: boolean, status: "open" | "closed") => ({ mine, status }) as Post;
    expect(myOpenPosts([post(true, "open"), post(true, "closed"), post(false, "open"), post(true, "open")])).toBe(2);
    const org = (isOwner: boolean) => ({ isOwner }) as Org;
    expect(myOrgs([org(true), org(false)])).toBe(1);
  });
});
