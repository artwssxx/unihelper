"use client";

import Link from "next/link";
import ContentManager from "@/components/admin/ContentManager";
import MunPersonPicker from "@/components/admin/MunPersonPicker";
import MunSubmissions from "@/components/admin/MunSubmissions";
import MunLogo from "@/components/muns/MunLogo";
import { emptyMun, munDates, type MunItem } from "@/lib/muns";

const person = () => ({ name: "", role: "", photo: null, bio: "", personId: null });

export default function AdminMuns() {
  return (
    <div className="space-y-8">
      <MunSubmissions />
      <Link href="/admin/muns/people" className="btn btn-ghost min-h-10 px-4 text-sm"><span>База чеиров</span></Link>
      <ContentManager
        kind="muns"
        title="uniMUNs"
        subtitle="MUNы на /muns (позже — mun.unihelper.net). Обязательно только ID и название — остальное по желанию: пустое поле на сайте не показывается. Даты — ГГГГ-ММ-ДД. Чтобы заявки шли через UniHelper (форма из анкеты), создайте ивент «по заявке» в «Ивентах» и впишите его ID в «ID ивента». Чеиров удобнее добавлять кнопкой «Из базы» — один человек на все MUNы, фото подставится само. Фото — только с согласия. Страница обновляется в течение минуты."
        columns={[
          { label: "MUN", render: (d) => <div className="flex items-center gap-2.5"><MunLogo m={{ name: String(d.name), shortName: String(d.shortName ?? ""), logo: (d.logo as string | null) ?? null, brandColor: null }} size={36} /><div><div className="font-bold">{String(d.name)}</div><div className="text-xs text-muted">{[d.city, d.organizer].filter(Boolean).join(" · ")}</div></div></div> },
          { label: "Даты", render: (d) => munDates(d as unknown as MunItem) },
          { label: "Комитеты", render: (d) => String((d.committees as unknown[] | undefined)?.length ?? 0) },
          { label: "Статус", render: (d) => (d.published ? "опубликован" : "скрыт") },
        ]}
        labels={{
          id: "ID (латиница, например ttmun-2027) — адрес страницы /muns/<ID>", name: "Название", shortName: "Короткое название (TTMUN) — на обложке без картинки",
          edition: "Выпуск (например «IV сессия» или «2027»)", startDate: "Первый день (ГГГГ-ММ-ДД)", endDate: "Последний день (пусто — один день)",
          city: "Город", venue: "Площадка, адрес", format: "Формат", price: "Цена (как у организатора: «150 000 сум», «$10»)", free: "Бесплатно", chairsTba: "Председатели объявлены не все (табличка «уточняется»)",
          regDeadline: "Дедлайн регистрации (ГГГГ-ММ-ДД)", regUrl: "Ссылка на регистрацию у организатора (https://…)",
          eventId: "ID ивента с формой заявки на UniHelper (кнопка «Подать заявку через UniHelper»)", organizer: "Организатор", website: "Сайт организатора (https://…)",
          telegram: "Telegram (@канал или ссылка)", instagram: "Instagram (@аккаунт)", language: "Язык (например «English»)", level: "Для кого",
          description: "Описание (абзацы, списки «- », ссылки)", descriptionUz: "Описание на узбекском (необязательно)", descriptionEn: "Описание на английском (необязательно)",
          cover: "Обложка (16:9, афиша — по желанию)", logo: "Логотип (квадрат, от 512×512)", brandColor: "Цвет логотипа — оттенок шапки страницы MUN", committees: "Комитеты", team: "Секретариат и организаторы", schedule: "Программа", awards: "Награды (одной строкой)", docs: "Документы для делегатов (Rules of Procedure, handbook)", published: "Опубликован",
          "committees.id": "ID комитета (латиница, например unsc)", "committees.name": "Название (UNSC)", "committees.fullName": "Полное название (Security Council)",
          "committees.agenda": "Повестки (по строке; A, B…)", "committees.level": "Сложность", "committees.language": "Язык комитета", "committees.seats": "Мест (делегаций)",
          "committees.chairs": "Чеиры", "committees.studyGuide": "Study guide (ссылка)", "committees.description": "О комитете", "committees.closed": "Набор закрыт (печать «Officially Closed»)",
          "committees.chairs.name": "Имя", "committees.chairs.role": "Роль (Chair, Co-Chair, Rapporteur)", "committees.chairs.photo": "Фото (с согласия)", "committees.chairs.bio": "Коротко о человеке (пусто — из базы чеиров)", "committees.chairs.personId": "ID в базе чеиров (ставит кнопка «Из базы»; пустое фото — из базы)",
          "team.name": "Имя", "team.role": "Роль (Secretary-General…)", "team.photo": "Фото (с согласия)", "team.bio": "Коротко о человеке (пусто — из базы чеиров)", "team.personId": "ID в базе чеиров (ставит кнопка «Из базы»)",
          "docs.title": "Название (Rules of Procedure)", "docs.note": "Коротко, что внутри", "docs.url": "Открыть — ссылка на PDF (https://… или /muns/docs/…)", "docs.file": "Скачать — файл, например PPTX (необязательно)",
          "schedule.date": "День (например «12 февраля»)", "schedule.time": "Время (10:00–12:00)", "schedule.title": "Что происходит",
        }}
        enums={{
          format: [{ v: "offline", l: "Очно" }, { v: "online", l: "Онлайн" }, { v: "hybrid", l: "Очно и онлайн" }],
          level: [{ v: "", l: "не указано" }, { v: "school", l: "Школьники" }, { v: "university", l: "Студенты" }, { v: "open", l: "Все" }],
          "committees.level": [{ v: "", l: "не указано" }, { v: "beginner", l: "Для новичков" }, { v: "intermediate", l: "Средний" }, { v: "advanced", l: "Продвинутый" }],
        }}
        lists={{
          committees: () => ({ id: "committee", name: "", fullName: "", agenda: [], level: null, language: "", seats: null, chairs: [], studyGuide: null, description: "", closed: false }),
          "committees.chairs": person,
          team: person,
          schedule: () => ({ date: "", time: "", title: "" }),
          docs: () => ({ title: "", note: "", url: null, file: null }),
        }}
        pickers={{
          "committees.chairs": (add, items) => <MunPersonPicker add={add} items={items} role="Chair" />,
          team: (add, items) => <MunPersonPicker add={add} items={items} role="" />,
        }}
        template={() => ({ ...emptyMun("new-mun"), published: true }) as unknown as Record<string, unknown>}
      />
    </div>
  );
}
