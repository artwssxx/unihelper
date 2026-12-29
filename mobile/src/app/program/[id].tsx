import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { countryName } from "@/lib/countries";
import { CHECK_DEADLINES, freshDeadline } from "@/lib/deadlines";
import { hasEnglishTrack } from "@/lib/languages";
import { FIT_LABEL_NAMES, FUNDING_LABEL_NAMES } from "@/lib/scoring/fit";
import { findRow } from "@/lib/uniList";
import { tr } from "~/i18n";
import { refreshCoins, useCoins } from "~/lib/coins";
import { admissionTone, fundingTone } from "~/lib/fit";
import { useTheme } from "~/theme/ThemeProvider";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Icon } from "~/ui/Icon";
import { Skeleton } from "~/ui/Skeleton";
import { Sky } from "~/ui/Sky";
import { Txt } from "~/ui/Txt";
import { suggestToCatalog } from "~/features/unis/api";
import { CostDetails } from "~/features/unis/Cost";
import { Bullet, LanguageBlock, LeadSheet, ReasonsGate } from "~/features/unis/Detail";
import { CatalogFacts } from "~/features/unis/Facts";
import { FitPills } from "~/features/unis/FitPills";
import { Glyph } from "~/features/unis/glyphs";
import { Empty, KV, Mono, Note, openLink, SmallBtn, TopBar } from "~/features/unis/kit";
import { alertListLimit, alertNotSaved, removeCustomUni, toggleList, useUnis } from "~/features/unis/model";
import { OriginTags } from "~/features/unis/ProgramCard";
import { UniAbout } from "~/features/unis/UniAbout";

// Программа: обе метки с причинами (причины — в Pro или за UniCoins, как на сайте), языки обучения, требования,
// стоимость по частям с источником, действующие сроки, «Мой список», официальный сайт; свой вуз — правка, «в каталог», удаление;
// правила поступления в страну и «О вузе» (карточка ИИ из общего кеша). Открывается для любой программы: каталог, свой вуз,
// общая база (pool-…) и скрытый дубль — карточкой, которая его заменила.

const CONFIDENCE_TEXT = { low: "Надёжность оценки низкая", medium: "Надёжность оценки средняя", high: "Надёжность оценки высокая" } as const;

export default function ProgramScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTheme();
  const ins = useSafeAreaInsets();
  const u = useUnis();
  const coins = useCoins();
  const [lead, setLead] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!coins) void refreshCoins(); }, [coins]);

  const row = u.lists && id ? findRow(u.lists, u.catalog, String(id)) : null;
  // Вуз общей базы мог ещё не подгрузиться — ждём базу, а не говорим «не найдено».
  const waiting = !u.content || !u.me || Boolean(u.profile && u.pool.loading);

  if (!row) {
    return (
      <View style={{ flex: 1 }}>
        <Sky />
        <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 40, paddingHorizontal: 18, gap: 14 }}>
          <TopBar />
          {waiting ? (
            <Card style={{ gap: 10 }}><Skeleton w="40%" h={12} /><Skeleton w="80%" h={26} /><Skeleton w="60%" h={14} /><Skeleton h={90} r={18} /></Card>
          ) : !u.profile ? (
            <Empty icon="info" title="Сначала анкета" text="Оценка программы считается по твоему профилю." action={<Button title="Заполнить анкету" onPress={() => router.push("/quiz" as Href)} />} />
          ) : (
            <Empty icon="building" title="Программа не найдена" text="Возможно, её убрали из каталога или из твоих вузов." action={<Button title="К вузам" kind="ghost" onPress={() => router.replace("/programs" as Href)} />} />
          )}
        </ScrollView>
      </View>
    );
  }

  const { program: p, fit } = row;
  const lists = u.lists!;
  const inList = lists.mine.has(p.id);
  const canSeeReasons = u.limits.fitReasons || Boolean(coins?.unlocks.fitReasons.includes(p.id));
  // Без английского трека IELTS и SAT не показываем как требования: экзамены программы — экзамены языка обучения.
  const english = hasEnglishTrack(p);
  const typical = [p.typical.gpa100 ? `GPA ${p.typical.gpa100}` : null, english && p.typical.ielts ? `IELTS ${p.typical.ielts}` : null, p.typical.sat ? `SAT ${p.typical.sat}` : null].filter(Boolean).join(" · ");
  const deadline = freshDeadline(p.deadlineNote);
  const a = admissionTone(fit.admission.label, t), f = fundingTone(fit.funding.label, t);
  const dataNote = p.verifiedAt ? `проверены ${p.verifiedAt.slice(0, 10)}` : p.pooled ? "собрано ИИ, не проверено экспертом — сверить" : p.isCustom ? (p.aiDraft ? "черновик ИИ — сверить" : "введены тобой") : "ориентировочно — сверить";

  async function toggle() {
    Haptics.impactAsync(inList ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const r = await toggleList(lists, p.id, u.limits);
    if (r === "limit") alertListLimit(u.limits);
    else if (r === "error") alertNotSaved();
  }
  async function suggest() {
    setBusy(true);
    const ok = await suggestToCatalog(p);
    setBusy(false);
    setSent(ok ? "Отправлено эксперту. После проверки вуз появится в общем каталоге для всех." : "Не удалось отправить. Проверь, что заполнены сайт (https://…) и страна.");
  }
  function remove() {
    Alert.alert(tr("Удалить свой вуз?"), tr("Вуз пропадёт из твоих вузов и из «Моего списка»."), [
      { text: tr("Отмена"), style: "cancel" },
      { text: tr("Удалить"), style: "destructive", onPress: async () => {
        const ok = await removeCustomUni(p.id);
        if (!ok) return alertNotSaved();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        if (router.canGoBack()) router.back(); else router.replace("/programs" as Href);
      } },
    ]);
  }

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 48, paddingHorizontal: 18, gap: 16 }} showsVerticalScrollIndicator={false}>
        <TopBar />
        <Animated.View entering={FadeInDown.duration(420)} style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
            <Mono name={p.university} country={p.country} size={64} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="eyebrow">{countryName(p.country) || p.country}{p.city ? <Txt v="eyebrow" noTranslate>{` · ${p.city}`}</Txt> : null}</Txt>
              <Txt v="h2" noTranslate>{p.university}</Txt>
            </View>
          </View>
          <Txt color="muted" noTranslate>{p.name}</Txt>
          <OriginTags program={p} inList={inList} />
          <FitPills fit={fit} />
          {row.outside ? <Note tone="muted" icon="info">Не по твоим странам или направлениям из профиля — в подборе не показывается, но оценка посчитана.</Note> : null}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(70).duration(420)} style={styles.tiles}>
          <View style={[styles.tile, { backgroundColor: a.bg }]}>
            <Txt v="eyebrow" style={{ color: a.fg, fontSize: 11 }}>Поступление</Txt>
            <Txt v="h3" style={{ color: a.fg }}>{FIT_LABEL_NAMES[fit.admission.label]}</Txt>
            <Txt v="tiny" color="muted">{CONFIDENCE_TEXT[fit.admission.confidence]}</Txt>
          </View>
          <View style={[styles.tile, { backgroundColor: f.bg }]}>
            <Txt v="eyebrow" style={{ color: f.fg, fontSize: 11 }}>Финансирование</Txt>
            <Txt v="h3" style={{ color: f.fg }}>{FUNDING_LABEL_NAMES[fit.funding.label]}</Txt>
            <Txt v="tiny" color="muted" noTranslate={Boolean(p.funding.note)} numberOfLines={4}>{p.funding.note || "—"}</Txt>
          </View>
        </Animated.View>
        <Txt v="tiny" color="faint">Две отдельные оценки по правилам — это не шанс поступления. Метки ставит код, партнёрство вуза на них не влияет.</Txt>

        <Animated.View entering={FadeInDown.delay(130).duration(420)}>
          <Card style={{ gap: 12 }}>
            <Txt v="h3">Почему такая оценка и что усилить</Txt>
            {canSeeReasons ? (
              <View style={{ gap: 8 }}>
                {[...fit.admission.reasons, ...fit.funding.reasons].map((r, i) => <Bullet key={i} text={r} />)}
              </View>
            ) : (
              <ReasonsGate program={p} />
            )}
            {fit.admission.unknown.length ? <Txt v="small" color="faint">Не хватает данных: {fit.admission.unknown.join(", ")}.</Txt> : null}
          </Card>
        </Animated.View>

        <Card style={{ gap: 12 }}>
          <Txt v="h3">Язык обучения</Txt>
          <LanguageBlock program={p} profile={lists.profile} />
          {!english ? <Txt v="tiny" color="faint">Обучения на английском здесь нет — IELTS для этой программы не нужен. Вступительные экзамены и требования страны — в блоке «Поступление» ниже, если они есть в официальных источниках.</Txt> : null}
        </Card>

        <Card style={{ gap: 4 }}>
          <Txt v="h3" style={{ marginBottom: 6 }}>Требования</Txt>
          {english || p.requirements.satRequired ? <KV first k="SAT" v={p.requirements.satRequired ? "обязателен" : "не обязателен / нет данных"} /> : null}
          <KV first={!(english || p.requirements.satRequired)} k="Типичный профиль поступивших" v={typical || "нет данных"} />
          <KV k="Доля принятых" v={p.acceptanceRate != null ? `≈ ${Math.round(p.acceptanceRate * 100)}%` : "нет данных"} />
          <KV k="Сроки" v={deadline ?? CHECK_DEADLINES} noTranslate={Boolean(deadline && (p.isCustom || p.pooled))} />
          <KV k="Данные" v={dataNote} />
        </Card>

        <Card style={{ gap: 4 }}>
          <Txt v="h3" style={{ marginBottom: 6 }}>Стоимость в год</Txt>
          <CostDetails program={p} />
          <Txt v="tiny" color="faint" style={{ marginTop: 6 }}>Обучение и проживание — разные статьи: грант может покрывать только одну из них. Официальные суммы в местной валюте пересчитаны в доллары по примерному курсу.</Txt>
        </Card>

        <View style={{ gap: 10 }}>
          <Button
            title={inList ? "Убрать из моего списка" : "Добавить в мой список"}
            kind={inList ? "ghost" : "primary"}
            icon={<Icon name="star" size={18} color={inList ? t.ink : t.onCta} />}
            onPress={() => void toggle()}
          />
          {p.url ? <Button title="Официальный сайт" kind="ghost" icon={<Icon name="external" size={18} color={t.ink} />} onPress={() => openLink(p.url)} /> : null}
          {p.isLocal && !p.isCustom && !p.pooled ? <Button title="Хочу консультацию" kind="ghost" icon={<Glyph name="phone" size={18} color={t.ink} />} onPress={() => setLead(true)} /> : null}
        </View>

        {p.isCustom ? (
          <Card style={{ gap: 10 }}>
            <Txt v="h3">Свой вуз</Txt>
            <Txt v="small" color="muted">Данные собраны автоматически (или введены тобой) и не проверены экспертом. Чтобы вуз появился у всех с проверенными цифрами — отправь его эксперту.</Txt>
            <View style={styles.actions}>
              <SmallBtn title="Изменить данные" icon={<Glyph name="edit" size={16} color={t.ink} />} onPress={() => router.push({ pathname: "/unis/add", params: { id: p.id } } as unknown as Href)} />
              <SmallBtn title={busy ? "Отправляем…" : "Предложить в каталог"} disabled={busy} icon={<Glyph name="send" size={16} color={t.ink} />} onPress={() => void suggest()} />
              <SmallBtn title="Удалить" danger icon={<Glyph name="trash" size={16} color={t.bad} />} onPress={remove} />
            </View>
            {sent ? <Note tone="accent">{sent}</Note> : null}
          </Card>
        ) : null}

        <CatalogFacts country={p.country} show="country" />

        <View style={{ gap: 10 }}>
          <Txt v="h2">О вузе</Txt>
          <UniAbout uni={{ name: p.university, country: p.country, web: p.url }} compact />
        </View>
      </ScrollView>
      {u.profile ? <LeadSheet open={lead} onClose={() => setLead(false)} program={p} profile={u.profile} profileId={u.store.profileId ?? null} contact={u.store.contact} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: "row", gap: 10 },
  tile: { flex: 1, borderRadius: 20, padding: 14, gap: 4 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
