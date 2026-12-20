// Кітапхана: демо-режим. Firebase-сіз, барлық деректер осы браузерде жасалады.
// Мақсаты: қорғауда рөлдер айырмасын, шабуылдарды және бақылау орталығын бірнеше басумен көрсету.
import { ROLES, KIND, CATALOG } from "./catalog.js";
import { barChart, hbars, worldMap, downloadCSV, initTheme, countUp, num } from "./viz.js";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pick = a => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
initTheme($("themeBtn"));

function toast(t) { const e = $("toast"); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 3800); }

// ---------- Қалалар ----------
const CITY = {
  "Алматы": { lon: 76.9, lat: 43.25 }, "Астана": { lon: 71.45, lat: 51.15 }, "Шымкент": { lon: 69.6, lat: 42.3 },
  "Қарағанды": { lon: 73.1, lat: 49.8 }, "Ақтөбе": { lon: 57.2, lat: 50.3 }, "Мәскеу": { lon: 37.6, lat: 55.75 },
  "Франкфурт": { lon: 8.7, lat: 50.1 }, "Лагос": { lon: 3.4, lat: 6.45 }, "Ташкент": { lon: 69.2, lat: 41.3 },
  "Сан-Паулу": { lon: -46.6, lat: -23.55 }, "Нью-Йорк": { lon: -74.0, lat: 40.7 }, "Шанхай": { lon: 121.5, lat: 31.2 }
};
const HOME = ["Алматы", "Алматы", "Алматы", "Алматы", "Астана", "Астана", "Астана", "Шымкент", "Қарағанды", "Ақтөбе"];
const DEVICES = ["Windows, Chrome", "macOS, Safari", "Android, Chrome", "iOS, Safari", "Windows, Edge", "Linux, Firefox"];
const km = (a, b) => { const R = 6371, r = x => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon); return Math.round(2 * R * Math.asin(Math.sqrt(Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2))); };

// ---------- Пайдаланушылар ----------
const PERSONAS = {
  student: { name: "Айгерім Сейтқали", email: "a.seitkali@demo.kz", city: "Алматы", device: "Windows, Chrome" },
  master: { name: "Нұрлан Әбенов", email: "n.abenov@demo.kz", city: "Астана", device: "macOS, Safari" },
  faculty: { name: "Гүлнар Омарова", email: "g.omarova@demo.kz", city: "Алматы", device: "Windows, Edge" },
  librarian: { name: "Бауыржан Есімов", email: "b.yessimov@demo.kz", city: "Алматы", device: "Windows, Chrome" }
};
const FIRST = ["Аружан", "Ерасыл", "Дана", "Алихан", "Мадина", "Темірлан", "Әсел", "Нұрсұлтан", "Жансая", "Ернар", "Томирис", "Арман", "Камила", "Санжар", "Әйгерім", "Дәулет", "Інжу", "Бекзат", "Аяулым", "Ғалым", "Меруерт", "Рустем", "Сабина", "Олжас", "Динара", "Асқар", "Лаура", "Мейіржан", "Назерке", "Әлішер", "Гүлнұр", "Ильяс", "Айым", "Жандос", "Салтанат", "Мирас"];
const LAST = ["Қасымов", "Серікова", "Жұмабаев", "Тоқтарова", "Сәрсенбаев", "Нұрланова", "Бекова", "Оспанов", "Ахметова", "Ермеков", "Байжанова", "Мұратов"];
const translit = s => s.toLowerCase().replace(/[а-яәғқңөұүһіё]/g, c => ({ а: "a", ә: "a", б: "b", в: "v", г: "g", ғ: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "i", к: "k", қ: "k", л: "l", м: "m", н: "n", ң: "n", о: "o", ө: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ұ: "u", ү: "u", ф: "f", х: "h", һ: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sh", ы: "y", і: "i", э: "e", ю: "yu", я: "ya" }[c] || ""));
const USERS = Object.entries(PERSONAS).map(([role, p]) => ({ ...p, role, status: "active", blocked: false }));
FIRST.forEach((f, i) => {
  const l = LAST[i % LAST.length], role = i < 26 ? "student" : i < 31 ? "master" : "faculty";
  USERS.push({ name: `${f} ${l}`, email: `${translit(f)}.${translit(l[0])}${i}@demo.kz`, role, status: "active", blocked: false, city: pick(HOME), device: pick(DEVICES) });
});
const VICTIM = USERS[0];
const byEmail = e => USERS.find(u => u.email === e);

// ---------- Оқиғалар қоймасы ----------
const EV = {
  login: ["Кіру", "ev-ok", 0], "login-fail": ["Сәтсіз кіру", "ev-warn", 2], open: ["Ресурс ашылды", "", 1], download: ["PDF жүктелді", "", 1],
  denied: ["Тыйым салынды", "ev-bad", 2], "device-pending": ["Жаңа құрылғы: растауды күтеді", "ev-warn", 2], "device-revoked": ["Құрылғы бұғатталды", "ev-bad", 2],
  "not-me": ["«Бұл мен емеспін»", "ev-bad", 2], locked: ["Аккаунт уақытша бұғатталды", "ev-bad", 2], "session-ended": ["Сеанс аяқталды", "ev-warn", 2],
  suspended: ["Сеанс тоқтатылды", "ev-bad", 2], "step-up": ["Қосымша растау сұралды", "ev-warn", 2]
};
let EVENTS = [], ALERTS = [], seq = 0, ARCS = [];
function addEvent(u, type, extra = {}, t = Date.now()) {
  const e = { id: ++seq, t, email: u.email, name: u.name, role: u.role, type, resource: "", city: u.city, device: u.device, ...extra };
  EVENTS.unshift(e); if (EVENTS.length > 3000) EVENTS.pop();
  return e;
}
function addAlert(u, score, rules, action, extra = {}) {
  const a = { id: ++seq, t: Date.now(), email: u.email, name: u.name, score, rules, action, city: extra.city || u.city };
  ALERTS.unshift(a); return a;
}

// 24 сағаттық тарих: күндіз белсенді, түнде тыныш
(function seed() {
  const now = Date.now();
  for (let h = 23; h >= 0; h--) {
    const hour = new Date(now - h * 3600000).getHours();
    const n = hour < 7 ? rnd(1, 4) : hour < 9 ? rnd(6, 12) : hour < 19 ? rnd(14, 30) : rnd(6, 14);
    for (let i = 0; i < n; i++) normalEvent(now - h * 3600000 - rnd(0, 3599) * 1000);
  }
  const s = USERS[9], b = USERS[14], c = USERS[20];
  ALERTS.push(
    { id: ++seq, t: now - 2.5 * 3600000, email: s.email, name: s.name, score: 80, rules: ["Жүктеу көлемі", "Бот ырғағы"], action: "Сеанс 15 минутқа тоқтатылды", city: s.city },
    { id: ++seq, t: now - 7 * 3600000, email: b.email, name: b.name, score: 50, rules: ["Бір мезгілдегі сеанстар"], action: "Артық сеанстар аяқталды", city: b.city },
    { id: ++seq, t: now - 15 * 3600000, email: c.email, name: c.name, score: 40, rules: ["Құпиясөзді іріктеу"], action: "Аккаунт 15 минутқа бұғатталды", city: "Лагос" }
  );
  for (let i = 0; i < 5; i++) addEvent(c, "login-fail", { city: "Лагос", device: "Linux, curl" }, now - 15 * 3600000 - i * 4000);
  EVENTS.sort((a, b) => b.t - a.t);
})();

function normalEvent(t = Date.now()) {
  const u = pick(USERS.slice(4));
  if (u.status !== "active") { if (Math.random() < .3) addEvent(u, "denied", { resource: pick(CATALOG).id, note: "мәртебесі «шықты»" }, t); return; }
  const r = Math.random();
  const allowed = CATALOG.filter(c => c.roles.includes(u.role));
  if (r < .25) addEvent(u, "login", {}, t);
  else if (r < .63) addEvent(u, "open", { resource: pick(allowed).id }, t);
  else if (r < .94) addEvent(u, "download", { resource: pick(allowed).id }, t);
  else if (r < .985) addEvent(u, "login-fail", {}, t);
  else { const lockedRes = CATALOG.filter(c => !c.roles.includes(u.role)); if (lockedRes.length) addEvent(u, "denied", { resource: pick(lockedRes).id, note: "рөл рұқсат бермейді" }, t); }
}

// ---------- Рөл ауыстыру ----------
let me = USERS.find(u => u.role === "student");
function renderRoles() {
  $("roles").innerHTML = Object.keys(PERSONAS).map(r => {
    const p = PERSONAS[r];
    return `<button class="rolecard ${me.role === r ? "on" : ""}" data-role="${r}" role="radio" aria-checked="${me.role === r}" type="button">
      <img src="img/icons/${{ student: "key", master: "document", faculty: "role", librarian: "shield" }[r]}.webp" alt="" width="40" height="40">
      <span><b>${ROLES[r]}</b><small>${esc(p.name)}</small></span></button>`;
  }).join("");
  $("who").innerHTML = `<span class="pill">${esc(me.name)}</span><span class="pill">${ROLES[me.role]}</span>`;
  $("admTab").innerHTML = me.role === "librarian" ? "Бақылау орталығы" : "Бақылау орталығы <span aria-hidden=\"true\">🔒</span>";
}
$("roles").addEventListener("click", e => {
  const b = e.target.closest("[data-role]"); if (!b || b.dataset.role === me.role) return;
  me = USERS.find(u => u.role === b.dataset.role);
  addEvent(me, "login");
  renderRoles(); renderCatalog(); renderMatrix();
  if (me.role !== "librarian" && !$("dAdm").hidden) openTab("dCat");
  toast(`${me.name} ретінде кірдіңіз: ${ROLES[me.role]}`);
});

// ---------- Қойындылар ----------
function openTab(t) {
  if (t === "dAdm" && me.role !== "librarian") {
    addEvent(me, "denied", { note: "бақылау орталығы: тек кітапханашы" });
    toast("Тыйым салынды: бақылау орталығы тек кітапханашыға ашық. Әрекет журналға жазылды.");
    return;
  }
  document.querySelectorAll(".tabs.big button").forEach(x => x.classList.toggle("on", x.dataset.t === t));
  document.querySelectorAll(".pane").forEach(p => p.hidden = p.id !== t);
  if (t === "dAdm") renderDash(true);
}
document.querySelector(".tabs.big").addEventListener("click", e => { const b = e.target.closest("[data-t]"); if (b) openTab(b.dataset.t); });

// ---------- Каталог ----------
function cover(r) {
  return `<div class="cover ${r.kind}" style="background:linear-gradient(160deg,${r.c1},${r.c2})">${r.roles.includes(me.role) ? "" : `<span class="lock">магистранттар мен оқытушыларға</span>`}<div class="ct">${esc(r.title)}</div><div class="cs">${esc(r.by)}</div></div>`;
}
function renderCatalog() {
  $("catalog").innerHTML = CATALOG.map(r => {
    const ok = r.roles.includes(me.role);
    return `<article class="res ${ok ? "" : "locked"}">${cover(r)}<div class="body"><span class="kind">${KIND[r.kind]} · ${esc(r.year)}</span><h3>${esc(r.title)}</h3><span class="meta">${esc(r.by)}</span>
      <span class="lic ${ok ? "yes" : "no"}">${ok ? "Университет лицензиясы бойынша қолжетімді" : `«${ROLES[me.role]}» рөліне қолжетімсіз`}</span>
      <div class="acts"><button class="btn sec" data-a="open" data-id="${r.id}" type="button">Ашу</button><button class="btn" data-a="download" data-id="${r.id}" type="button">Жүктеу</button></div></div></article>`;
  }).join("");
}
$("catalog").addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const r = CATALOG.find(c => c.id === b.dataset.id);
  if (!r.roles.includes(me.role)) { addEvent(me, "denied", { resource: r.id, note: "рөл рұқсат бермейді" }); toast(`Тыйым салынды: «${ROLES[me.role]}» рөлінің лицензиясы ${r.title} ресурсына кірмейді.`); return; }
  addEvent(me, b.dataset.a, { resource: r.id });
  toast(b.dataset.a === "open" ? `${r.title} ашылды. Бетте су белгісі: ${me.email}` : `${r.title} су белгісімен жүктелді, оқиға журналға жазылды`);
});
function renderMatrix() {
  const roles = Object.keys(ROLES);
  $("matrix").innerHTML = `<thead><tr><th>Ресурс</th>${roles.map(r => `<th class="${r === me.role ? "cur" : ""}">${ROLES[r]}</th>`).join("")}</tr></thead><tbody>`
    + CATALOG.map(c => `<tr><td>${esc(c.title)}</td>${roles.map(r => `<td class="${r === me.role ? "cur" : ""}">${c.roles.includes(r) ? `<span class="yes">✓</span>` : `<span class="no">✕</span>`}</td>`).join("")}</tr>`).join("")
    + `<tr><td><b>Бақылау орталығы, журнал, пайдаланушыларды басқару</b></td>${roles.map(r => `<td class="${r === me.role ? "cur" : ""}">${r === "librarian" ? `<span class="yes">✓</span>` : `<span class="no">✕</span>`}</td>`).join("")}</tr></tbody>`;
}

// ---------- Шабуылдар ----------
const ATTACKS = [
  { id: "brute", icon: "key", title: "Құпиясөзді іріктеу", sub: "Лагостағы бот Айгерімнің құпиясөзін таңдайды", run: atkBrute },
  { id: "travel", icon: "analytics", title: "Мүмкін емес саяхат", sub: "Алматыдан кіргеннен кейін 20 минуттан соң Франкфурттан кіру", run: atkTravel },
  { id: "stolen", icon: "phone", title: "Ұрланған құпиясөз", sub: "Бөтен адам дұрыс құпиясөзбен жаңа құрылғыдан кіреді", run: atkStolen },
  { id: "bot", icon: "bot", title: "Жаппай жүктеу", sub: "Скрипт 60 PDF-ті секундына екі реттен жүктейді", run: atkBot },
  { id: "share", icon: "role", title: "Ортақ логин", sub: "Бір аккаунтпен төрт қаладан бір мезгілде кіру", run: atkShare }
];
let running = false, score = 0;
$("atkList").innerHTML = ATTACKS.map(a => `<button class="atkbtn" data-atk="${a.id}" type="button"><img src="img/icons/${a.icon}.webp" alt="" width="40" height="40"><span><b>${a.title}</b><small>${a.sub}</small></span><i class="done" aria-hidden="true"></i></button>`).join("");
$("atkList").addEventListener("click", e => { const b = e.target.closest("[data-atk]"); if (b) runAttack(b.dataset.atk); });
$("runAll").onclick = async () => { for (const a of ATTACKS) { if (!(await runAttack(a.id))) break; await sleep(1200); } };

function setScore(v) {
  score = Math.min(100, v);
  countUp($("score"), score);
  $("marker").style.left = `calc(${score}% - 2px)`;
  $("score").style.color = score >= 70 ? "var(--bad)" : score >= 40 ? "var(--warn)" : "var(--ok)";
}
function line(text, kind = "") {
  const li = document.createElement("li"); li.className = kind;
  const d = new Date(); li.innerHTML = `<time>${d.toLocaleTimeString("kk-KZ")}</time><span>${text}</span>`;
  $("term").append(li); $("term").scrollTop = $("term").scrollHeight;
}
async function runAttack(id) {
  if (running) return false;
  const a = ATTACKS.find(x => x.id === id);
  running = true;
  document.querySelectorAll(".atkbtn, #runAll").forEach(b => b.disabled = true);
  document.querySelectorAll(".atkbtn").forEach(b => b.classList.toggle("on", b.dataset.atk === id));
  $("atkTitle").textContent = a.title; $("atkState").textContent = "жүріп жатыр"; $("atkState").className = "state run";
  $("term").innerHTML = ""; $("atkResult").hidden = true; setScore(0);
  VICTIM.blocked = false;
  try {
    const res = await a.run();
    $("atkState").textContent = "тоқтатылды"; $("atkState").className = "state ok";
    $("atkResult").innerHTML = `<b>Нәтиже:</b> ${res}<div class="acts"><button class="btn sec auto" id="goDash" type="button">Бақылау орталығында көру</button></div>`;
    $("atkResult").hidden = false;
    $("goDash").onclick = () => { me = USERS.find(u => u.role === "librarian"); addEvent(me, "login"); renderRoles(); renderCatalog(); renderMatrix(); openTab("dAdm"); window.scrollTo({ top: document.querySelector(".tabs.big").offsetTop - 10, behavior: "smooth" }); };
    document.querySelector(`[data-atk="${id}"]`).classList.add("passed");
  } finally {
    running = false;
    document.querySelectorAll(".atkbtn, #runAll").forEach(b => b.disabled = false);
  }
  return true;
}

async function atkBrute() {
  const at = { city: "Лагос", device: "Linux, python-requests" };
  line("Шабуылдаушы: Лагос, Нигерия · python-requests · ең танымал 10 000 құпиясөз тізімі", "bad");
  const pw = ["123456", "qwerty", "password", "aigerim2004", "Almaty2024"];
  for (let i = 0; i < 5; i++) {
    await sleep(650);
    addEvent(VICTIM, "login-fail", at);
    line(`${i + 1}-әрекет: «${pw[i]}» → қате құпиясөз`, "warn");
    setScore((i + 1) * 8);
  }
  await sleep(700);
  addEvent(VICTIM, "locked", at);
  line("5 сәтсіз әрекеттен кейін Firebase Auth кіруді уақытша бұғаттады (auth/too-many-requests)", "ok");
  setScore(55);
  await sleep(700);
  line("Детектор: «Құпиясөзді іріктеу» ережесі +40, «Бөтен ел» ережесі +15", "warn");
  addAlert(VICTIM, 55, ["Құпиясөзді іріктеу", "Бөтен ел"], "Аккаунт 15 минутқа бұғатталды", at);
  await sleep(600);
  line("Айгерімге хат: «Сіздің аккаунтыңызға құпиясөз таңдау әрекеті болды»", "ok");
  await sleep(500);
  line("Құпиясөз табылса да, Лагостағы құрылғы сенімді емес: ол растауды күтеді", "ok");
  ARCS.push({ from: CITY["Лагос"], to: CITY["Алматы"], t: Date.now() });
  return "құпиясөз табылмады, аккаунт уақытша бұғатталды, кітапханашы дабыл алды.";
}

async function atkTravel() {
  const a = CITY["Алматы"], b = CITY["Франкфурт"], dist = km(a, b), speed = Math.round(dist / (20 / 60));
  addEvent(VICTIM, "login", { city: "Алматы" }, Date.now() - 20 * 60000);
  line("10:00 · Айгерім Алматыдан кірді (әдеттегі құрылғы)", "");
  await sleep(900);
  addEvent(VICTIM, "login", { city: "Франкфурт", device: "Windows, Firefox" });
  line("10:20 · сол аккаунтқа Франкфурттан кіру", "bad");
  setScore(20);
  await sleep(900);
  line(`Арақашықтық ${num(dist)} км, 20 минут → ${num(speed)} км/сағ. Ұшақ 900 км/сағ ұшады.`, "warn");
  setScore(65);
  await sleep(900);
  line("Детектор: «Мүмкін емес саяхат» +50, «Жаңа құрылғы» +25", "warn");
  setScore(75);
  addEvent(VICTIM, "step-up", { city: "Франкфурт", device: "Windows, Firefox" });
  addAlert(VICTIM, 75, ["Мүмкін емес саяхат", "Жаңа құрылғы"], "Қосымша растау сұралды, сеанс тоқтатылды", { city: "Франкфурт" });
  ARCS.push({ from: a, to: b, t: Date.now() });
  await sleep(700);
  line("Франкфурттағы сеанс тоқтатылды: кіруді сенімді құрылғыдан растау керек", "ok");
  return `${num(speed)} км/сағ жылдамдықпен саяхат мүмкін емес, күдікті сеанс тоқтатылды.`;
}

async function atkStolen() {
  const at = { city: "Мәскеу", device: "Windows, Chrome" };
  line("Шабуылдаушы Айгерімнің құпиясөзін фишингтік хат арқылы алды", "bad");
  await sleep(800);
  addEvent(VICTIM, "login", at);
  line("Мәскеу · Windows, Chrome · құпиясөз дұрыс → кіру сәтті", "warn");
  setScore(25);
  await sleep(800);
  addEvent(VICTIM, "device-pending", at);
  line("Бірақ бұл құрылғы бейтаныс: ресурстар жабық, құрылғы растауды күтеді (код 7F3A2C)", "ok");
  await sleep(600);
  line("Айгерімнің сенімді телефонына хабарлама жіберілді…", "");
  const ans = await phoneAsk(`Мәскеу · Windows, Chrome · код 7F3A2C. Бұл сіз бе?`);
  if (ans === "yes") {
    addEvent(VICTIM, "login", { ...at, note: "иесі растады" });
    line("Айгерім «Бұл мен» деп растады: құрылғы сенімді болды", "warn");
    line("Нақты жүйеде бұл жерде кодтарды салыстыру сұралады: код телефонда басқа болса, бұл бөтен адам.", "");
    return "құрылғыны иесінің өзі растады. Қорғаныс шешімді иесіне қалдырады, ол кодты салыстыруы керек.";
  }
  addEvent(VICTIM, "not-me", at);
  addEvent(VICTIM, "device-revoked", at);
  line("Айгерім «Бұл мен емеспін» басты", "bad");
  setScore(70);
  await sleep(600);
  line("Мәскеудегі құрылғы бұғатталды, оның сеансы аяқталды", "ok");
  line("Құпиясөзді ауыстыру хаты жіберілді, кітапханашыға дабыл кетті", "ok");
  addAlert(VICTIM, 70, ["«Бұл мен емеспін»", "Жаңа құрылғы"], "Құрылғы бұғатталды, құпиясөзді ауыстыру сұралды", at);
  ARCS.push({ from: CITY["Мәскеу"], to: CITY["Алматы"], t: Date.now() });
  return "ұрланған құпиясөз жеткіліксіз болды: бөтен құрылғы бір де бір файл ашпай бұғатталды.";
}
function phoneAsk(text) {
  return new Promise(res => {
    const box = $("phone"); $("phText").textContent = text; $("phClock").textContent = new Date().toLocaleTimeString("kk-KZ", { hour: "2-digit", minute: "2-digit" });
    box.hidden = false; let left = 8;
    const tick = () => { $("phAuto").textContent = `Басылмаса, ${left} с кейін «Бұл мен емеспін» өздігінен таңдалады`; };
    tick();
    const iv = setInterval(() => { left--; tick(); if (left <= 0) done("no"); }, 1000);
    function done(v) { clearInterval(iv); box.hidden = true; $("phYes").onclick = $("phNo").onclick = null; res(v); }
    $("phYes").onclick = () => done("yes"); $("phNo").onclick = () => done("no");
  });
}

async function atkBot() {
  line("Скрипт Айгерімнің сеансымен ScienceDirect-тен мақалаларды қатарынан жүктейді", "bad");
  let i = 0, suspended = false;
  for (; i < 60; i++) {
    await sleep(i < 20 ? 110 : 60);
    if (suspended) { addEvent(VICTIM, "denied", { resource: "sciencedirect", note: "сеанс тоқтатылған" }); if (i % 10 === 0) line(`${i + 1}-жүктеу → сервер тыйым салды`, "ok"); continue; }
    addEvent(VICTIM, "download", { resource: "sciencedirect" });
    if (i % 5 === 4) line(`${i + 1} PDF жүктелді`, "warn");
    if (i === 6) { line("Детектор: «Бот ырғағы» +30 (қатарынан 5 жүктеу 2 секундтан жиі)", "warn"); setScore(30); }
    if (i === 15) { line("Детектор: «Жүйелі айналып өту» +20 (бір ресурс қатарынан 15 рет)", "warn"); setScore(50); }
    if (i === 20) {
      line("Детектор: «Жүктеу көлемі» +30 (сағатына 20 PDF шегінен асты)", "warn"); setScore(80);
      addEvent(VICTIM, "suspended", { note: "тәуекел 80" });
      addAlert(VICTIM, 80, ["Бот ырғағы", "Жүйелі айналып өту", "Жүктеу көлемі"], "Сеанс 15 минутқа тоқтатылды");
      line("Тәуекел 80 ≥ 70: сеанс 15 минутқа тоқтатылды, кітапханашыға дабыл", "ok");
      suspended = true;
    }
  }
  line("Барлық жүктелген файлдарда Айгерімнің поштасы бар су белгісі тұр: тарату көзін анықтауға болады", "ok");
  return "21 файлдан кейін бот тоқтатылды, қалған 39 сұрауға сервер тыйым салды.";
}

async function atkShare() {
  const cities = ["Алматы", "Астана", "Шымкент", "Ташкент"];
  line("Айгерім логинін курстастарымен бөлісті", "bad");
  for (const [i, c] of cities.entries()) {
    await sleep(800);
    addEvent(VICTIM, "login", { city: c, device: DEVICES[i] });
    line(`${i + 1}-сеанс: ${c} · ${DEVICES[i]}`, i < 2 ? "" : "warn");
    setScore(i < 2 ? 0 : 25 * (i - 1));
  }
  await sleep(700);
  line("Детектор: «Бір мезгілдегі сеанстар» +25 (4 сеанс, шегі 2), «Құрылғылар саны» +15", "warn");
  setScore(65);
  await sleep(700);
  addEvent(VICTIM, "session-ended", { city: "Шымкент" }); addEvent(VICTIM, "session-ended", { city: "Ташкент" });
  line("Ең жаңа екі сеанс аяқталды, Айгерімге ереже туралы ескерту жіберілді", "ok");
  addAlert(VICTIM, 65, ["Бір мезгілдегі сеанстар", "Құрылғылар саны"], "Артық сеанстар аяқталды, ескерту");
  for (let i = 1; i < cities.length; i++) ARCS.push({ from: CITY["Алматы"], to: CITY[cities[i]], t: Date.now() });
  return "төрт сеанстың екеуі ғана қалды. Пайдаланушы ережесінің 2-тармағы бұзылды: логинді беруге болмайды.";
}

// ---------- Бақылау орталығы ----------
const GROUPS = [["Кіру", "var(--ok)"], ["Ашу және жүктеу", "var(--ox2)"], ["Қауіп белгілері", "var(--bad)"]];
const resName = id => CATALOG.find(c => c.id === id)?.title || "";
const tShort = t => new Date(t).toLocaleTimeString("kk-KZ");
const tFull = t => { const d = new Date(t), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
let feedSeen = null;
function renderDash(force = false) {
  if ($("dAdm").hidden && !force) return;
  const now = Date.now(), day = now - 864e5;
  countUp($("kUsers"), USERS.length);
  countUp($("kOnline"), new Set(EVENTS.filter(e => now - e.t < 15 * 60000).map(e => e.email)).size);
  countUp($("kEvents"), EVENTS.filter(e => e.t > day).length);
  countUp($("kAlerts"), ALERTS.filter(a => a.t > day).length);
  countUp($("kSusp"), USERS.filter(u => u.status !== "active").length + ALERTS.filter(a => now - a.t < 15 * 60000).length);
  const h0 = new Date(now); h0.setMinutes(0, 0, 0);
  const start = h0.getTime() - 23 * 3600000, vals = GROUPS.map(() => Array(24).fill(0));
  EVENTS.forEach(e => { const i = Math.floor((e.t - start) / 3600000); if (i >= 0 && i < 24) vals[EV[e.type]?.[2] ?? 1][i]++; });
  barChart($("chHours"), [...Array(24)].map((_, i) => String(new Date(start + i * 3600000).getHours()).padStart(2, "0") + ":00"), GROUPS.map((g, k) => ({ name: g[0], color: g[1], values: vals[k] })), { every: 4 });
  const cnt = {}; ALERTS.forEach(a => a.rules.forEach(r => cnt[r] = (cnt[r] || 0) + 1));
  hbars($("chRules"), Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label, value })), "var(--bad)");
  // карта: соңғы 24 сағаттағы кірулер
  const pts = {};
  EVENTS.filter(e => e.t > day && ["login", "login-fail", "device-pending", "step-up", "locked"].includes(e.type)).forEach(e => {
    const g = CITY[e.city]; if (!g) return;
    const u = byEmail(e.email), bad = (u && e.city !== u.city && !HOME.includes(e.city)) || e.type === "device-pending" || e.type === "locked";
    const p = pts[e.city] ||= { ...g, city: e.city, n: 0, bad: false }; p.n++; p.bad ||= bad;
  });
  worldMap($("map"), Object.values(pts).map(p => ({ ...p, label: `${p.city}: ${p.n} кіру` })), ARCS.slice(-8));
  // лента
  const items = [...EVENTS.slice(0, 30).map(e => ({ id: "e" + e.id, t: e.t, cls: EV[e.type]?.[1] || "", what: EV[e.type]?.[0] || e.type, sub: `${e.name} · ${resName(e.resource) || e.city}${e.note ? " · " + e.note : ""}` })),
    ...ALERTS.slice(0, 8).map(a => ({ id: "a" + a.id, t: a.t, cls: "ev-bad alert", what: `Дабыл: тәуекел ${a.score}`, sub: `${a.name} · ${a.rules.join(", ")}` }))].sort((a, b) => b.t - a.t).slice(0, 25);
  const fresh = feedSeen ? new Set(items.filter(i => !feedSeen.has(i.id)).map(i => i.id)) : new Set();
  feedSeen = new Set(items.map(i => i.id));
  $("feed").innerHTML = items.map(i => `<li class="${i.cls} ${fresh.has(i.id) ? "new" : ""}"><time>${tShort(i.t)}</time><div><b>${esc(i.what)}</b><span>${esc(i.sub)}</span></div></li>`).join("");
  $("alerts").innerHTML = ALERTS.map(a => `<tr><td>${tShort(a.t)}</td><td>${esc(a.name)}</td><td><b>${a.score}</b></td><td>${esc(a.rules.join(", "))}</td><td>${esc(a.action)}</td></tr>`).join("");
  $("allLog").innerHTML = EVENTS.slice(0, 120).map(e => `<tr><td>${tShort(e.t)}</td><td>${esc(e.name)}</td><td class="${EV[e.type]?.[1] || ""}">${EV[e.type]?.[0] || e.type}${e.note ? `<br><span class="mute small">${esc(e.note)}</span>` : ""}</td><td>${esc(resName(e.resource))}</td><td>${esc(e.city)}, ${esc(e.device)}</td></tr>`).join("");
  if (force || !renderDash.usersDrawn) renderUsers();
}
function renderUsers() {
  renderDash.usersDrawn = true;
  $("users").innerHTML = USERS.map((u, i) => `<tr><td>${esc(u.name)}<br><span class="mute small">${esc(u.email)}</span></td><td>${ROLES[u.role]}</td><td>${esc(u.city)}</td><td>${u.status === "active" ? `<span class="ev-ok">оқиды / жұмыс істейді</span>` : `<span class="ev-bad">шықты</span>`}</td>
    <td>${u.role === "librarian" ? "" : `<button data-i="${i}" type="button">${u.status === "active" ? "«Шықты» деп белгілеу" : "Қалпына келтіру"}</button>`}</td></tr>`).join("");
}
$("users").addEventListener("click", e => {
  const b = e.target.closest("[data-i]"); if (!b) return;
  const u = USERS[+b.dataset.i]; u.status = u.status === "active" ? "left" : "active";
  toast(u.status === "active" ? `${u.name}: қолжетімділік қалпына келтірілді` : `${u.name}: «шықты», қолжетімділік бірден жабылды`);
  if (u.status !== "active") addEvent(u, "denied", { resource: "compsec", note: "мәртебесі «шықты»" });
  if (u === me && u.status !== "active") renderCatalog();
  renderUsers(); renderDash();
});
const EV_HEAD = ["Уақыт", "Аты", "Пошта", "Рөл", "Оқиға", "Ресурс", "Қала", "Құрылғы", "Ескерту"];
$("csvAll").onclick = () => downloadCSV("demo-audit-zhurnaly.csv", EV_HEAD, EVENTS.map(e => [tFull(e.t), e.name, e.email, ROLES[e.role], (EV[e.type]?.[0] || e.type).replace(/[«»]/g, ""), resName(e.resource), e.city, e.device, e.note || ""]));
$("csvAlerts").onclick = () => downloadCSV("demo-dabyldar.csv", ["Уақыт", "Аты", "Пошта", "Тәуекел", "Себептері", "Шара", "Қала"], ALERTS.map(a => [tFull(a.t), a.name, a.email, a.score, a.rules.join(", ").replace(/[«»]/g, ""), a.action, a.city]));
document.addEventListener("themechange", () => renderDash());

// Тірі трафик
setInterval(() => { const n = rnd(1, 3); for (let i = 0; i < n; i++) normalEvent(); renderDash(); }, 2500);

// ---------- Бастау ----------
addEvent(me, "login");
renderRoles(); renderCatalog(); renderMatrix(); setScore(0);
const toTabs = () => setTimeout(() => window.scrollTo({ top: document.querySelector(".tabs.big").offsetTop - 10 }), 50);
if (location.hash === "#attacks") { openTab("dAtk"); toTabs(); }
else if (location.hash === "#dashboard") { me = USERS.find(u => u.role === "librarian"); renderRoles(); renderCatalog(); renderMatrix(); openTab("dAdm"); toTabs(); }
