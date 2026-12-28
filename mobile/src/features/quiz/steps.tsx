import { useEffect, useRef, type ReactNode } from "react";
import { StyleSheet, View, type TextInputInstance } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import { gradeText, gradesGpa100, gradesSummary } from "@/lib/grades";
import type { Profile } from "@/lib/types";
import { useTheme } from "~/theme/ThemeProvider";
import { Card } from "~/ui/Card";
import { Chip } from "~/ui/Chip";
import { Segmented } from "~/ui/Segmented";
import { Txt } from "~/ui/Txt";
import { Ask, Field, NumberField, Note, Option, Pill, Problem, Rise, Slider, Stepper, Tile } from "./kit";
import {
  BUDGET_MAX, BUDGET_PRESETS, BUDGET_STEP, CITIES, IELTS_QUICK, LEVELS, MAX_ACTIVITIES, SAT_QUICK, budgetText, comma, fmtPhone, gradeLabel,
  type Contact,
} from "./model";

export type StepCtx = {
  /** Следующий шаг (как «Далее»). */
  next: () => void;
  /** Профиль на сайте внутри приложения: eMaktab/EMIS, сертификаты. */
  openProfile: () => void;
  /** Не прокручивать экран, пока тянут ползунок. */
  lockScroll: (on: boolean) => void;
};
export type StepProps = { p: Profile; set: (patch: Partial<Profile>) => void; showError: boolean; ctx: StepCtx };

const Gap = ({ children }: { children: ReactNode }) => <View style={{ gap: 22 }}>{children}</View>;

export function GradeStep({ p, set }: StepProps) {
  const rows = [[8, 9, 10], [11, 12, 13]];
  return (
    <Gap>
      <Ask section="Знакомство" a="В каком ты " em="классе" b="?" hint="Уже учишься в вузе или колледже — выбери курс." />
      <Rise i={3} style={{ gap: 12 }}>
        <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
          {rows.map((row) => (
            <View key={row[0]} style={{ flexDirection: "row", gap: 12 }}>
              {row.map((g) => (
                <Tile key={g} on={p.grade === g} onPress={() => set({ grade: g })} big={String(g <= 11 ? g : g - 11)} small={g <= 11 ? "класс" : "курс"} label={gradeLabel(g)} />
              ))}
            </View>
          ))}
        </View>
      </Rise>
    </Gap>
  );
}

export function CityStep({ p, set, showError, ctx }: StepProps) {
  const city = p.city.trim();
  const input = useRef<TextInputInstance>(null);
  // Пустое поле — клавиатура открывается сама, когда шаг доехал.
  useEffect(() => {
    if (p.city.trim()) return;
    const id = setTimeout(() => input.current?.focus(), 420);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Gap>
      <Ask section="Знакомство" a="Из какого ты " em="города" b="?" hint="Город или область — как тебе удобнее." />
      <Rise i={3}>
        <Field
          ref={input}
          big
          value={p.city}
          onChangeText={(v) => set({ city: v })}
          placeholder="Например, Ташкент"
          maxLength={60}
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={ctx.next}
          accessibilityLabel="Город"
          invalid={showError && !city}
        />
      </Rise>
      <Rise i={4} style={styles.wrap}>
        {CITIES.map((c) => <Pill key={c} small on={city === c} label={c} onPress={() => set({ city: c })} />)}
      </Rise>
    </Gap>
  );
}

export function GpaStep({ p, set, showError, ctx }: StepProps) {
  const bad = p.gpa != null && (p.gpa <= 0 || p.gpa > p.gpaScale);
  const byGrades = gradesGpa100(p.grades) != null ? gradesSummary(p.grades, []) : null;
  return (
    <Gap>
      <Ask section="Учёба" a="Средний " em="балл" b=" (GPA)" hint="Средняя оценка за последний год." />
      <Rise i={3} style={{ gap: 14 }}>
        <Segmented
          items={[{ key: "5", label: "Шкала 1–5" }, { key: "100", label: "Шкала 0–100" }]}
          value={String(p.gpaScale) as "5" | "100"}
          onChange={(k) => { const s = k === "100" ? 100 : 5; if (s !== p.gpaScale) set({ gpaScale: s, gpa: null }); }}
        />
        <NumberField
          label="Средний балл"
          value={p.gpa}
          onChange={(v) => set({ gpa: v })}
          placeholder={p.gpaScale === 5 ? "4,6" : "88"}
          suffix={`из ${p.gpaScale}`}
          maxLength={5}
          invalid={bad || (showError && p.gpa == null)}
        />
        {bad && <Problem text={`Средний балл — от 1 до ${p.gpaScale}.`} />}
      </Rise>
      {byGrades && (
        <Rise i={4}>
          <Note
            icon="check"
            title={`По оценкам предметов: ${gradeText(byGrades.average, byGrades.scale)}`}
            text="Сила профиля и подбор считают GPA по оценкам из дневника. Здесь укажи средний балл для анкеты."
          />
        </Rise>
      )}
      <Rise i={5}>
        <Note
          title="Не помнишь средний балл?"
          text="После анкеты оценки, класс и GPA можно подтянуть из eMaktab или EMIS — в профиле на сайте. Пароль не сохраняется."
          action="Открыть профиль на сайте"
          onAction={ctx.openProfile}
        />
      </Rise>
    </Gap>
  );
}

type TestProps = StepProps & { notTaken: boolean; setNotTaken: (v: boolean) => void; proofKept: boolean; proofLost: boolean };

function TestStep({ exam, p, set, ctx, notTaken, setNotTaken, proofKept, proofLost }: TestProps & { exam: "ielts" | "sat" }) {
  const { t } = useTheme();
  const ielts = exam === "ielts";
  const value = ielts ? p.ielts : p.sat;
  const put = (v: number | null) => set(ielts ? { ielts: v } : { sat: v });
  const bad = value != null && (ielts ? value < 1 || value > 9 : value < 400 || value > 1600);
  return (
    <Gap>
      <Ask section="Тесты" a="Твой результат " em={ielts ? "IELTS" : "SAT"} hint="Если ещё не сдавал — так и отметь, это нормально." />
      <Rise i={3}>
        <Option multi on={notTaken} title="Ещё не сдавал(а)" onPress={() => { setNotTaken(!notTaken); if (!notTaken) put(null); }} />
      </Rise>
      {!notTaken && (
        <Animated.View entering={FadeInDown.duration(320)} exiting={FadeOut.duration(160)} style={{ gap: 14 }}>
          <NumberField
            label={ielts ? "Балл IELTS" : "Балл SAT"}
            value={value}
            onChange={put}
            decimals={ielts}
            placeholder={ielts ? "6,5" : "1350"}
            suffix={ielts ? "из 9" : "из 1600"}
            maxLength={ielts ? 3 : 4}
            invalid={bad}
          />
          {bad && <Problem text={ielts ? "IELTS — от 1 до 9." : "SAT — от 400 до 1600."} />}
          <View style={styles.wrap}>
            {(ielts ? IELTS_QUICK : SAT_QUICK).map((v) => <Pill key={v} small on={value === v} label={ielts && Number.isInteger(v) ? `${v},0` : comma(v)} onPress={() => put(v)} />)}
          </View>
          {proofKept && <Chip text="Подтверждено сертификатом" fg={t.good} bg={t.goodBg} />}
          {proofLost && <Txt v="small" color="muted">Балл изменён — отметка «подтверждено сертификатом» снимется. Новый сертификат можно загрузить в профиле на сайте.</Txt>}
        </Animated.View>
      )}
      <Rise i={5}>
        <Note
          icon="check"
          title="Есть сертификат?"
          text={`Загрузить сертификат ${ielts ? "IELTS" : "SAT"} можно после анкеты в профиле на сайте: файл проверится автоматически, а балл отметится как подтверждённый.`}
          action="Открыть профиль на сайте"
          onAction={ctx.openProfile}
        />
      </Rise>
    </Gap>
  );
}

export const IeltsStep = (props: TestProps) => <TestStep exam="ielts" {...props} />;
export const SatStep = (props: TestProps) => <TestStep exam="sat" {...props} />;

export function AchievementsStep({ p, set }: StepProps) {
  return (
    <Gap>
      <Ask section="Активности" a="Достижения и " em="активности" hint="Олимпиады, проекты, волонтёрство, кружки, работа. Пиши как есть." />
      <Rise i={3} style={{ gap: 6 }}>
        <Field
          multiline
          value={p.achievementsText}
          onChangeText={(v) => set({ achievementsText: v })}
          placeholder="Например: 2 место на областной олимпиаде по информатике, сделал сайт для школы, волонтёр в фонде…"
          maxLength={2000}
          accessibilityLabel="Достижения и активности"
          style={styles.area}
        />
        <Txt v="tiny" color="faint" style={{ textAlign: "right" }}>{`${p.achievementsText.length} / 2000`}</Txt>
      </Rise>
      <Rise i={4} style={{ gap: 10 }}>
        <Txt v="title">Самый высокий уровень достижения</Txt>
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          {LEVELS.map((l) => (
            <Option key={l.v} on={p.bestAchievementLevel === l.v} title={l.label} sub={l.sub} onPress={() => set({ bestAchievementLevel: l.v })} />
          ))}
        </View>
      </Rise>
    </Gap>
  );
}

export function ActivitiesStep({ p, set }: StepProps) {
  return (
    <Gap>
      <Ask section="Активности" a="Сколько всего " em="активностей" b="?" hint="Кружки, проекты, волонтёрство, спорт, работа — всё, чем занимаешься." />
      <Rise i={3}>
        <Card style={{ paddingVertical: 22 }}>
          <Stepper value={p.activitiesCount} min={0} max={MAX_ACTIVITIES} onChange={(v) => set({ activitiesCount: v })} label="Сколько всего активностей" />
        </Card>
      </Rise>
      <Rise i={4}>
        <Option multi on={p.ledSomething} title="Я сам(а) запустил(а) или вёл(а) проект, клуб или команду" onPress={() => set({ ledSomething: !p.ledSomething })} />
      </Rise>
    </Gap>
  );
}

export function BudgetStep({ p, set, ctx }: StepProps) {
  return (
    <Gap>
      <Ask section="Финансы" a="Сколько семья может платить в год " em="без гранта" b="?" hint="Учёба и жизнь вместе. Это нужно, чтобы найти запасной вариант." />
      <Rise i={3}>
        <Card enamel="navy" style={{ alignItems: "center", gap: 2, paddingVertical: 26 }}>
          <Txt v="num" color="white" style={{ fontSize: 50, lineHeight: 56 }} accessibilityLiveRegion="polite">{budgetText(p.budgetUsd)}</Txt>
          <Txt v="small" style={{ color: "rgba(255,255,255,0.72)" }}>в год · учёба и жизнь</Txt>
        </Card>
      </Rise>
      <Rise i={4} style={{ gap: 6 }}>
        <Slider
          value={Math.min(p.budgetUsd, BUDGET_MAX)}
          min={0}
          max={BUDGET_MAX}
          step={BUDGET_STEP}
          onChange={(v) => set({ budgetUsd: v })}
          label="Бюджет семьи в год"
          valueText={budgetText(p.budgetUsd)}
          onActive={ctx.lockScroll}
        />
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Txt v="tiny" color="faint">$0</Txt>
          <Txt v="tiny" color="faint">{budgetText(BUDGET_MAX)}</Txt>
        </View>
      </Rise>
      <Rise i={5} style={styles.wrap}>
        {BUDGET_PRESETS.map((v) => (
          <Pill key={v} small on={v === BUDGET_MAX ? p.budgetUsd >= BUDGET_MAX : p.budgetUsd === v} label={budgetText(v)} onPress={() => set({ budgetUsd: v })} />
        ))}
      </Rise>
    </Gap>
  );
}

export function ContactStep({ p, c, setC, consent, setConsent, showError, ctx }: StepProps & {
  c: Contact; setC: (patch: Partial<Contact>) => void; consent: boolean; setConsent: (v: boolean) => void;
}) {
  const phone = useRef<TextInputInstance>(null);
  const email = useRef<TextInputInstance>(null);
  return (
    <Gap>
      <Ask section="Контакты" a="Твои " em="контакты" hint="Контакты нужны, чтобы сохранить профиль. Вузам они не передаются без твоей кнопки." />
      <Rise i={3} style={{ gap: 14 }}>
        <Field
          label="Имя и фамилия"
          value={c.fullName}
          onChangeText={(v) => setC({ fullName: v })}
          placeholder="Например, Азиза Каримова"
          maxLength={80}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => phone.current?.focus()}
          invalid={showError && c.fullName.trim().length < 2}
        />
        <Field
          ref={phone}
          label="Телефон"
          value={c.phone}
          onChangeText={(v) => setC({ phone: fmtPhone(v, c.phone) })}
          placeholder="+998 90 123 45 67"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={20}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => email.current?.focus()}
          invalid={showError && !/^\+?[0-9 ()-]{7,20}$/.test(c.phone.trim())}
        />
        <Field
          ref={email}
          label="Email (необязательно)"
          value={c.email}
          onChangeText={(v) => setC({ email: v })}
          placeholder="name@mail.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          maxLength={120}
          returnKeyType="done"
          onSubmitEditing={ctx.next}
        />
      </Rise>
      <Rise i={4}>
        <Option
          multi
          on={consent}
          title="Я согласен(на) на обработку данных."
          sub={p.grade <= 11 ? "Если мне нет 18 лет — согласие дал мой родитель." : undefined}
          onPress={() => setConsent(!consent)}
        />
      </Rise>
    </Gap>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  area: { minHeight: 140, textAlignVertical: "top", paddingTop: 14, paddingBottom: 14, lineHeight: 22 },
});
