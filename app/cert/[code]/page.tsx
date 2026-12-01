import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import PrintButton from "@/components/PrintButton";
import { findCertificate } from "@/lib/server/certificates";
import { SITE_URL } from "@/lib/site";
import FoxMark from "@/components/brand/FoxMark";
import Wordmark from "@/components/brand/Wordmark";

// Сертификат курса: бланк A4 (альбомный) для печати или PDF и проверка подлинности по коду.
// Страница открыта по ссылке, но не индексируется.
export const revalidate = 300;

type P = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const cert = await findCertificate((await params).code.toUpperCase());
  return { title: cert ? `Сертификат ${cert.code}` : "Сертификат не найден", robots: { index: false, follow: false } };
}

export default async function CertificatePage({ params }: P) {
  const cert = await findCertificate((await params).code.toUpperCase());
  if (!cert) notFound();
  const url = `${SITE_URL}/cert/${cert.code}`;
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 220 });
  const date = new Date(cert.issuedAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tashkent" });

  return (
    <main className="min-h-screen bg-bg px-4 py-8 print:bg-white print:p-0">
      <style>{"@page { size: A4 landscape; margin: 0 } @media print { .no-print { display: none !important } }"}</style>
      <div className="no-print mx-auto mb-4 flex max-w-[1000px] flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-green">Сертификат подлинный: выдан UniHelper, код {cert.code}.</p>
        <PrintButton />
      </div>
      <article className="mx-auto aspect-[297/210] w-full max-w-[1000px] overflow-hidden rounded-[18px] border border-line bg-surface-solid p-[3%] shadow-[var(--shadow)] print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <div className="flex h-full flex-col justify-between rounded-[12px] border-2 border-primary-mid p-[5%] text-center">
          <div className="flex items-center justify-center gap-2 text-[clamp(14px,2.2vw,22px)] font-extrabold">
            <FoxMark size={40} animated={false} /> <Wordmark />
          </div>
          <div>
            <div className="text-[clamp(11px,1.5vw,15px)] font-extrabold tracking-[0.3em] text-orange-ink">СЕРТИФИКАТ</div>
            <p className="mt-[2%] text-[clamp(12px,1.6vw,17px)] text-body">выдан</p>
            <p className="serif-accent mt-[1%] text-[clamp(26px,5vw,56px)] leading-tight text-ink" translate="no">{cert.name}</p>
            <p className="mt-[2%] text-[clamp(12px,1.6vw,17px)] text-body">за прохождение курса</p>
            <p className="mt-[1%] text-[clamp(16px,2.6vw,28px)] font-extrabold text-ink">«{cert.courseTitle}»</p>
            <p className="mt-[1%] text-[clamp(11px,1.3vw,14px)] text-muted">уроков пройдено: {cert.lessons}, все мини-тесты сданы</p>
          </div>
          <div className="flex items-end justify-between gap-4 text-left text-[clamp(10px,1.2vw,13px)] text-muted">
            <div>
              <div className="font-bold text-ink">{date}</div>
              <div>Код: <span className="font-mono font-bold text-ink">{cert.code}</span></div>
              <div>Проверка: {url.replace(/^https?:\/\//, "")}</div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={`QR-код проверки сертификата ${cert.code}`} className="h-[clamp(64px,11vw,120px)] w-[clamp(64px,11vw,120px)] rounded-lg bg-white p-1" />
          </div>
        </div>
      </article>
    </main>
  );
}
