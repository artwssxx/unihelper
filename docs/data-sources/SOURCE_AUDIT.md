# Аудит источников данных — этап A

Дата проверки: 2026-12-03. Машиночитаемый каталог лежит рядом — `sources_catalog.json`. Его ключи точно совпадают с таблицей `data_sources` (миграция `supabase/migrations/0024_data_catalog.sql`).

## Как читать

- **Объём:** 100 источников — все из промта плюс официальные национальные источники, добавленные аудитом.
- **Статусы:** `active` 14, `candidate` 53, `blocked` 16, `unavailable` 13, `paid` 4.
- **`verification_status`:**
  - `verified` (57) — источник из промта, до которого удалось достучаться;
  - `unverified` (43) — источник добавлен аудитом или недоступен из этой сети.
- **`review_status`:** у всех `pending`.
- **Права** (коммерция / распространение / RAG / обучение ИИ):
  - `yes` — только если лицензия прочитана и явно разрешает;
  - `no` — если условия прямо запрещают;
  - иначе `unknown`.
  - Открытость сайта для чтения не считалась разрешением на RAG или обучение.
- **`http_status`** — ответ по полю `url`. У репозиториев GitHub стоит `null`: github.com закрыт политикой прокси, поэтому репозитории читались через `git clone` (blobless) и raw.githubusercontent.com.
- **`official_university_sites`** — это класс источников (сайты вузов), а не один адрес, поэтому `url = null`.

### Что значат статусы

| Статус | Значение |
|---|---|
| `active` | Открытая лицензия прочитана, файл или API отвечает — можно загружать. |
| `candidate` | Источник полезен, но лицензия не указана, «all rights reserved» или ждёт подтверждения. Ручные факты со ссылкой допустимы, массовая загрузка — только после разрешения. |
| `blocked` | Условия прямо запрещают наше использование, или это чужие собранные данные без лицензии. |
| `paid` | Только по коммерческому договору. |
| `unavailable` | Отсюда 403, 503 или нет соединения; права не проверены. |

## Сводная таблица

Права указаны в порядке: коммерция / распространение / RAG / обучение.

| Приор. | id | Статус | Лицензия | Коммерция / распространение / RAG / обучение | Формат | Проверка |
|---|---|---|---|---|---|---|
| 1 | `ror` | active | CC0 1.0 | yes/yes/yes/yes | ZIP (JSON/CSV), REST JSON | verified |
| 2 | `college_scorecard` | active | Гос. работа США / CC BY (data.gov) | yes/yes/yes/yes | ZIP с CSV, REST JSON | verified |
| 2 | `ipeds` | active | Public domain (IES) | yes/yes/yes/yes | ZIP с CSV, Access | verified |
| 3 | `open_college_data` | active | CC BY 4.0 (без рейтингов) | yes/yes/yes/yes | CSV, JSON, CSV.GZ | verified |
| 4 | `common_app_grid` | blocked | Личная некоммерческая лицензия | no/no/no/no | PDF | verified |
| 5 | `discover_uni` | candidate | не подтверждена (CC BY 4.0 по DegreeAtlas) | unknown/unknown/unknown/unknown | CSV/XML (не проверено) | unverified |
| 6 | `mon_master` | active | Licence Ouverte 2.0 | yes/yes/yes/yes | CSV, JSON (ODS API) | verified |
| 6 | `onisep` | candidate | ODbL? (не подтверждена для формаций) | unknown/unknown/unknown/unknown | REST JSON | verified |
| 6 | `parcoursup` | active | Licence Ouverte 2.0 | yes/yes/yes/yes | CSV, JSON (ODS API) | verified |
| 7 | `studyinfo` | candidate | не указана | unknown/unknown/unknown/unknown | REST JSON (OpenAPI) | verified |
| 8 | `cricos` | active | CC BY 2.5 AU | yes/yes/yes/yes | CSV, XLSX | verified |
| 9 | `openalex` | active | CC0 1.0 | yes/yes/yes/yes | REST JSON, JSONL/Parquet (S3) | verified |
| 10 | `leiden_open` | active | CC0 1.0 | yes/yes/yes/yes | XLSX | verified |
| 11 | `official_university_sites` | candidate | разные | unknown/unknown/unknown/unknown | HTML/PDF | unverified |
| 12 | `arwu` | blocked | All rights reserved | no/no/unknown/unknown | HTML | verified |
| 12 | `gras` | blocked | All rights reserved | no/no/unknown/unknown | HTML | verified |
| 12 | `qs_subject` | blocked | не прочитана (заявлена CC BY-NC-ND) | unknown/unknown/unknown/unknown | HTML | unverified |
| 12 | `qs_wur` | blocked | не прочитана (заявлена CC BY-NC-ND) | unknown/unknown/unknown/unknown | HTML | unverified |
| 12 | `qs_wur_2027_excel` | blocked | не прочитана (заявлена CC BY-NC-ND) | unknown/unknown/unknown/unknown | XLSX (не проверено) | unverified |
| 12 | `the_wur` | blocked | Проприетарная, скрейпинг запрещён | no/no/no/no | HTML | verified |
| 12 | `ucas_cds` | paid | Платная подписка | unknown/unknown/unknown/unknown | фид (не раскрыт) | verified |
| 12 | `ucas_data` | blocked | Сайт UCAS: только личное некоммерческое | no/no/unknown/unknown | CSV, XLSX | verified |
| 12 | `ucas_deadlines` | blocked | Сайт UCAS: только личное некоммерческое | no/no/no/no | HTML | verified |
| 13 | `hipo_domains` | active | MIT | yes/yes/yes/yes | JSON | verified |
| 14 | `quadfile` | active | CC BY 4.0 (часть CC BY-SA) | yes/yes/yes/yes | API, снимки | verified |
| 15 | `degreeatlas` | candidate | по датасетам; коммерция разрешена | yes/unknown/unknown/unknown | REST JSON (ключ) | verified |
| 16 | `erasmus_mundus` | candidate | CC BY 4.0 (ЕС) | yes/yes/yes/yes | HTML | verified |
| 17 | `eacea_erasmus_mundus_catalogue` | candidate | © ЕС, условия EACEA не прочитаны | unknown/unknown/unknown/unknown | HTML, RSS | unverified |
| 18 | `stipendium_hungaricum` | candidate | не указана | unknown/unknown/unknown/unknown | HTML | verified |
| 19 | `turkiye_burslari` | candidate | © без лицензии | unknown/unknown/unknown/unknown | HTML | verified |
| 20 | `gks` | candidate | не указана | unknown/unknown/unknown/unknown | HTML | verified |
| 21 | `daad_scholarships` | candidate | © DAAD | unknown/unknown/unknown/unknown | HTML | verified |
| 22 | `chevening` | candidate | © Crown copyright, OGL не указана | unknown/unknown/unknown/unknown | HTML | verified |
| 23 | `jasso` | candidate | © JASSO, all rights reserved | unknown/unknown/unknown/unknown | HTML | verified |
| 24 | `campus_france` | blocked | Запрет воспроизведения и извлечения | no/no/no/no | HTML | verified |
| 25 | `cn_campuschina` | unavailable | unknown | unknown/unknown/unknown/unknown | unknown | unverified |
| 26 | `educationusa` | candidate | сайт правительства США, условий нет | unknown/unknown/unknown/unknown | HTML | verified |
| 27 | `euraxess` | candidate | CC BY 4.0 (ЕС), объявления третьих лиц | unknown/unknown/unknown/unknown | HTML | verified |
| 28 | `daad_programmes` | candidate | © DAAD | unknown/unknown/unknown/unknown | HTML | verified |
| 29 | `daad_admission_db` | candidate | © DAAD | unknown/unknown/unknown/unknown | HTML-форма | verified |
| 30 | `uni_assist` | candidate | не указана | unknown/unknown/unknown/unknown | HTML-инструмент | verified |
| 31 | `university_admissions_se` | candidate | не определена | unknown/unknown/unknown/unknown | HTML | verified |
| 32 | `universitaly` | candidate | All rights reserved | unknown/unknown/unknown/unknown | HTML | verified |
| 33 | `study_in_japan` | candidate | © JASSO, all rights reserved | unknown/unknown/unknown/unknown | HTML | verified |
| 34 | `study_in_korea` | candidate | не указана | unknown/unknown/unknown/unknown | HTML | verified |
| 35 | `jpss` | unavailable | unknown | unknown/unknown/unknown/unknown | unknown | unverified |
| 36 | `hochschulkompass` | unavailable | unknown | unknown/unknown/unknown/unknown | unknown | unverified |
| 37 | `course_seeker` | unavailable | unknown | unknown/unknown/unknown/unknown | unknown | unverified |
| 38 | `ouinfo` | unavailable | unknown | unknown/unknown/unknown/unknown | unknown | unverified |
| 39 | `global_admissions` | unavailable | unknown | unknown/unknown/unknown/unknown | unknown | unverified |
| 40 | `common_data_set` | unavailable | unknown | unknown/unknown/unknown/unknown | unknown | unverified |
| 41 | `admitline` | candidate | unknown (условия 503) | unknown/unknown/unknown/unknown | HTML | verified |
| 42 | `educanada` | blocked | canada.ca: только некоммерческое | no/no/no/no | HTML | verified |
| 43 | `studyinnl` | blocked | CC BY-NC 4.0 | no/no/no/no | HTML | verified |
| 44 | `univs_api` | blocked | Запрет конкурирующих каталогов | no/no/no/no | REST JSON, MCP | verified |
| 45 | `degreeatlas_report` | candidate | не указана | unknown/unknown/unknown/unknown | HTML | verified |
| 46 | `europe_universities_dataset` | candidate | CC BY 4.0 | yes/yes/yes/yes | CSV, XLSX | verified |
| 47 | `aclas_recognition_census` | candidate | CC BY 4.0 | yes/yes/yes/yes | CSV | verified |
| 48 | `brightkey` | candidate | CC BY 4.0 | yes/yes/yes/yes | CSV | verified |
| 49 | `listbase_world_universities` | candidate | MIT | yes/yes/yes/yes | SQLite, SQL | verified |
| 50 | `univfyi` | candidate | MIT (код), данные unknown | unknown/unknown/unknown/unknown | Python-клиент | verified |
| 51 | `opendataset_us` | candidate | MIT (с чужими рейтингами) | unknown/unknown/unknown/unknown | XLSX | verified |
| 52 | `us_college_dataset` | blocked | нет лицензии | no/no/no/no | JSON | verified |
| 53 | `unirank_signals` | blocked | нет лицензии, условия провайдеров | no/no/no/no | CSV | verified |
| 54 | `studyportals` | paid | ToS без лицензии на данные | no/no/unknown/unknown | HTML | verified |
| 55 | `bachelorsportal` | unavailable | ToS Studyportals | no/no/unknown/unknown | HTML | unverified |
| 56 | `mastersportal` | unavailable | ToS Studyportals | no/no/unknown/unknown | HTML | unverified |
| 57 | `phdportal` | unavailable | ToS Studyportals | no/no/unknown/unknown | HTML | unverified |
| 58 | `scholarshipportal` | unavailable | ToS Studyportals | no/no/unknown/unknown | HTML | unverified |
| 59 | `studyportals_data_insights` | paid | Коммерческий договор | unknown/unknown/unknown/unknown | unknown | verified |
| 60 | `whed` | paid | Копирование только с согласия IAU | unknown/no/unknown/no | HTML | verified |
| 61 | `opportunity_insights_paper` | candidate | Copyright журнала | unknown/unknown/unknown/unknown | статья | unverified |
| 62 | `opportunity_insights_data` | candidate | не указана | unknown/unknown/unknown/unknown | CSV, DTA | verified |
| 63 | `college_monte_carlo` | candidate | не указана | unknown/unknown/unknown/unknown | HTML | verified |
| 64 | `oecd_eag` | candidate | не прочитана (403) | unknown/unknown/unknown/unknown | SDMX | unverified |
| 65 | `unesco_uis` | blocked | UNESCO ToU: без коммерции и обучения ИИ | no/no/unknown/no | REST JSON | verified |
| 66 | `ch_bfs_students` | active | opendata.swiss: открыто с указанием источника | yes/yes/yes/yes | PX/CSV | unverified |
| 67 | `sg_datagovsg_moe` | active | Singapore Open Data Licence | yes/yes/yes/yes | CSV, JSON API | unverified |
| 68 | `hk_datagovhk_ugc` | active | DATA.GOV.HK T&C (коммерция с указанием) | yes/yes/yes/yes | CKAN JSON | unverified |
| 69 | `pl_radon` | candidate | не указана (CC0 по DegreeAtlas) | unknown/unknown/unknown/unknown | REST JSON | unverified |
| 70 | `it_ustat` | candidate | не прочитана (CC BY 4.0 по DegreeAtlas) | unknown/unknown/unknown/unknown | CSV | unverified |
| 71 | `nl_duo` | candidate | не прочитана (CC BY 4.0 по DegreeAtlas) | unknown/unknown/unknown/unknown | unknown | unverified |
| 72 | `es_ruct` | candidate | не указана | unknown/unknown/unknown/unknown | HTML | unverified |
| 73 | `at_unidata` | candidate | All rights reserved | unknown/unknown/unknown/unknown | HTML | unverified |
| 74 | `cz_msmt_register` | candidate | не указана | unknown/unknown/unknown/unknown | HTML | unverified |
| 75 | `cz_studyin` | candidate | © | unknown/unknown/unknown/unknown | HTML | unverified |
| 76 | `hu_studyinhungary` | unavailable | unknown | unknown/unknown/unknown/unknown | HTML | unverified |
| 77 | `tr_yokatlas` | candidate | не указана | unknown/unknown/unknown/unknown | JS-приложение | unverified |
| 78 | `tr_studyinturkiye` | candidate | All rights reserved | unknown/unknown/unknown/unknown | HTML | unverified |
| 79 | `kr_academyinfo_datagokr` | candidate | KOGL Type 1 | yes/yes/yes/yes | файл | unverified |
| 80 | `ae_caa` | candidate | не прочитана | unknown/unknown/unknown/unknown | HTML | unverified |
| 81 | `qa_datagovqa` | candidate | не прочитана | unknown/unknown/unknown/unknown | портал | unverified |
| 82 | `my_mqa_mqr` | candidate | не указана | unknown/unknown/unknown/unknown | HTML | unverified |
| 83 | `my_emgs` | candidate | не указана | unknown/unknown/unknown/unknown | HTML | unverified |
| 84 | `in_aishe` | candidate | не указана | unknown/unknown/unknown/unknown | HTML, PDF | unverified |
| 85 | `in_nirf` | candidate | не указана | unknown/unknown/unknown/unknown | HTML, PDF | unverified |
| 86 | `in_studyinindia` | candidate | не указана | unknown/unknown/unknown/unknown | HTML | unverified |
| 87 | `uz_edu_ministry` | candidate | не проверена | unknown/unknown/unknown/unknown | HTML | unverified |
| 88 | `uz_data_egov` | unavailable | unknown | unknown/unknown/unknown/unknown | unknown | unverified |
| 89 | `kz_dataegov` | candidate | не проверена | unknown/unknown/unknown/unknown | портал | unverified |

## Что можно загружать сейчас и как

| id | Что даёт | Как загружать |
|---|---|---|
| `ror` | Реестр организаций; ROR ID — ключ `institutions`. В API 148 516 записей: education — 31 392, из них Узбекистан — 138 | Дамп Zenodo v2.16 от 2026-11-19 (`v2.16-2026-11-19-ror-data.zip`, 40,9 МБ, JSON и CSV), фильтр `types=education`. API `https://api.ror.org/v2/organizations` — только для точечных запросов (2 000 запросов за 5 минут) |
| `college_scorecard` | США: вузы, стоимость, долги, заработки, направления | ZIP с CSV: `https://ed-public-download.scorecard.network/downloads/Most-Recent-Cohorts-Institution_11022026.zip` (24,2 МБ) и Field-of-Study. Ключ `UNITID`. API — бесплатный ключ api.data.gov, 1 000 запросов в час |
| `ipeds` | США: каталог вузов, приём (ADM), выпуски | ZIP с CSV по годам, например `https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip`. Ещё не опубликованные файлы (HD2025, ADM2024) отдают 404 в виде HTML — проверять Content-Type |
| `open_college_data` | CDS-факты: 320 вузов США, 2 197 вуз-лет | `https://opencollegedata.org/data/colleges.csv`, `metrics.json`, `odds.json`, `cds_facts.csv.gz`. Удалить столбцы `rank_*` (US News, Forbes, QS, THE, Niche — лицензия на них не распространяется). Значения `method=llm-haiku` хранить как происхождение |
| `quadfile` | CDS-документы и факты (бывший collegedata.fyi) | Снимки или API, CC BY 4.0. Папки под CC BY-SA вести отдельно. Источник — по каждому факту |
| `parcoursup`, `mon_master` | Франция: программы бакалавриата (сессии 2020–2026) и магистратуры (2024–2026) | Экспорт CSV/JSON через ESR Explore API v2.1 (`data.enseignementsup-recherche.gouv.fr`), Licence Ouverte 2.0. Ключи `code_formation` и `etab_uai`. Бывают сбросы соединения — повторять |
| `cricos` | Австралия: провайдеры, курсы, стоимость обучения в AUD | 4 CSV на data.gov.au (пакет `e5ae7059-…`), ежемесячно, CC BY 2.5 AU. Фильтровать по Course Level: в реестре есть VET и ELICOS |
| `openalex` | Научный профиль вуза по ROR ID | `https://api.openalex.org/institutions` (CC0). Теперь у API дневной бюджет: бесплатный ключ — 1 USD в день, фиксированные 100 запросов в секунду отменены 2026-06-27. Для массовой загрузки — снимок в S3 |
| `leiden_open` | Научные показатели 3 049 университетов (издание от 2026-11-04) | Zenodo 23598718: `Universities.xlsx` (127 КБ), CC0, связка по ROR. `Results.xlsx` весит 678 МБ — брать только при необходимости |
| `hipo_domains` | Домены вузов: 10 278 записей, 200 стран, Узбекистан — 23 | `https://raw.githubusercontent.com/Hipo/university-domains-list/master/world_universities_and_domains.json` (MIT), сопоставление с ROR по домену |
| `ch_bfs_students`, `sg_datagovsg_moe`, `hk_datagovhk_ugc` | Только статистика: численность студентов, трудоустройство выпускников, вузы UGC | PX/CSV из BFS; CSV через API data.gov.sg v2; CKAN data.gov.hk. Источники добавлены аудитом (`unverified`): сначала подтвердить ID нужных наборов |

Общие правила загрузки:
- хранить строку атрибуции (CC BY);
- в `ingestion_runs` писать дату и хэш файла;
- Admission и Funding не смешивать.

Только вручную, фактами со ссылкой и цитатой (статус `candidate`):
- официальные страницы стипендий: Stipendium Hungaricum, Türkiye Bursları, GKS, DAAD, Chevening, JASSO;
- Erasmus Mundus — через каталог EACEA;
- сайты вузов.

## Нужна платная лицензия или разрешение

| Источник | Что мешает | К кому обращаться |
|---|---|---|
| `ucas_cds` | Платная подписка; цена, формат и права на ИИ не публикуются | UCAS — страница Courses Data Service |
| `ucas_deadlines`, `ucas_data` | Условия сайта: только личное некоммерческое использование | UCAS (лицензия на данные или CDS) |
| `studyportals`, `studyportals_data_insights`, порталы Bachelors / Masters / PhD / Scholarship | ToS без лицензии на данные; доступ к данным — по договору | Studyportals — страница Data & Insights |
| `whed` | Копирование существенной части — только с согласия IAU | IAU, centre@iau.global |
| `univs_api` | Запрещены конкурирующие каталоги, сайты сравнения, рейтинги и лидогенерация; сайты сравнения не допускаются даже к лицензии на данные (от 6 000 USD в год) | partner@univs.com (одобрение маловероятно) |
| `common_app_grid` | Только личная лицензия | Common App (условия использования) |
| `the_wur` | Скрейпинг запрещён для любых целей, воспроизведение запрещено | THE DataPoints |
| `qs_wur`, `qs_subject`, `qs_wur_2027_excel` | Условия не прочитаны (403). Заявленная CC BY-NC-ND коммерцию не допускает | QS |
| `arwu`, `gras` | All rights reserved | ShanghaiRanking (Contact Us) |
| `campus_france` | Запрещены воспроизведение и извлечение базы | Campus France |
| `unesco_uis` | Условия UNESCO от 2026-09-15: без лицензии запрещены коммерция, извлечение существенной части, массовая выгрузка и обучение ИИ | UNESCO UIS — разрешение по разделу 9 условий |
| `studyinnl` | CC BY-NC 4.0 | Nuffic, либо брать данные DUO/CROHO |
| `educanada` | canada.ca: только некоммерческое воспроизведение | Global Affairs Canada / EduCanada |
| `discover_uni` | Лицензию у HESA проверить не удалось (403). DegreeAtlas пишет CC BY 4.0, старая запись data.gov.uk 2014 года — OGL | HESA или OfS |
| `studyinfo` | Лицензия не указана | palaute@opintopolku.fi |
| `pl_radon` | Лицензия не указана (CC0 — только со слов DegreeAtlas) | OPI PIB |
| `it_ustat`, `nl_duo` | CC BY 4.0 — только со слов DegreeAtlas | MUR (USTAT), DUO |
| `daad_programmes`, `daad_admission_db`, `daad_scholarships` | Авторское право DAAD, лицензии на данные нет | DAAD / HRK |
| `stipendium_hungaricum` | Лицензия не указана | Tempus Public Foundation, info@tpf.hu |
| `onisep` | Лицензия наборов по формациям не подтверждена (ODbL — share-alike) | ONISEP |
| `oecd_eag` | Страница условий отвечает 403 | OECD |
| `opportunity_insights_data` | Лицензия не указана | Opportunity Insights |
| `tr_yokatlas` | Лицензии и API нет | YÖK |

## Мёртвые и заменённые ссылки

| Ссылка или источник | Что видно | Официальная замена |
|---|---|---|
| collegedata.fyi | Переименован | Quadfile: www.quadfile.org, репозиторий `bolewood/collegedata-fyi` |
| scholarshipportal.com | Редирект на mastersportal.com/scholarships/, там 403 | Нет (Studyportals только по договору) |
| Hipo в п. 3.7 промта | В пути экранирование markdown (`world\_universities…`) — адрес недействителен | `https://raw.githubusercontent.com/Hipo/university-domains-list/master/world_universities_and_domains.json` |
| EducationUSA, главная | JS-редирект на относительный путь | `https://educationusa.state.gov/educationusa.state.gov/index.html` (200) |
| Hochschulkompass | 503: отключён после уязвимости | DAAD All degree programmes (`daad_programmes`) |
| JPSS | 503: техработы | Study in Japan (JASSO) — вручную |
| Course Seeker | Нет ответа (HTTP/2 INTERNAL_ERROR, таймауты) | CRICOS — для международных курсов |
| Discover Uni на hesa.ac.uk | 403 Cloudflare | Страницы OfS и discoveruni.gov.uk подтверждают набор 2026 (C26061, опубликован 2026-10-01, обновления еженедельно) |
| Список программ Erasmus Mundus | Только информационная страница | Каталог EACEA, RSS `https://www.eacea.ec.europa.eu/node/253/rss_en` |
| ror.org | 429 (проверка ботов) | `api.ror.org` и Zenodo работают |
| Studyinfo `swagger.json` | 200 с пустым телом | `https://opintopolku.fi/konfo-backend/swagger.yaml` |
| RAD-on `/opendata` | 404 (JSON) | `https://radon.nauka.gov.pl/opendata/polon/courses` (200) |
| swissuniversities, список признанных вузов | 404 | Не найдена; статистика — BFS |
| IPEDS HD2025.zip, ADM2024.zip | 404 в виде HTML, не ZIP | Последние опубликованные файлы (HD2024 и т. д.) |
| Ссылка MEXT у DegreeAtlas (`https://www.mext.go.jp/b_menu/other/1417460.htm`) | 404 | Не найдена |
| Метаданные Scorecard на data.gov | Устарели: «обновлено в 2023», ссылка на старый файл | Файлы со страницы collegescorecard.ed.gov/data/ |
| campuschina.org; www.moe.gov.cn | 412; домен не резолвится | Нет: официальный источник по Китаю не подтверждён |
| studyinhungary.hu | Общая страница техработ | Stipendium Hungaricum Study Finder |
| data.egov.uz | Сброс соединения при каждой попытке | Перепроверить из другой сети |
| OUInfo, Global Admissions, commondataset.org, порталы Studyportals | 403 Cloudflare | CDS-факты — `open_college_data` и `quadfile` |

## Расхождения между промтом и наблюдениями

| Утверждение промта | Что видно 2026-12-03 |
|---|---|
| API DegreeAtlas появится 27.11.2026 | Открыт 2026-11-08 (бета по ключу: 1 000 запросов в день, 30 000 в месяц). Данные отдают 6 из 12 маршрутов; eligibility — 503; сроки, стипендии и требования пусты |
| DegreeAtlas: около 22 тыс. вузов, 80 тыс.+ программ | Около 22 000 идентичностей. 80 027 курсов есть только у 777 вузов, плюс 198 252 записи «направление» у 3 029; 196 из 222 стран — только идентичность |
| Отчёт DegreeAtlas: 34 набора, 22 страны | Подтверждено |
| Open College Data: около 320 вузов | Подтверждено: 320 вузов, 2 197 вуз-лет. Но в `colleges.csv` есть столбцы чужих рейтингов вне лицензии |
| Admitline: 3 003 программы, 43 вуза, 2027 | Есть на главной; независимо не пересчитано; условия — 503 |
| Univs: бесплатный тариф и 6 000 USD в год | Подтверждено, но сайты сравнения к лицензии не допускаются |
| Global Admissions: 2 776 / 136 095 / 20 457 | Не подтверждено (403) |
| ACLAS census: 16 822 | Подтверждено: 16 822 строки, 222 страны, Узбекистан — 63 |
| BrightKey: 199 вузов, 15 стран | Подтверждено по README и NOTICE |
| OpenDataSet: около 200 вузов | В README — «nearly 200»; данные 2023–24 и с рейтингом US News |
| Listbase: 10 тыс.+ | 10 239 — копия Hipo |
| Europe universities dataset | 663 строки, 22 страны; есть столбец рангов QS 2026 |
| Parcoursup 2020–2026, Mon Master 2024–2026 | Подтверждено (Mon Master 2023 — отдельный набор) |
| UCAS CDS обновляется ежедневно | Не подтверждено: условия и формат не публикуются |
| Discover Uni — CC BY 4.0 | У издателя не подтверждено (403) |
| QS — CC BY-NC-ND | Не подтверждено: все хосты QS отвечают 403 |
| QS Subject 2026 | Не подтверждено (403) |
| THE 2027 | Подтверждено (заголовок страницы) |
| ARWU и GRAS 2026 | Подтверждено |
| Leiden 2026 | Подтверждено: 2026-11-04, CC0, 3 049 университетов |
| Дамп ROR v2.16 от 2026-11-19 | Совпадает |
| Лимиты OpenAlex | Изменились: дневной бюджет вместо фиксированных 100 запросов в секунду |
| Common App grid | Версия 2026-27, обновлена 2026-09-25; лицензия только личная |

## Риски

- **Нет источника по вузам Узбекистана.** Есть только ROR (138 записей education), Hipo (23) и ACLAS (63). data.egov.uz недоступен, у gov.uz/oz/edu нет открытого набора. Для Китая, ОАЭ, Катара, Малайзии, Индии и Казахстана официальные открытые наборы тоже не подтверждены: сейчас там только ручные факты.
- **Лицензии меняются, метаданные устаревают** (data.gov про Scorecard; UNESCO сменила условия 2026-09-15). Перед каждой загрузкой заново проверять страницу лицензии и Content-Type: несуществующий файл бывает HTML-страницей с кодом 404.
- **Чужие рейтинги внутри открытых наборов** (Open College Data, Europe dataset, OpenDataSet). Столбцы QS, THE, US News, Forbes и Niche удалять до записи.
- **Значения, извлечённые ИИ** (Open College Data `llm-haiku`, Quadfile). Хранить метод и ссылку на документ, сверять с IPEDS.
- **Права известны только со слов посредника** (RAD-on, USTAT, DUO, RUCT, Discover Uni — по DegreeAtlas). До подтверждения у издателя — `candidate`. Брать данные у первоисточника, а не через агрегаторы.
- **Cloudflare и WAF** (QS, HESA, Studyportals, OUInfo, Global Admissions, OECD, commondataset.org) мешают автоматической проверке. Обходить их нельзя — только просить доступ.
- **Перекос на США.** Самые полные открытые данные о приёме и стоимости — американские. У Европы и Азии в основном каталоги и статистика без требований и сроков.
- **Права на RAG и обучение** известны только для CC0 и CC BY и открытых лицензий порталов. У остальных — `unknown`, и включать их в RAG нельзя.
- **Выводы Opportunity Insights** относятся к элитным вузам США и на другие страны не переносятся.
- **Нестабильная сеть:** через прокси бывают сбросы соединения. В конвейере нужны повторы и проверка размера и хэша.
- **Утечка названия проекта.** Во время аудита один запрос к opintopolku.fi ушёл с заголовком `Caller-Id`, где было название проекта (такой заголовок использует их сайт). Персональных данных в нём не было. Впредь использовать нейтральный идентификатор.
