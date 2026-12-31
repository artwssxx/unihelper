import type { Metadata } from "next";
import { MunFooter, MunHeader } from "@/components/muns/MunChrome";
import MunNewYear from "@/components/newyear/MunNewYear";

// uniMUNs — отдельный модуль про Model UN (mun.unihelper.net). Свой вид: токены --mun-* в globals.css
// (светлая и тёмная тема — общие с сайтом), заголовки — жирный гротеск, коды — моноширинный шрифт.
export const metadata: Metadata = {
  title: { default: "uniMUNs — все Model UN Узбекистана", template: "%s · uniMUNs" },
  description: "Model UN в Узбекистане: даты, цены, комитеты и повестки, чеиры, регистрация через аккаунт UniHelper, напоминания в Telegram и инструмент для чеиров.",
};

export default function MunsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mun-root min-h-screen" style={{ background: "var(--mun-bg)", color: "var(--mun-ink)" }}>
      <MunHeader />
      <main>{children}</main>
      <MunFooter />
      <MunNewYear />
    </div>
  );
}
