# Экзамены для учеников из Узбекистана: SAT, IELTS, DET, TOEFL. Отчёт

Файл фактов: `tests.json`, 94 факта, все `kind: official`. Каждую цитату (`excerpt`) скрипт сверил с сохранённым текстом открытой страницы или PDF: 92 совпали дословно, 2 — с точностью до переноса строки в PDF («multiple-choice», «Problem-Solving»).

Источники (только владельцы тестов):
- College Board: satsuite.collegeboard.org, research.collegeboard.org, international.collegeboard.org, Assessment Framework for the Digital SAT Suite v4 (сентябрь 2026), официальный практический тест 4 (PDF).
- IELTS: ielts.org, публичные band descriptors и key assessment criteria (PDF ielts.org), IELTS Academic FAQ Cambridge (PDF, 2023), IDP Uzbekistan.
- Duolingo: Official Guide for Test Takers 2026 и Scoring Guide for Teachers 2026 (PDF englishtest-static.duolingo.com).
- ETS: ets.org (TOEFL iBT, таблица сборов, Test Specifications 2026).

## Главные выводы

1. **Структура Digital SAT.** RW — 2 модуля по 27 вопросов за 32 минуты, Math — 2 по 22 вопроса за 35 минут, всего 2 ч 14 мин и перерыв 10 минут. В каждом модуле 2 пробных вопроса, они не идут в балл и внешне не отличаются от остальных (`sat-structure-timing`, `sat-operational-pretest`, `sat-pretest-indistinguishable`). Наш `config/mocks.json` (27/32 и 22/35) совпадает с официальным.
2. **Адаптивность.** Сложность второго модуля зависит от первого. Балл считается по IRT: одинаковое число верных ответов может дать разный балл. Попадание в «лёгкий» модуль само по себе не наказывает (`sat-adaptive-modules`, `sat-irt-scoring`, `sat-section-score-both-modules`).
3. **Штрафа за ответ в SAT нет.** College Board прямо пишет, что угадать лучше, чем оставить пустым, особенно после исключения 1–2 вариантов. Но случайный выбор или один и тот же вариант на всё вряд ли поднимет балл (`sat-guess-better-than-blank`, `sat-no-guessing-penalty`).
4. **Домены SAT** (официальные доли и число вопросов):
   - RW: Information and Ideas ≈26% (12–14), Craft and Structure ≈28% (13–15), Expression of Ideas ≈20% (8–12), Standard English Conventions ≈26% (11–15).
   - Math: Algebra ≈35% (13–15), Advanced Math ≈35% (13–15), Problem-Solving and Data Analysis ≈15% (5–7), Geometry and Trigonometry ≈15% (5–7).
   - В RW блоки идут в порядке CS → II → SEC → EOI. В Math вопросы идут от лёгких к трудным (`sat-rw-domains`, `sat-math-domains`, `sat-rw-order`, `sat-math-order`).
5. **Новое в SAT.**
   - Калькуляторы с CAS запрещены (`sat-calculator-policy-cas`).
   - С весны 2027 появится балл Science Practices and Foundations (65–95). Он не входит в итог и не отправляется в вузы (`sat-science-score-2027`).
   - Даты 2027: 6 марта, 1 мая, 5 июня. На 2027–28 есть ожидаемые даты (`sat-dates-2026-27`, `sat-dates-2027-28-anticipated`).
   - Сбор за рубежом: $68 + $43 (`sat-international-fees`).
6. **IELTS на бумаге отменён с середины 2026 года**, теперь всё на компьютере. Есть вариант Writing on Paper. One Skill Retake: одна секция, в течение 60 дней, только после теста на компьютере (`ielts-paper-discontinued`, `ielts-one-skill-retake`). В Узбекистане у IDP 4 центра (Ташкент, Термез, Ургенч, Бухара), IELTS Academic стоит 2 800 000 сумов (`ielts-uzbekistan-idp-centres`, `ielts-uzbekistan-idp-fee`).
7. **Порядок ответов в IELTS Reading.** IELTS официально называет 11 типов заданий и для каждого пишет, идут ли ответы по порядку текста:
   - по порядку — MC, Sentence completion, начала в Matching sentence endings, Short-answer;
   - не обязательно по порядку, но обычно из одной части текста — Summary/note/table/flow chart и Diagram label completion (`ielts-reading-answer-order`).
   - В Listening порядок совпадает с записью для всех типов (`ielts-listening-order-all-types`).
8. **Как IELTS считает баллы.**
   - Overall: .25 округляется до .5, .75 — до целого (`ielts-overall-rounding`). Наш `ieltsOverall` в `lib/scores.ts` считает так же.
   - Ориентиры «сырые → band» (официально опубликованы только 4 точки): Listening 16/23/30/35 → 5/6/7/8, Academic Reading 15/23/30/35 → 5/6/7/8 (`ielts-listening-raw-to-band`, `ielts-reading-raw-to-band`). Наша таблица `config/ielts-reading-scale.json` в этих точках совпадает.
9. **IELTS Writing.**
   - Task 2 весит вдвое больше Task 1; 4 критерия равного веса (`ielts-writing-task2-weight`, `ielts-writing-criteria`).
   - Прямого штрафа за недобор слов нет, но балл может пострадать (`ielts-writing-underlength`).
   - 20 слов и меньше — Band 1; полностью заученный ответ — Band 0 (`ielts-writing-band1-20words`).
   - За списки и тезисы, ответ не по теме и плагиат балл снижают (`ielts-writing-penalties`).
10. **TOEFL iBT с 21 января 2026 года.** Новый формат около 2 часов, Reading и Listening адаптивные. Шкала 1–6 с шагом 0,5:
    - 5 = C1, 4 = B2;
    - ETS рекомендует вузам заменить требование 100 на 5, 90 — на 4,5, 80 — на 4;
    - в отчёте два года дают ещё и сопоставимый балл 0–120;
    - в Узбекистане тест стоит $200 (`toefl-2026-format`, `toefl-adaptive`, `toefl-scale-1-6`, `toefl-old-new-conversion`, `toefl-cefr`, `toefl-fee-uzbekistan`).
11. **DET.**
    - Около 1 часа, онлайн. Шкала 10–160 с шагом 5. Результат за 2 дня, действует 2 года, отправка в любое число вузов бесплатно (`det-format-length`, `det-scale-subscores`, `det-results-validity-retakes`).
    - Неверный ответ оценивается не хуже пропуска, поэтому отвечать нужно всегда (`det-no-penalty-answer-all`).
12. **Официальные сопоставления.**
    - IELTS ↔ CEFR: 5,5–6,5 = B2, 7–8 = C1, 8,5+ = C2. Порог C1 лежит между 6,5 и 7 (`ielts-cefr`, `ielts-cefr-c1-threshold`).
    - TOEFL ↔ IELTS — таблица ETS: IELTS 7 ≈ 5, 6,5 ≈ 4,5, 6 ≈ 4 (`toefl-ielts-comparison`).
    - DET ↔ IELTS — таблица Duolingo: 120 ≈ 6,5, 130 ≈ 7 (`det-ielts-toefl-concordance`).
    - IELTS при этом просит относиться к чужим таблицам «эквивалентов» осторожно (`ielts-concordance-caution`).
13. **Срок действия результатов.**
    - IELTS: рекомендован 2 года, организации могут принимать и старше (`ielts-validity-two-years`).
    - TOEFL: строго 2 года, потом ETS баллы не отправляет (`toefl-results-validity`).
    - DET: 2 года (`det-results-validity-retakes`).
    - SAT: формального срока нет. Баллы архивируются, а отчёты старше 5 лет, по словам College Board, «могут хуже предсказывать» успеваемость (`sat-archived-scores`).

## Что это значит для продукта (правила для кода)

### Найденные расхождения в коде (исправить)

1. **SAT SPR: дроби засчитываются как неверные.**
   - Подсказка в `components/mock/SatView.tsx` говорит «Можно дробью (3/4)», но `isCorrect` в `lib/mocks/engine.ts` делает `Number("3/4")`. Это даёт `NaN`, и ответ считается неверным.
   - Официально дроби и отрицательные ответы допустимы. Лимит — 5 символов для положительного ответа и 6 для отрицательного (с минусом). Слишком длинную десятичную дробь обрезают или округляют на 4-й цифре. Смешанное число вводят как 7/2 или 3.5. Символы `%`, `$` и запятые не вводят.
   - Что сделать: разбирать `a/b`, ограничить ввод до 5/6 символов, принимать усечённую и округлённую десятичную запись. Нужен тест. Основание: `sat-spr-entry-rules`, `sat-spr-more-than-one-answer`.
2. **Подсказки IELTS в `lib/mocks/hints.ts` противоречат ielts.org** (`ielts-reading-answer-order`):
   - Summary completion: у нас «ответы обычно идут по порядку». Официально: «may not come in the same order… usually from one part of the text».
   - Matching sentence endings: у нас «порядок не обязательно совпадает». Официально начала предложений идут в порядке текста.
   - TFNG: «ответы идут в порядке текста» на ielts.org не подтверждено. Порядок прямо назван только для MC, Sentence completion, Matching sentence endings и Short-answer. Формулировку нужно убрать или смягчить.
3. **Новая шкала TOEFL теряется.**
   - `lib/server/uniProfile.ts` принимает `minToefl` только в диапазоне 30–120. Требование вуза по новой шкале 1–6 (например, «5») молча превращается в `null`.
   - Что сделать: хранить шкалу (`0-120 | 1-6`) и пересчитывать по таблице ETS (`toefl-old-new-conversion`, `toefl-scale-1-6`). То же — в профиле ученика и в разборе отчёта (`lib/scores.ts`).
4. **Срок действия SAT в `lib/scores.ts`.** Там написано «SAT — 5 лет: так считает большинство вузов», а у College Board такого правила нет. Формулировка должна быть: «официального срока нет; отчёты старше 5 лет College Board считает менее надёжными; правило — у вуза» (`sat-archived-scores`).
5. **Таймер SAT.** В Bluebook таймер можно скрыть только до последних 5 минут модуля, потом он показывается всегда. Предлагаю в `ExamBar` принудительно показывать таймер в последние 5 минут, а не только напоминать (`sat-bluebook-tools`).

### Мок-тесты SAT

6. **Порядок вопросов в модуле.**
   - RW: блоки CS → II → SEC → EOI. Внутри блока — по навыку, затем от лёгкого к трудному; SEC — только от лёгкого к трудному (`sat-rw-order`).
   - Math: от лёгкого к трудному (`sat-math-order`).
7. **Доли доменов** для сборки модулей и разбора «слабых тем»: `sat-rw-domains`, `sat-math-domains`.
8. **Пробные вопросы.** Для реализма можно помечать 2 вопроса в модуле как pretest и не считать их в балл. Ученику их не показывать (`sat-operational-pretest`).
9. **Инструменты экрана** — как в Bluebook: отметка, зачёркивание, Desmos на всю Math, справочный лист, заметки только в RW (`sat-bluebook-tools`, `sat-desmos`, `sat-reference-sheet`).
10. **Балл SAT.**
    - Всегда диапазоном с пометкой «примерно»: настоящий балл считается по IRT, и одинаковое число верных не означает одинаковый балл (`sat-irt-scoring`).
    - Шкала 400–1600, секции 200–800 (`sat-score-scale`).
    - Контекст — процентили User Group: 1200 → 75, 1400 → 93. Подписывать «процентиль среди сдававших», не «шанс» (`sat-percentiles-total`).
    - Пороги готовности: 480 RW и 530 Math (`sat-benchmarks`).

### Мок-тесты IELTS

11. **Проверка Reading и Listening:**
    - ответ длиннее лимита слов — неверный;
    - слово через дефис считается одним словом;
    - принимать британское и американское написание;
    - орфографическая ошибка — неверный ответ;
    - два ответа там, где нужен один, — ноль;
    - в Short-answer числа можно писать цифрами или словами.
    Основание: `ielts-word-limit`, `ielts-spelling`, `ielts-one-answer-only`, `ielts-reading-answer-order`.
12. **Перевод сырых баллов в band.** Опорные точки официальные (`ielts-reading-raw-to-band`); между ними таблица остаётся нашей калибровкой. Для будущего мока Listening — 16/23/30/35 (`ielts-listening-raw-to-band`).
13. **Writing по правилам** (`lib/mocks/writing`, ИИ-оценка; основания: `ielts-writing-*`):
    - 20 слов и меньше — Band 1 по всем критериям;
    - скопированный текст задания не засчитывается;
    - списки и тезисы, ответ не по теме — минус;
    - Task 2 весит ×2;
    - недобор слов — не прямой штраф, а «мало свидетельств для высокого балла»;
    - Task 1: нет обзора (overview) — не выше Band 6 по TA. Это вывод из дескриптора Band 7: там нужен «clear overview».
14. **Speaking.** Части 4–5 / 3–4 / 4–5 минут. В Part 2 — 1 минута на подготовку и до 2 минут речи. Четыре критерия равного веса (`ielts-speaking-format`, `ielts-speaking-criteria`). Это совпадает с нашим `/mocks/speaking`.

### Профиль, дорожная карта, Юни

15. **Единая таблица CEFR для английского** (в `lib/languages.ts` или рядом):
    - IELTS 5,5–6,5 = B2, 7–8 = C1, 8,5+ = C2;
    - TOEFL 4–4,5 = B2, 5–5,5 = C1, 6 = C2;
    - DET 100–125 = B2, 130–150 = C1, 155–160 = C2.
    Показывать с подписью, чья это таблица (`ielts-cefr`, `toefl-cefr`, `det-ielts-toefl-concordance`, `ielts-concordance-caution`).
16. **DET и TOEFL в анкете.** DET — 10–160 с шагом 5. TOEFL — 1–6 с шагом 0,5 или 0–120. Сравнивать с требованием IELTS только по таблице владельца теста и с пометкой (`det-scale-subscores`, `toefl-ielts-comparison`).
17. **Дорожная карта SAT.**
    - Баллы выходят через 2–4 недели. Пример на 2027: тест 6 марта — баллы 19 марта; 1 мая — 14 мая; 5 июня — 21 июня.
    - Отправка в вуз — ещё 5–10 рабочих дней.
    - Шаг «выбрать 4 бесплатных получателя» — до 9 дней после теста; позже — $15 за отчёт.
    - Дедлайн регистрации — примерно за 15 дней до теста (19 февраля для 6 марта 2027); поздняя регистрация — +$38.
    Основание: `sat-score-release-2027`, `sat-score-choice`, `sat-free-score-reports`, `sat-dates-2026-27`, `sat-international-fees`.
18. **Дорожная карта IELTS.**
    - Если одна секция ниже цели — шаг «One Skill Retake в течение 60 дней», с проверкой, принимает ли вуз OSR.
    - Результат на компьютере приходит за 1–2 дня (у IDP Ташкент — «1–5 дней»).
    Основание: `ielts-one-skill-retake`, `ielts-results-time`.
19. **Стоимость тестов** — только официальные цифры с датой: SAT $68 + $43, TOEFL $200 (Узбекистан), IELTS 2 800 000 сумов (IDP, январь 2027). Цену DET не показывать: официально не подтверждена (`sat-international-fees`, `toefl-fee-uzbekistan`, `ielts-uzbekistan-idp-fee`).
20. **Отправка баллов SAT.**
    - Можно выбрать попытки по датам; отправляется попытка целиком.
    - Часть вузов требует все попытки, часть делает superscore.
    - Распечатки не принимают, только отправку через College Board (`sat-score-choice`).
21. **Разбор отчёта SAT** (`lib/scores.ts`, `scoreReport`): балл Science Practices and Foundations (65–95) не путать с баллом секции и не учитывать в итоге (`sat-science-score-2027`).
22. **TOEFL.** Предупреждать, что пропуск любой секции = нет баллов вообще (`toefl-skip-section-no-score`).

## Стратегии и подсказки, подтверждённые источниками (для моков и Юни)

### SAT — общее
- **Отвечай на каждый вопрос: за ошибку не штрафуют.** Не уверен — исключи 1–2 варианта и выбирай из оставшихся. Случайный «везде A» не помогает (`sat-guess-better-than-blank`, `sat-no-guessing-penalty`).
- **Старайся на каждом вопросе.** Пробные вопросы не отличить от засчитываемых, а балл секции считается по обоим модулям (`sat-pretest-indistinguishable`, `sat-section-score-both-modules`).
- **Темп:** в среднем около 1 мин 11 с на вопрос RW и около 1 мин 35 с на вопрос Math (1,19 и 1,59 мин) (`sat-avg-time-per-question`).
- **Вопросы в модуле идут от лёгких к трудным** (в RW — внутри блока навыка). Трудный вопрос в конце блока — это нормально: отметь его и вернись позже (`sat-rw-order`, `sat-math-order`, `sat-bluebook-tools`).
- **Проверь всё до конца модуля.** Внутри модуля возвращаться можно, но после перехода ко второму модулю к первому уже не вернуться (`sat-navigation-within-module`).
- **«Лёгкий» второй модуль — не провал.** Диапазон баллов возможен при любом втором модуле (`sat-section-score-both-modules`).

### SAT — Reading and Writing
- **Один короткий текст (25–150 слов) — один вопрос.** Ответ опирается только на этот текст (`sat-rw-passages`).
- **Порядок блоков:** Craft and Structure → Information and Ideas → Standard English Conventions → Expression of Ideas. Он помогает распределить время (`sat-rw-order`).
- **Названия навыков** для подсказок и разбора ошибок — официальные: Words in Context, Text Structure and Purpose, Cross-Text Connections, Central Ideas and Details, Command of Evidence (Textual / Quantitative), Inferences, Rhetorical Synthesis, Transitions, Boundaries, Form/Structure/Sense (`sat-rw-domains`).

### SAT — Math
- **Desmos доступен на всей секции**, можно переключаться между графическим и научным режимами. Справочный лист формул открыт всегда (`sat-desmos`, `sat-reference-sheet`).
- **Если не указано иное**, рисунки выполнены в масштабе, все фигуры лежат в плоскости, переменные — действительные числа (`sat-math-directions-notes`).
- **Около 30% вопросов — текстовые задачи в контексте** (`sat-math-in-context`).
- **Ввод ответа (SPR):**
  - верных ответов может быть несколько — введи один;
  - до 5 символов (с минусом — до 6);
  - длинную дробь вводи десятичной, длинную десятичную обрежь или округли на 4-й цифре;
  - 3½ вводи как 7/2 или 3.5;
  - без `%`, `$` и запятых.
  Основание: `sat-spr-entry-rules`, `sat-spr-more-than-one-answer`.

### IELTS — Reading
- **TRUE/FALSE/NOT GIVEN — про информацию в тексте.** FALSE — текст противоречит утверждению; NOT GIVEN — текст ни подтверждает, ни опровергает. Свои знания о теме не использовать (`ielts-reading-tfng`).
- **YES/NO/NOT GIVEN — про мнение и утверждения автора.** NO — противоречит мнению автора; NOT GIVEN — мнение автора об этом не выражено. Задание проверяет умение распознавать мнения, а TFNG — конкретную информацию (`ielts-reading-ynng`).
- **По порядку текста идут:** Multiple choice, Sentence completion, начала Matching sentence endings, Short-answer. Не возвращайся каждый раз к началу текста (`ielts-reading-answer-order`, `ielts-reading-time-per-text`).
- **Не обязательно по порядку:** Summary/note/table/flow chart и Diagram label completion. Ответы обычно в одной части текста (`ielts-reading-answer-order`).
- **Matching headings.**
  - Заголовок отражает главную мысль абзаца, а не второстепенную деталь.
  - Заголовков больше, чем абзацев; один заголовок нельзя использовать дважды.
  - Пример может быть уже дан (`ielts-matching-headings`).
- **Matching information — ищи конкретную деталь**, а не главную мысль. Абзац можно выбрать несколько раз, только если это сказано в инструкции. В Matching features часть вариантов может остаться лишней (`ielts-matching-info-features`).
- **Задания с пропусками:**
  - бери слова из текста точно;
  - соблюдай лимит («NO MORE THAN TWO WORDS AND/OR A NUMBER»); check-in — одно слово;
  - думай, какая часть речи нужна;
  - орфография важна;
  - в Short-answer числа можно писать цифрами.
  Основание: `ielts-word-limit`, `ielts-spelling`, `ielts-reading-answer-order`.
- **Время:** около 20 минут на текст, отвечай на как можно больше вопросов (`ielts-reading-time-per-text`).
- **Один ответ там, где нужен один.** Два ответа — ноль, даже если один верный (`ielts-one-answer-only`).

### IELTS — Listening
- **Ответы идут в порядке записи** — для всех типов заданий. Запись звучит один раз: пиши по ходу (`ielts-listening-order-all-types`, `ielts-listening-format`).
- **Отвечай на все вопросы**, даже без уверенности. Записывай услышанные слова, не перефразируй. Пропустил вопрос — переходи к следующему (`ielts-listening-order-all-types`).
- **Лимит слов и орфография** — как в Reading. Британское и американское написание принимаются (`ielts-word-limit`, `ielts-spelling`).

### IELTS — Writing
- **Task 2 весит вдвое больше:** около 20 минут на Task 1 и около 40 минут на Task 2 (`ielts-writing-task2-weight`).
- **Минимум 150 и 250 слов.** Прямого штрафа за недобор нет, но короткий текст не даёт показать уровень. 20 слов и меньше — Band 1 (`ielts-writing-underlength`, `ielts-writing-band1-20words`).
- **Только связный текст:** без списков и тезисов, строго по теме, без заученных текстов. Списанное и полностью заученное наказывается (`ielts-writing-penalties`, `ielts-writing-band1-20words`).
- **Task 1 (Academic):**
  - выбери ключевые черты и сравни данные, а не перечисляй всё подряд;
  - дай обзор (overview) — он нужен для Band 7 по TA;
  - не объясняй причины;
  - короткое введение, в конце — обзор трендов.
  Основание: `ielts-writing-task1-academic`, `ielts-writing-band1-20words`, `ielts-writing-intro-conclusion`.
- **Task 2:** нужны ясная позиция, развитые и подкреплённые идеи, введение и заключение. Без них балл снижается по TR или CC (`ielts-writing-descriptors-tr-6-8`, `ielts-writing-intro-conclusion`).
- **Не копируй текст задания:** скопированное не засчитывается (`ielts-writing-band1-20words`).

### IELTS — Speaking
- **Part 2:** используй минуту подготовки и говори все 2 минуты. Если экзаменатор остановил — 2 минуты прошли (`ielts-speaking-format`, `ielts-speaking-tips`).
- **Не заучивай ответы.** В Part 1 и Part 3 можно попросить повторить вопрос. Поправить себя можно (`ielts-speaking-tips`).
- **Четыре критерия с равным весом:** беглость и связность, словарь, грамматика, произношение (`ielts-speaking-criteria`).

### DET и TOEFL
- **DET:** всегда отвечай — пропуск не лучше ошибки. За частично верный ответ дают частичный балл. В Listen and Type пропущенное слово стоит дороже опечатки, поэтому печатай все слова (`det-no-penalty-answer-all`).
- **TOEFL:** не пропускай ни одну секцию, иначе баллов не будет ни по одной. Перерывов нет (`toefl-skip-section-no-score`, `toefl-2026-format`).

## Что не удалось подтвердить или что расходится

- **Цена DET.** Сайт englishtest.duolingo.com — одностраничное приложение, текст на сервере не отдаётся. Цены нет ни в официальном гиде, ни в Scoring Guide. Цифра $70 есть только на сторонних сайтах, поэтому в базу не включена.
- **British Council Uzbekistan** (britishcouncil.uz): страницы не открылись (503 и ошибки HTTP/2), поэтому цена и центры BC не подтверждены. По поиску BC указывает 2 798 000 сумов, но это сниппет, не включено. Данные по Узбекистану — только от IDP.
- **Порядок ответов в TFNG и YNNG**, а также в Matching information, на ielts.org прямо не указан. Подсказку «ответы по порядку» для TFNG давать нельзя, пока нет официального подтверждения.
- **IELTS ↔ CEFR для B1 (4,0–5,0).** На ielts.org это есть только на картинке-схеме; в текст включены B2, C1 и C2.
- **Полная таблица «сырые → band» для IELTS** официально не публикуется: есть только 4 опорные точки на секцию.
- **Время на проверку Listening на компьютере** на официальных страницах не найдено. Правило «10 минут на перенос» — только для бумажного теста, который отменён.
- **Сроки результатов IELTS на компьютере расходятся:** 1–2 дня (fast results) против 1–5 дней (Ways to take IELTS, IDP Ташкент). В факт вошли 1–2 дня; в продукте лучше писать «обычно 1–5 дней».
- **Дополнительный отчёт TOEFL:** $29 на странице сборов и $25 на странице о баллах. В факт вошла страница сборов.
- **Даты SAT 2027–28** у College Board помечены как anticipated (предварительные). Центры SAT в Узбекистане не проверялись: поиск центров интерактивный.
- **Отдельной страницы «Score Choice»** у College Board больше нет (404). Правила выбора попыток взяты со страницы Sending Scores from SAT Weekend.
