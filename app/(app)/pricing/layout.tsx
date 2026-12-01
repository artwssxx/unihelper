import type { Metadata } from "next";

// Свой заголовок вкладки для /pricing (у гостя AppShell не знает раздела до гидрации — был общий заголовок сайта).
export const metadata: Metadata = { title: "Тарифы · UniHelper" };

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
