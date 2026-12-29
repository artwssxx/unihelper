import { File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import type { PortfolioSnapshot } from "@/lib/portfolio";
import { portfolioHtml } from "@/lib/portfolioPrint";
import { tr } from "~/i18n";

// «Скачать PDF», как на сайте: тот же публичный снимок (только то, что ученик показал), A4 на светлой бумаге.
// Файл с понятным именем уходит в «Поделиться» — сохранить, отправить в Telegram или на почту вузу.

/** Имя файла: латиница и цифры из имени, иначе просто portfolio.pdf. */
export function pdfName(name: string): string {
  const base = name.normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 40);
  return `${base ? `${base}-` : ""}portfolio.pdf`;
}

export async function sharePortfolioPdf(snap: PortfolioSnapshot, url: string | null): Promise<void> {
  const html = portfolioHtml(snap, { url, badge: tr("Сделано в UniHelper") });
  // A4 при 72 точках на дюйм.
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  let shareUri = uri;
  try {
    const out = new File(Paths.cache, pdfName(snap.name));
    if (out.exists) out.delete();
    const tmp = new File(uri);
    tmp.move(out);
    shareUri = tmp.uri;
  } catch {
    // Не переименовался — делимся как есть.
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(shareUri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: tr("Портфолио в PDF") });
  } else {
    await Print.printAsync({ uri: shareUri });
  }
}
