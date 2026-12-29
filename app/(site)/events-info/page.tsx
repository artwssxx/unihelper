import type { Metadata } from "next";
import EventsInfo from "@/components/events-info/EventsInfo";
import e from "@/components/events-info/events.module.css";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";

// Публичная страница об ивентах в UniHelper: ученикам и организаторам на одной странице (#students, #organizers).
// Без входа — как лендинг, блог и курсы; сама лента ивентов (/events) — в кабинете.

const TITLE = "Ивенты в UniHelper — олимпиады, хакатоны, MUN и летние школы";
const DESCRIPTION =
  "Одна анкета для всех ивентов: запись в одно касание, билет с QR, подбор под твои направления и подтверждённое участие в портфолио. Организаторам — публикация через Telegram-бота, заявки, оплата с чеком и отметка по QR.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/events-info" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/events-info", type: "website", siteName: "UniHelper", images: [{ url: "/opengraph-image.png", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image.png"] },
};

export default function EventsInfoPage() {
  return (
    <div className={e.shell}>
      <SiteHeader />
      <main>
        <EventsInfo />
      </main>
      <SiteFooter />
    </div>
  );
}
