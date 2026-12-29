import { useState } from "react";
import { Alert } from "react-native";
import type { Post } from "@/lib/community";
import { tr, trf } from "~/i18n";
import { C, errText } from "./api";
import { go, toast } from "./format";
import { openDirect, paths } from "./nav";
import { useSafety } from "./safety";
import { ActionSheet, type SheetAction } from "./sheets";
import { forgetPost, patchPost, rememberProfiles } from "./store";

// Действия с проектом или вопросом — общие для ленты и экрана проекта: написать автору (с черновиком первого
// сообщения), закрыть или открыть набор, удалить свой, пожаловаться, заблокировать автора.

export function usePostActions(reload: () => unknown, opts: { onDeleted?: () => void } = {}) {
  const safety = useSafety();
  const [menu, setMenu] = useState<Post | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function write(p: Post) {
    if (!p.author) return;
    setBusy(p.id);
    const err = await openDirect(p.author.userId, p.author.name, trf("Привет! Пишу по поводу «#».", p.title));
    setBusy(null);
    if (err) Alert.alert(tr("Чат не открылся"), tr(err));
  }

  async function toggle(p: Post) {
    const status = p.status === "open" ? "closed" : "open";
    const r = await C.setPostStatus(p.id, status);
    if (!r.ok) return Alert.alert(tr("Не получилось"), tr(errText(r)));
    patchPost(p.id, { status });
    toast(status === "closed" ? "Набор закрыт" : "Набор снова открыт");
    void reload();
  }

  function remove(p: Post) {
    Alert.alert(tr("Удалить публикацию?"), tr("Её больше никто не увидит. Чаты с теми, кто тебе написал, останутся."), [
      { text: tr("Отмена"), style: "cancel" },
      {
        text: tr("Удалить"),
        style: "destructive",
        onPress: async () => {
          const r = await C.deletePost(p.id);
          if (!r.ok) return Alert.alert(tr("Не получилось"), tr(errText(r)));
          forgetPost(p.id);
          toast("Публикация удалена");
          opts.onDeleted?.();
          void reload();
        },
      },
    ]);
  }

  const actions = (p: Post): SheetAction[] =>
    p.mine
      ? [
          { label: p.status === "open" ? "Закрыть набор" : "Открыть набор снова", glyph: p.status === "open" ? "lock" : "unlock", onPress: () => toggle(p), hint: p.status === "open" ? "Публикация останется, но с пометкой «набор закрыт»" : undefined },
          { label: "Удалить публикацию", glyph: "trash", danger: true, onPress: () => remove(p) },
        ]
      : [
          ...(p.author ? [{ label: "Карточка автора", glyph: "user" as const, onPress: () => { rememberProfiles([p.author]); go(paths.member(p.author!.userId)); } }] : []),
          { label: "Пожаловаться на публикацию", glyph: "flag", danger: true, onPress: () => safety.report({ type: "post", id: p.id, blockable: p.author ? { userId: p.author.userId, name: p.author.name } : undefined }) },
          ...(p.author ? [{ label: "Заблокировать автора", glyph: "ban" as const, danger: true, onPress: () => safety.block(p.author!.userId, p.author!.name, () => void reload()) }] : []),
        ];

  const sheets = (
    <>
      <ActionSheet open={Boolean(menu)} onClose={() => setMenu(null)} title={menu?.mine ? "Моя публикация" : "Публикация"} sub={menu?.title} subUser actions={menu ? actions(menu) : []} />
      {safety.sheet}
    </>
  );
  return { write, toggle, remove, openMenu: setMenu, busy, sheets, safety };
}
