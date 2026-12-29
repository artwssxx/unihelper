import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { FACT_FIELDS, formatFact, isFactField } from "@/lib/catalogFacts";
import { countryName } from "@/lib/countries";
import type { UniFacts } from "@/lib/uniFacts";
import { acceptedText, factChips, factSourceNote, shareText, uniTypeOf, US_CONTROL } from "@/lib/uniView";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Card } from "~/ui/Card";
import { Txt } from "~/ui/Txt";
import { loadFacts, type Fact, type FactsRes } from "./api";
import { KV, LinkLine } from "./kit";

// Факты о вузе: короткие — в карточке списка «Все вузы мира», официальные — в «Подробнее» отдельно от карточки ИИ.
// Официальное (ROR, College Scorecard, национальные базы) и собранное ИИ не смешиваются: у каждого — своя подпись источника.

const money = (v: number) => `$${Math.round(v).toLocaleString("ru-RU")}`;

/** Строка под названием: название в реестре (если другое), город, страна, тип, год основания. */
export function UniMeta({ country, facts: f }: { country: string; facts: UniFacts | null | undefined }) {
  const type = uniTypeOf(f);
  return (
    <View style={{ gap: 2 }}>
      {f?.altName ? <Txt v="small" color="muted" noTranslate>{f.altName}</Txt> : null}
      <Txt v="tiny" color="faint">
        {f?.city ? <Txt v="tiny" color="faint" noTranslate>{`${f.city}, `}</Txt> : null}
        {countryName(country) || country}
        {type ? ` · ${type}` : ""}
        {f?.founded ? ` · основан в ${f.founded}` : ""}
      </Txt>
    </View>
  );
}

/** Факты в карточке списка: до четырёх цифр, короткое описание и подпись источника. */
export function FactChips({ facts: f }: { facts: UniFacts | null | undefined }) {
  const { t } = useTheme();
  if (!f) return null;
  const { chips, source } = factChips(f);
  const summary = f.ai?.summary ?? null;
  if (!chips.length && !summary) return null;
  const note = factSourceNote(source, Boolean(summary));
  return (
    <View style={{ gap: 8 }}>
      {chips.length > 0 ? (
        <View style={styles.chips}>
          {chips.map((c) => (
            <View key={c.k} style={[styles.chip, { backgroundColor: t.fill }]} accessibilityHint={c.hint}>
              <Txt v="tiny" color="faint">{c.k}</Txt>
              <Txt v="tiny" style={{ fontFamily: FONT.heavy }} noTranslate={source === "src"}>{c.v}</Txt>
            </View>
          ))}
        </View>
      ) : null}
      {summary ? <Txt v="small" color="muted" numberOfLines={2} noTranslate>{summary}</Txt> : null}
      {note ? <Txt v="tiny" color="faint" style={{ fontSize: 10.5 }}>{note}</Txt> : null}
    </View>
  );
}

/** Официальные данные в «Подробнее» — над карточкой ИИ, отдельно от неё. */
export function OfficialFacts({ country, facts: f }: { country: string; facts: UniFacts | null | undefined }) {
  if (!f || (!f.city && !f.founded && !f.altName && !f.us)) return null;
  const us = f.us;
  return (
    <Card style={{ gap: 4 }}>
      <Txt v="h3" style={{ marginBottom: 4 }}>Официальные данные</Txt>
      <KV first k="Страна, город" v={<Txt v="small" style={{ textAlign: "right" }}>{countryName(country)}{f.city ? <Txt v="small" noTranslate>{`, ${f.city}`}</Txt> : null}</Txt>} />
      {f.altName ? <KV k="Название в реестре" v={f.altName} noTranslate /> : null}
      {f.founded ? <KV k="Основан" v={String(f.founded)} /> : null}
      {f.acronym ? <KV k="Сокращение" v={f.acronym} noTranslate /> : null}
      {us?.control ? <KV k="Тип" v={US_CONTROL[us.control]} /> : null}
      {us?.acceptance != null ? <KV k="Принимают" v={acceptedText(us.acceptance)} /> : null}
      {us?.sat25 != null && us.sat75 != null ? <KV k="SAT поступивших (середина)" v={`${us.sat25}–${us.sat75}`} /> : null}
      {us?.undergrads != null ? <KV k="Студентов бакалавриата" v={us.undergrads.toLocaleString("ru-RU")} /> : null}
      {us?.intlShare != null ? <KV k="Иностранных студентов" v={shareText(us.intlShare)} /> : null}
      {us?.tuition != null ? <KV k="Обучение в год" v={money(us.tuition)} /> : null}
      {us?.total != null ? <KV k="Полная стоимость года" v={money(us.total)} /> : null}
      <View style={{ gap: 4, marginTop: 6 }}>
        {us ? (
          <>
            <Txt v="tiny" color="faint">Источник: College Scorecard (Минобразования США){us.release ? ` · выпуск ${us.release.split("-").reverse().join(".")}` : ""}</Txt>
            <Txt v="tiny" color="faint">Обучение — ставка для студентов из других штатов, иностранцы обычно платят не меньше; полная стоимость у государственных вузов — по ставке для жителей штата. Доля принятых — по всем заявкам.</Txt>
          </>
        ) : (
          <Txt v="tiny" color="faint">Источник: реестр организаций ROR.</Txt>
        )}
      </View>
    </Card>
  );
}

function FactList({ facts }: { facts: Fact[] }) {
  const rows = facts.flatMap((f) => {
    const v = formatFact(f);
    return v != null && isFactField(f.field) ? [{ f, v, def: FACT_FIELDS[f.field] }] : [];
  });
  if (!rows.length) return null;
  return (
    <View>
      {rows.map(({ f, v, def }, i) => (
        <View key={`${f.source_id}:${f.field}`} style={{ gap: 2 }}>
          <KV first={i === 0} k={def.label} v={v} noTranslate={def.kind === "text"} sub={f.note} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6, marginTop: -4, marginBottom: 6 }}>
            <Txt v="tiny" color="faint" noTranslate style={{ fontSize: 10.5 }}>{f.source_name}{f.as_of ? ` · ${f.as_of}` : ""}</Txt>
            {f.unverified ? <Txt v="tiny" color="faint" style={{ fontSize: 10.5 }}>· не проверено — сверь</Txt> : null}
            {f.source_url && /^https?:\/\//.test(f.source_url) ? <LinkLine small title="источник" url={f.source_url} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Факты каталога (catalog_facts) о вузе и/или стране с источником и ссылкой. ИИ не участвует. Пустые блоки не показываются. */
export function CatalogFacts({ instId, country, show = "both" }: { instId?: string | null; country?: string | null; show?: "both" | "institution" | "country" }) {
  const id = show === "country" ? null : instId ?? null;
  const c = show === "institution" ? null : country ?? null;
  const key = `${id ?? ""}|${c ?? ""}`;
  // Ответ помечен своим запросом: пока грузится новый — старый не показываем.
  const [got, setGot] = useState<{ key: string; res: FactsRes | null } | null>(null);
  useEffect(() => {
    let off = false;
    if (!id && !c) return;
    loadFacts(id, c).then((r) => { if (!off) setGot({ key, res: r }); });
    return () => { off = true; };
  }, [id, c, key]);
  const res = got?.key === key ? got.res : null;
  if (!res) return null;
  const inst = show === "country" ? [] : res.institution;
  const ctry = show === "institution" ? [] : res.country;
  const hasInst = inst.some((f) => formatFact(f) != null);
  const hasCtry = ctry.some((f) => formatFact(f) != null);
  if (!hasInst && !hasCtry) return null;
  return (
    <View style={{ gap: 14 }}>
      {hasInst ? (
        <Card style={{ gap: 4 }}>
          <Txt v="h3" style={{ marginBottom: 4 }}>О вузе — данные источников</Txt>
          <FactList facts={inst} />
        </Card>
      ) : null}
      {hasCtry && country ? (
        <Card style={{ gap: 4 }}>
          <Txt v="h3">Поступление: {countryName(country)}</Txt>
          <Txt v="tiny" color="faint" style={{ marginBottom: 4 }}>Общие правила страны с официальных сайтов. Требования конкретного вуза сверяй на его сайте.</Txt>
          <FactList facts={ctry} />
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "baseline", gap: 5, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5 },
});
