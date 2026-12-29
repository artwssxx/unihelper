"use client";

import ContentManager from "@/components/admin/ContentManager";

export default function AdminTeam() {
  return (
    <ContentManager
      kind="team"
      title="Команда"
      subtitle="Люди на странице /team. Порядок — по полю «Порядок» (меньше — раньше). Роль и текст — по-русски; узбекский и английский можно оставить пустыми — тогда покажем русский. Новый человек сразу виден на странице; снимите «Опубликован», чтобы спрятать. Страница обновляется в течение минуты после сохранения."
      columns={[
        { label: "Человек", render: (d) => <><div className="font-bold">{String(d.name)}</div><div className="text-xs text-muted">{String(d.role)}</div></> },
        { label: "Порядок", render: (d) => String(d.order) },
        { label: "Статус", render: (d) => (d.published ? "опубликован" : "скрыт") },
      ]}
      labels={{
        id: "ID (латиница, например aziz-karimov)", name: "Имя и фамилия", role: "Роль (например «Сооснователь · CEO»)", bio: "О человеке (3–5 предложений)",
        photo: "Фото (портрет, лучше вертикальный)", highlights: "Достижения (по строке: «IELTS 8.0», «Грант GKS 2025»…)", links: "Ссылки",
        telegram: "Telegram (@username)", linkedin: "LinkedIn (ссылка)", instagram: "Instagram (@username)", email: "Почта",
        uz: "На узбекском (необязательно)", en: "На английском (необязательно)", "uz.role": "Роль", "uz.bio": "О человеке", "en.role": "Роль", "en.bio": "О человеке",
        order: "Порядок", published: "Опубликован",
      }}
      template={() => ({
        id: "new-member", name: "", role: "", bio: "", photo: null, highlights: [],
        links: { telegram: null, linkedin: null, instagram: null, email: null },
        uz: { role: "", bio: "" }, en: { role: "", bio: "" }, order: 10, published: true,
      })}
    />
  );
}
