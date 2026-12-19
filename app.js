// Демо контроля доступа к электронной библиотеке (Кейс 8)
// Firebase Auth: персональный вход, подтверждение почты, второй фактор TOTP
// Firestore: роли, статусы, журнал событий, сессии, тревоги детектора
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendEmailVerification, signOut, multiFactor, getMultiFactorResolver,
  TotpMultiFactorGenerator
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, collection, query, where, limit,
  onSnapshot, serverTimestamp, Timestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import QRCode from "https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm";
import { firebaseConfig, LIMITS } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- Каталог (пример) ----------
const ROLES = { student: "Студент", master: "Магистрант / PhD", faculty: "Преподаватель", librarian: "Библиотекарь" };
const CATALOG = [
  { id: "sciencedirect", name: "ScienceDirect", tag: "Журналы Elsevier", roles: ["student", "master", "faculty", "librarian"] },
  { id: "springer", name: "SpringerLink", tag: "Книги и журналы", roles: ["student", "master", "faculty", "librarian"] },
  { id: "ieee", name: "IEEE Xplore", tag: "Инженерия и IT", roles: ["student", "master", "faculty", "librarian"] },
  { id: "patents", name: "База патентов", tag: "Только магистранты и преподаватели", roles: ["master", "faculty", "librarian"] }
];

// ---------- Состояние ----------
let user = null, profile = null, mfaResolver = null, totpSecret = null;
let myEvents = [], mySessions = [], unsub = [], heartbeat = null, lastAlertAt = 0;
let regMode = false;
const SID = sessionStorage.getItem("sid") || crypto.randomUUID();
sessionStorage.setItem("sid", SID);
const DEVICE = (() => {
  const u = navigator.userAgent;
  const os = /Android/.test(u) ? "Android" : /iPhone|iPad/.test(u) ? "iOS" : /Windows/.test(u) ? "Windows" : /Mac/.test(u) ? "macOS" : /Linux/.test(u) ? "Linux" : "Другое";
  const br = /Edg\//.test(u) ? "Edge" : /Chrome\//.test(u) ? "Chrome" : /Firefox\//.test(u) ? "Firefox" : /Safari\//.test(u) ? "Safari" : "Браузер";
  return `${os}, ${br}`;
})();

// ---------- Утилиты интерфейса ----------
function show(view) { for (const v of ["vAuth", "vMfa", "vVerify", "vConsent", "vApp"]) $(v).hidden = v !== view; }
function msg(id, text, kind = "") { const e = $(id); e.textContent = text; e.className = "msg " + kind; }
function toast(t) { const e = $("toast"); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 3500); }
const fmt = ts => ts?.toDate ? ts.toDate().toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "…";
const ERR = {
  "auth/invalid-credential": "Неверная почта или пароль.",
  "auth/email-already-in-use": "Эта почта уже зарегистрирована.",
  "auth/weak-password": "Пароль слишком простой: минимум 8 символов.",
  "auth/too-many-requests": "Слишком много попыток. Вход временно заблокирован: так система защищается от подбора пароля.",
  "auth/invalid-verification-code": "Неверный код.",
  "auth/operation-not-allowed": "Эта функция не включена в проекте Firebase. См. README.",
  "permission-denied": "Доступ запрещён правилами безопасности."
};
const errText = e => ERR[e.code] || e.message;

// ---------- Вход и регистрация ----------
$("tabLogin").onclick = () => { regMode = false; $("tabLogin").classList.add("on"); $("tabReg").classList.remove("on"); $("authBtn").textContent = "Войти"; };
$("tabReg").onclick = () => { regMode = true; $("tabReg").classList.add("on"); $("tabLogin").classList.remove("on"); $("authBtn").textContent = "Создать учётную запись"; };

$("fAuth").addEventListener("submit", async e => {
  e.preventDefault();
  const email = $("email").value.trim(), pass = $("pass").value;
  msg("authMsg", "Проверяем…");
  try {
    if (regMode) {
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      await sendEmailVerification(cred.user);
    } else {
      await signInWithEmailAndPassword(auth, email, pass);
    }
    msg("authMsg", "");
  } catch (err) {
    if (err.code === "auth/multi-factor-auth-required") {
      mfaResolver = getMultiFactorResolver(auth, err);
      show("vMfa"); $("mfaCode").focus();
      return;
    }
    msg("authMsg", errText(err), "err");
    if (!regMode) logFailedLogin(email);
  }
});

// Второй фактор при входе
$("fMfa").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const hint = mfaResolver.hints.find(h => h.factorId === TotpMultiFactorGenerator.FACTOR_ID);
    const assertion = TotpMultiFactorGenerator.assertionForSignIn(hint.uid, $("mfaCode").value.trim());
    await mfaResolver.resolveSignIn(assertion);
    $("mfaCode").value = "";
  } catch (err) { msg("mfaMsg", errText(err), "err"); }
});

// Неудачные попытки пишем в локальный счётчик (в реальной системе это делает IdP на сервере)
function logFailedLogin(email) {
  const k = "fails"; const now = Date.now();
  const arr = JSON.parse(localStorage.getItem(k) || "[]").filter(t => now - t < 600000); arr.push(now);
  localStorage.setItem(k, JSON.stringify(arr));
  if (arr.length > 5) msg("authMsg", `Больше 5 неудачных попыток за 10 минут для ${email}. В реальной системе это правило «подбор пароля» (+20 баллов).`, "err");
}

// ---------- Подтверждение почты ----------
$("verifiedBtn").onclick = async () => {
  await auth.currentUser.reload();
  if (auth.currentUser.emailVerified) { await auth.currentUser.getIdToken(true); route(auth.currentUser); }
  else msg("verifyMsg", "Почта ещё не подтверждена. Проверьте папку «Спам».", "err");
};
$("resendBtn").onclick = async () => { try { await sendEmailVerification(auth.currentUser); msg("verifyMsg", "Письмо отправлено.", "ok"); } catch (e) { msg("verifyMsg", errText(e), "err"); } };
$("logout1").onclick = () => logout();

// ---------- Согласие ----------
const cs = ["c1", "c2", "c3"];
cs.forEach(c => $(c).onchange = () => $("consentBtn").disabled = !cs.every(x => $(x).checked));
$("consentBtn").onclick = async () => {
  await updateDoc(doc(db, "users", user.uid), { consentAt: serverTimestamp() });
  profile.consentAt = true; startApp();
};

// ---------- Маршрутизация после входа ----------
onAuthStateChanged(auth, u => route(u));

async function route(u) {
  stopListeners();
  user = u;
  if (!u) { renderWho(); show("vAuth"); return; }
  if (!u.emailVerified) { $("vEmail").textContent = u.email; renderWho(); show("vVerify"); return; }
  const ref = doc(db, "users", u.uid);
  let snap = await getDoc(ref);
  if (!snap.exists()) {
    // Новый пользователь всегда получает роль «студент» и статус «учится». Повысить роль может только библиотекарь.
    await setDoc(ref, { email: u.email, role: "student", status: "active", createdAt: serverTimestamp() });
    snap = await getDoc(ref);
  }
  profile = snap.data();
  renderWho();
  if (!profile.consentAt) { show("vConsent"); return; }
  startApp();
}

function renderWho() {
  if (!user || !profile) { $("who").innerHTML = ""; return; }
  $("who").innerHTML = `<span>${esc(user.email)}</span><span class="pill">${esc(ROLES[profile.role] || profile.role)}</span><span class="pill">${profile.status === "active" ? "учится / работает" : "выбыл"}</span><button id="logout2" type="button">Выйти</button>`;
  $("logout2").onclick = () => logout();
}

async function logout() {
  if (user) { try { await updateDoc(doc(db, "sessions", SID), { ended: true }); } catch (_) { } }
  stopListeners(); await signOut(auth);
}

// ---------- Приложение ----------
async function startApp() {
  show("vApp");
  // Регистрируем сессию этого устройства
  await setDoc(doc(db, "sessions", SID), { uid: user.uid, device: DEVICE, startedAt: serverTimestamp(), lastSeen: serverTimestamp(), ended: false });
  await addDoc(collection(db, "events"), { uid: user.uid, email: user.email, type: "login", resource: "", device: DEVICE, sid: SID, at: serverTimestamp() });
  heartbeat = setInterval(() => updateDoc(doc(db, "sessions", SID), { lastSeen: serverTimestamp() }).catch(() => { }), 60000);

  unsub.push(onSnapshot(doc(db, "users", user.uid), s => { profile = s.data(); renderWho(); renderCatalog(); runDetector(); }));
  unsub.push(onSnapshot(query(collection(db, "events"), where("uid", "==", user.uid), limit(500)), s => {
    myEvents = s.docs.map(d => d.data()).sort((a, b) => (b.at?.seconds ?? 9e9) - (a.at?.seconds ?? 9e9));
    renderMyLog(); runDetector();
  }));
  unsub.push(onSnapshot(query(collection(db, "sessions"), where("uid", "==", user.uid)), s => {
    mySessions = s.docs.map(d => ({ id: d.id, ...d.data() })); renderSessions(); runDetector();
  }));
  $("admTab").hidden = profile.role !== "librarian";
  if (profile.role === "librarian") startAdmin();
  renderCatalog(); renderMfaState();
}

function stopListeners() { unsub.forEach(f => f()); unsub = []; clearInterval(heartbeat); }

// Вкладки
document.querySelectorAll(".tabs.big button").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tabs.big button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".pane").forEach(p => p.hidden = p.id !== b.dataset.t);
});

const suspended = () => profile?.suspendedUntil && profile.suspendedUntil.toMillis() > Date.now();

function renderCatalog() {
  if (!profile) return;
  const blocked = profile.status !== "active" ? "Доступ закрыт: статус «выбыл»." : suspended() ? `Сессия приостановлена детектором до ${profile.suspendedUntil.toDate().toLocaleTimeString("ru-RU")}.` : "";
  const b = $("banner"); b.hidden = !blocked; b.textContent = blocked; b.style.background = "var(--bad)";
  $("catalog").innerHTML = CATALOG.map(r => {
    const ok = r.roles.includes(profile.role) && !blocked;
    return `<div class="res ${ok ? "" : "locked"}"><span class="tag">${esc(r.tag)}</span><h3>${esc(r.name)}</h3>
      <span class="mute">${r.roles.includes(profile.role) ? "Доступно вашей роли" : "Недоступно для роли «" + esc(ROLES[profile.role]) + "»"}</span>
      <div class="acts"><button class="btn sec" data-a="open" data-r="${r.id}" type="button">Открыть</button><button class="btn" data-a="download" data-r="${r.id}" type="button">Скачать PDF</button></div></div>`;
  }).join("");
}

$("catalog").addEventListener("click", async e => {
  const b = e.target.closest("button[data-a]"); if (!b) return;
  try { await logEvent(b.dataset.a, b.dataset.r); toast(b.dataset.a === "download" ? "PDF скачан, событие записано в журнал" : "Ресурс открыт, событие записано"); }
  catch (err) { toast(errText(err) + " Попытка тоже видна библиотекарю в правилах Firestore."); }
});

// Запись события: правила Firestore сами проверят роль, статус и приостановку
function logEvent(type, resource) {
  return addDoc(collection(db, "events"), { uid: user.uid, email: user.email, type, resource, device: DEVICE, sid: SID, at: serverTimestamp() });
}

$("simBot").onclick = async () => {
  toast("Бот запущен: 25 скачиваний с интервалом 0,3 с");
  for (let i = 0; i < 25; i++) {
    try { await logEvent("download", "sciencedirect"); } catch (err) { toast("Бот остановлен: " + errText(err)); break; }
    await new Promise(r => setTimeout(r, 300));
  }
};

function renderMyLog() {
  const name = id => CATALOG.find(c => c.id === id)?.name || "";
  const T = { login: "Вход", open: "Открытие", download: "Скачивание PDF" };
  $("myLog").innerHTML = myEvents.slice(0, 100).map(e => `<tr><td>${fmt(e.at)}</td><td>${T[e.type] || esc(e.type)}</td><td>${esc(name(e.resource))}</td><td>${esc(e.device)}</td></tr>`).join("") || `<tr><td colspan="4">Пока пусто</td></tr>`;
}

const activeSessions = () => mySessions.filter(s => !s.ended && s.lastSeen && Date.now() - s.lastSeen.toMillis() < 180000);

function renderSessions() {
  const act = activeSessions();
  $("sessions").innerHTML = act.map(s => `<div class="sess ${s.id === SID ? "me" : ""}"><span><b>${esc(s.device)}</b> ${s.id === SID ? "(это устройство)" : ""}</span><span class="mute">с ${fmt(s.startedAt)}</span></div>`).join("")
    + `<p class="mute">Откройте сайт в другом браузере или на телефоне под тем же логином: появится новая сессия. Больше ${LIMITS.maxSessions} одновременно = признак общего логина.</p>`;
}

// ---------- Детектор аномалий ----------
function runDetector() {
  if (!profile) return;
  const now = Date.now();
  const dl = myEvents.filter(e => e.type === "download" && e.at);
  const dlHour = dl.filter(e => now - e.at.toMillis() < 3600000).length;
  // ритм бота: 5 скачиваний подряд с интервалом меньше порога
  let streak = 0, bot = false;
  for (let i = 0; i < dl.length - 1; i++) {
    const gap = (dl[i].at.toMillis() - dl[i + 1].at.toMillis()) / 1000;
    streak = gap < LIMITS.botIntervalSec ? streak + 1 : 0;
    if (streak >= 4) { bot = true; break; }
  }
  const sess = activeSessions().length;
  const devices = new Set(myEvents.filter(e => e.at && now - e.at.toMillis() < 7 * 864e5).map(e => e.device)).size;
  const rules = [
    ["Объём скачиваний", `${dlHour} PDF за час, порог ${LIMITS.downloadsPerHour}`, dlHour > LIMITS.downloadsPerHour, 30],
    ["Ритм бота", `5 скачиваний подряд чаще, чем раз в ${LIMITS.botIntervalSec} с`, bot, 30],
    ["Одновременные сессии", `${sess} активных, порог ${LIMITS.maxSessions}`, sess > LIMITS.maxSessions, 25],
    ["Количество устройств", `${devices} за 7 дней, порог ${LIMITS.maxDevices}`, devices > LIMITS.maxDevices, 15],
    ["Статус «выбыл»", "данные учётной системы", profile.status !== "active", 100]
  ];
  const score = Math.min(100, rules.reduce((a, r) => a + (r[2] ? r[3] : 0), 0));
  $("score").textContent = score;
  $("marker").style.left = `calc(${score}% - 2px)`;
  const v = score >= 70 ? ["var(--bad)", "Высокий риск: сессия приостановлена на 15 минут, библиотекарь получил тревогу"]
    : score >= 40 ? ["var(--warn)", "Средний риск: в реальной системе здесь запрашивается повторный код MFA"]
      : ["var(--ok)", "Норма: события только записываются в журнал"];
  $("verdict").style.background = v[0]; $("verdict").textContent = v[1];
  $("rules").innerHTML = rules.map(r => `<div class="rule ${r[2] ? "on" : ""}"><div>${r[0]}<small>${esc(r[1])}</small></div><b>${r[2] ? "+" + r[3] : "0"}</b></div>`).join("");

  if (score >= 70 && profile.status === "active" && !suspended() && now - lastAlertAt > 60000) {
    lastAlertAt = now;
    const fired = rules.filter(r => r[2]).map(r => r[0]);
    addDoc(collection(db, "alerts"), { uid: user.uid, email: user.email, score, rules: fired, device: DEVICE, at: serverTimestamp() }).catch(() => { });
    updateDoc(doc(db, "users", user.uid), { suspendedUntil: Timestamp.fromMillis(now + 15 * 60000) }).catch(() => { });
    toast("Детектор: риск " + score + ". Сессия приостановлена.");
  }
}
// В учебном демо детектор работает в браузере. В реальной системе тот же код запускается
// на сервере (Cloud Functions или SIEM), чтобы нарушитель не мог его отключить.

// ---------- Второй фактор: подключение TOTP ----------
function renderMfaState() {
  const f = multiFactor(user).enrolledFactors;
  $("mfaState").innerHTML = f.length
    ? `<p class="msg ok">Второй фактор подключён: ${esc(f.map(x => x.displayName || "Аутентификатор").join(", "))}</p>`
    : `<p>Второй фактор не подключён.</p><button class="btn" id="enrollStart" type="button">Подключить приложение-аутентификатор</button>`;
  const b = $("enrollStart"); if (b) b.onclick = enrollStart;
}

async function enrollStart() {
  try {
    const session = await multiFactor(user).getSession();
    totpSecret = await TotpMultiFactorGenerator.generateSecret(session);
    const url = totpSecret.generateQrCodeUrl(user.email, "Электронная библиотека");
    $("qr").src = await QRCode.toDataURL(url, { width: 200, margin: 1 });
    $("secretKey").textContent = totpSecret.secretKey;
    $("mfaEnroll").hidden = false; msg("secMsg", "");
  } catch (err) {
    msg("secMsg", err.code === "auth/requires-recent-login" ? "Выйдите и войдите заново, затем повторите." : errText(err) + " (TOTP включается отдельно, см. README, шаг 6.)", "err");
  }
}

$("enrollConfirm").onclick = async () => {
  try {
    const a = TotpMultiFactorGenerator.assertionForEnrollment(totpSecret, $("enrollCode").value.trim());
    await multiFactor(user).enroll(a, "Аутентификатор");
    $("mfaEnroll").hidden = true; msg("secMsg", "Готово. Теперь при входе понадобится код с телефона.", "ok"); renderMfaState();
  } catch (err) { msg("secMsg", errText(err), "err"); }
};

// ---------- Панель библиотекаря ----------
function startAdmin() {
  unsub.push(onSnapshot(query(collection(db, "alerts"), limit(200)), s => {
    const rows = s.docs.map(d => d.data()).sort((a, b) => (b.at?.seconds ?? 0) - (a.at?.seconds ?? 0));
    $("alerts").innerHTML = rows.map(a => `<tr><td>${fmt(a.at)}</td><td>${esc(a.email)}</td><td><b>${a.score}</b></td><td>${esc((a.rules || []).join(", "))}</td></tr>`).join("") || `<tr><td colspan="4">Тревог нет</td></tr>`;
  }));
  unsub.push(onSnapshot(collection(db, "users"), s => {
    $("users").innerHTML = s.docs.map(d => {
      const u = d.data();
      const susp = u.suspendedUntil && u.suspendedUntil.toMillis() > Date.now();
      return `<tr><td>${esc(u.email)}</td><td>${esc(ROLES[u.role] || u.role)}</td><td>${u.status === "active" ? "учится / работает" : "выбыл"}${susp ? ", приостановлен" : ""}</td>
      <td><button data-u="${d.id}" data-set="status" data-v="${u.status === "active" ? "left" : "active"}" type="button">${u.status === "active" ? "Отметить «выбыл»" : "Восстановить"}</button>
      ${Object.keys(ROLES).filter(r => r !== u.role).map(r => `<button data-u="${d.id}" data-set="role" data-v="${r}" type="button">${ROLES[r]}</button>`).join("")}
      ${susp ? `<button data-u="${d.id}" data-set="unsuspend" type="button">Снять приостановку</button>` : ""}</td></tr>`;
    }).join("");
  }));
  unsub.push(onSnapshot(query(collection(db, "events"), limit(300)), s => {
    const name = id => CATALOG.find(c => c.id === id)?.name || "";
    const rows = s.docs.map(d => d.data()).sort((a, b) => (b.at?.seconds ?? 0) - (a.at?.seconds ?? 0)).slice(0, 100);
    $("allLog").innerHTML = rows.map(e => `<tr><td>${fmt(e.at)}</td><td>${esc(e.email)}</td><td>${esc(e.type)}</td><td>${esc(name(e.resource))}</td></tr>`).join("");
  }));
}

$("users").addEventListener("click", async e => {
  const b = e.target.closest("button[data-u]"); if (!b) return;
  const ref = doc(db, "users", b.dataset.u);
  try {
    if (b.dataset.set === "unsuspend") await updateDoc(ref, { suspendedUntil: Timestamp.fromMillis(0) });
    else await updateDoc(ref, { [b.dataset.set]: b.dataset.v });
    toast("Изменено");
  } catch (err) { toast(errText(err)); }
});
