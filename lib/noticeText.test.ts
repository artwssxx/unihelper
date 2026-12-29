import { describe, expect, it } from "vitest";
import { STATUS_LABEL, type AppStatus } from "./eventForms";
import { localizeNotice, localizeNoticeLine, noticeTemplate, replyLine, replyTitle, sentTitle, statusTitle } from "./noticeText";

const DICT: Record<string, string> = {
  "Заявка на «#»: принята": "Application for «#»: accepted",
  "Заявка на «#» отправлена": "Application for «#» sent",
  "Ответ по заявке на «#»": "Reply to your application for «#»",
  "Ответ организатора: #": "Organizer's reply: #",
  "Если освободится место, статус изменится.": "If a spot opens up, the status will change.",
};
const tr = (s: string) => DICT[s] ?? s;

describe("noticeText", () => {
  it("заголовок статуса совпадает с прежним (подпись статуса строчными) — шаблон находит и старые уведомления", () => {
    for (const s of Object.keys(STATUS_LABEL) as AppStatus[]) {
      expect(statusTitle("MUN", s)).toBe(`Заявка на «MUN»: ${STATUS_LABEL[s].toLowerCase()}`);
    }
  });

  it("шаблон: название ивента и ответ организатора — подстановки", () => {
    expect(noticeTemplate(statusTitle("Tashkent Tech MUN", "accepted"))).toEqual({ key: "Заявка на «#»: принята", args: ["Tashkent Tech MUN"] });
    expect(noticeTemplate(sentTitle("Хакатон «Код» 2027", false))).toEqual({ key: "Заявка на «#» отправлена", args: ["Хакатон «Код» 2027"] });
    expect(noticeTemplate(replyLine("Принесите паспорт: 12.01"))).toEqual({ key: "Ответ организатора: #", args: ["Принесите паспорт: 12.01"] });
    expect(noticeTemplate("Билет с QR-кодом — в разделе «Ивенты».")).toBeNull();
  });

  it("перевод не трогает название и ответ; подсказки — целиком", () => {
    expect(localizeNoticeLine(statusTitle("Хакатон #1", "accepted"), tr)).toBe("Application for «Хакатон #1»: accepted");
    expect(localizeNoticeLine(replyTitle("MUN"), tr)).toBe("Reply to your application for «MUN»");
    expect(localizeNotice(`${replyLine("Ждём вас в 10:00")}\nЕсли освободится место, статус изменится.`, tr))
      .toBe("Organizer's reply: Ждём вас в 10:00\nIf a spot opens up, the status will change.");
  });

  it("нет перевода шаблона — строка как есть", () => {
    expect(localizeNoticeLine(statusTitle("MUN", "rejected"), tr)).toBe("Заявка на «MUN»: отклонена");
    expect(localizeNoticeLine("Что-то новое", tr)).toBe("Что-то новое");
  });
});
