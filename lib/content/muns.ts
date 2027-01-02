import type { MunItem } from "@/lib/muns";

// MUNы uniMUNs по умолчанию — список Model UN Узбекистана (по состоянию на 25.12.2026), данные — со страниц организаторов
// (сайты, формы регистрации). Правки — в админке (/admin/muns): они хранятся в базе поверх этого списка.
// Фото людей не берём (photo: null) — только с согласия. Логотипы — от организаторов, файлы в public/muns/logos.
export const MUNS: MunItem[] = [
  {
    "id": "sif-mun-2027",
    "name": "SIF MUN",
    "shortName": "SIFMUN",
    "edition": "III сезон",
    "startDate": null,
    "endDate": null,
    "city": "Фергана",
    "venue": "Fergana Digital Hub",
    "format": "offline",
    "price": "100 000 сум",
    "free": false,
    "regDeadline": null,
    "regUrl": "https://sifmun.uz/",
    "eventId": null,
    "organizer": "SIFMUN",
    "website": "https://sifmun.uz/",
    "telegram": "sifmunchanel",
    "instagram": "sif_mun",
    "language": "English, oʻzbek, русский",
    "level": "open",
    "description": "SIFMUN (Strategic International Forum Model United Nations) — модель ООН в Фергане на трёх рабочих языках: английском, узбекском и русском. III сезон пройдёт в Fergana Digital Hub, дата уточняется; конференция длится один день; участвуют школьники и студенты. У каждого комитета один рабочий язык, каждый участник получает сертификат. Взнос 100 000 сум оплачивается после одобрения заявки и не возвращается; в заявке можно отметить, нужно ли общежитие. Прошлые сезоны: I — 15 февраля 2026 (70 участников), II — 19 апреля 2026 (120 участников).",
    "descriptionUz": "SIFMUN (Strategic International Forum Model United Nations) — Farg‘onada uchta ishchi tilda o‘tkaziladigan BMT modeli: ingliz, o‘zbek va rus tillari. III mavsum Fergana Digital Hub’da bo‘lib o‘tadi, sana aniqlanmoqda; konferensiya bir kun davom etadi; maktab o‘quvchilari va talabalar ishtirok etadi. Har bir qo‘mitaning bitta ishchi tili bor, har bir ishtirokchi sertifikat oladi. 100 000 so‘m miqdoridagi badal ariza ma’qullangandan so‘ng to‘lanadi va qaytarilmaydi; arizada yotoqxona kerakligini belgilash mumkin. O‘tgan mavsumlar: I — 2026-yil 15-fevral (70 nafar ishtirokchi), II — 2026-yil 19-aprel (120 nafar ishtirokchi).",
    "descriptionEn": "SIFMUN (Strategic International Forum Model United Nations) is a Model UN in Fergana in three working languages: English, Uzbek, and Russian. Season III will take place at Fergana Digital Hub, date to be announced; the conference lasts one day; school and university students participate. Each committee has one working language, and each participant receives a certificate. The fee of 100,000 UZS is paid after the application is approved and is non-refundable; in the application, you can indicate whether a dormitory is needed. Past seasons: I — February 15, 2026 (70 participants), II — April 19, 2026 (120 participants).",
    "cover": null,
    "logo": "/muns/logos/sif-mun-2027.webp",
    "brandColor": "#0f3d2e",
    "committees": [
      {
        "id": "eu",
        "name": "ЕС",
        "fullName": "Европейский союз",
        "agenda": [
          "Создание единых вооружённых сил Европейского союза и укрепление европейской безопасности в условиях многополярного мира"
        ],
        "level": null,
        "language": "русский",
        "seats": null,
        "chairs": [
          {
            "name": "Sultonov Abdulloh",
            "role": "Chair",
            "photo": "/muns/people/sif/abdulloh-sultonov.webp",
            "bio": "",
            "personId": "abdulloh-sultonov"
          },
          {
            "name": "Kashapov Ramil",
            "role": "Chair",
            "photo": "/muns/people/sif/ramil-kashapov.webp",
            "bio": "",
            "personId": "ramil-kashapov"
          },
          {
            "name": "Tulanboeva Shukrona",
            "role": "Chair",
            "photo": "/muns/people/sif/shukrona-tulanboeva.webp",
            "bio": "",
            "personId": "shukrona-tulanboeva"
          }
        ],
        "studyGuide": null,
        "description": "Двадцать семь государств договариваются о торговле, границах, климате, энергетике и правах человека. Комитет двойной делегации: страну представляют два делегата.",
        "closed": false
      },
      {
        "id": "cedaw",
        "name": "CEDAW",
        "fullName": "Convention on the Elimination of All Forms of Discrimination Against Women",
        "agenda": [
          "Strengthening the Protection of Women and Girls in Armed Conflict, Addressing Sexual Violence, Starvation as a Tactic of War, and Access to Reproductive Healthcare."
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Siddiqov Kamoliddin",
            "role": "Chair",
            "photo": "/muns/people/sif/kamoliddin-siddiqov.webp",
            "bio": "",
            "personId": "kamoliddin-siddiqov"
          },
          {
            "name": "Nasriddinova Ruhshonaxon",
            "role": "Chair",
            "photo": "/muns/people/sif/ruhshonaxon-nasriddinova.webp",
            "bio": "",
            "personId": "ruhshonaxon-nasriddinova"
          }
        ],
        "studyGuide": null,
        "description": "Комитет по ликвидации дискриминации в отношении женщин: неравная оплата, доступ девочек к образованию, насилие, дискриминирующие законы.",
        "closed": false
      },
      {
        "id": "unsc",
        "name": "SC",
        "fullName": "Security Council",
        "agenda": [
          "Rebalancing Global Power Structures for a Fair International Order"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Akhadjonov Akhmadjon",
            "role": "Chair",
            "photo": "/muns/people/sif/akhmadjon-akhadjonov.webp",
            "bio": "",
            "personId": "akhmadjon-akhadjonov"
          },
          {
            "name": "Shavkatho‘jaev Zuhriddin",
            "role": "Chair",
            "photo": "/muns/people/sif/zuhriddin-shavkathojaev.webp",
            "bio": "",
            "personId": "zuhriddin-shavkatxojaev"
          }
        ],
        "studyGuide": null,
        "description": "Войны, перемирия, санкции и миротворческие миссии; у пяти постоянных членов есть право вето.",
        "closed": false
      },
      {
        "id": "ga",
        "name": "GA",
        "fullName": "General Assembly",
        "agenda": [
          "Regulating Lethal Autonomous Weapons Systems (LAWS) and Military AI Governance"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Erkinov Muhammadaziz",
            "role": "Chair",
            "photo": "/muns/people/sif/muhammadaziz-erkinov.webp",
            "bio": "",
            "personId": "muhammadaziz-erkinov"
          },
          {
            "name": "Siddikov Tolibjon",
            "role": "Chair",
            "photo": "/muns/people/sif/tolibjon-siddikov.webp",
            "bio": "",
            "personId": "tolibjon-siddikov"
          }
        ],
        "studyGuide": null,
        "description": "Самый большой комитет конференции: все государства с равным голосом. Организаторы советуют его для первой конференции.",
        "closed": false
      },
      {
        "id": "hrc",
        "name": "HRC",
        "fullName": "Inson huquqlari kengashi",
        "agenda": [
          "Uzoq davom etayotgan qurolli mojarolar hududlarida tinch aholi huquqlarini himoya qilish va gumanitar yordamdan foydalanish imkoniyatini ta’minlash"
        ],
        "level": null,
        "language": "oʻzbek",
        "seats": null,
        "chairs": [
          {
            "name": "Mirzayeva Mohlaroy",
            "role": "Chair",
            "photo": "/muns/people/sif/mohlaroy-mirzayeva.webp",
            "bio": "",
            "personId": "mohlaroy-mirzayeva"
          },
          {
            "name": "Khomidov Khamidullo",
            "role": "Chair",
            "photo": "/muns/people/sif/khamidullo-khomidov.webp",
            "bio": "",
            "personId": "khamidullo-khomidov"
          }
        ],
        "studyGuide": null,
        "description": "Совет по правам человека: свобода слова, дискриминация, судьба беженцев и жертв войн. Рабочий язык — узбекский.",
        "closed": false
      },
      {
        "id": "interpol",
        "name": "INTERPOL",
        "fullName": "International Criminal Police Organization",
        "agenda": [
          "Financial Fraud & Corruption: Tackling cross-border financial scams, money laundering, and asset recovery using police databases and international notices."
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Abdumalikov Temurmalik",
            "role": "Chair",
            "photo": "/muns/people/sif/temurmalik-abdumalikov.webp",
            "bio": "",
            "personId": "temurmalik-abdumalikov"
          },
          {
            "name": "Yusufjonov Nodirbek",
            "role": "Chair",
            "photo": "/muns/people/sif/nodirbek-yusufjonov.webp",
            "bio": "",
            "personId": "nodirbek-yusufjonov"
          }
        ],
        "studyGuide": null,
        "description": "Сотрудничество полиции разных стран против терроризма, торговли людьми и киберпреступности — и баланс с суверенитетом государств.",
        "closed": false
      }
    ],
    "team": [
      {
        "name": "Abdurakhmonova Mohinur",
        "role": "Secretary-General",
        "photo": "/muns/people/sif/mohinur-abdurakhmonova.webp",
        "bio": "",
        "personId": "mohinur-abdurakhmonova"
      },
      {
        "name": "Parpieva Zarnigor",
        "role": "Deputy Secretary-General",
        "photo": "/muns/people/sif/zarnigor-parpieva.webp",
        "bio": "",
        "personId": "zarnigor-parpieva"
      },
      {
        "name": "Tursunova Nilufar",
        "role": "Deputy Secretary-General",
        "photo": "/muns/people/sif/nilufar-tursunova.webp",
        "bio": "",
        "personId": "nilufar-tursunova"
      }
    ],
    "schedule": [],
    "awards": "Сертификат участия каждому участнику",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "evr-mun-2027",
    "name": "EVR MUN",
    "shortName": "EVR MUN",
    "edition": "2027",
    "startDate": "2027-01-08",
    "endDate": "2027-01-08",
    "city": "Ташкент",
    "venue": "Evrika School",
    "format": "offline",
    "price": "105 000 сум",
    "free": false,
    "regDeadline": null,
    "regUrl": "https://docs.google.com/forms/d/e/1FAIpQLScC8Bq2ui5B3N2cFDiRC6x81ilpv7JsblXz56fj9Znrjn23Dg/viewform",
    "eventId": "evr-mun-2027",
    "organizer": "",
    "website": "https://evrmun.tiiny.site/",
    "telegram": "evrmun",
    "instagram": "evrika_mun",
    "language": "English, русский",
    "level": null,
    "description": "EVR MUN — однодневная модель ООН в Evrika School: 6 комитетов, не больше 120 делегатов. Дебаты на английском и русском; опыт не нужен, новичкам рады. Страну и тему делегатам присылают до конференции, реквизиты для оплаты — после регистрации. Дресс-код — официальный.",
    "descriptionUz": "EVR MUN — Evrika School’da bir kunlik BMT modeli: 6 ta qo‘mita, 120 nafardan oshmaydigan delegatlar. Munozaralar ingliz va rus tillarida; tajriba talab etilmaydi, yangi boshlovchilar mamnuniyat bilan kutib olinadi. Mamlakat va mavzu delegatlarga konferensiyadan oldin yuboriladi, to‘lov rekvizitlari esa ro‘yxatdan o‘tgandan so‘ng jo‘natiladi. Dress-kod — rasmiy.",
    "descriptionEn": "EVR MUN is a one-day Model UN at Evrika School: 6 committees, no more than 120 delegates. Debates in English and Russian; no experience needed, beginners are welcome. Country and topic are sent to delegates before the conference, and payment details after registration. Dress code is formal.",
    "cover": null,
    "logo": "/muns/logos/evr-mun-2027.webp",
    "brandColor": "#6a3fc1",
    "committees": [
      {
        "id": "ga",
        "name": "GA",
        "fullName": "General Assembly",
        "agenda": [
          "The Impact of Economic Sanctions on Civil Population"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Azizbek Toirov",
            "role": "Main Chair",
            "photo": "/muns/people/evr/azizbek-toirov.webp",
            "bio": "",
            "personId": "azizbek-toirov"
          },
          {
            "name": "Kim Dmitriy",
            "role": "Co-Chair",
            "photo": "/muns/people/evr/kim-dmitriy.webp",
            "bio": "",
            "personId": "dmitriy-kim"
          },
          {
            "name": "Zahiriddin Eshboev",
            "role": "Expert Chair",
            "photo": "/muns/people/evr/zahiriddin-eshboev.webp",
            "bio": "",
            "personId": "zahiriddin-eshboev"
          }
        ],
        "studyGuide": null,
        "description": "Главный форум, где все страны обсуждают мировые проблемы и голосуют за резолюции.",
        "closed": false
      },
      {
        "id": "hrc",
        "name": "HRC",
        "fullName": "Human Rights Council",
        "agenda": [
          "Combating Racial Discrimination and Ensuring Equal Rights in Multicultural Societies"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Shavkatxo‘jaev Zuhriddin",
            "role": "Main Chair",
            "photo": "/muns/people/evr/zuhriddin-shavkatxojaev.webp",
            "bio": "",
            "personId": "zuhriddin-shavkatxojaev"
          },
          {
            "name": "Azizbek Saidov",
            "role": "Co-Chair",
            "photo": "/muns/people/evr/azizbek-saidov.webp",
            "bio": "",
            "personId": "azizbek-saidov"
          },
          {
            "name": "Azizjon Mukhamatjonov",
            "role": "Co-Chair",
            "photo": "/muns/people/evr/azizjon-mukhamatjonov.webp",
            "bio": "",
            "personId": "azizjon-mukhamatjonov"
          }
        ],
        "studyGuide": null,
        "description": "Защищает права человека по всему миру и реагирует на нарушения.",
        "closed": false
      },
      {
        "id": "uncsw",
        "name": "UNCSW",
        "fullName": "UN Commission on the Status of Women",
        "agenda": [
          "Ensuring Equal Rights for Women to Have Fair Opportunities for Education"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Ayka",
            "role": "Main Chair",
            "photo": "/muns/people/evr/ayka.webp",
            "bio": "",
            "personId": "ayka"
          },
          {
            "name": "Kang Seok Seo",
            "role": "Co-Chair",
            "photo": "/muns/people/evr/kang-seok-seo.webp",
            "bio": "",
            "personId": "kang-seok-seo"
          },
          {
            "name": "Farangiz Rashidova",
            "role": "Expert Chair",
            "photo": "/muns/people/evr/farangiz-rashidova.webp",
            "bio": "",
            "personId": "farangiz-rashidova"
          }
        ],
        "studyGuide": null,
        "description": "Равенство полов и расширение прав женщин и девочек.",
        "closed": false
      },
      {
        "id": "au",
        "name": "AU",
        "fullName": "African Union",
        "agenda": [
          "Accelerating the Implementation of the African Continental Free Trade Area"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Iskandar Asadullaev",
            "role": "Main Chair",
            "photo": "/muns/people/evr/iskandar-asadullaev.webp",
            "bio": "",
            "personId": "iskandar-asadullaev"
          },
          {
            "name": "Yo‘ldashev Bekmuhammad",
            "role": "Co-Chair",
            "photo": "/muns/people/evr/bekmuhammad-yoldashev.webp",
            "bio": "",
            "personId": "bekmuhammad-yoldashev"
          },
          {
            "name": "Isfandiyor Sworz",
            "role": "Co-Chair",
            "photo": "/muns/people/evr/isfandiyor-sworz.webp",
            "bio": "",
            "personId": "isfandiyor-asadullayev"
          }
        ],
        "studyGuide": null,
        "description": "Сотрудничество стран Африки в сфере мира, торговли и развития.",
        "closed": false
      },
      {
        "id": "sc",
        "name": "SC",
        "fullName": "Совет Безопасности",
        "agenda": [
          "Обеспечение глобальной энергетической и продовольственной безопасности в условиях международных конфликтов: защита критической инфраструктуры, стабильности цепочек поставок и гражданского населения"
        ],
        "level": null,
        "language": "Русский",
        "seats": null,
        "chairs": [
          {
            "name": "Norov Amir",
            "role": "Main Chair",
            "photo": "/muns/people/evr/amir-norov.webp",
            "bio": "",
            "personId": "amir-norov"
          },
          {
            "name": "Mansurova Aziza",
            "role": "Co-Chair",
            "photo": "/muns/people/evr/aziza-mansurova.webp",
            "bio": "",
            "personId": "aziza-mansurova"
          },
          {
            "name": "Asal Shukurova",
            "role": "Co-Chair",
            "photo": "/muns/people/evr/asal-shukurova.webp",
            "bio": "",
            "personId": "asal-shukurova"
          }
        ],
        "studyGuide": null,
        "description": "Быстрые и ответственные решения по международной безопасности.",
        "closed": false
      },
      {
        "id": "hcc",
        "name": "Historical Crisis",
        "fullName": "Historical Crisis Committee",
        "agenda": [
          "The Yalta Conference: Negotiating the Post-War World (1945)"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Eldor Sultonov",
            "role": "Main Chair",
            "photo": "/muns/people/evr/eldor-sultonov.webp",
            "bio": "",
            "personId": "eldor-sultonov"
          },
          {
            "name": "Azimjon Rasulev",
            "role": "Co-Chair",
            "photo": "/muns/people/evr/azimjon-rasulev.webp",
            "bio": "",
            "personId": "azimjon-rasulev"
          },
          {
            "name": "Abduvaliev Akbarshokh",
            "role": "Expert Chair",
            "photo": "/muns/people/evr/akbarshokh-abduvaliev.webp",
            "bio": "",
            "personId": "akbarshokh-abduvaliev"
          }
        ],
        "studyGuide": null,
        "description": "Переломный момент истории: делегаты решают, что будет дальше.",
        "closed": true
      }
    ],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": [
      {
        "title": "Rules of Procedure",
        "note": "На английском — для английских комитетов: перекличка, дебаты, пойнты, резолюции, голосование",
        "url": "/muns/docs/evr-mun-2027-rules-of-procedure.pdf",
        "file": "/muns/docs/evr-mun-2027-rules-of-procedure.pptx"
      },
      {
        "title": "Правила процедуры",
        "note": "На русском — для русскоязычных комитетов",
        "url": "/muns/docs/evr-mun-2027-rules-of-procedure-ru.pdf",
        "file": "/muns/docs/evr-mun-2027-rules-of-procedure-ru.pptx"
      }
    ]
  },
  {
    "id": "yis-mun-2027",
    "name": "YIS MUN 2.0",
    "shortName": "YIS MUN",
    "edition": "2.0",
    "startDate": "2027-01-09",
    "endDate": "2027-01-10",
    "city": "",
    "venue": "Yakubov's International School",
    "format": "offline",
    "price": "110 000 сум",
    "free": false,
    "regDeadline": null,
    "regUrl": "https://forms.gle/ucqj8UFVFziuqRri8",
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "YIS MUN 2.0 — двухдневная модель ООН в Yakubov's International School, 9–10 января 2027 года. Взнос — 110 000 сум после принятия заявки, он не возвращается. В заявке делегаты выбирают три комитета по приоритету: HSC, UNSC, EU, UNGA, UNHRC и UN Women.",
    "descriptionUz": "YIS MUN 2.0 — Yakubov's International School'da 2027-yil 9–10-yanvar kunlari bo‘lib o‘tadigan ikki kunlik BMT modeli. Badal — ariza qabul qilingandan so‘ng 110 000 so‘m, u qaytarilmaydi. Arizada delegatlar ustuvorlik bo‘yicha uchta qo‘mitani tanlaydilar: HSC, UNSC, EU, UNGA, UNHRC va UN Women.",
    "descriptionEn": "YIS MUN 2.0 is a two-day Model UN at Yakubov's International School, January 9–10, 2027. The fee is 110,000 UZS after application acceptance, and it is non-refundable. In the application, delegates select three committees by priority: HSC, UNSC, EU, UNGA, UNHRC, and UN Women.",
    "cover": null,
    "logo": "/muns/logos/yis-mun-2027.webp",
    "brandColor": "#2446a8",
    "committees": [
      {
        "id": "hsc",
        "name": "Historical UNSC",
        "fullName": "Исторический Совет Безопасности ООН",
        "agenda": [
          "Карибский кризис, октябрь 1962 года: мир на грани ядерной войны"
        ],
        "level": null,
        "language": "Русский",
        "seats": null,
        "chairs": [
          {
            "name": "Юлия Ханина",
            "role": "Председатель",
            "photo": "/muns/people/yis/yulia-khanina.webp",
            "bio": "",
            "personId": "yuliya-khanina"
          },
          {
            "name": "Артур Тимофеев",
            "role": "Председатель",
            "photo": "/muns/people/yis/artur-timofeev.webp",
            "bio": "",
            "personId": "artur-timofeev"
          },
          {
            "name": "Глеб Сабирзянов",
            "role": "Председатель",
            "photo": "/muns/people/yis/gleb-sabirzyanov.webp",
            "bio": "",
            "personId": "gleb-sabirzyanov"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unsc",
        "name": "UNSC",
        "fullName": "UN Security Council",
        "agenda": [
          "The Limits of National Sovereignty: When Should the International Community Intervene in the Affairs of a State?"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Iskandar Asadullaev",
            "role": "Chairperson",
            "photo": "/muns/people/yis/iskandar-asadullaev.webp",
            "bio": "",
            "personId": "iskandar-asadullaev"
          },
          {
            "name": "Firdavs Fazliddinov",
            "role": "Chairperson",
            "photo": "/muns/people/yis/firdavs-fazliddinov.webp",
            "bio": "",
            "personId": "firdavs-fazliddinov"
          },
          {
            "name": "Zuhriddin Shavkatxo‘jaev",
            "role": "Chairperson",
            "photo": "/muns/people/yis/zuhriddin-shavkatxojaev.webp",
            "bio": "",
            "personId": "zuhriddin-shavkatxojaev"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "eu",
        "name": "EU",
        "fullName": "European Union",
        "agenda": [
          "Europe at a Crossroads: Should the European Union Establish a Common Army and Reduce Its Dependence on the United States?"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Isfandiyor Sworz",
            "role": "Chairperson",
            "photo": "/muns/people/yis/isfandiyor-sworz.webp",
            "bio": "",
            "personId": "isfandiyor-asadullayev"
          },
          {
            "name": "Sharif Mirzayev",
            "role": "Chairperson",
            "photo": "/muns/people/yis/sharif-mirzayev.webp",
            "bio": "",
            "personId": "sharif-mirzayev"
          },
          {
            "name": "Zahiriddin Eshboev",
            "role": "Chairperson",
            "photo": "/muns/people/yis/zahiriddin-eshboev.webp",
            "bio": "",
            "personId": "zahiriddin-eshboev"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unga",
        "name": "UNGA",
        "fullName": "UN General Assembly",
        "agenda": [
          "Reforming the UN Security Council: Veto Power, Permanent Membership, and Fair Representation"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Muhammad Nuriddinov",
            "role": "Chairperson",
            "photo": "/muns/people/yis/muhammad-nuriddinov.webp",
            "bio": "",
            "personId": "muhammad-nuriddinov"
          },
          {
            "name": "Azizbek Saidov",
            "role": "Chairperson",
            "photo": "/muns/people/yis/azizbek-saidov.webp",
            "bio": "",
            "personId": "azizbek-saidov"
          },
          {
            "name": "Sofia Naaz",
            "role": "Chairperson",
            "photo": "/muns/people/yis/sofia-naaz.webp",
            "bio": "",
            "personId": "sofia-naaz"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unhrc",
        "name": "UNHRC",
        "fullName": "UN Human Rights Council",
        "agenda": [
          "Should Governments Have the Right to Surveil Citizens for National Security?"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Bekzod Akmalov",
            "role": "Chairperson",
            "photo": "/muns/people/yis/bekzod-akmalov.webp",
            "bio": "",
            "personId": "bekzod-akmalov"
          },
          {
            "name": "Azimjon Rasulev",
            "role": "Chairperson",
            "photo": "/muns/people/yis/azimjon-rasulev.webp",
            "bio": "",
            "personId": "azimjon-rasulev"
          },
          {
            "name": "Mirsaidov Komil",
            "role": "Chairperson",
            "photo": "/muns/people/yis/komil-mirsaidov.webp",
            "bio": "",
            "personId": "komil-mirsaidov"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "un-women",
        "name": "UN Women",
        "fullName": "UN Women",
        "agenda": [
          "Should the International Community Impose Sanctions on States That Systematically Deny Women Their Fundamental Rights?"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Ayka",
            "role": "Chairperson",
            "photo": "/muns/people/yis/ayka.webp",
            "bio": "",
            "personId": "ayka"
          },
          {
            "name": "Azizjon Mukhamatjonov",
            "role": "Chairperson",
            "photo": "/muns/people/yis/azizjon-mukhamatjonov.webp",
            "bio": "",
            "personId": "azizjon-mukhamatjonov"
          },
          {
            "name": "Nigina Kadirova",
            "role": "Chairperson",
            "photo": "/muns/people/yis/nigina-kadirova.webp",
            "bio": "",
            "personId": "nigina-kadirova"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      }
    ],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "sehriyo-mun-2027",
    "name": "SEHRIYO MUN x ID MUN",
    "shortName": "Sehriyo MUN",
    "edition": "2027",
    "startDate": "2027-01-17",
    "endDate": "2027-01-17",
    "city": "Ташкент",
    "venue": "Sehriyo School",
    "format": "offline",
    "price": "",
    "free": true,
    "regDeadline": "2026-12-31",
    "regUrl": "https://sehriyomun.uz/apply",
    "eventId": null,
    "organizer": "Sehriyo Private School",
    "website": "https://sehriyomun.uz/",
    "telegram": "sehriyomodelun",
    "instagram": "sehriyo_mun",
    "language": "English",
    "level": null,
    "description": "Sehriyo MUN — однодневная модель ООН, которую проводят ученики при Sehriyo Private School в Ташкенте; конференция пройдёт в воскресенье, 17 января 2027 года. 8 комитетов, все на английском; среди партнёров — IDMUN. Делегатов отбирают по заявке, опыт MUN не нужен; скопированные или написанные ИИ заявки отклоняются. Перед конференцией — тренинги для делегатов всех уровней.",
    "descriptionUz": "Sehriyo MUN — Toshkentdagi Sehriyo Private School o‘quvchilari tomonidan o‘tkaziladigan bir kunlik BMT modeli; konferensiya 2027-yil 17-yanvar, yakshanba kuni bo‘lib o‘tadi. 8 ta qo‘mita, barchasi ingliz tilida; hamkorlar orasida — IDMUN. Delegatlar ariza bo‘yicha tanlab olinadi, MUN tajribasi shart emas; nusxalangan yoki AI tomonidan yozilgan arizalar rad etiladi. Konferensiyadan oldin barcha darajadagi delegatlar uchun treninglar o‘tkaziladi.",
    "descriptionEn": "Sehriyo MUN is a one-day Model UN organized by students at Sehriyo Private School in Tashkent; the conference will take place on Sunday, January 17, 2027. 8 committees, all in English; among the partners is IDMUN. Delegates are selected by application, MUN experience is not required; copied or AI-written applications are rejected. Prior to the conference, there will be workshops for delegates of all levels.",
    "cover": null,
    "logo": "/muns/logos/sehriyo-mun-2027.webp",
    "brandColor": "#c04fb0",
    "committees": [
      {
        "id": "ga",
        "name": "GA",
        "fullName": "General Assembly",
        "agenda": [
          "Addressing the Geopolitical Consequences of Unequal Access to Transboundary Natural Resources and the Development of Strategic Resource Infrastructure."
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Zuhriddin Shavkatxo‘jaev",
            "role": "Chair",
            "photo": "/muns/people/sehriyo/zuhriddin-shavkatxojaev.webp",
            "bio": "",
            "personId": "zuhriddin-shavkatxojaev"
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          }
        ],
        "studyGuide": null,
        "description": "Широкий форум для дебатов и поиска консенсуса. На сайте отмечен как заполненный (Full).",
        "closed": false
      },
      {
        "id": "hrc",
        "name": "HRC",
        "fullName": "Human Rights Council",
        "agenda": [
          "Protecting the Rights of Migrant Workers and Their Families through International Cooperation and Accessible Legal Mechanisms."
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Humoyiddin Nusratullo",
            "role": "Chair",
            "photo": "/muns/people/sehriyo/humoyiddin-nusratullo.webp",
            "bio": "",
            "personId": "humoyiddin-nusratullo"
          },
          {
            "name": "Maftuna Alisherova",
            "role": "Chair",
            "photo": "/muns/people/sehriyo/maftuna-alisherova.webp",
            "bio": "",
            "personId": "maftuna-alisherova"
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          }
        ],
        "studyGuide": null,
        "description": "Защита прав человека, ответственность и реакция на нарушения.",
        "closed": false
      },
      {
        "id": "uncsw",
        "name": "UNCSW",
        "fullName": "United Nations Commission on the Status of Women",
        "agenda": [
          "Strengthening Institutional Mechanisms for Women's Equal Participation in Political Leadership and Public Administration."
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Temurmalik Abdumalikov",
            "role": "Chair",
            "photo": "/muns/people/sehriyo/temurmalik-abdumalikov.webp",
            "bio": "",
            "personId": "temurmalik-abdumalikov"
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          }
        ],
        "studyGuide": null,
        "description": "Гендерное равенство и расширение прав женщин и девочек. На сайте отмечен как заполненный (Full).",
        "closed": false
      },
      {
        "id": "unfpa",
        "name": "UNFPA",
        "fullName": "United Nations Population Fund",
        "agenda": [
          "Addressing the Demographic and Public Health Consequences of the Aral Sea Environmental Disaster, with Particular Emphasis on Rising Cancer Incidence and the Protection of Vulnerable Populations."
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          }
        ],
        "studyGuide": null,
        "description": "Репродуктивное здоровье, демография, права женщин и молодёжи.",
        "closed": false
      },
      {
        "id": "who",
        "name": "WHO",
        "fullName": "World Health Organization",
        "agenda": [
          "Protecting Reproductive Health and Demographic Stability in Communities Affected by Water Scarcity and Environmental Degradation."
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Imran Vakhidov",
            "role": "Chair",
            "photo": "/muns/people/sehriyo/imran-vakhidov.webp",
            "bio": "",
            "personId": "imran-vakhidov"
          },
          {
            "name": "Azizbek Saidov",
            "role": "Chair",
            "photo": "/muns/people/sehriyo/azizbek-saidov.webp",
            "bio": "",
            "personId": "azizbek-saidov"
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          }
        ],
        "studyGuide": null,
        "description": "Двойная делегация: страну представляют два делегата и работают командой.",
        "closed": false
      },
      {
        "id": "sc",
        "name": "SC",
        "fullName": "Security Council",
        "agenda": [
          "Addressing Threats to Critical Cross-Border Infrastructure and Their Implications for International Peace and Security."
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Saida Adkhamova",
            "role": "Chair",
            "photo": "/muns/people/sehriyo/saida.webp",
            "bio": "",
            "personId": "saidakhon-adkhamova"
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          }
        ],
        "studyGuide": null,
        "description": "Реакция на кризисы, санкции, мандаты и решения по международной безопасности.",
        "closed": false
      },
      {
        "id": "ecosoc",
        "name": "ECOSOC",
        "fullName": "United Nations Economic and Social Council",
        "agenda": [
          "Strengthening Economic Resilience in Landlocked Developing Countries through Regional Trade Integration and Infrastructure Development."
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Eldor Sultonov",
            "role": "Chair",
            "photo": "/muns/people/sehriyo/eldor-sultonov.webp",
            "bio": "",
            "personId": "eldor-sultonov"
          },
          {
            "name": "Hojiakbar Nurullaev",
            "role": "Chair",
            "photo": "/muns/people/ttpu/khojiakbar-nurullayev.webp",
            "bio": "",
            "personId": "hojiakbar-nurullaev"
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          }
        ],
        "studyGuide": null,
        "description": "Развитие, устойчивость, социальная политика и международное сотрудничество.",
        "closed": false
      },
      {
        "id": "un-women",
        "name": "UN Women",
        "fullName": "United Nations Entity for Gender Equality and the Empowerment of Women",
        "agenda": [
          "Women's Health as a Foundation for Sustainable Development: Expanding Access to Quality Healthcare for Women and Girls."
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          },
          {
            "name": "Will announce soon",
            "role": "Chair",
            "photo": "/muns/people/tba.svg",
            "bio": ""
          }
        ],
        "studyGuide": null,
        "description": "Здоровье, безопасность, лидерство и экономическая независимость женщин.",
        "closed": false
      }
    ],
    "team": [
      {
        "name": "Dmitriy Kim",
        "role": "President",
        "photo": "/muns/people/sehriyo/dmitriy-kim.webp",
        "bio": "",
        "personId": "dmitriy-kim"
      },
      {
        "name": "Abdulloh Bakhodirov",
        "role": "Director",
        "photo": "/muns/people/sehriyo/abdulloh-bakhodirov.webp",
        "bio": "",
        "personId": "abdulloh-bakhodirov"
      },
      {
        "name": "Mustafo Ibragimov",
        "role": "Secretary-General",
        "photo": "/muns/people/sehriyo/mustafo-ibragimov.webp",
        "bio": "",
        "personId": "mustafo-ibragimov"
      }
    ],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": true,
    "docs": []
  },
  {
    "id": "bmu-mun-2027",
    "name": "BMU MUN",
    "shortName": "BMU MUN",
    "edition": "3-я конференция, 2027",
    "startDate": "2027-01-23",
    "endDate": "2027-01-24",
    "city": "Ташкент",
    "venue": "British Management University",
    "format": "offline",
    "price": "",
    "free": true,
    "regDeadline": "2027-01-15",
    "regUrl": "https://bmu-edu.uz/bmu-mun",
    "eventId": null,
    "organizer": "British Management University",
    "website": "https://bmu-edu.uz/bmu-mun",
    "telegram": "BMUedu",
    "instagram": "bmu_uz",
    "language": "English, русский",
    "level": null,
    "description": "BMU MUN 2027 — третья модель ООН British Management University, 23–24 января 2027 года. Заявки принимают до 15 января 2027 года через форму на странице: делегат ранжирует 5 комитетов и отвечает на два вопроса (до 100 и до 250 слов). Комитет ВТО работает на русском — ответ для него пишут по-русски. Взнос на странице не указан.",
    "descriptionUz": "BMU MUN 2027 — British Management University’ning uchinchi BMT modeli, 2027-yil 23–24-yanvar. Arizalar 2027-yil 15-yanvargacha sahifadagi forma orqali qabul qilinadi: delegat 5 ta qo‘mitani darajalarga ajratadi va ikkita savolga javob beradi (100 so‘zgacha va 250 so‘zgacha). ВТО qo‘mitasi rus tilida ishlaydi — u uchun javob rus tilida yoziladi. Badal sahifada ko‘rsatilmagan.",
    "descriptionEn": "BMU MUN 2027 is the third Model UN of British Management University, January 23–24, 2027. Applications are accepted until January 15, 2027, via the form on the page: a delegate ranks 5 committees and answers two questions (up to 100 and up to 250 words). The WTO committee works in Russian — the answer for it is written in Russian. The fee is not specified on the page.",
    "cover": null,
    "logo": "/muns/logos/bmu-mun-2027.webp",
    "brandColor": "#12297a",
    "committees": [
      {
        "id": "ga",
        "name": "GA",
        "fullName": "General Assembly",
        "agenda": [
          "Ensuring responsible AI use during armed conflicts: International Norms, Legal Frameworks and Accountability"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "ecosoc",
        "name": "ECOSOC",
        "fullName": "Economic and Social Council",
        "agenda": [
          "Addressing the global debt crisis and reforming the international financial architecture to protect developing nations"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "hrc",
        "name": "HRC",
        "fullName": "Human Rights Council",
        "agenda": [
          "Combating the child exploitation and trafficking of underage girls in Romania"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "nato",
        "name": "NATO",
        "fullName": "The North Atlantic Treaty Organization",
        "agenda": [
          "Adapting the Alliance to Hybrid Threats: Cyber Defense, Disinformation, and the Limits of Article 5"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "wto",
        "name": "ВТО",
        "fullName": "Всемирная торговая организация",
        "agenda": [
          "Мораторий на таможенные пошлины для электронных передач: цифровая торговля и интересы развивающихся стран"
        ],
        "level": null,
        "language": "русский",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "Комитет на русском языке.",
        "closed": false
      }
    ],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "erudite-mun-2027",
    "name": "Erudite MUN",
    "shortName": "Erudite MUN",
    "edition": "2027",
    "startDate": "2027-01-30",
    "endDate": "2027-01-30",
    "city": "",
    "venue": "Erudite Lyceum",
    "format": "offline",
    "price": "100 000 сум",
    "free": false,
    "regDeadline": "2027-01-20",
    "regUrl": "https://tadbirly.expo.app/post/fc532ef7-9dc1-443c-a705-aef93716a92a",
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "Erudite MUN — 30 января 2027 года в Erudite Lyceum. 14 комитетов: 13 на английском и Совет Безопасности на русском. Взнос — 100 000 сум, регистрация до 20 января на Tadbirly.",
    "descriptionUz": "Erudite MUN — 2027-yil 30-yanvar, Erudite Lyceum’da. 14 ta qo‘mita: 13 tasi ingliz tilida, Xavfsizlik Kengashi — rus tilida. Badal — 100 000 so‘m, ro‘yxatdan o‘tish 20-yanvargacha Tadbirly’da.",
    "descriptionEn": "Erudite MUN — January 30, 2027, at Erudite Lyceum. 14 committees: 13 in English and the Security Council in Russian. Fee: 100,000 UZS; registration until January 20 on Tadbirly.",
    "cover": null,
    "logo": "/muns/logos/erudite-mun-2027.webp",
    "brandColor": "#3a9ad9",
    "committees": [
      {
        "id": "ga",
        "name": "GA",
        "fullName": "General Assembly",
        "agenda": [
          "Reforming Veto Power & Decision-Making in Global Deadlocks"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "disec",
        "name": "DISEC",
        "fullName": "Disarmament and International Security Committee",
        "agenda": [
          "Regulating Lethal Autonomous Weapons Systems (AI Killer Drones)"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "ecosoc",
        "name": "ECOSOC",
        "fullName": "Economic and Social Council",
        "agenda": [
          "Regulating the Global Shadow Banking System & Offshore Tax Havens"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "hrc",
        "name": "HRC",
        "fullName": "Human Rights Council",
        "agenda": [
          "Combatting Modern Slavery & Forced Labor in Global Supply Chains"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unodc",
        "name": "UNODC",
        "fullName": "UN Office on Drugs and Crime",
        "agenda": [
          "Dismantling Transnational Wildlife Trafficking & Illicit Environmental Crime Networks"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "uncsw",
        "name": "UNCSW",
        "fullName": "UN Commission on the Status of Women",
        "agenda": [
          "Eliminating Child Marriage & Protecting Adolescent Girls’ Education in Crisis Zones"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "eu",
        "name": "EU",
        "fullName": "European Union",
        "agenda": [
          "Ending the Single-Member Veto in EU Foreign & Security Policy"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unep",
        "name": "UNEP",
        "fullName": "UN Environment Programme",
        "agenda": [
          "Regulating Deep-Sea Mining & Protecting Ocean Biodiversity"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "nato",
        "name": "NATO",
        "fullName": "North Atlantic Treaty Organization",
        "agenda": [
          "Countering GPS Jamming, Cyber-Sabotage & Gray-Zone Threats on the Eastern Flank"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "hsc",
        "name": "HSC",
        "fullName": "Historical Security Council",
        "agenda": [
          "The 1994 Rwandan Genocide"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "sc",
        "name": "SC",
        "fullName": "Security Council",
        "agenda": [
          "Militarization of the Arctic & Emerging Polar Shipping Routes"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "interpol",
        "name": "INTERPOL",
        "fullName": "International Criminal Police Organization",
        "agenda": [
          "Dismantling Cross-Border Darknet Markets & Cryptocurrency Money Laundering"
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unhcr",
        "name": "UNHCR",
        "fullName": "UN Refugee Agency",
        "agenda": [
          "Protecting Stateless Children: Guaranteeing birth registration and legal identity for children born in displacement."
        ],
        "level": null,
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "sovbez",
        "name": "Сов. Без.",
        "fullName": "Совет Безопасности",
        "agenda": [
          "Ситуация в регионе Сахеля: борьба с терроризмом, государственными переворотами и гуманитарным кризисом"
        ],
        "level": null,
        "language": "Русский",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      }
    ],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "newtone-mun-2027",
    "name": "NewTone MUN",
    "shortName": "NWT MUN",
    "edition": "2027",
    "startDate": "2027-01-30",
    "endDate": "2027-01-30",
    "city": "",
    "venue": "28A Fidoiylar Street",
    "format": "offline",
    "price": "100 000 сум",
    "free": false,
    "regDeadline": null,
    "regUrl": "https://docs.google.com/forms/d/e/1FAIpQLScYjobP1Yvl0hyfwADcj-30CDsD4PXE2nLBAsbIiBm2LTCvog/viewform",
    "eventId": null,
    "organizer": "NewTone School",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "English, русский",
    "level": null,
    "description": "NWT MUN — модель ООН NewTone School, адрес: 28A Fidoiylar Street; взнос — 100 000 сум. 6 комитетов от начального до продвинутого уровня, в том числе исторический Совет Безопасности на русском языке. В заявке выбирают три комитета по приоритету (первый выбор не гарантирован) и пишут мотивацию на 50–100 слов.",
    "descriptionUz": "NWT MUN — NewTone School BMT modeli, manzil: 28A Fidoiylar Street; badal — 100 000 so‘m. Boshlang‘ichdan ilg‘or darajagacha bo‘lgan 6 ta qo‘mita, shu jumladan rus tilidagi tarixiy Xavfsizlik Kengashi. Arizada ustuvorlik bo‘yicha uchta qo‘mita tanlanadi (birinchi tanlov kafolatlanmaydi) va 50–100 so‘zdan iborat motivatsiya yoziladi.",
    "descriptionEn": "NWT MUN — Model UN by NewTone School, address: 28A Fidoiylar Street; fee — 100,000 UZS. 6 committees from beginner to advanced level, including a historical Security Council in Russian. In the application, applicants select three committees by priority (first choice is not guaranteed) and write a motivation of 50–100 words.",
    "cover": null,
    "logo": "/muns/logos/newtone-mun-2027.webp",
    "brandColor": "#15184a",
    "committees": [
      {
        "id": "unep",
        "name": "UNEP",
        "fullName": "",
        "agenda": [
          "The International Moratorium on Deep-Sea Mining: Resource Sovereignty versus the Precautionary Principle"
        ],
        "level": "beginner",
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "Уровень: beginner.",
        "closed": false
      },
      {
        "id": "uncsw",
        "name": "UNCSW",
        "fullName": "",
        "agenda": [
          "Breaking Barriers to Women’s Political Representation: Addressing The Role and Effectiveness of Gender Quotas"
        ],
        "level": "intermediate",
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "Уровень: lower intermediate.",
        "closed": false
      },
      {
        "id": "hrc",
        "name": "HRC",
        "fullName": "",
        "agenda": [
          "Outsourcing Migration Control: Protecting the Rights of Asylum Seekers Sent to Other Countries"
        ],
        "level": "intermediate",
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "Уровень: intermediate.",
        "closed": false
      },
      {
        "id": "nato",
        "name": "NATO",
        "fullName": "",
        "agenda": [
          "Escalation management and collective defence in the grey zone: NATO’s response to hybrid warfare and ambiguous acts of aggression against allied states"
        ],
        "level": "intermediate",
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "Уровень: upper intermediate.",
        "closed": false
      },
      {
        "id": "sc",
        "name": "SC",
        "fullName": "",
        "agenda": [
          "Breaking the Veto deadlock: the strait of hormuz crisis and the limits of the UN Security Council’s collective security mechanism"
        ],
        "level": "advanced",
        "language": "English",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "Уровень: advanced.",
        "closed": false
      },
      {
        "id": "hist-sc",
        "name": "Исторический СОВБЕЗ",
        "fullName": "Исторический совет безопасности",
        "agenda": [
          "Судьба Союза: принятие решения о сохранении СССР или подписании Беловежских соглашения о прекращении его существования"
        ],
        "level": "advanced",
        "language": "русский",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "Уровень: advanced, комитет на русском языке.",
        "closed": false
      }
    ],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "lms-diplomatic-forum-2027",
    "name": "LMS Diplomatic Forum",
    "shortName": "LMS DF",
    "edition": "2027",
    "startDate": "2027-01-30",
    "endDate": "2027-01-30",
    "city": "",
    "venue": "",
    "format": "offline",
    "price": "230 000 сум",
    "free": false,
    "regDeadline": null,
    "regUrl": "https://docs.google.com/forms/d/e/1FAIpQLSccTBzsaV2LCm8UBu2VUh2natQ_cp2M2xJdUn9E00EQ704AxA/viewform",
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "oʻzbek, русский, English",
    "level": null,
    "description": "LMS Diplomatic Forum (Leadership. Mindset. Strategy) пройдёт 30 января 2027 года. По анкете отбирают 50 делегатов; участвовать можно на узбекском, русском или английском языке. Взнос — 230 000 сум, оплачивается после подтверждения кандидатуры.",
    "descriptionUz": "LMS Diplomatic Forum (Leadership. Mindset. Strategy) 2027-yil 30-yanvar kuni bo‘lib o‘tadi. Anketa bo‘yicha 50 nafar delegat saralab olinadi; o‘zbek, rus yoki ingliz tillarida ishtirok etish mumkin. Badal — 230 000 so‘m, nomzodlik tasdiqlangandan so‘ng to‘lanadi.",
    "descriptionEn": "LMS Diplomatic Forum (Leadership. Mindset. Strategy) will be held on January 30, 2027. 50 delegates are selected based on the application form; participation is available in Uzbek, Russian, or English. The fee is 230,000 UZS, paid after confirmation of candidacy.",
    "cover": null,
    "logo": "/muns/logos/lms-diplomatic-forum-2027.webp",
    "brandColor": "#1b2a57",
    "committees": [],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "ttpu-mun-2027",
    "name": "TTPU MUN",
    "shortName": "TTPU MUN",
    "edition": "2027",
    "startDate": "2027-01-31",
    "endDate": "2027-01-31",
    "city": "Ташкент",
    "venue": "Turin Polytechnic University in Tashkent",
    "format": "offline",
    "price": "",
    "free": false,
    "regDeadline": null,
    "regUrl": "https://ttpumun.uz/register",
    "eventId": null,
    "organizer": "TTPU MUN, Turin Polytechnic University in Tashkent",
    "website": "https://ttpumun.uz/",
    "telegram": "ttpumun27",
    "instagram": "ttpu_mun",
    "language": "English, русский",
    "level": null,
    "description": "TTPU MUN 2027 — модель ООН в Turin Polytechnic University in Tashkent, 31 января 2027 года. 6 комитетов уровня beginner, intermediate и advanced: пять на английском и КЛДЖ на русском. Ждут и тех, кто участвует впервые, и опытных делегатов; заявка подаётся на сайте с выбором комитета.",
    "descriptionUz": "TTPU MUN 2027 — 2027-yil 31-yanvar kuni Turin Polytechnic University in Tashkent’da bo‘lib o‘tadigan BMT modeli. Beginner, intermediate va advanced darajasidagi 6 ta qo‘mita: beshtasi ingliz tilida va КЛДЖ rus tilida. Birinchi marta qatnashayotganlar ham, tajribali delegatlar ham kutilmoqda; ariza saytda qo‘mitani tanlash bilan topshiriladi.",
    "descriptionEn": "TTPU MUN 2027 is a Model UN at Turin Polytechnic University in Tashkent on January 31, 2027. 6 committees of beginner, intermediate, and advanced levels: five in English and КЛДЖ in Russian. Both first-time participants and experienced delegates are welcome; the application is submitted on the website with a choice of committee.",
    "cover": null,
    "logo": "/muns/logos/ttpu-mun-2027.webp",
    "brandColor": "#1c2a57",
    "committees": [
      {
        "id": "ga",
        "name": "GA",
        "fullName": "General Assembly",
        "agenda": [
          "Addressing Government-Imposed Internet Shutdowns During Political Unrest"
        ],
        "level": "beginner",
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Saidakhon Adkhamova",
            "role": "Main Chair",
            "photo": "/muns/people/ttpu/saidakhon-adkhamova.webp",
            "bio": "Final year student at BST School. 50+ MUNs.",
            "personId": "saidakhon-adkhamova"
          },
          {
            "name": "Mumtozabegim Karimova",
            "role": "Co-Chair",
            "photo": "/muns/people/ttpu/mumtozabegim-karimova.webp",
            "bio": "Final year student at ITA School. 30+ MUNs.",
            "personId": "mumtozabegim-karimova"
          },
          {
            "name": "Azim Rasulev",
            "role": "Expert Chair",
            "photo": "/muns/people/ttpu/azim-rasulev.webp",
            "bio": "Last year student in Lumos School. 20+ MUNs.",
            "personId": "azimjon-rasulev"
          }
        ],
        "studyGuide": null,
        "description": "Комитет обсудит отключения интернета властями во время политических волнений: влияние на свободу слова, доступ к информации и гражданские свободы, международные правовые рамки и меры защиты цифровых прав.",
        "closed": false
      },
      {
        "id": "hsc",
        "name": "HSC",
        "fullName": "Historical Security Council",
        "agenda": [
          "The Cuban Missile Crisis (1962): Addressing the Deployment of Soviet Nuclear Missiles in Cuba and the Threat of Global Nuclear War."
        ],
        "level": "advanced",
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Asomiddin Sattorjonov",
            "role": "Main Chair",
            "photo": "/muns/people/ttpu/asomiddin-sattorjonov.webp",
            "bio": "1st year student in IUT. 50+ MUNs.",
            "personId": "asomiddin-sattorjonov"
          },
          {
            "name": "Akhmadjon Akhadjonov",
            "role": "Co-Chair",
            "photo": "/muns/people/ttpu/akhmadjon-akhadjonov.webp",
            "bio": "First year student in BMU. 30+ MUNs.",
            "personId": "akhmadjon-akhadjonov"
          },
          {
            "name": "Khayrullo Sayfullaev",
            "role": "Co-Chair",
            "photo": "/muns/people/ttpu/khayrullo-sayfullaev.webp",
            "bio": "50+ MUNs",
            "personId": "khayrullo-sayfullaev"
          }
        ],
        "studyGuide": null,
        "description": "Исторический Совбез вернётся к Карибскому кризису 1962 года: делегатам предстоит вести переговоры и принимать стратегические решения, чтобы не допустить ядерной эскалации.",
        "closed": false
      },
      {
        "id": "hrc",
        "name": "HRC",
        "fullName": "Human Rights Council",
        "agenda": [
          "Addressing Human Rights Violations by Private Military and Security Companies in the Critical Minerals Supply Chain."
        ],
        "level": "intermediate",
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Humoyiddin Nusratullo",
            "role": "Main Chair",
            "photo": "/muns/people/ttpu/humoyiddin-nusratullo.webp",
            "bio": "Westminster International University in Tashkent (WIUT), 2nd year student,  40+ MUNs",
            "personId": "humoyiddin-nusratullo"
          },
          {
            "name": "Firdavs Fazliddinov",
            "role": "Co-Chair",
            "photo": "/muns/people/ttpu/firdavs-fazliddinov.webp",
            "bio": "Target International School. 18 MUNs - 13 awards",
            "personId": "firdavs-fazliddinov"
          },
          {
            "name": "Abdulaziz Shayakubov",
            "role": "Expert Chair",
            "photo": "/muns/people/ttpu/abdulaziz-shayakubov.webp",
            "bio": "1st year student in BMU. 15+ MUNs.",
            "personId": "abdulaziz-shayakubov"
          }
        ],
        "studyGuide": null,
        "description": "Комитет рассмотрит нарушения прав человека частными военными и охранными компаниями в цепочках поставок критически важных минералов: ответственность компаний, защита мирных жителей, трудовые права и международный надзор.",
        "closed": false
      },
      {
        "id": "sc",
        "name": "SC",
        "fullName": "Security Council",
        "agenda": [
          "Addressing US Military Intervention in Cuba and Its Implications for International Peace and Security."
        ],
        "level": "advanced",
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Khojiakbar Nurullayev",
            "role": "Main Chair",
            "photo": "/muns/people/ttpu/khojiakbar-nurullayev.webp",
            "bio": "3rd year student at TSUOS. 50+ MUNs.",
            "personId": "hojiakbar-nurullaev"
          },
          {
            "name": "Eldor Sultonov",
            "role": "Co-Chair",
            "photo": "/muns/people/ttpu/eldor-sultonov.webp",
            "bio": "2ed year student in WIUT. 50+ MUNs.",
            "personId": "eldor-sultonov"
          },
          {
            "name": "Ayden Tutkishbaev",
            "role": "Expert Chair",
            "photo": "/muns/people/ttpu/ayden-tutkishbaev.webp",
            "bio": "CS student at WIUT. 20+ MUNs, 10 awards.",
            "personId": "ayden-tutkishbaev"
          }
        ],
        "studyGuide": null,
        "description": "Совбез соберётся на фоне эскалации вокруг военного вмешательства США на Кубе: законность вмешательства, суверенитет Кубы и принцип невмешательства, дипломатические пути и меры против дальнейшей эскалации.",
        "closed": false
      },
      {
        "id": "us-senate",
        "name": "US Senate",
        "fullName": "",
        "agenda": [
          "Judicial and Legislative Institutional Reforms in Congress and Supreme Court: Age restrictions, Term Limits, and Structural Accountability."
        ],
        "level": "intermediate",
        "language": "English",
        "seats": null,
        "chairs": [
          {
            "name": "Imran Vakhidov",
            "role": "Main Chair",
            "photo": "/muns/people/ttpu/imran-vakhidov.webp",
            "bio": "2ed year student at IHT Lyceum.",
            "personId": "imran-vakhidov"
          },
          {
            "name": "Zuhriddin Shavkatxo’jaev",
            "role": "Co-Chair",
            "photo": "/muns/people/ttpu/zuhriddin-shavkatxojaev.webp",
            "bio": "Last year student at JIS.",
            "personId": "zuhriddin-shavkatxojaev"
          },
          {
            "name": "Mansurjon Khamidjonov",
            "role": "Expert Chair",
            "photo": "/muns/people/ttpu/mansurjon-khamidjonov.webp",
            "bio": "ALWIUT, 15+ MUNs.",
            "personId": "mansurjon-khamidjonov"
          }
        ],
        "studyGuide": null,
        "description": "Сенат США обсудит реформы Конгресса и Верховного суда — возрастные ограничения, ограничение сроков и подотчётность — с учётом конституционных принципов и баланса властей.",
        "closed": false
      },
      {
        "id": "cedaw-ru",
        "name": "КЛДЖ",
        "fullName": "Комитет по ликвидации дискриминации в отношении женщин",
        "agenda": [
          "Автономия женщин в вопросах здоровья и планирования семьи: правовой и социальный контекст"
        ],
        "level": "intermediate",
        "language": "русский",
        "seats": null,
        "chairs": [
          {
            "name": "Javoxir Raximbaev",
            "role": "Main Chair",
            "photo": "/muns/people/ttpu/javoxir-raximbaev.webp",
            "bio": "3rd year UWED IR faculty. 30+ MUNs",
            "personId": "javoxir-raximbaev"
          },
          {
            "name": "Asal Shukurova",
            "role": "Co-Chair",
            "photo": "/muns/people/ttpu/asal-shukurova.webp",
            "bio": "2ed year student at IHT Lyceum. 30+ MUNs.",
            "personId": "asal-shukurova"
          },
          {
            "name": "Aziza Mansurova",
            "role": "Expert Chair",
            "photo": "/muns/people/ttpu/aziza-mansurova.webp",
            "bio": "TSUL student. 2 years in MUNs, 40+ MUNs.",
            "personId": "aziza-mansurova"
          }
        ],
        "studyGuide": null,
        "description": "Комитет рассмотрит автономию женщин в вопросах репродуктивного здоровья и планирования семьи: правовые гарантии, социальные барьеры, доступность медицинской помощи и меры по обеспечению равенства.",
        "closed": false
      }
    ],
    "team": [
      {
        "name": "Mirzoislombek Anvarov",
        "role": "Secretary General",
        "photo": "/muns/people/ttpu/mirzoislombek-anvarov.webp",
        "bio": "",
        "personId": "mirzoislombek-anvarov"
      },
      {
        "name": "Muhammadjon Nosirov",
        "role": "Secretary General",
        "photo": "/muns/people/ttpu/muhammadjon-nosirov.webp",
        "bio": "",
        "personId": "muhammadjon-nosirov"
      },
      {
        "name": "Muhammadamin Fayzullayev",
        "role": "Vice Secretary General",
        "photo": "/muns/people/ttpu/muhammadamin-fayzullayev.webp",
        "bio": "",
        "personId": "muhammadamin-fayzullayev"
      },
      {
        "name": "Elizaveta Arkhipova",
        "role": "Head of Media",
        "photo": "/muns/people/ttpu/elizaveta-arkhipova.webp",
        "bio": "",
        "personId": "elizaveta-arkhipova"
      },
      {
        "name": "Bekhruz Tadjiev",
        "role": "Head of Volunteers",
        "photo": "/muns/people/sis/bekhruz-tadjiyev.webp",
        "bio": "",
        "personId": "bekhruz-tadjiyev"
      },
      {
        "name": "Murtaza Abdullaev",
        "role": "External Relations",
        "photo": "/muns/people/ttpu/murtaza-abdullaev.webp",
        "bio": "",
        "personId": "murtaza-abdullaev"
      },
      {
        "name": "Alina Kazayeva",
        "role": "Delegate Relations",
        "photo": "/muns/people/ttpu/alina-kazayeva.webp",
        "bio": "",
        "personId": "alina-kazayeva"
      },
      {
        "name": "Elyorbek Muxamadaliyev",
        "role": "Delegate Relations",
        "photo": "/muns/people/ttpu/elyorbek-muxamadaliyev.webp",
        "bio": "",
        "personId": "elyorbek-muxamadaliyev"
      },
      {
        "name": "Samandar Mukhammadiev",
        "role": "Frontend Dev",
        "photo": "/muns/people/ttpu/samandar-mukhammadiev.webp",
        "bio": "",
        "personId": "samandar-mukhammadiev"
      },
      {
        "name": "Ayden Tutkishbaev",
        "role": "Backend Dev",
        "photo": "/muns/people/ttpu/ayden-tutkishbaev.webp",
        "bio": "",
        "personId": "ayden-tutkishbaev"
      }
    ],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "thompson-mun-2027",
    "name": "Thompson MUN",
    "shortName": "Thompson MUN",
    "edition": "2027",
    "startDate": "2027-02-07",
    "endDate": "2027-02-07",
    "city": "Ташкент",
    "venue": "Thompson International School, Yunusobod Branch",
    "format": "offline",
    "price": "110 000 сум",
    "free": false,
    "regDeadline": null,
    "regUrl": "https://ts-mun-production.up.railway.app/",
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "Thompson MUN — 7 февраля 2027 года. Регистрация открыта.",
    "descriptionUz": "Thompson MUN — 2027-yil 7-fevral. Ro‘yxatdan o‘tish ochiq.",
    "descriptionEn": "Thompson MUN — February 7, 2027. Registration is open.",
    "cover": null,
    "logo": "/muns/logos/thompson-mun-2027.webp",
    "brandColor": "#7a1620",
    "committees": [
      {
        "id": "unodc",
        "name": "UNODC",
        "fullName": "UN Office on Drugs and Crime",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [
          {
            "name": "Azizbek Saidov",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "azizbek-saidov"
          },
          {
            "name": "Muhammad Nuriddinov",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "muhammad-nuriddinov"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "uncsw",
        "name": "UNCSW",
        "fullName": "UN Commission on the Status of Women",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [
          {
            "name": "Saidakhon Adkhamova",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "saidakhon-adkhamova"
          },
          {
            "name": "Mumtozabegim Karimova",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "mumtozabegim-karimova"
          },
          {
            "name": "Nadiya Tasheva",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "nadiya-tasheva"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "who",
        "name": "WHO",
        "fullName": "World Health Organization",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [
          {
            "name": "Hojiakbar Nurullaev",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "hojiakbar-nurullaev"
          },
          {
            "name": "Eldor Sultonov",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "eldor-sultonov"
          },
          {
            "name": "Muhammadaziz Erkinov",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "muhammadaziz-erkinov"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "hrc",
        "name": "HRC",
        "fullName": "Human Rights Council",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [
          {
            "name": "Imran Vakhidov",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "imran-vakhidov"
          },
          {
            "name": "Iskandar Asadullaev",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "iskandar-asadullaev"
          },
          {
            "name": "Isfandiyor Asadullayev",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "isfandiyor-asadullayev"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "ga",
        "name": "GA",
        "fullName": "General Assembly",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [
          {
            "name": "Azizbek Toirov",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "azizbek-toirov"
          },
          {
            "name": "Akhmadjon Akhadjonov",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "akhmadjon-akhadjonov"
          },
          {
            "name": "Bekhruz Tadjiyev",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "bekhruz-tadjiyev"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "sc-ru",
        "name": "СБ ООН",
        "fullName": "Совет Безопасности ООН",
        "agenda": [],
        "level": null,
        "language": "Русский",
        "seats": null,
        "chairs": [
          {
            "name": "Asal Shukurova",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "asal-shukurova"
          },
          {
            "name": "Nodirhuja Abrorkhujaev",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "nodirhuja-abrorkhujaev"
          },
          {
            "name": "Nazira Akhmedova",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "nazira-akhmedova"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      }
    ],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "fm-mun-2027",
    "name": "FM MUN",
    "shortName": "FM MUN",
    "edition": "2027",
    "startDate": "2027-02-07",
    "endDate": "2027-02-07",
    "city": "",
    "venue": "",
    "format": "offline",
    "price": "110 000 сум",
    "free": false,
    "regDeadline": null,
    "regUrl": "https://docs.google.com/forms/d/e/1FAIpQLSf4Jl2KIZEtke8EL8qp3d4FyuWNv1v9a9lQJx0f7ufTs2CuXQ/viewform",
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "FM MUN 2027 — 7 февраля 2027 года, регистрация через Google-форму. На выбор 6 комитетов: UNCSW, HRC, UNICEF, Генеральная Ассамблея ООН, UNESCO и UNODC. Взнос — 110 000 сум, не возвращается; в форме возрастные группы 12–16, 16–18 и 18+.",
    "descriptionUz": "FM MUN 2027 — 2027-yil 7-fevral, ro‘yxatdan o‘tish Google-forma orqali. Tanlov uchun 6 ta qo‘mita: UNCSW, HRC, UNICEF, BMT Bosh Assambleyasi, UNESCO va UNODC. Badall — 110 000 so‘m, qaytarilmaydi; formada 12–16, 16–18 va 18+ yosh guruhlari mavjud.",
    "descriptionEn": "FM MUN 2027 — February 7, 2027, registration via Google Form. Choice of 6 committees: UNCSW, HRC, UNICEF, UN General Assembly, UNESCO and UNODC. Fee — 110,000 UZS, non-refundable; the form includes age groups 12–16, 16–18 and 18+.",
    "cover": null,
    "logo": "/muns/logos/fm-mun-2027.webp",
    "brandColor": "#1d3a78",
    "committees": [
      {
        "id": "uncsw",
        "name": "UNCSW",
        "fullName": "UN Commission on the Status of Women",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "hrc",
        "name": "HRC",
        "fullName": "Human Rights Council",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unicef",
        "name": "UNICEF",
        "fullName": "",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "ga",
        "name": "ГА ООН",
        "fullName": "Генеральная Ассамблея ООН",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unesco",
        "name": "UNESCO",
        "fullName": "",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unodc",
        "name": "UNODC",
        "fullName": "United Nations Office on Drugs and Crime",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      }
    ],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "musxaya-mun-2027",
    "name": "MUSxAYA MUN",
    "shortName": "MUSxAYA MUN",
    "edition": "2027",
    "startDate": "2027-02-13",
    "endDate": "2027-02-14",
    "city": "Ташкент",
    "venue": "Millat Umidi School",
    "format": "offline",
    "price": "130 000 сум (за два дня)",
    "free": false,
    "regDeadline": "2027-02-10",
    "regUrl": "https://docs.google.com/forms/d/e/1FAIpQLSdJl_n4_zboJiG5sJvS9wjttK6Jw3Qb4CUyFqIxJWw4s9i_QA/viewform",
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "MUSxAYA MUN — двухдневная модель ООН 13–14 февраля 2027 года в Millat Umidi School (Ташкент). Взнос 130 000 сум — за оба дня, не возвращается; в него входят набор делегата (блокнот, ручки, бейдж) и питание: обед и кофе-брейки. Выступят приглашённые спикеры. Заявки — до 10 февраля 2027 года: в форме ранжируют 6 комитетов и называют 1–5 желаемых стран.",
    "descriptionUz": "MUSxAYA MUN — 2027-yil 13–14-fevral kunlari Millat Umidi School (Toshkent) da bo‘lib o‘tadigan ikki kunlik BMT modeli. Badal har ikkala kun uchun 130 000 so‘mni tashkil etadi va qaytarilmaydi; unga delegat to‘plami (bloknot, ruchkalar, beydj) hamda ovqatlanish: tushlik va kofe-breyklar kiradi. Taklif etilgan spikerlar so‘zga chiqishadi. Arizalar — 2027-yil 10-fevralgacha: formada 6 ta qo‘mita ustuvorlik bo‘yicha tanlanadi va 1–5 ta istalgan mamlakat ko‘rsatiladi.",
    "descriptionEn": "MUSxAYA MUN is a two-day Model UN conference taking place on February 13–14, 2027, at Millat Umidi School (Tashkent). The fee is 130,000 sum for both days and is non-refundable; it includes a delegate kit (notepad, pens, badge) and meals: lunch and coffee breaks. Guest speakers will perform. Applications are open until February 10, 2027: in the form, applicants rank 6 committees and list 1–5 desired countries.",
    "cover": null,
    "logo": "/muns/logos/musxaya-mun-2027.webp",
    "brandColor": "#0b55a3",
    "committees": [
      {
        "id": "unhrc",
        "name": "UNHRC",
        "fullName": "UN Human Rights Council",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unsc",
        "name": "UNSC",
        "fullName": "UN Security Council",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "ga",
        "name": "ГА ООН",
        "fullName": "Генеральная Ассамблея ООН",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "un-women",
        "name": "UN Women",
        "fullName": "",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unhsc",
        "name": "UNHSC",
        "fullName": "",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "icj",
        "name": "ICJ",
        "fullName": "International Court of Justice",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [],
        "studyGuide": null,
        "description": "",
        "closed": false
      }
    ],
    "team": [],
    "schedule": [],
    "awards": "Сертификат каждому участнику, специальные награды лучшим делегатам",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "sis-mun-2027",
    "name": "SIS MUN",
    "shortName": "SIS MUN",
    "edition": "2027",
    "startDate": "2027-03-14",
    "endDate": "2027-03-14",
    "city": "",
    "venue": "Singapore International School",
    "format": "offline",
    "price": "",
    "free": false,
    "regDeadline": null,
    "regUrl": null,
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "SIS MUN — 14 марта 2027 года. Регистрация пока не открыта.",
    "descriptionUz": "SIS MUN — 2027-yil 14-mart. Ro‘yxatdan o‘tish hali ochilmagan.",
    "descriptionEn": "SIS MUN — March 14, 2027. Registration is not open yet.",
    "cover": null,
    "logo": "/muns/logos/sis-mun-2027.webp",
    "brandColor": "#8c1a1a",
    "committees": [
      {
        "id": "sc",
        "name": "SC",
        "fullName": "Security Council",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [
          {
            "name": "Eldor Sultonov",
            "role": "Chair",
            "photo": "/muns/people/evr/eldor-sultonov.webp",
            "bio": "",
            "personId": "eldor-sultonov"
          },
          {
            "name": "Hojiakbar Nurullayev",
            "role": "Chair",
            "photo": "/muns/people/ttpu/khojiakbar-nurullayev.webp",
            "bio": "",
            "personId": "hojiakbar-nurullaev"
          },
          {
            "name": "Zuhriddin Shavkatxo‘jayev",
            "role": "Chair",
            "photo": "/muns/people/sehriyo/zuhriddin-shavkatxojaev.webp",
            "bio": "",
            "personId": "zuhriddin-shavkatxojaev"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "hrc",
        "name": "HRC",
        "fullName": "Human Rights Council",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [
          {
            "name": "Iskandar Asadullayev",
            "role": "Chair",
            "photo": "/muns/people/evr/iskandar-asadullaev.webp",
            "bio": "",
            "personId": "iskandar-asadullaev"
          },
          {
            "name": "Isfandiyor Asadullayev",
            "role": "Chair",
            "photo": "/muns/people/evr/isfandiyor-sworz.webp",
            "bio": "",
            "personId": "isfandiyor-asadullayev"
          },
          {
            "name": "Saidfotih",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "saidfotih"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "uncsw",
        "name": "UNCSW",
        "fullName": "UN Commission on the Status of Women",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [
          {
            "name": "Muhammadaziz Erkinov",
            "role": "Chair",
            "photo": "/muns/people/sif/muhammadaziz-erkinov.webp",
            "bio": "",
            "personId": "muhammadaziz-erkinov"
          },
          {
            "name": "Azim Rasulev",
            "role": "Chair",
            "photo": "/muns/people/evr/azimjon-rasulev.webp",
            "bio": "",
            "personId": "azimjon-rasulev"
          },
          {
            "name": "Sharif Mirzayev",
            "role": "Chair",
            "photo": "/muns/people/yis/sharif-mirzayev.webp",
            "bio": "",
            "personId": "sharif-mirzayev"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "unodc",
        "name": "UNODC",
        "fullName": "UN Office on Drugs and Crime",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [
          {
            "name": "Akhmadjon Akhadjonov",
            "role": "Chair",
            "photo": "/muns/people/sif/akhmadjon-akhadjonov.webp",
            "bio": "",
            "personId": "akhmadjon-akhadjonov"
          },
          {
            "name": "Tokhirjon Akhmedov",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "tokhirjon-akhmedov"
          },
          {
            "name": "Bekhruz Tadjiyev",
            "role": "Chair",
            "photo": "/muns/people/sis/bekhruz-tadjiyev.webp",
            "bio": "",
            "personId": "bekhruz-tadjiyev"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      },
      {
        "id": "hsc",
        "name": "HSC",
        "fullName": "Historical Security Council",
        "agenda": [],
        "level": null,
        "language": "",
        "seats": null,
        "chairs": [
          {
            "name": "Ahmadjon Mahmudov",
            "role": "Chair",
            "photo": null,
            "bio": "",
            "personId": "ahmadjon-mahmudov"
          },
          {
            "name": "Azizbek Saidov",
            "role": "Chair",
            "photo": "/muns/people/sehriyo/azizbek-saidov.webp",
            "bio": "",
            "personId": "azizbek-saidov"
          }
        ],
        "studyGuide": null,
        "description": "",
        "closed": false
      }
    ],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "timun-2027",
    "name": "TIMUN 2027",
    "shortName": "TIMUN",
    "edition": "2027",
    "startDate": "2027-05-14",
    "endDate": "2027-05-16",
    "city": "Ташкент",
    "venue": "",
    "format": "offline",
    "price": "",
    "free": true,
    "regDeadline": null,
    "regUrl": null,
    "eventId": null,
    "organizer": "Westminster International University in Tashkent (WIUT)",
    "website": "https://timun.wiut.uz/",
    "telegram": "timun_conference",
    "instagram": "timun_conference",
    "language": "",
    "level": null,
    "description": "TIMUN (Tashkent International Model United Nations) — ежегодная конференция, которую проводит Westminster International University in Tashkent (WIUT). TIMUN 2027 пройдёт 14–16 мая 2027 года. Регистрация пока не открыта; на сайте пока материалы TIMUN 2025.",
    "descriptionUz": "TIMUN (Tashkent International Model United Nations) — Westminster International University in Tashkent (WIUT) tomonidan o‘tkaziladigan har yilgi konferensiya. TIMUN 2027 2027-yil 14–16-may kunlari bo‘lib o‘tadi. Ro‘yxatdan o‘tish hali ochilmagan; saytda hozircha TIMUN 2025 materiallari joylashtirilgan.",
    "descriptionEn": "TIMUN (Tashkent International Model United Nations) is an annual conference hosted by Westminster International University in Tashkent (WIUT). TIMUN 2027 will take place on May 14–16, 2027. Registration is not open yet; the website currently features TIMUN 2025 materials.",
    "cover": null,
    "logo": "/muns/logos/timun-2027.webp",
    "brandColor": "#1b8ad3",
    "committees": [],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "newuu-mun-2027",
    "name": "NewUU MUN",
    "shortName": "NewUU MUN",
    "edition": "",
    "startDate": null,
    "endDate": null,
    "city": "",
    "venue": "",
    "format": "offline",
    "price": "",
    "free": false,
    "regDeadline": null,
    "regUrl": null,
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "Планируется: февраль 2027. Дата пока не объявлена.",
    "descriptionUz": "Rejalashtirilgan: 2027-yil fevral. Sana hozircha e’lon qilinmagan.",
    "descriptionEn": "Planned: February 2027. Date has not been announced yet.",
    "cover": null,
    "logo": null,
    "brandColor": null,
    "committees": [],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "tsuos-mun-2027",
    "name": "TSUOS MUN",
    "shortName": "TSUOS MUN",
    "edition": "",
    "startDate": null,
    "endDate": null,
    "city": "",
    "venue": "",
    "format": "offline",
    "price": "",
    "free": false,
    "regDeadline": null,
    "regUrl": null,
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "Планируется. Дата пока не объявлена.",
    "descriptionUz": "Rejalashtirilmoqda. Sana hali e'lon qilinmagan.",
    "descriptionEn": "Planned. The date has not been announced yet.",
    "cover": null,
    "logo": null,
    "brandColor": null,
    "committees": [],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "va-mun-2027",
    "name": "VA MUN",
    "shortName": "VA MUN",
    "edition": "",
    "startDate": null,
    "endDate": null,
    "city": "",
    "venue": "",
    "format": "offline",
    "price": "",
    "free": false,
    "regDeadline": null,
    "regUrl": null,
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "Планируется: февраль 2027. Дата пока не объявлена.",
    "descriptionUz": "Rejalashtirilgan: 2027-yil fevral. Sana hali e'lon qilinmagan.",
    "descriptionEn": "Planned: February 2027. The date has not been announced yet.",
    "cover": null,
    "logo": null,
    "brandColor": null,
    "committees": [],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "emu-mun-2027",
    "name": "EMU MUN",
    "shortName": "EMU MUN",
    "edition": "",
    "startDate": null,
    "endDate": null,
    "city": "",
    "venue": "",
    "format": "offline",
    "price": "",
    "free": false,
    "regDeadline": null,
    "regUrl": null,
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "Планируется: февраль 2027. Дата пока не объявлена.",
    "descriptionUz": "Rejalashtirilgan: 2027-yil fevral. Sana hozircha e’lon qilinmagan.",
    "descriptionEn": "Planned: February 2027. The date has not been announced yet.",
    "cover": null,
    "logo": null,
    "brandColor": null,
    "committees": [],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "harvard-mun-workshop-tashkent",
    "name": "Harvard Model UN Workshop in Tashkent",
    "shortName": "HMUN Workshop",
    "edition": "",
    "startDate": null,
    "endDate": null,
    "city": "Ташкент",
    "venue": "",
    "format": "offline",
    "price": "",
    "free": false,
    "regDeadline": null,
    "regUrl": null,
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "Планируется. Дата пока не объявлена.",
    "descriptionUz": "Rejalashtirilmoqda. Sana hali e'lon qilinmagan.",
    "descriptionEn": "Planned. The date has not been announced yet.",
    "cover": null,
    "logo": null,
    "brandColor": null,
    "committees": [],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  },
  {
    "id": "aluwed-mun-2027",
    "name": "ALUWED MUN",
    "shortName": "ALUWED MUN",
    "edition": "",
    "startDate": null,
    "endDate": null,
    "city": "",
    "venue": "",
    "format": "offline",
    "price": "",
    "free": false,
    "regDeadline": null,
    "regUrl": null,
    "eventId": null,
    "organizer": "",
    "website": null,
    "telegram": null,
    "instagram": null,
    "language": "",
    "level": null,
    "description": "Планируется: весна 2027. Дата пока не объявлена.",
    "descriptionUz": "Rejalashtirilgan: 2027-yil bahori. Sana hali e’lon qilinmagan.",
    "descriptionEn": "Planned: spring 2027. Date not yet announced.",
    "cover": null,
    "logo": null,
    "brandColor": null,
    "committees": [],
    "team": [],
    "schedule": [],
    "awards": "",
    "published": true,
    "chairsTba": false,
    "docs": []
  }
];
