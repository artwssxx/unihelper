import { TextInput, View } from "react-native";
import { countryName } from "@/lib/countries";
import { t as RU } from "@/lib/i18n/ru";
import { LANG_NAME, type LangSkill } from "@/lib/languages";
import { MAJORS } from "@/lib/profileConst";
import type { Filters, SortKey } from "@/lib/uniList";
import { tr } from "~/i18n";
import { useTheme } from "~/theme/ThemeProvider";
import { FONT } from "~/theme/tokens";
import { Button } from "~/ui/Button";
import { Txt } from "~/ui/Txt";
import { ChipBtn, Sheet } from "./kit";

// «Ещё фильтры»: порядок, направление, стоимость, финансирование, язык обучения, страны — как на сайте.

const SORTS: [SortKey, string][] = [["fit", "Сначала лучшее соответствие"], ["funding", "Сначала с финансированием"], ["cost", "Сначала дешевле"]];
const FUNDINGS: [Filters["funding"], string][] = [["any", "Любое финансирование"], ["some", "Есть финансирование"], ["full", "Только полный грант"]];

export function FilterSheet({ open, onClose, filters, setFilters, sort, setSort, countries, languages, onReset }: {
  open: boolean; onClose: () => void; filters: Filters; setFilters: (f: Filters) => void; sort: SortKey; setSort: (s: SortKey) => void;
  countries: string[]; languages: LangSkill[] | undefined; onReset: () => void;
}) {
  const { t } = useTheme();
  const cost = filters.maxCost != null ? String(filters.maxCost) : "";
  const set = (p: Partial<Filters>) => setFilters({ ...filters, ...p });
  const label = (s: string) => <Txt v="eyebrow" color="faint" style={{ fontSize: 11 }}>{s}</Txt>;
  const wrap = { flexDirection: "row", flexWrap: "wrap", gap: 8 } as const;
  return (
    <Sheet open={open} onClose={onClose} title="Фильтры" footer={
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button title="Сбросить" kind="ghost" style={{ flex: 1 }} onPress={onReset} />
        <Button title="Показать" style={{ flex: 1 }} onPress={onClose} />
      </View>
    }>
      <View style={{ gap: 10 }}>
        {label("Порядок")}
        <View style={wrap}>{SORTS.map(([k, l]) => <ChipBtn key={k} label={l} on={sort === k} onPress={() => setSort(k)} />)}</View>
      </View>
      <View style={{ gap: 10 }}>
        {label("Направление")}
        <View style={wrap}>
          <ChipBtn label="Все мои направления" on={!filters.major} onPress={() => set({ major: null })} />
          {MAJORS.map((m) => <ChipBtn key={m} label={RU.majors[m]} on={filters.major === m} onPress={() => set({ major: filters.major === m ? null : m })} />)}
        </View>
      </View>
      <View style={{ gap: 10 }}>
        {label("Обучение + проживание, $ в год")}
        <TextInput
          value={cost}
          onChangeText={(s) => {
            const clean = s.replace(/[^\d]/g, "").slice(0, 7);
            set({ maxCost: clean ? Number(clean) : null });
          }}
          keyboardType="number-pad"
          placeholder={tr("Без ограничения")}
          placeholderTextColor={t.faint}
          style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: t.line2, backgroundColor: t.fill, paddingHorizontal: 14, color: t.ink, fontFamily: FONT.semi, fontSize: 15 }}
        />
        <Txt v="tiny" color="faint">Программы с неизвестной стоимостью под лимит не попадают — не можем обещать, что уложишься.</Txt>
      </View>
      <View style={{ gap: 10 }}>
        {label("Финансирование")}
        <View style={wrap}>{FUNDINGS.map(([k, l]) => <ChipBtn key={k} label={l} on={filters.funding === k} onPress={() => set({ funding: k })} />)}</View>
      </View>
      <View style={{ gap: 10 }}>
        {label("Язык обучения")}
        <View style={wrap}>
          <ChipBtn label="Любой язык обучения" on={filters.studyLang === "any"} onPress={() => set({ studyLang: "any" })} />
          <ChipBtn label="На английском" on={filters.studyLang === "en"} onPress={() => set({ studyLang: "en" })} />
          {(languages ?? []).map((l) => <ChipBtn key={l.lang} label={`На языке: ${LANG_NAME[l.lang]}`} on={filters.studyLang === l.lang} onPress={() => set({ studyLang: l.lang })} />)}
        </View>
      </View>
      {countries.length > 1 ? (
        <View style={{ gap: 10 }}>
          {label("Страны")}
          <View style={wrap}>
            {countries.map((c) => (
              <ChipBtn key={c} label={countryName(c) || c} on={filters.countries.includes(c)} onPress={() => set({ countries: filters.countries.includes(c) ? filters.countries.filter((x) => x !== c) : [...filters.countries, c] })} />
            ))}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}
