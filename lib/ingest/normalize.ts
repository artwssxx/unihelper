// Нормализация для импорта: домены, названия, числа из выгрузок. Чистые функции с тестами.

/** Хост сайта без схемы, www., порта и пути: «https://www.MIT.edu/admissions» → «mit.edu». */
export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  let s = url.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z]+:\/\//, "").replace(/^www\d?\./, "");
  s = s.split(/[/?#:]/)[0];
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) ? s : null;
}

/** Регистрируемый домен: «admissions.cs.harvard.edu» → «harvard.edu», «ox.ac.uk» остаётся, «u-tokyo.ac.jp» тоже. */
export function baseDomain(host: string): string {
  const parts = host.split(".");
  const second = new Set(["ac", "edu", "co", "gov", "org", "com", "net", "or", "go", "ne", "re"]);
  const keep = parts.length >= 3 && parts[parts.length - 1].length === 2 && second.has(parts[parts.length - 2]) ? 3 : 2;
  return parts.slice(-keep).join(".");
}

/** Ключ названия для сравнения: без диакритики, регистра, пунктуации и артиклей «the». */
export function normName(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\bthe\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Число из выгрузки: пусто, NULL, PrivacySuppressed, NA → null. */
export function num(v: string | null | undefined): number | null {
  if (v == null) return null;
  const s = v.trim();
  if (!s || /^(null|na|n\/a|privacysuppressed|-)$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const int = (v: string | null | undefined): number | null => {
  const n = num(v);
  return n == null ? null : Math.round(n);
};

export function chunked<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
