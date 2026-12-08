import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Manrope } from "next/font/google";
import "./globals.css";
import Analytics from "@/components/Analytics";
import I18n from "@/components/I18n";
import TelegramBridge from "@/components/TelegramBridge";
import SchoolBrand from "@/components/school/SchoolBrand";
import { AuthProvider } from "@/lib/auth";
import { SITE_URL } from "@/lib/site";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin", "cyrillic"], weight: ["400", "500", "600", "700", "800"] });
const instrument = Instrument_Serif({ variable: "--font-instrument", subsets: ["latin"], weight: "400", style: "italic" });

export const metadata: Metadata = {
  // Абсолютные ссылки на превью (app/opengraph-image.png) и иконки.
  metadataBase: new URL(SITE_URL),
  title: "UniHelper — поступление за рубеж по плану",
  description:
    "Портфолио, честная оценка, подбор программ и грантов, моки SAT и IELTS и дорожная карта — в одном месте.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2F62E8" };

// До первой отрисовки: тема (без вспышки светлой), флаги «есть сессия» / «демо» (по ним CSS
// прячет экран входа, пока кабинет загружается у вошедших) и язык: для uz/en страница скрыта,
// пока словарь не применён (не дольше 3 с — потом показываем как есть). Режим школы
// (?school=<школа> из my.school): школа запоминается, её сохранённый CSS ставится сразу.
const HEAD_SCRIPT = `(function(){var d=document.documentElement;try{var t=localStorage.getItem('uh-theme');d.dataset.theme=t||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch(e){d.dataset.theme='light'}try{for(var i=0;i<localStorage.length;i++){if(/^sb-.+-auth-token$/.test(localStorage.key(i)||'')){d.dataset.auth='1';break}}var s=JSON.parse(localStorage.getItem('unihelper:v1')||'{}');if(s.demo&&s.demo.active)d.dataset.demo='1';var l=localStorage.getItem('uh-lang');if(l==='uz'||l==='en'){d.lang=l;d.dataset.lang=l;setTimeout(function(){d.dataset.tr='1'},3000)}}catch(e){}try{var q=new URLSearchParams(location.search).get('school');if(q==='none'){localStorage.removeItem('uh-school');localStorage.removeItem('uh-school-brand')}else if(q&&/^[a-z0-9][a-z0-9-]{1,39}$/.test(q)){localStorage.setItem('uh-school',q)}var sc=localStorage.getItem('uh-school'),b=sc&&JSON.parse(localStorage.getItem('uh-school-brand')||'null');if(b&&b.slug===sc&&b.css){var st=document.createElement('style');st.id='uh-school-css';st.textContent=b.css;document.head.appendChild(st);d.dataset.school=sc}}catch(e){}})()`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }} />
      </head>
      <body className={`${manrope.variable} ${instrument.variable} antialiased`}>
        <div className="amb" aria-hidden="true" />
        <AuthProvider>
          {children}
          <TelegramBridge />
          <SchoolBrand />
          <I18n />
          <Analytics />
        </AuthProvider>
      </body>
    </html>
  );
}
