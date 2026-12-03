"use client";

import ContentManager from "@/components/admin/ContentManager";
import { FORMAT_LABEL, eventFormat, whenText, type EventItem } from "@/lib/content/events";

export default function AdminEvents() {
  return (
    <ContentManager
      kind="events"
      title="Ивенты"
      subtitle="Олимпиады, волонтёрство, хакатоны, летние школы. Дату и время можно не указывать, ивент может идти несколько дней; формат — офлайн, онлайн или смешанный; описание — на трёх языках. «Реклама» помечает продвигаемые ивенты для учеников. Режим «по заявке» — своя форма, согласия и оплата; заявки приходят владельцу в Telegram-бот (раздел «Заявки на ивенты»)."
      columns={[
        { label: "Ивент", render: (d) => <><div className="font-bold">{String(d.title)}</div><div className="text-xs text-muted">{String(d.organizer)}</div></> },
        { label: "Когда", render: (d) => <><div>{whenText(d as unknown as EventItem)}</div><div className="text-xs text-muted">{FORMAT_LABEL[eventFormat(d as unknown as EventItem)]}</div></> },
        { label: "Регистрация", render: (d) => (d.registrationMode === "unihelper" ? `Unihelper · ${d.registered}/${d.capacity}` : d.registrationMode === "application" ? `по заявке · владелец ${String((d.application as { owner?: string } | null)?.owner || "не указан")}` : "у организатора") },
      ]}
      template={() => ({
        id: "new-event", title: "", type: "olympiad", typeLabel: "", organizer: "", location: "Ташкент", online: false, format: "offline",
        startsAt: new Date(Date.now() + 14 * 86400000).toISOString(), tags: ["any"], registrationMode: "unihelper",
        capacity: 50, registered: 0, questions: [], isPromoted: false, description: "",
      })}
    />
  );
}
