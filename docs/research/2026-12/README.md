# Исследование: поступление из Узбекистана (декабрь 2026)

Шесть направлений, только первоисточники: владельцы тестов (College Board, IELTS, ETS, Duolingo), правительства и их агентства
(KMK/anabin, uni-assist, Universitaly, NAWA, HK-dir, Campus France, Study in Finland, NIIED, MEXT, YTB, Tempus/Stipendium Hungaricum),
Common App, UCAS, официальные страницы вузов, lex.uz, UNESCO UIS, hcch.net, gov.uk, посольства.

| Тема | Фактов | Отчёт |
|---|---|---|
| Экзамены: Digital SAT, IELTS, TOEFL (новая шкала 1–6), DET | 94 | [tests.md](tests.md) |
| Эссе, активности, рекомендации, интервью, финпомощь | 86 | [essays.md](essays.md) |
| Поступление: Европа и СНГ | 77 | [admissions_europe.md](admissions_europe.md) |
| Поступление: США, Великобритания, Канада, Азия | 83 | [admissions_world.md](admissions_world.md) |
| Узбекистан: система, вступительные, апостиль, визы, «Эл-юрт умиди» | 61 | [uzbekistan.md](uzbekistan.md) |
| Новые стипендии, открытые гражданам Узбекистана | 39 фактов + 33 стипендии в каталоге | [scholarships.md](scholarships.md) |

Плюс 98 новых фактов стран (`data/catalog/country_facts/europe2.json`, `world2.json`).

## Как проверено
- У каждого факта — URL официальной страницы и дословная цитата (`excerpt`). Исследователи сверяли цитату с сохранённым текстом страницы или PDF.
- Затем независимая сверка `scripts/knowledge/verify.mjs` (обычная загрузка, PDF через pdftotext, браузер для страниц на скриптах):
  подтверждено 469 из 499 цитат; остальные — сайты, закрытые от роботов (ets.org, mitadmissions.org, gov.uk, посольство США), их сверяли по сохранённому тексту.
- Сайты DAAD и study-in-germany.com с 17.12.2026 недоступны после кибератаки — новых фактов DAAD нет; старые факты каталога по Германии совпадают с решением KMK.

## Что изменилось в продукте
- База знаний Юни (`data/knowledge`, `lib/knowledge.ts`): факты подбираются под вопрос и идут в промпт с источником.
- Путь поступления по странам (`lib/entryRoutes.ts`): аттестат за 11 классов → Studienkolleg/foundation/год вуза; потолок метки в подборе,
  шаги дорожной карты, блок «Путь из Узбекистана» в карточке программы.
- Дорожная карта: официальные окна 2027 (UCAS, Stipendium Hungaricum, Türkiye Bursları, Études en France, Финляндия, GKS-U после выпуска),
  апостиль (кроме Германии и Австрии), визовые суммы, финпомощь США.
- Моки: подсказки по типам заданий по ielts.org и College Board, ввод ответа SAT Math как в Bluebook (дроби, 5 символов).
- Эссе: 7 тем Common App 2026–27 дословно, UCAS — 3 вопроса и лимиты в символах, GKS — 17 000 символов, Additional information — 300 слов.

Обновлять раз в сезон: `node scripts/knowledge/verify.mjs data/knowledge/*.json` покажет, какие цитаты больше не находятся на страницах.
