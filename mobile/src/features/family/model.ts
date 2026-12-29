import { router } from "expo-router";
import { isParentAccount } from "@/lib/familyForm";
import { saveData, useData } from "~/lib/data";

// Роль «родитель» (store.role = "parent", как у сайта): анкета ученика не нужна, вместо кабинета ученика — /parent.

/** Аккаунт родителя: роль выбрана и своей анкеты ученика нет. Для ветвления вкладок и главной. */
export function useIsParent(): boolean {
  const { me } = useData();
  return isParentAccount(me?.data as Record<string, unknown> | undefined);
}

/** «Я родитель»: отметить роль в аккаунте и открыть кабинет родителя. */
export async function becomeParent(): Promise<boolean> {
  const ok = await saveData((d) => (d.role === "parent" ? d : { ...d, role: "parent" }));
  if (ok) router.replace("/parent");
  return ok;
}

/** «Я ученик»: снять роль родителя и открыть анкету. */
export async function becomeStudent(): Promise<boolean> {
  const ok = await saveData((d) => {
    const next = { ...d };
    delete next.role;
    return next;
  });
  if (ok) router.replace("/quiz");
  return ok;
}

// Ссылка-приглашение для только что зарегистрированного ребёнка: экран анкеты → кабинет родителя (только в памяти).
let invite: string | null = null;
export const putInvite = (url: string) => { invite = url; };
export const takeInvite = () => { const u = invite; invite = null; return u; };
