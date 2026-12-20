// Оқу каталогы және рөлдер: қосымша (app.js) мен демо-режим (demo.js) ортақ пайдаланады.
export const ROLES = { student: "Студент", master: "Магистрант / PhD", faculty: "Оқытушы", librarian: "Кітапханашы" };
export const ALL = ["student", "master", "faculty", "librarian"];
export const ADV = ["master", "faculty", "librarian"];
export const KIND = { journal: "Журнал", book: "Кітап", db: "Дерекқор" };
export const CATALOG = [
  { id: "compsec", kind: "journal", title: "Computers & Security", by: "Elsevier", year: "1982–2026 шығарылымдары", c1: "#0d5c63", c2: "#0a3d42", roles: ALL,
    desc: "Ақпаратты қорғау туралы рецензияланатын журнал: қолжетімділікті басқару, басып кіруді анықтау, криптография, қауіпсіздік саясаты." },
  { id: "ieeesp", kind: "journal", title: "IEEE Security & Privacy", by: "IEEE Computer Society", year: "2003–2026 шығарылымдары", c1: "#1f4fff", c2: "#122f99", roles: ALL,
    desc: "Практиктер мен зерттеушілерге арналған журнал: шабуылдар, қорғау, құпиялылық, қауіпсіз әзірлеу." },
  { id: "jcyber", kind: "journal", title: "Journal of Cybersecurity", by: "Oxford University Press", year: "2015–2026 шығарылымдары", c1: "#3b2a6b", c2: "#241845", roles: ALL,
    desc: "Пәнаралық журнал: киберқауіпсіздіктің технологиялары, құқығы, экономикасы және саясаты." },
  { id: "acmcs", kind: "journal", title: "ACM Computing Surveys", by: "ACM", year: "1969–2026 шығарылымдары", c1: "#8a4b0f", c2: "#5c3109", roles: ALL,
    desc: "Информатиканың барлық бағыттары бойынша шолу мақалалары, курстық және дипломдық жұмыстағы әдебиет шолуына ыңғайлы." },
  { id: "anderson", kind: "book", title: "Security Engineering", by: "Ross Anderson · Wiley", year: "3-бас., 2020", c1: "#6e1a2a", c2: "#45101a", roles: ALL,
    desc: "Сенімді жүйелер құру туралы классикалық оқулық: пайдаланушылар психологиясынан бастап хаттамалар мен қолжетімділікті бақылауға дейін." },
  { id: "stallings", kind: "book", title: "Computer Security: Principles and Practice", by: "W. Stallings, L. Brown · Pearson", year: "5-бас.", c1: "#0f7a4a", c2: "#09502f", roles: ALL,
    desc: "Компьютерлік қауіпсіздіктің базалық курсы: аутентификация, қолжетімділікті басқару, зиянды БҚ, аудит." },
  { id: "katz", kind: "book", title: "Introduction to Modern Cryptography", by: "J. Katz, Y. Lindell · CRC Press", year: "3-бас.", c1: "#2e3b4e", c2: "#1a2230", roles: ALL,
    desc: "Қазіргі криптографияға қатаң кіріспе: анықтамалар, дәлелдемелер, шифрлау және қолтаңба схемалары." },
  { id: "sciencedirect", kind: "db", title: "ScienceDirect", by: "Elsevier", year: "толық мәтінді платформа", c1: "#c0501f", c2: "#8a3410", roles: ALL,
    desc: "Жаратылыстану, техникалық және әлеуметтік ғылымдар бойынша мыңдаған Elsevier журналдары мен кітаптары бар платформа." },
  { id: "springer", kind: "db", title: "SpringerLink", by: "Springer Nature", year: "журналдар, кітаптар, хаттамалар", c1: "#1d6f8c", c2: "#124a5e", roles: ALL,
    desc: "Springer журналдары, кітаптары және конференция материалдары, соның ішінде Lecture Notes in Computer Science сериясы." },
  { id: "ieee", kind: "db", title: "IEEE Xplore", by: "IEEE", year: "мақалалар мен стандарттар", c1: "#00629b", c2: "#003f63", roles: ALL,
    desc: "IEEE мақалалары, конференция материалдары және электроника, байланыс пен IT бойынша техникалық стандарттар." },
  { id: "scopus", kind: "db", title: "Scopus", by: "Elsevier", year: "реферативтік база", c1: "#a3302a", c2: "#6e1d19", roles: ADV,
    desc: "Реферативтік база және наукометрия: Хирш индексі, дәйексөздер, авторлар бойынша іздеу. Магистранттар мен оқытушыларға." },
  { id: "patents", kind: "db", title: "Патенттік база", by: "университет лицензиясы", year: "әлемдік патенттер", c1: "#4a4a4a", c2: "#2a2a2a", roles: ADV,
    desc: "Ғылыми жобалар үшін патенттер мен патенттік аналитиканы іздеу. Магистранттар мен оқытушыларға." }
];

