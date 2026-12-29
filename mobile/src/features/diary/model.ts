import { useCallback, useEffect, useState } from "react";
import type { Diary, DiarySource } from "@/lib/diary";
import type { GradeItem, Grades, GradeScale } from "@/lib/grades";
import type { Profile, Program } from "@/lib/types";
import { api, saveData, useData } from "~/lib/data";

// Дневник в приложении: снимок store.diary из аккаунта (тот же, что у сайта). Вход в eMaktab/EMIS приложение
// не делает — пароль вводится только на сайте и не сохраняется; здесь — показ и автообновление по сохранённой сессии,
// ровно как lib/useDiaryAutoRefresh.ts у сайта: только если ученик включил его и снимку больше 2 часов.

/** Поля аккаунта, которые читает дневник (тип данных приложения их не описывает). */
type Raw = Record<string, unknown>;
export type DiaryUser = { diary?: Diary; profile?: Profile; customUnis?: Program[] };

export function useDiaryData() {
  const { me, content, loading, error } = useData();
  const d = (me?.data ?? null) as (DiaryUser & Raw) | null;
  return {
    ready: Boolean(me),
    loading,
    error,
    diary: d?.diary ?? null,
    profile: d?.profile ?? null,
    /** Подбор для разбора — как на сайте: программы каталога и свои вузы ученика. */
    programs: [...(content?.programs ?? []), ...(Array.isArray(d?.customUnis) ? d.customUnis : [])] as Program[],
  };
}

const STALE = 2 * 3600_000; // снимку больше 2 часов — обновляем сами
const RETRY = 10 * 60_000; // и не чаще раза в 10 минут за запуск приложения
let lastTry = 0;
let inflight: Promise<RefreshOutcome> | null = null;

export type AutoState = "idle" | "refreshing" | "done" | "expired" | "error";
type RefreshOutcome = { state: Exclude<AutoState, "idle" | "refreshing">; message?: string };
type RefreshJson = { status?: string; message?: string; items?: GradeItem[]; scale?: GradeScale; period?: string; diary?: Diary };

/** Как gradesFrom в lib/schoolImport.ts: оценки из дневника в профиль, ручные отметки «спецпредмет» сохраняем. */
function gradesFrom(r: { items: GradeItem[]; scale: GradeScale; source: DiarySource; period?: string }, prev?: Grades): Grades {
  const was = new Map((prev?.items ?? []).map((i) => [i.subject.toLowerCase(), i.special]));
  return {
    items: r.items.map((i) => ({ ...i, ...(i.special || was.get(i.subject.toLowerCase()) ? { special: true } : {}) })),
    scale: r.scale,
    source: r.source,
    updatedAt: new Date().toISOString(),
    ...(r.period ? { period: r.period } : {}),
    useForGpa: prev?.useForGpa ?? true,
  };
}

/** Как applySchoolImport у сайта при автообновлении: дневник целиком, оценки — в профиль (если анкета есть). Класс не трогаем. */
function applyRefresh(d: Raw, j: RefreshJson, source: DiarySource): Raw {
  const profile = d.profile as Profile | undefined;
  const items = Array.isArray(j.items) ? j.items : [];
  return {
    ...d,
    diary: { ...(j.diary as Diary), auto: true },
    ...(profile && items.length && j.scale ? { profile: { ...profile, grades: gradesFrom({ items, scale: j.scale, source, period: j.period }, profile.grades) } } : {}),
  };
}

const setAuto = (on: boolean) => (d: Raw): Raw => (d.diary ? { ...d, diary: { ...(d.diary as Diary), auto: on } } : d);

function runRefresh(source: DiarySource): Promise<RefreshOutcome> {
  lastTry = Date.now();
  inflight ??= (async (): Promise<RefreshOutcome> => {
    const r = await api("/api/grades/refresh", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ source }) }).catch(() => null);
    const j = r ? ((await r.json().catch(() => null)) as RefreshJson | null) : null;
    if (j?.status === "ok" && j.diary) return (await saveData((d) => applyRefresh(d, j, source))) ? { state: "done" } : { state: "error" };
    if (j?.status === "expired") {
      await saveData(setAuto(false));
      return { state: "expired" };
    }
    return { state: "error", message: r ? j?.message : "Нет связи. Проверь интернет." };
  })().finally(() => { inflight = null; });
  return inflight;
}

/** Автообновление дневника и действия с ним (как useDiaryAutoRefresh у сайта). */
export function useDiaryAuto(diary: Diary | null) {
  const [state, setState] = useState<AutoState>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const source = diary?.source;
  const auto = Boolean(diary?.auto);

  const refreshNow = useCallback(async (): Promise<AutoState> => {
    if (!auto || !source) return "expired";
    setState("refreshing");
    setMessage(null);
    const out = await runRefresh(source);
    setState(out.state);
    setMessage(out.message ?? null);
    return out.state;
  }, [auto, source]);

  // При открытии: включено автообновление, данные старше 2 ч и давно не пробовали — обновляем сами.
  const fetchedAt = diary?.fetchedAt;
  useEffect(() => {
    if (!auto || !source || !fetchedAt) return;
    if (Date.now() - Date.parse(fetchedAt) < STALE) return;
    if (Date.now() - lastTry < RETRY) return;
    // Чуть позже открытия экрана — сначала он появляется, потом идёт запрос.
    const id = setTimeout(() => void refreshNow(), 600);
    return () => clearTimeout(id);
  }, [auto, source, fetchedAt, refreshNow]);

  /** Выключить автообновление: сервер удаляет сохранённую сессию (у EMIS — ещё и завершает её). */
  const disableAuto = useCallback(async () => {
    if (!source) return false;
    await api(`/api/grades/link?source=${source}`, { method: "DELETE" }).catch(() => null);
    const ok = await saveData(setAuto(false));
    setState("idle");
    return ok;
  }, [source]);

  /** Отключить дневник: сессия удаляется, расписание и домашка исчезают, оценки в профиле остаются. */
  const disconnect = useCallback(async () => {
    if (!source) return false;
    await api(`/api/grades/link?source=${source}`, { method: "DELETE" }).catch(() => null);
    return saveData((d) => {
      const next = { ...d };
      delete next.diary;
      return next;
    });
  }, [source]);

  return { state, message, refreshNow, disableAuto, disconnect };
}
