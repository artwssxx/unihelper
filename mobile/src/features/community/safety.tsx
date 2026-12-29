import * as Haptics from "expo-haptics";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState } from "react-native";
import { tr, trf } from "~/i18n";
import { errText } from "./api";
import { toast } from "./format";
import { ReportSheet, type ReportTargetState } from "./sheets";
import { blockUser, unblockUser } from "./store";

// Безопасность комьюнити (участники — несовершеннолетние): жалоба у каждого сообщения, карточки, проекта
// и организации; блокировка с подтверждением — человек пропадает из людей, проектов и чатов.

export function useSafety() {
  const [target, setTarget] = useState<ReportTargetState>(null);

  const block = useCallback((userId: string, name: string, after?: () => void) => {
    Alert.alert(
      trf("Заблокировать «#»?", name),
      tr("Вы перестанете видеть друг друга в людях, проектах и чатах, писать друг другу будет нельзя. Разблокировать можно в своей карточке участника."),
      [
        { text: tr("Отмена"), style: "cancel" },
        {
          text: tr("Заблокировать"),
          style: "destructive",
          onPress: async () => {
            const r = await blockUser(userId, name);
            if (r.ok) {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              toast("Участник заблокирован");
              after?.();
            } else Alert.alert(tr("Не получилось"), tr(errText(r)));
          },
        },
      ],
    );
  }, []);

  const sheet = <ReportSheet target={target} onClose={() => setTarget(null)} onBlock={(id, n) => block(id, n)} />;
  return { report: setTarget, block, sheet };
}

export function confirmUnblock(userId: string, name: string) {
  Alert.alert(trf("Разблокировать «#»?", name), tr("Вы снова увидите друг друга в комьюнити и сможете переписываться."), [
    { text: tr("Отмена"), style: "cancel" },
    {
      text: tr("Разблокировать"),
      onPress: async () => {
        const r = await unblockUser(userId);
        if (r.ok) toast("Участник разблокирован");
        else Alert.alert(tr("Не получилось"), tr(errText(r)));
      },
    },
  ]);
}

/** Опрос раз в ms — только пока экран на виду и приложение открыто (свёрнутое не ходит в сеть). */
export function useLivePoll(fn: () => unknown, ms: number, enabled = true) {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      let timer: ReturnType<typeof setInterval> | null = null;
      const start = () => { if (!timer) timer = setInterval(() => { void ref.current(); }, ms); };
      const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
      if (AppState.currentState === "active") start();
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") { void ref.current(); start(); } else stop();
      });
      return () => { stop(); sub.remove(); };
    }, [ms, enabled]),
  );
}
