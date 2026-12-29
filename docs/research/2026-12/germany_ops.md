# Германия: операционные детали пути «Узбекистан → бакалавриат» (исследование 29.12.2026)

Файл фактов: `germany_ops.json` — 45 фактов (topic `admissions`, countries `DE`, у части `DE`+`UZ`).
Все страницы открыты напрямую (curl, у Гамбурга дополнительно WebFetch); каждая цитата `excerpt` автоматически сверена с текстом скачанной страницы/PDF (скрипт сверки: 45 из 45 совпали). Сайты DAAD не использовались (недоступны после кибератаки).
Источники: uni-assist, KMK (решения, рамочные положения, база anabin), studienkollegs.de (объединение руководителей Studienkolleg, сайт ведёт государственный Studienkolleg Hamburg), сайты Studienkolleg и вузов (Hamburg, TU Berlin, KIT, LMU + баварское положение StKO, Hannover, Leipzig, TUDIAS), TUM, Hochschule Rhein-Waal, посольство Германии в Ташкенте.

## Главные выводы

1. **Название аттестата поменялось.** В anabin аттестат за 11 классов Узбекистана с 2021 года записан как «Umumiy o'rta ta'lim to'g'risida **shahodatnoma**», а 9-летнее свидетельство с 2023 года — «Tayanch o'rta ta'lim to'g'risida shahodatnoma» (без доступа в вуз). Действующий факт `de-kmk-uz-shahodatnoma-9` («shahodatnoma — это 9 классов») устарел и может напугать выпускника 2021+ — нужно исправить (`de-anabin-uz-11-shahodatnoma-2021`).
2. **Лицей и аттестат с отличием** дают то же, что обычный аттестат: Studienkolleg по любому курсу или прямое поступление после 1 года вуза (`de-anabin-uz-academic-lyceum`, `de-kmk-uz-alo-attestat`). Медаль или «a'lo» прямого поступления не открывает.
3. **В Studienkolleg почти всегда подают не напрямую, а через вуз** (часто через uni-assist): LMU/Бавария, Hannover, Sachsen, TU Berlin (VPD → портал TU), KIT (портал KIT). Напрямую — Hamburg (бумажный пакет по почте). Сроки Studienkolleg часто раньше, чем у бакалавриата (`de-uniassist-stk-deadlines-earlier`, `de-bay-stk-aufnahme-b1plus-b2`, `de-han-stk-via-university`, `de-sachsen-stk-deadlines`, `de-tub-stk-b2-vpd`, `de-kit-stk-deadline-70pct`, `de-hh-stk-deadlines`).
4. **Окна подачи (зимний семестр 2027/28 / летний):** Hamburg — 1.01–1.03 (старт в августе) и 1.07–1.09 (старт в январе); Университет Лейпцига — 1.04–15.06 и 1.11–15.12; TU Dresden/Chemnitz — до 15.07 и до 15.01; KIT и LMU — до 15.07 и до 15.01; TU Berlin — 01.05–15.08.2027 и 01.10–31.12.2026. Единой даты нет — правило в коде должно брать окно конкретного колледжа, а не «15 июля для всех».
5. **Немецкий для Studienkolleg:** минимум KMK — B1 (DSD I / Goethe B1 за рубежом, `de-kmk-stk-german-b1`), но на практике: B1 — KIT, Hannover; B1+/B2 — Бавария (на экзамене); **B2** — Hamburg, TU Berlin, LMU (интенсив-курс B2), Sachsen. Реалистичная цель для ученика — B2.
6. **Вступительный тест:** почти везде немецкий + математика (T/W/M), сдаётся очно в Германии; Hamburg — без теста (рейтинг по оценкам и немецкому). Уровень математики — школьный (KIT: до 11 класса без интегралов; Лейпциг: в основном 10 класс; TU Berlin: темы до 10 класса). Пересдача теста: TU Berlin — 1 раз, Бавария — 2 раза (`de-stk-aufnahmetest-ranking`, `de-tub-stk-aufnahmetest`, `de-kit-stk-aufnahmetest-math`, `de-sachsen-stk-aufnahmetest`, `de-han-stk-aufnahmetest`, `de-hh-stk-no-test-b2-points`).
7. **Виза до теста.** На тест нужна студенческая виза (KIT), приглашение на тест — основание для визы (TU Berlin, LMU). Учебная виза в Ташкенте — обычно 4–6 недель, запись в TLS можно за 6 месяцев; обжаловать отказ с 01.07.2025 нельзя — только подать заново (`de-kit-stk-test-needs-visa`, `de-lmu-stk-test-visa`, `de-visa-processing-4-6-weeks`, `de-visa-tls-book-early`, `de-visa-no-remonstration-2025`).
8. **Курс определяет специальность:** T (техника/естественные), M (медицина/биология), W (экономика/соцнауки), G (гуманитарные), S (языки); колледж при FH → как правило, только FH; FSP действует по всей Германии, кроме части экзаменов NRW (`de-stk-course-types`, `de-kmk-fsp-exam-subjects`, `de-stk-fsp-valid-germany-nrw`).
9. **Жёсткие правила отчисления:** семестр можно повторить 1 раз; FSP — 1 пересдача; в Баварии два несданных семестра → отчисление и закрытый путь в немецкие университеты (`de-kmk-stk-duration-retake`, `de-lmu-stk-cost-exmatriculation`).
10. **Стоимость:** государственный Studienkolleg — обычно бесплатно + Semesterbeitrag 100–400 € (`de-stk-state-cost-semesterbeitrag`): KIT 190,70 € (плата БВ 1500 € на Studienkolleg не распространяется), Hamburg ~400 €, но **Sachsen — 850 €/семестр + ~340 € взноса + 50 € за тест** (`de-kit-stk-fee-no-bw-tuition`, `de-hh-stk-semesterbeitrag-400`, `de-sachsen-stk-fees-850`). Частный TUDIAS — 250 € + 3500 € + 3800 € за год (лето 2027, `de-tudias-private-fee-2027`). Стипендий на Studienkolleg обычно нет.
11. **Оценки:** перевод — модифицированная баварская формула KMK, X = 1 + 3·(Nmax − Nd)/(Nmax − Nmin), один знак после запятой без округления (`de-kmk-bavarian-formula`); итог после Studienkolleg = среднее перевода аттестата и оценки FSP (`de-kmk-fsp-grade-average`) — школьные оценки важны и после Studienkolleg. KIT не приглашает на тест при среднем ниже 70% шкалы.
12. **Язык бакалавриата:** немецкий — DSH-2 или TestDaF TDN 4 во всех частях; от экзамена освобождают Goethe C2 (GDS), ÖSD C2, telc Deutsch C1 Hochschule; обычного Goethe C1 в перечне RO-DT нет (`de-rodt-dsh2-testdaf4`, `de-rodt-exempt-c2-telc`). Английский — TUM: IELTS 6.5 / TOEFL 88 / PTE 65; Rhein-Waal: B2 = IELTS 5.5 / TOEFL 72 (`de-tum-english-ielts-65`, `de-hsrw-english-b2-ielts55`). Для выпускника школы без года вуза английский трек всё равно идёт через немецкоязычный Studienkolleg (уже есть `de-uniassist-studienkolleg-german-only`).
13. **Документы:** APS для Узбекистана не нужен (только Китай, Индия, Вьетнам — `de-aps-not-for-uzbekistan`; то же на страницах TU Berlin и Studienkolleg Hamburg). uni-assist — загрузка аттестата целиком с оценками, «официальный» = подпись+печать или код проверки (`de-uniassist-school-docs`); Hamburg — заверенные копии только почтой (`de-hh-stk-certified-copies-post`); KIT — простые копии (`de-kit-stk-b1-simple-copies`). Переводы из Узбекистана — с заверением узбекского нотариуса (уже есть `de-uniassist-uz-notary-translation`). Виза абитуриента — CV и мотивационное письмо с заверенным переводом (`de-visa-applicant-docs`).

## Что это значит для продукта

### `lib/entryRoutes.ts`, путь `DE`
- **summary** — дополнить: «…Studienkolleg: в большинстве — немецкий B2 и тест по немецкому и математике в Германии; подача через вуз/uni-assist, окна обычно до 15 января / 15 июля (у колледжей разные)». Факты: `de-bay-stk-aufnahme-b1plus-b2`, `de-lmu-stk-deadline-b2-course`, `de-stk-aufnahmetest-ranking`, `de-kit-stk-deadline-70pct`.
- **sources** — добавить `https://studienkollegs.de/Bewerbungsablauf.html` и запись anabin (API URL из `de-anabin-uz-11-shahodatnoma-2021`).
- **Новые шаги** (`forSchool: true`, monthsBefore — от срока страны):
  - `route-de-german-b2` — «Германия: немецкий до B2 (минимум B1 по KMK; Hamburg, TU Berlin, LMU, Sachsen требуют B2)», monthsBefore ≈ 12. Факты: `de-kmk-stk-german-b1`, `de-hh-stk-no-test-b2-points`, `de-tub-stk-b2-vpd`, `de-sachsen-stk-deadlines`.
  - `route-de-course` — «Выбрать курс Studienkolleg под специальность (T/M/W/G/S); колледж при FH ведёт только в FH», monthsBefore ≈ 9. Факт: `de-stk-course-types`.
  - `route-de-stk-apply` — «Подать в Studienkolleg через вуз/uni-assist (окна у колледжей разные: Hamburg до 1 марта, Лейпциг до 15 июня, KIT/LMU до 15 июля, TU Berlin до 15 августа)», monthsBefore ≈ 3–6. Факты: `de-hh-stk-deadlines`, `de-sachsen-stk-deadlines`, `de-kit-stk-deadline-70pct`, `de-lmu-stk-deadline-b2-course`, `de-tub-stk-deadlines-2027`. Учесть 8–10 недель uni-assist до приглашения (`de-han-stk-via-university`).
  - `route-de-aufnahmetest` — «Подготовка к тесту Studienkolleg: немецкий (C-Test/onSET) и школьная математика 10–11 класса», monthsBefore ≈ 2. Факты: `de-kit-stk-aufnahmetest-math`, `de-sachsen-stk-aufnahmetest`, `de-han-stk-aufnahmetest`.
  - `route-de-visa-test` — «Виза до теста: запись в TLS сразу после приглашения (можно за 6 месяцев), рассмотрение 4–6 недель», monthsBefore ≈ −1. Факты: `de-kit-stk-test-needs-visa`, `de-visa-tls-book-early`, `de-visa-processing-4-6-weeks`.
- **Без изменений, но с подтверждением:** лицей уже приравнен к аттестату (`lib/entryRoutes.test.ts`, строка с `schoolDoc: "lyceum"`) — теперь есть официальный факт `de-anabin-uz-academic-lyceum`. Аттестат с отличием — тот же потолок «Амбициозно» (`de-kmk-uz-alo-attestat`).
- **Тест на правило:** школьник, в анкете которого документ назван «shahodatnoma» и класс 11, не должен получать «не соответствует» — это аттестат 11 лет (`de-anabin-uz-11-shahodatnoma-2021`).

### Стоимость (`lib/costs.ts`) и Funding Fit
- Год Studienkolleg — отдельная строка расходов для пути DE без года вуза: государственный — Semesterbeitrag 100–400 €/семестр (`de-stk-state-cost-semesterbeitrag`; примеры: KIT 190,70 € — `de-kit-stk-fee-no-bw-tuition`; Hamburg ~400 € — `de-hh-stk-semesterbeitrag-400`; Sachsen 850 € + ~340 € — `de-sachsen-stk-fees-850`), частный — от 3500 € за семестр (TUDIAS, `de-tudias-private-fee-2027`). Проживание за этот год считается по визовой ставке 992 €/мес (уже есть).
- `COUNTRY_COSTS.DE.living.url` сейчас ведёт на study-in-germany.com (DAAD, недоступен). Ту же сумму 992 € подтверждает страница Studienkolleg Hamburg (https://studienkolleg-hamburg.de/informationen/faq/finanzierung/) и посольство (`uz-de-blocked-account-992`) — можно заменить ссылку.

### Языки (`lib/languages.ts`) и подбор
- Немецкий трек бакалавриата: «достаточно» = DSH-2, TestDaF 4×4, telc Deutsch C1 Hochschule, Goethe C2, ÖSD C2, DSD II, FSP-Deutsch (`de-rodt-dsh2-testdaf4`, `de-rodt-exempt-c2-telc`). Goethe C1 / telc C1 (не «Hochschule») — пометка «уточнить у вуза», не «подходит».
- Порог для Studienkolleg (отдельный от бакалавриата): B1 — минимум, B2 — «подходит для большинства» (см. п. 5 выводов).
- Англоязычные программы — ориентир TUM IELTS 6.5 / TOEFL 88, Rhein-Waal IELTS 5.5 (B2) (`de-tum-english-ielts-65`, `de-hsrw-english-b2-ielts55`); для школьника без года вуза — предупреждение «нужен немецкий для Studienkolleg».

### Оценки
- Функция `bavarianGrade(nd, nmax, nmin) = 1 + 3·(nmax − nd)/(nmax − nmin)`, обрезка до 1 знака без округления (`de-kmk-bavarian-formula`), с тестом. Nmax/Nmin для аттестата Узбекистана официально подтвердить не удалось (см. ниже) — в интерфейсе подписывать «пример; окончательную оценку даёт uni-assist в VPD».
- Юни: «после Studienkolleg итоговая оценка — среднее аттестата и FSP» (`de-kmk-fsp-grade-average`), поэтому оценки 10–11 классов важны и для Германии.

### Ответы Юни (короткие правила)
- «Можно ли в Studienkolleg с B1?» → минимум KMK — B1, KIT и Ганновер принимают с B1, но Hamburg, TU Berlin, LMU, Sachsen — от B2 (`de-kmk-stk-german-b1`, `de-kit-stk-b1-simple-copies`, `de-han-stk-aufnahmetest`, `de-hh-stk-no-test-b2-points`, `de-tub-stk-b2-vpd`).
- «Нужен ли APS?» → нет, только Китай/Индия/Вьетнам (`de-aps-not-for-uzbekistan`).
- «Сколько стоит Studienkolleg?» → государственный обычно бесплатно + 100–400 € за семестр, в Саксонии 850 € за семестр, частный — от 3500 € (`de-stk-state-cost-semesterbeitrag`, `de-sachsen-stk-fees-850`, `de-tudias-private-fee-2027`).
- «Что на экзамене?» → немецкий + математика (T/W/M), в Гамбурге экзамена нет (`de-stk-aufnahmetest-ranking`, `de-hh-stk-no-test-b2-points`); FSP: немецкий + 2 предмета курса (`de-kmk-fsp-exam-subjects`).
- «Отказали в визе — что делать?» → ремонстрации нет с 01.07.2025, подать заново (`de-visa-no-remonstration-2025`).
- Предупреждение о рисках: 2 провала семестра в Баварии закрывают учёбу в Германии (`de-lmu-stk-cost-exmatriculation`), FSP — одна пересдача (`de-kmk-stk-duration-retake`).

### Ближайшие даты тестов (с официальных страниц, отдельными фактами не оформлены)
- TU Berlin — 22.01.2027 (https://www.tu.berlin/international/studierende/studienkolleg/plaene-und-termine); KIT — 13.02.2027 (https://www.stk.kit.edu/termine.php); Hannover — 25.02.2027 (в факте `de-han-stk-aufnahmetest`); Leipzig — 1 марта 2027 (страница из `de-sachsen-stk-aufnahmetest`).

## Не удалось подтвердить / ограничения
- **Nmax/Nmin для аттестата Узбекистана** (вход в баварскую формулу): в anabin раздел «Notenberechnung» отдаётся только авторизованным пользователям (публичный API возвращает пусто). Цифры «5/3» не включены.
- **Studienkolleg München** — собственный сайт (studienkolleg-münchen.de) не открылся; использованы LMU и официальный текст баварского StKO.
- **Частные Studienkolleg:** цена есть только у TUDIAS. Studiencolleg Glauchau публикует цены только по запросу; Studienkolleg Mettingen бесплатный (взнос 200 €), но рассчитан на абитуриентов из португалоязычных стран и Латинской Америки — не включён. Rheinisches Studienkolleg — сайт не открылся.
- **Сроки ожидания записи в TLScontact** посольство не публикует (только «записывайтесь заранее», «за 6 месяцев»).
- **TU Berlin Semesterbeitrag** (сумма) не проверялась; на странице курса — «платится Semesterbeitrag с проездным».
- Третий вуз для англоязычного IELTS не добавлен (есть TUM и Rhein-Waal).
- Страница KIT о Studienkolleg (взносы 190,70 €, 70%) помечена «August 2022»; та же сумма — в памятке KIT на летний семестр 2025. Перед сезоном сверить.
- **Расхождение по сроку визы:** действующий факт `de-tashkent-embassy-student-visa` (старая памятка посольства) — 6–8 недель; текущая страница посольства — обычно 4–6 недель (`de-visa-processing-4-6-weeks`). Юни стоит называть 4–6 недель со ссылкой на страницу и советовать подавать не позже чем за 8 недель.
- Что Rhein-Waal требует для бакалавриата именно B2, сказано на странице для поступающих (https://www.hochschule-rhein-waal.de/en/study/before-starting-university/overview-for-prospective-students); в факт вынесена таблица соответствия баллов.
