# Эссе, активности, рекомендации, интервью, финансовая помощь: что смотрят приёмные комиссии

Дата: 2026-12-29. Цикл: поступление 2027 (Common App 2026–27, UCAS 2027 entry, GKS-U 2027, MEXT 2027, Stipendium Hungaricum 2027/28).
Факты — в `essays.json` (86 штук). Каждая цитата сверена скриптом с текстом скачанной страницы или PDF. Исключение — 3 факта (`nacac-factors-fall-2023`, `cds-mit-c7-2025-26`, `chevening-postgraduate-only`): их сайты не отдаются через curl, поэтому цитаты взяты через WebFetch.

## Главные выводы

1. **Common App 2026–27.** Те же 7 тем эссе. Лимит — до 650 слов, и в официальной форме указан только этот максимум («650 — предел, а не цель»). Additional information — **300 слов, а не 650**: лимит сократили с 2025–26. Challenges and circumstances — 250 слов. Факты: `commonapp-prompt-1…7-2026-27`, `commonapp-personal-essay-650-max`, `commonapp-additional-info-300-words`, `commonapp-additional-info-cut-2025`, `commonapp-challenges-circumstances-250`.
2. **Activities.** До 10 записей, в порядке важности для ученика. Лимиты: должность — 50 символов, организация — 100, описание — 150. Поле должности с 2026–27 необязательное. Самостоятельные занятия и помощь семье считаются активностями. Honors — до 5. Факты: `commonapp-activities-up-to-10`, `commonapp-activities-char-limits`, `commonapp-activities-2026-27-changes`, `commonapp-honors-up-to-5`, `commonapp-responsibilities-checklist`.
3. **UCAS с 2026 entry.** Заявление — это 3 вопроса, у каждого ответа минимум 350 символов, всего 4000 символов с пробелами. Ответы читают как один текст. При подаче ученик заявляет, что текст не взят из ИИ, а UCAS проверяет заявления на сходство. Reference состоит из 3 разделов: до 4000 символов вместе с заголовками, то есть меньше 3800 символов своего текста. Факты: `ucas-personal-statement-three-questions`, `ucas-personal-statement-limits`, `ucas-ai-similarity-checks`, `ucas-reference-three-sections`.
4. **Что весит больше всего (США).** По опросу NACAC за Fall 2023 главные факторы — оценки и сложность программы. Эссе «considerable» только у 18,9% вузов, тесты — у 4,9%. У топ-вузов картина другая. Yale и Stanford ставят эссе и рекомендации в «Very Important». MIT отмечает «Very Important» только характер, а остальное у него «Important». Факты: `nacac-factors-fall-2023`, `cds-mit-c7-2025-26`, `cds-stanford-c7-2025-26`, `cds-yale-c7-2025-26`.
5. **Holistic review.** MIT смотрит, насколько кандидат подходит институту, и ценит качество активностей больше количества. Yale считает главным академический потенциал, а самым важным документом — транскрипт. Оба оценивают ученика в контексте его школы. MIT не переводит оценки в американскую систему и не вводит квоты по странам. Факты: `mit-match-what-we-look-for`, `mit-quality-over-quantity`, `yale-what-yale-looks-for`, `mit-intl-context-no-quotas`.
6. **Эссе по официальным советам.**
   - Важен взгляд автора, а не необычность темы; эссе должно звучать как его автор (`yale-essays-own-voice`).
   - Работают истории из обычной жизни, которые раскрывают характер (`jhu-essays-that-worked-principle`).
   - В рассказе важен процесс, и рассказчик не обязан быть героем (`jhu-supplement-process-not-outcome`).
   - Эссе должно давать новую информацию (`commonapp-essay-guide-new-information`).
   - Без клише, чужих цитат и преувеличений (`ucas-personal-statement-dos-donts`).
7. **ИИ в заявке.**
   - Yale: подать содержательный текст, написанный ИИ, — это мошенничество. Проверить с ИИ грамматику или получить подсказку темы в начале — можно.
   - UCAS: при подаче нужно заявить, что текст не взят у ИИ, а заявления проверяют на сходство.
   - Common App: ученик подписью подтверждает, что всё в заявке — его собственная работа.

   Факты: `yale-ai-policy`, `ucas-ai-similarity-checks`, `commonapp-ai-own-work-affirmation`.
8. **Рекомендации.**
   - Просить минимум за 3 недели до дедлайна (`commonapp-ask-recommendation-3-weeks`).
   - Писать должны учителя основных академических предметов. MIT хочет одного учителя математики или естественных наук и одного — гуманитарных предметов, Yale — учителей последних двух лет школы (`mit-recommendations`, `yale-choose-recommenders`).
   - Хорошее письмо — 300–800 слов, с примерами, без пересказа оценок и пустых похвал (`yale-effective-recommendation`).
   - Если в школе нет консультанта, форму может заполнить другой сотрудник школы — директор или завуч (`commonapp-intl-no-counselor`, `princeton-intl-school-report-official`).
9. **Перевод документов для узбекских школ.** Переводить самому нельзя ни для Yale, ни для Harvard. Harvard принимает перевод учителя английского с подписью переводчика, а при переводе через ИИ нужна пометка о нём. Yale требует заверенный перевод. Письменная работа для Princeton должна быть изначально на английском. Факты: `yale-certified-translation`, `harvard-translation-policy`, `princeton-graded-paper-english-original`.
10. **Интервью.** MIT, Yale, Princeton и Harvard прямо пишут, что без интервью заявка не теряет. В Yale интервью только по приглашению, в Princeton от него можно отказаться. Записывать интервью в MIT и Princeton нельзя. Факты: `mit-interview-educational-counselor`, `yale-interviews-invitation-only`, `princeton-interview-optional`, `harvard-interview-international`.
11. **Финансовая помощь иностранцам.**
    - Need-blind: способность платить не влияет на решение о приёме. Need-aware: финансовую нужду учитывают (`need-blind-vs-need-aware-definition`).
    - Need-blind для иностранцев: MIT, Yale, Princeton, Brown (с осени 2025). Cornell — need-aware, и если не подать на помощь вместе с заявкой, потом её не дадут (`cornell-need-aware-international`).
    - Документы: CSS Profile + IDOC, ISFAA, Certification of Finances (`mit-aid-documents-international`, `isfaa-form`, `certification-of-finances`).
    - **Сейчас CSS Profile отключён**, перезапуск ожидается 15.01.2027 (`css-profile-outage-2026`).
12. **Гранты.**
    - **GKS-U 2027.** Окончить школу нужно до 31.12.2026. Personal Statement и Study Plan — до 17 000 символов на английском каждый. Отбор — документы и устное интервью. Требование к оценкам — 80% или топ-20% класса. Квота Узбекистана в 2026 году — 3 места.
    - **MEXT 2027.** Экзамены по направлению (японский, английский, математика плюс естественные науки), интервью, требование 12 лет обучения.
    - **Türkiye Bursları.** Минимум 70%, возраст до 21 года, подача 10.01–20.02. Комиссия оценивает letter of intent, затем тест из 30 вопросов и интервью 15–30 минут.
    - **Stipendium Hungaricum 2027/28.** Дедлайн 01.02.2027. Мотивационное письмо — от 1 страницы. Рекомендация для бакалавриата не нужна. Медсправка выдана не ранее 01.11.2026. Вузы проводят вступительные испытания.
    - **DAAD.** Портал заявок отключён после кибератаки.

## Что это значит для продукта

### Проверка эссе (`lib/essayKit.ts`, `ESSAY_TEMPLATES`, `GOALS`)

1. **Common App.** Жёсткий максимум 650 слов (`commonapp-personal-essay-650-max`). Минимум 250 правилом не делать: в официальной форме его нет. Можно мягко предупреждать о слишком коротком тексте.
2. **Новые шаблоны Common App.** «Additional information» с лимитом 300 слов (`commonapp-additional-info-300-words`). «Challenges and circumstances» с лимитом 250 слов (`commonapp-challenges-circumstances-250`). Если где-то в коде или подсказках стоит 650 для Additional information, заменить на 300.
3. **7 тем Common App.** Дать выбор темы с дословными формулировками (`commonapp-prompt-1…7-2026-27`). Хранить их в коде, а не генерировать ИИ.
4. **UCAS.** Заменить шаблон `ucas` (сейчас `wordLimit: null`) на 3 поля по вопросам UCAS (`ucas-personal-statement-three-questions`). Считать символы, а не слова: минимум 350 в каждом ответе и не больше 4000 вместе с пробелами (`ucas-personal-statement-limits`). Предупреждать о повторах между ответами — ответы читают как один текст.
5. **GKS.** У Personal Statement и Study Plan лимит 17 000 символов на английском или 6 000 на корейском (`gks-u-2027-ps-study-plan-limits`). Цели в `GOALS.gks` сверить со списком из этого факта: язык, академические цели, детальный план, планы после GKS. В PS — мотивация, образование, опыт, достижения, влияние, награды, навыки.
6. **Stipendium Hungaricum.** Мотивационное письмо — не меньше 1 страницы TNR 12 пт, на языке программы или по-венгерски (`stipendium-hungaricum-motivation-letter`). Проверять минимальный объём, максимума нет.
7. **Türkiye Bursları.** В `GOALS.turkiye` оставить только то, что комиссия официально оценивает: академический статус, интересы, карьерные цели, согласованность выбора, содержание letter of intent и социальную активность (`turkiye-burslari-evaluation`).
8. **Проверки по правилам.** Каждое замечание проверки — со ссылкой на факт:
   - перечисление активностей и оценок в эссе вместо истории (`commonapp-essay-guide-new-information`, `ucas-personal-statement-limits`);
   - цитаты и клише (`ucas-personal-statement-dos-donts`);
   - нет конкретных эпизодов (`jhu-essays-that-worked-principle`);
   - нет рефлексии о процессе (`jhu-supplement-process-not-outcome`).
9. **Подсказка о переводе.** Если эссе или работа не на английском, показать: Princeton принимает только работу, изначально написанную на английском (`princeton-graded-paper-english-original`).

### Оценка активностей (`lib/activities.ts`)

1. **Лимиты полей.** Сейчас `TITLE_MAX = 60` и `DESC_MAX = 600`, а нужно: должность — 50 символов, организация — 100 (отдельное поле), описание — 150 (`commonapp-activities-char-limits`). Для экспорта в Common App обрезать по этим лимитам.
2. **Поле должности необязательно с 2026–27** (`commonapp-activities-2026-27-changes`). Пустая должность не должна снижать оценку.
3. **Что считать активностью.** Самостоятельные занятия, помощь семье и работа — полноценные активности (`commonapp-activities-up-to-10`, `jhu-activities-specific-action-words`). Не штрафовать за отсутствие «официальной» организации. Записи о помощи семье от 4 часов в неделю — подсказка для чек-листа Responsibilities (`commonapp-responsibilities-checklist`).
4. **Порядок.** Записи сортирует сам ученик по важности для себя (`commonapp-activities-up-to-10`), сортировка кода по баллу — только подсказка.
5. **Количество.** Не начислять баллы за число записей — качество важнее (`mit-quality-over-quantity`, `jhu-activities-specific-action-words`). Подсказки «начни с глагола действия, добавь детали» подтверждены источником (`jhu-activities-specific-action-words`). Часы и недели не дублировать в описании (`commonapp-activities-char-limits`).
6. **Honors.** Максимум 5 (`commonapp-honors-up-to-5`). В уровнях `Level` есть «city», а в форме Common App его нет (там School, State/Regional, National, International). При экспорте «city» сводить к School или Regional.

### Дорожная карта (`lib/roadmap.ts`)

1. **Рекомендации.** Шаг «попросить рекомендацию» — не позже чем за 3 недели до самого раннего дедлайна (`commonapp-ask-recommendation-3-weeks`). Для MIT — 2 учителя: один по математике или естественным наукам, один по гуманитарным предметам (`mit-recommendations`); для Yale — 2 учителя основных предметов (`yale-choose-recommenders`).
2. **Перевод.** Шаг «перевод рекомендаций и транскрипта»: не своими силами — учитель английского или заверенный перевод, по требованию вуза (`harvard-translation-policy`, `yale-certified-translation`).
3. **Школьная форма.** Шаг «кто заполнит School Report»: консультант, а если его нет — директор, завуч или другой сотрудник школы (`commonapp-intl-no-counselor`, `princeton-intl-school-report-official`).
4. **UCAS 2027 entry.** Подача с 01.09.2026. 15.10.2026, 18:00 UK — Оксфорд, Кембридж и медицина. 13.01.2027, 18:00 UK — дата равного рассмотрения (`ucas-2027-entry-deadlines`). Для подачи нужна готовая рекомендация.
5. **Common App.** Дедлайн — 23:59 по времени Ташкента (`commonapp-deadline-local-time`).
6. **GKS-U.** Ученик 11 класса, который оканчивает школу в 2027 году, на цикл 2027 подать не может (`gks-u-2027-graduation-deadline`). Его окно — следующий цикл, подача в сентябре после выпуска. Даты следующего цикла не выдумывать — «уточни на Study in Korea».
7. **Stipendium Hungaricum 2027/28.**
   - Дедлайн 01.02.2027, 14:00 CET (`stipendium-hungaricum-deadline-2027-28`).
   - Медсправку получать после номинации, не ранее 01.11.2026, и везти с собой (`stipendium-hungaricum-medical-certificate`).
   - Рождённые после 31.08.2009 отклоняются (`stipendium-hungaricum-selection`).
8. **Türkiye Bursları.** Подача 10.01–20.02, интервью апрель–июнь (`turkiye-burslari-calendar`). Возраст до 21 года, минимум 70% (для медицины — 90%) (`turkiye-burslari-criteria`). Шаг «подготовка к тесту: 30 вопросов по математике, геометрии и логике за 60 минут» (`turkiye-burslari-evaluation`).
9. **MEXT.** Шаг подготовки к экзаменам по выбранному направлению (`mext-ug-2027-written-exams`). Предупреждение: нужно 12 лет обучения или эквивалент (`mext-ug-2027-eligibility`).
10. **Финансовая помощь (США).** Подать на помощь одновременно с заявкой — у need-aware вузов позже нельзя (`cornell-need-aware-international`). Для MIT документы на помощь — до 30.11 (Early Action) и до 15.02 (Regular Action) (`mit-aid-documents-international`).
11. **Школьные формы Common App.** Чек-лист: School Report, Counselor Recommendation, Mid-year report (когда будут оценки за полугодие), Final report (`commonapp-school-forms`, `princeton-checklist-school-forms`). Fee waiver Common App — только если вуз принимает его от иностранцев. Отдельно отмечать вузы без платы за подачу (`commonapp-intl-fee-waiver`).
12. **GKS-U.** До подачи проверить:
    - оценки — 80% или топ-20% класса (`gks-u-grades-requirement`);
    - рекомендация — учитель или директор, не старше года, в запечатанном конверте (`gks-u-recommendation-letter`);
    - пакет форм 1–6 на английском или корейском (`gks-u-documents-list`);
    - подготовка к устному интервью; TOPIK 3+ даёт +10% балла (`gks-u-evaluation-interview`).
13. **MEXT.** Рекомендация из своей школы и медицинская справка по форме FY2027 (`mext-ug-2027-documents`).
14. **Временные сбои (перепроверить после 15.01.2027).** CSS Profile отключён, перезапуск ожидается 15.01.2027, сборы отменены (`css-profile-outage-2026`). Портал DAAD недоступен, сроки до 10 января продлят (`daad-portal-offline-dec-2026`).

### Подсказки Юни (`SYSTEM_RULES` в `lib/server/ai.ts`)

1. **Юни не пишет эссе за ученика.** Можно: обсудить идеи и темы в начале работы, проверить грамматику и орфографию, предложить структуру. Нельзя: давать готовые абзацы для подачи. Основание: Yale считает подачу такого текста мошенничеством, UCAS требует заявления и проверяет сходство, Common App берёт подпись «собственная работа» (`yale-ai-policy`, `ucas-ai-similarity-checks`, `commonapp-ai-own-work-affirmation`).
2. **Не обещать результатов интервью.** Отсутствие интервью в MIT, Yale, Princeton и Harvard не вредит заявке. Отказ от интервью в Princeton не вредит. Записывать интервью нельзя (`mit-interview-educational-counselor`, `yale-interviews-invitation-only`, `princeton-interview-optional`, `harvard-interview-international`).
3. **«Что важнее всего».** Опираться на NACAC: оценки и сложность программы (`nacac-factors-fall-2023`). Для конкретного вуза — его Common Data Set C7 (`cds-*`). Не давать процентов «шансов».
4. **Need-blind и need-aware.** Объяснять по определению Brown (`need-blind-vs-need-aware-definition`). Не утверждать, что вуз need-blind для иностранцев, без факта по этому вузу (подтверждены MIT, Yale, Princeton, Brown).
5. **Chevening.** Только для магистратуры после двух лет работы — школьникам не предлагать (`chevening-postgraduate-only`).
6. **Контекст и мотивация.** Узбекистан входит в топ-15 стран по числу заявителей Common App 2025–26 (`commonapp-uzbekistan-top-countries`). При выборе темы можно сказать, что чаще всего берут свободную тему (28%), но тема менее важна, чем взгляд автора (`commonapp-prompt-popularity-2025-26`, `yale-essays-own-voice`).
7. **Дополнительные эссе MIT.** 4 эссе по 100–200 слов, короткие ответы по 40–50 слов, место только для 4 активностей, а резюме не нужно (`mit-essays-2026-27`). CSS Profile принимает суммы в местной валюте (`css-profile-international`).
8. **Сроки и квоты.** Называть только из фактов с указанием цикла. Для GKS квота Узбекистана подтверждена для 2026 года (3 места), а не для 2027 (`gks-u-2026-uzbekistan-quota`).

### Funding Fit (`lib/scoring`)

1. **Новые признаки программы:**
   - `aidPolicyIntl: need-blind | need-aware | unknown` (источники: `mit-need-blind-full-need`, `yale-need-blind-international`, `princeton-need-blind-international`, `cornell-need-aware-international`);
   - `meetsFullNeed` — «meets 100% of demonstrated need».

   Need-blind с full-need не означает «полный грант»: метку по-прежнему ставит код по полной стоимости. Метки Admission Fit и Funding Fit не смешивать.

## Что не удалось подтвердить

- **Минимум 250 слов для эссе Common App.** В официальной форме 2026–27 указан только максимум 650. Минимум 250 нашёлся только в сторонних гайдах; справочная страница Common App «Are there word limits?» не загрузилась (страница на JS).
- **100 символов на награду в Honors.** На страницах Common App не найдено. Подтверждено только «до 5 наград» и уровни признания.
- **Additional Information 650 слов (из задания) устарело.** С 2025–26 лимит 300 слов, что подтверждено формой 2026–27.
- **«47 строк» для UCAS.** В текущих материалах UCAS для нового формата этого нет; встречается только на старом макете 2020 года. Использовать лишь лимит 4000 символов.
- **«Show, don't tell» дословно.** В официальных источниках не найдено. Близкие официальные принципы: конкретика и глаголы действия (Hopkins), свой голос (Yale), новая информация (Common App).
- **DAAD: требования к мотивационному письму.** Сайты DAAD недоступны после кибератаки (перенаправляют на daad-interim.de). Требования не подтверждены.
- **GKS-U 2027: полная инструкция и квота Узбекистана.** Официальный PDF 2027 не открылся. Использованы инструкция 2026 (копия на сайте Incheon National University) и официальная памятка 2027 по онлайн-заявке со studyinkorea.go.kr. Срок подачи для 2027 (15–30.09.2026) виден только на странице посольства Кореи в Канаде, поэтому в факты не включён.
- **MEXT: страница посольства Японии в Узбекистане.** Отдаёт 403, местные даты 2027 не подтверждены. Использована общая инструкция MEXT 2027 (studyinjapan.go.jp).
- **Türkiye Bursları: длина и формат letter of intent.** На официальном сайте не указаны.
- **Stipendium Hungaricum: основной сайт.** stipendiumhungaricum.hu отдаёт 404 и перенаправляет. Документы взяты с официального портала apply.stipendiumhungaricum.hu.
- **Stanford CDS.** PDF лежит на Google Drive по ссылке со страницы irds.stanford.edu.
- **ISFAA и Certification of Finances.** Это формы College Board в копиях на сайтах вузов: ISFAA 2023–24 (Bates), CoF 2025–26 (Drew). Версий 2027–28 не найдено.
