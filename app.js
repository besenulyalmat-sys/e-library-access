// Кітапхана: электрондық кітапханаға қолжетімділікті бақылау демосы (Кейс 8)
// Қорғаныс үш қабаттан тұрады:
//   1. Сен кімсің: құпиясөз + расталған пошта (+ жобада қосылса, TOTP).
//   2. Қай құрылғыдан: әр жаңа құрылғы бұрыннан сенімді құрылғыдан растауды
//      немесе бір реттік қалпына келтіру кодын күтеді. Құпиясөз жеткіліксіз.
//   3. Не істеп жатырсың: журнал, оқырман аты бар су белгісі, аномалия детекторы.
// Қолжетімділік туралы барлық шешімді бұл код емес, Firestore ережелері (firestore.rules) қабылдайды.
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendEmailVerification, sendPasswordResetEmail, signOut, multiFactor, getMultiFactorResolver,
  TotpMultiFactorGenerator
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, collection, query, where, limit,
  onSnapshot, serverTimestamp, Timestamp, writeBatch, orderBy
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { firebaseConfig, LIMITS } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

import { ROLES, ALL, ADV, KIND, CATALOG } from "./catalog.js";
import { barChart, hbars, worldMap, geoOf, downloadCSV, initTheme, countUp } from "./viz.js";

// ---------- Күй ----------
let user = null, profile = null, mfaResolver = null, totpSecret = null, regMode = false;
let devKey = null, devHash = null, myDevices = [], myEvents = [], mySessions = [];
let unsub = [], heartbeat = null, lastAlertAt = 0, kindFilter = "all", openRes = null, started = false;
const SID = sessionStorage.getItem("sid") || crypto.randomUUID();
sessionStorage.setItem("sid", SID);
const UA = navigator.userAgent;
const OS = /Android/.test(UA) ? "Android" : /iPhone|iPad/.test(UA) ? "iOS" : /Windows/.test(UA) ? "Windows" : /Mac/.test(UA) ? "macOS" : /Linux/.test(UA) ? "Linux" : "Басқа ОЖ";
const BROWSER = /Edg\//.test(UA) ? "Edge" : /OPR\//.test(UA) ? "Opera" : /YaBrowser/.test(UA) ? "Яндекс Браузер" : /Chrome\//.test(UA) ? "Chrome" : /Firefox\//.test(UA) ? "Firefox" : /Safari\//.test(UA) ? "Safari" : "Браузер";
const DEVICE = `${OS}, ${BROWSER}`;
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "";

// ---------- Утилиталар ----------
const VIEWS = ["vAuth", "vMfa", "vVerify", "vConsent", "vPending", "vApp"];
initTheme($("themeBtn"));
function show(v) { VIEWS.forEach(x => $(x).hidden = x !== v); }
function msg(id, text, kind = "") { const e = $(id); e.textContent = text; e.className = "msg " + kind; }
function toast(t) { const e = $("toast"); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 4000); }
const fmt = ts => ts?.toDate ? ts.toDate().toLocaleString("kk-KZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "…";
const ago = ts => { if (!ts?.toMillis) return "…"; const m = Math.round((Date.now() - ts.toMillis()) / 60000); return m < 2 ? "қазір желіде" : m < 60 ? `${m} мин бұрын` : m < 1440 ? `${Math.round(m / 60)} сағ бұрын` : fmt(ts); };
const ERR = {
  "auth/invalid-credential": "Пошта немесе құпиясөз қате.",
  "auth/email-already-in-use": "Бұл пошта бұрын тіркелген.",
  "auth/weak-password": "Құпиясөз тым қарапайым: кемінде 8 таңба.",
  "auth/too-many-requests": "Әрекет тым көп. Кіру уақытша бұғатталды: жүйе құпиясөзді іріктеуден осылай қорғанады.",
  "auth/invalid-verification-code": "Код қате.",
  "auth/operation-not-allowed": "Бұл функция Firebase жобасында қосылмаған.",
  "permission-denied": "Қауіпсіздік ережелері қолжетімділікке тыйым салды."
};
const errText = e => ERR[e.code] || e.message;
async function sha256(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
const randHex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, "0")).join("");
const shortCode = h => h.slice(0, 6).toUpperCase();
const uref = (...p) => doc(db, "users", user.uid, ...p);

// Осы браузердің құпия кілті. Базада тек оның SHA-256 хеші сақталады.
async function loadDeviceKey() {
  try { devKey = localStorage.getItem("devKey"); } catch (_) { }
  if (!devKey) { devKey = randHex(32); try { localStorage.setItem("devKey", devKey); } catch (_) { } }
  devHash = await sha256(devKey);
}

// Сенімді құрылғы дәлелі бар жазбалар пакеті
async function withProof(fill) {
  const b = writeBatch(db), pid = crypto.randomUUID();
  b.set(uref("proofs", pid), { key: devKey, at: serverTimestamp() });
  fill(b, pid);
  await b.commit();
}
function logEvent(type, extra = {}) {
  return addDoc(collection(db, "events"), { uid: user.uid, email: user.email, type, resource: "", device: DEVICE, tz: TZ, dev: devHash ? shortCode(devHash) : "", sid: SID, at: serverTimestamp(), ...extra });
}

// ---------- Кіру және тіркелу ----------
$("tabLogin").onclick = () => { regMode = false; $("tabLogin").classList.add("on"); $("tabReg").classList.remove("on"); $("authBtn").textContent = "Кіру"; };
$("tabReg").onclick = () => { regMode = true; $("tabReg").classList.add("on"); $("tabLogin").classList.remove("on"); $("authBtn").textContent = "Тіркелгі жасау"; };

$("fAuth").addEventListener("submit", async e => {
  e.preventDefault();
  const email = $("email").value.trim(), pass = $("pass").value;
  msg("authMsg", "Тексеріп жатырмыз…");
  try {
    if (regMode) { const c = await createUserWithEmailAndPassword(auth, email, pass); await sendEmailVerification(c.user); }
    else await signInWithEmailAndPassword(auth, email, pass);
    msg("authMsg", "");
  } catch (err) {
    if (err.code === "auth/multi-factor-auth-required") { mfaResolver = getMultiFactorResolver(auth, err); show("vMfa"); $("mfaCode").focus(); return; }
    msg("authMsg", errText(err), "err");
  }
});
$("forgot").onclick = async () => {
  const email = $("email").value.trim();
  if (!email) { msg("authMsg", "Поштаңызды енгізіңіз, біз құпиясөзді ауыстыру сілтемесін жібереміз.", "err"); return; }
  try { await sendPasswordResetEmail(auth, email); msg("authMsg", "Құпиясөзді ауыстыру хаты жіберілді.", "ok"); } catch (e) { msg("authMsg", errText(e), "err"); }
};
$("fMfa").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const hint = mfaResolver.hints.find(h => h.factorId === TotpMultiFactorGenerator.FACTOR_ID);
    await mfaResolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, $("mfaCode").value.trim()));
    $("mfaCode").value = "";
  } catch (err) { msg("mfaMsg", errText(err), "err"); }
});

// ---------- Пошта және келісім ----------
$("verifiedBtn").onclick = async () => {
  await auth.currentUser.reload();
  if (auth.currentUser.emailVerified) { await auth.currentUser.getIdToken(true); route(auth.currentUser); }
  else msg("verifyMsg", "Пошта әлі расталмаған. «Спам» қалтасын тексеріңіз.", "err");
};
$("resendBtn").onclick = async () => { try { await sendEmailVerification(auth.currentUser); msg("verifyMsg", "Хат жіберілді.", "ok"); } catch (e) { msg("verifyMsg", errText(e), "err"); } };
$("logout1").onclick = () => logout();
$("logout2").onclick = () => logout();
const cs = ["c1", "c2", "c3"];
cs.forEach(c => $(c).onchange = () => $("consentBtn").disabled = !cs.every(x => $(x).checked));
$("consentBtn").onclick = async () => { try { await updateDoc(uref(), { consentAt: serverTimestamp() }); profile.consentAt = true; await checkDevice(); } catch (e) { fatal(e); } };

// ---------- Бағыттау ----------
onAuthStateChanged(auth, u => route(u).catch(fatal));

// Қате болса бос бет емес, түсінікті хабарлама көрсетіледі
function fatal(e) {
  console.error(e);
  const perm = e && (e.code === "permission-denied" || /permission/i.test(e.message || ""));
  let box = $("vFatal");
  if (!box) { box = document.createElement("section"); box.id = "vFatal"; box.className = "view card narrow"; document.querySelector("main").append(box); if (!VIEWS.includes("vFatal")) VIEWS.push("vFatal"); }
  box.innerHTML = `<h2>Қосымша жүктелмеді</h2>
    <p>${perm ? "Firestore сұранысты қабылдамады (<code>permission-denied</code>). Көбіне бұл Firebase консоліндегі ережелер ескі екенін білдіреді: <b>Firestore → Rules</b> бөліміне <code>firestore.rules</code> файлының соңғы нұсқасын қойып, <b>Publish</b> басыңыз." : "Күтпеген қате болды. Бетті жаңартып көріңіз."}</p>
    <p class="mute small">Техникалық мәлімет: <code>${esc((e && (e.code || "") + " " + (e.message || "")) || String(e))}</code></p>
    <div class="acts"><button class="btn" type="button" id="fatalReload">Бетті жаңарту</button><button class="btn sec" type="button" id="fatalOut">Шығу</button></div>`;
  $("fatalReload").onclick = () => location.reload();
  $("fatalOut").onclick = () => logout();
  show("vFatal");
}

async function route(u) {
  stopListeners(); started = false;
  user = u;
  if (!u) { profile = null; renderWho(); show("vAuth"); return; }
  if (!u.emailVerified) { $("vEmail").textContent = u.email; renderWho(); show("vVerify"); return; }
  let snap = await getDoc(uref());
  if (!snap.exists()) {
    await setDoc(uref(), { email: u.email, role: "student", status: "active", createdAt: serverTimestamp() });
    snap = await getDoc(uref());
  }
  profile = snap.data();
  renderWho();
  if (!profile.consentAt) { show("vConsent"); return; }
  await checkDevice();
}

// ---------- Құрылғыны тексеру ----------
async function checkDevice() {
  await loadDeviceKey();
  const ref = uref("devices", devHash);
  const d = await getDoc(ref);
  const base = { label: DEVICE, os: OS, browser: BROWSER, tz: TZ, createdAt: serverTimestamp(), lastSeen: serverTimestamp() };
  if (!d.exists()) {
    if (!profile.firstDeviceAt) {
      // аккаунттың ең алғашқы құрылғысына бірден сенім артылады
      const b = writeBatch(db);
      b.update(uref(), { firstDeviceAt: serverTimestamp() });
      b.set(ref, { ...base, state: "trusted", via: "first" });
      await b.commit();
      await logEvent("device-approved", { note: "алғашқы құрылғы" });
    } else {
      await setDoc(ref, { ...base, state: "pending", via: "password" });
      await logEvent("device-pending");
    }
  }
  unsub.push(onSnapshot(ref, s => {
    const st = s.data()?.state;
    if (st === "trusted") { if (!started) startApp().catch(fatal); }
    else if (st === "revoked") { stopListeners(); signOut(auth); setTimeout(() => msg("authMsg", "Бұл құрылғыны аккаунт иесі бұғаттады. Егер бұл қате болса, кітапханаға хабарласыңыз.", "err"), 300); }
    else showPending();
  }, fatal));
}

function showPending() {
  $("pendCode").textContent = shortCode(devHash);
  $("pendLabel").textContent = `${DEVICE} · ${TZ}`;
  show("vPending");
}

$("fRc").addEventListener("submit", async e => {
  e.preventDefault();
  const rc = $("rcCode").value.trim().toUpperCase();
  if (!/^[A-F0-9]{4}-[A-F0-9]{4}$/.test(rc)) { msg("pendMsg", "Код мынадай болады: AB12-CD34.", "err"); return; }
  try {
    const rh = await sha256(rc);
    const b = writeBatch(db);
    b.set(uref("usedRc", rh), { at: serverTimestamp() });
    b.update(uref("devices", devHash), { state: "trusted", via: "recovery", rc, decidedAt: serverTimestamp() });
    await b.commit();
    await logEvent("recovery-used");
    msg("pendMsg", "Құрылғы расталды.", "ok");
  } catch (err) { msg("pendMsg", "Код қате немесе бұрын пайдаланылған.", "err"); }
});

// ---------- Тақырып жолағы ----------
function renderWho() {
  if (!user || !profile) { $("who").innerHTML = ""; return; }
  $("who").innerHTML = `<span>${esc(user.email)}</span><span class="pill">${esc(ROLES[profile.role] || profile.role)}</span><span class="pill">${profile.status === "active" ? "оқиды / жұмыс істейді" : "шықты"}</span><button id="logoutTop" type="button">Шығу</button>`;
  $("logoutTop").onclick = () => logout();
}
async function logout() {
  if (user && started) { try { await updateDoc(doc(db, "sessions", SID), { ended: true }); } catch (_) { } }
  stopListeners(); await signOut(auth);
}
function stopListeners() { unsub.forEach(f => f()); unsub = []; clearInterval(heartbeat); clearInterval(dashTimer); admUsers = []; admEvents = []; admAlerts = []; admSessions = []; feedSeen = null; }

// ---------- Қосымша ----------
async function startApp() {
  started = true;
  show("vApp");
  await setDoc(doc(db, "sessions", SID), { uid: user.uid, device: DEVICE, dev: shortCode(devHash), startedAt: serverTimestamp(), lastSeen: serverTimestamp(), ended: false });
  await logEvent("login");
  const beat = () => { updateDoc(doc(db, "sessions", SID), { lastSeen: serverTimestamp() }).catch(() => { }); updateDoc(uref("devices", devHash), { lastSeen: serverTimestamp() }).catch(() => { }); };
  beat(); heartbeat = setInterval(beat, 60000);

  unsub.push(onSnapshot(uref(), s => { profile = s.data(); renderWho(); renderCatalog(); runDetector(); }));
  unsub.push(onSnapshot(query(collection(db, "events"), where("uid", "==", user.uid), limit(500)), s => {
    myEvents = s.docs.map(d => d.data()).sort((a, b) => (b.at?.seconds ?? 9e9) - (a.at?.seconds ?? 9e9));
    renderMyLog(); renderLoginLog(); renderCatalog(); runDetector();
  }));
  unsub.push(onSnapshot(query(collection(db, "sessions"), where("uid", "==", user.uid)), s => {
    mySessions = s.docs.map(d => ({ id: d.id, ...d.data() }));
    const mine = mySessions.find(x => x.id === SID);
    if (mine?.ended) { stopListeners(); signOut(auth); setTimeout(() => msg("authMsg", "Сеанс сіздің басқа құрылғыңыздан аяқталды.", "err"), 300); return; }
    renderSessions(); runDetector();
  }));
  unsub.push(onSnapshot(collection(db, "users", user.uid, "devices"), s => {
    myDevices = s.docs.map(d => ({ id: d.id, ...d.data() }));
    renderDevices(); renderNewLogins(); renderCatalog();
  }));
  $("admTab").hidden = profile.role !== "librarian";
  if (profile.role === "librarian") startAdmin();
  renderCatalog(); renderMfaState();
}

document.querySelectorAll(".tabs.big button").forEach(b => b.onclick = () => openTab(b.dataset.t));
function openTab(t) {
  document.querySelectorAll(".tabs.big button").forEach(x => x.classList.toggle("on", x.dataset.t === t));
  document.querySelectorAll(".pane").forEach(p => p.hidden = p.id !== t);
  if (t === "pAdm") renderDash();
}

// ---------- Жаңа кірулер: сенімді құрылғылардағы сұрау ----------
function renderNewLogins() {
  const pend = myDevices.filter(d => d.state === "pending");
  $("pendBadge").hidden = !pend.length; $("pendBadge").textContent = pend.length;
  $("alertsTop").innerHTML = pend.map(d => `<div class="newlogin"><div><b>Аккаунтыңызға жаңа кіру</b><br>${esc(d.label)} · ${esc(d.tz)} · ${fmt(d.createdAt)} · код <code>${shortCode(d.id)}</code><br><span class="mute small">Егер бұл басқа құрылғыдағы сіз болсаңыз, кодты салыстырып, рұқсат беріңіз. Олай болмаса, «Бұл мен емеспін» басыңыз.</span></div>
    <div class="acts"><button class="btn ok" data-approve="${d.id}" type="button">Рұқсат беру</button><button class="btn danger" data-deny="${d.id}" type="button">Бұл мен емеспін</button></div></div>`).join("");
}
document.addEventListener("click", async e => {
  const a = e.target.closest("[data-approve]"), r = e.target.closest("[data-deny],[data-revoke]");
  if (!a && !r) return;
  const id = a ? a.dataset.approve : (r.dataset.deny || r.dataset.revoke);
  const d = myDevices.find(x => x.id === id);
  try {
    if (a) {
      await withProof((b, pid) => b.update(uref("devices", id), { state: "trusted", via: "approved", proof: pid, decidedAt: serverTimestamp() }));
      await logEvent("device-approved", { note: `${d?.label || ""} · ${shortCode(id)}` });
      toast("Құрылғыға рұқсат берілді");
    } else {
      const notMe = !!r.dataset.deny;
      await withProof((b, pid) => b.update(uref("devices", id), { state: "revoked", via: notMe ? "not-me" : "revoked", proof: pid, decidedAt: serverTimestamp() }));
      await logEvent(notMe ? "not-me" : "device-revoked", { note: `${d?.label || ""} · ${shortCode(id)}` });
      if (notMe) {
        await addDoc(collection(db, "alerts"), { uid: user.uid, email: user.email, score: 90, rules: [`Иесі кіруді танымады: ${d?.label || ""}`], device: DEVICE, at: serverTimestamp() });
        await sendPasswordResetEmail(auth, user.email).catch(() => { });
        toast("Құрылғы бұғатталды. Құпиясөзді бөгде адам біледі: оны ауыстыру үшін хат жібердік.");
      } else toast("Құрылғы кері шақырылды");
    }
  } catch (err) { toast(errText(err)); }
});

// ---------- «Бұл мен емеспін»: осы құрылғыдан басқасының бәрін бұғаттау ----------
$("notMe").onclick = async () => {
  const b0 = $("notMe");
  if (b0.dataset.confirm !== "1") { b0.dataset.confirm = "1"; b0.textContent = "Растау үшін тағы басыңыз"; setTimeout(() => { b0.dataset.confirm = ""; b0.textContent = "Бұл мен емеспін: бәрін бұғаттау"; }, 5000); return; }
  b0.dataset.confirm = ""; b0.textContent = "Бұл мен емеспін: бәрін бұғаттау";
  try {
    const others = myDevices.filter(d => d.id !== devHash && d.state !== "revoked");
    await withProof((b, pid) => others.forEach(d => b.update(uref("devices", d.id), { state: "revoked", via: "not-me", proof: pid, decidedAt: serverTimestamp() })));
    const b2 = writeBatch(db);
    mySessions.filter(s => s.id !== SID && !s.ended).forEach(s => b2.update(doc(db, "sessions", s.id), { ended: true }));
    await b2.commit();
    await logEvent("not-me", { note: `кері шақырылған құрылғылар: ${others.length}` });
    await addDoc(collection(db, "alerts"), { uid: user.uid, email: user.email, score: 90, rules: ["Пайдаланушы «Бұл мен емеспін» басты"], device: DEVICE, at: serverTimestamp() });
    await sendPasswordResetEmail(auth, user.email).catch(() => { });
    toast(`Кері шақырылған құрылғылар: ${others.length}. Құпиясөзді ауыстыру хаты жіберілді.`);
  } catch (err) { toast(errText(err)); }
};

function renderDevices() {
  const ic = os => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#6e1a2a" stroke-width="1.8">${/Android|iOS/.test(os) ? '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>' : '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M2 20h20"/>'}</svg>`;
  const ST = { trusted: "Сенімді", pending: "Растауды күтуде", revoked: "Бұғатталған" };
  const order = { pending: 0, trusted: 1, revoked: 2 };
  const HOW = { first: "алғашқы құрылғы", approved: "басқа құрылғыдан рұқсат берілген", recovery: "қалпына келтіру коды", "not-me": "иесі кіруді танымады", revoked: "иесі кері шақырды" };
  $("devices").innerHTML = [...myDevices].sort((a, b) => order[a.state] - order[b.state]).map(d => {
    const me = d.id === devHash;
    const btn = me ? "" : d.state === "pending" ? `<button class="btn ok" data-approve="${d.id}" type="button">Рұқсат беру</button>` : d.state === "trusted" ? `<button class="btn sec" data-revoke="${d.id}" type="button">Кері шақыру</button>` : "";
    return `<div class="dev ${me ? "me" : ""}"><div class="ic">${ic(d.os)}</div><div><b>${esc(d.label)}</b> ${me ? "(осы құрылғы)" : ""}<br><span class="st ${esc(d.state)}">${ST[d.state] || ""}</span> <span class="mute small">· код ${shortCode(d.id)}${HOW[d.via] ? " · " + HOW[d.via] : ""} · ${ago(d.lastSeen)}</span></div>${btn}</div>`;
  }).join("");
}

const EVT = {
  login: ["Кіру", "ev-ok"], "device-pending": ["Жаңа құрылғыдан кіру әрекеті", "ev-warn"],
  "device-approved": ["Құрылғы расталды", "ev-ok"], "device-revoked": ["Құрылғы кері шақырылды", "ev-bad"],
  "not-me": ["«Бұл мен емеспін»: қолжетімділік бұғатталды", "ev-bad"], "recovery-used": ["Қалпына келтіру кодымен кіру", "ev-warn"],
  open: ["Ресурс ашылды", ""], download: ["PDF жүктелді", ""]
};
function renderLoginLog() {
  const rows = myEvents.filter(e => !["open", "download"].includes(e.type)).slice(0, 60);
  $("loginLog").innerHTML = rows.map(e => { const [t, c] = EVT[e.type] || [esc(e.type), ""]; return `<tr><td>${fmt(e.at)}</td><td class="${c}">${t}${e.note ? `<br><span class="mute small">${esc(e.note)}</span>` : ""}</td><td>${esc(e.device)}${e.dev ? ` · ${esc(e.dev)}` : ""}</td><td>${esc(e.tz || "")}</td></tr>`; }).join("") || `<tr><td colspan="4">Әзірге бос</td></tr>`;
}

// ---------- Қалпына келтіру кодтары ----------
$("genRc").onclick = async () => {
  const codes = Array.from({ length: 8 }, () => { const s = randHex(4).toUpperCase(); return s.slice(0, 4) + "-" + s.slice(4); });
  const hashes = await Promise.all(codes.map(sha256));
  try {
    await withProof((b, pid) => {
      b.update(uref(), { recoveryAt: serverTimestamp(), recoveryProof: pid });
      hashes.forEach(h => b.set(uref("recovery", h), { at: serverTimestamp(), batch: serverTimestamp() }));
    });
    $("rcList").innerHTML = codes.map(c => `<code>${c}</code>`).join("");
    $("rcBox").hidden = false;
    $("copyRc").onclick = async () => { try { await navigator.clipboard.writeText(codes.join("\n")); toast("Кодтар көшірілді. Оларды сенімді жерде сақтаңыз."); } catch (_) { toast("Көшіру мүмкін болмады, қолмен жазып алыңыз."); } };
    toast("Жаңа кодтар жасалды, ескілері енді жарамсыз.");
  } catch (err) { toast(errText(err)); }
};

// ---------- Каталог ----------
const suspended = () => profile?.suspendedUntil && profile.suspendedUntil.toMillis() > Date.now();
function blockedReason() {
  if (!profile) return "";
  if (profile.status !== "active") return "Ресурстарға қолжетімділік жабық: есеп жүйесінде сіздің мәртебеңіз «шықты».";
  if (suspended()) return `Детектор сеансты ${profile.suspendedUntil.toDate().toLocaleTimeString("kk-KZ")} дейін тоқтатты.`;
  return "";
}
function cover(r, extra = "") {
  return `<div class="cover ${r.kind}" style="background:linear-gradient(160deg,${r.c1},${r.c2})">${extra}<div class="ct">${esc(r.title)}</div><div class="cs">${esc(r.by)}</div></div>`;
}
$("chips").innerHTML = [["all", "Барлығы"], ["journal", "Журналдар"], ["book", "Кітаптар"], ["db", "Дерекқорлар"]].map(([k, t]) => `<button type="button" data-k="${k}" class="${k === "all" ? "on" : ""}">${t}</button>`).join("");
$("chips").onclick = e => { const b = e.target.closest("button"); if (!b) return; kindFilter = b.dataset.k; $("chips").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); renderCatalog(); };
$("search").oninput = () => renderCatalog();

function renderCatalog() {
  if (!profile || !user || !started) return;
  const why = blockedReason();
  const bn = $("banner"); bn.hidden = !why; bn.textContent = why; bn.style.background = "var(--bad)";
  const q = $("search").value.trim().toLowerCase();
  const list = CATALOG.filter(r => (kindFilter === "all" || r.kind === kindFilter) && (!q || (r.title + " " + r.by + " " + r.desc).toLowerCase().includes(q)));
  $("catalog").innerHTML = list.map(r => {
    const ok = r.roles.includes(profile.role);
    return `<div class="res ${ok && !why ? "" : "locked"}">${cover(r, ok ? "" : `<span class="lock">магистранттар мен оқытушыларға</span>`)}
      <div class="body"><span class="kind">${KIND[r.kind]} · ${esc(r.year)}</span><h3>${esc(r.title)}</h3><span class="meta">${esc(r.by)}</span>
      <span class="lic ${ok ? "yes" : "no"}">${ok ? "Университет лицензиясы бойынша қолжетімді" : "«" + esc(ROLES[profile.role]) + "» рөліне қолжетімсіз"}</span>
      <div class="acts"><button class="btn sec" data-open="${r.id}" type="button">Ашу</button><button class="btn" data-dl="${r.id}" type="button">Жүктеу</button></div></div></div>`;
  }).join("") || `<p class="mute">Ештеңе табылмады.</p>`;
  const dlToday = myEvents.filter(e => e.type === "download" && e.at && new Date(e.at.toMillis()).toDateString() === new Date().toDateString()).length;
  $("hello").textContent = "Кітапханаға қош келдіңіз";
  $("heroInfo").textContent = `Сіз «${ROLES[profile.role]}» ретінде кірдіңіз. Әр ашу мен жүктеу сіздің атыңызбен және құрылғыңызбен белгіленеді.`;
  const st = (ic, n, t) => `<div><img src="img/icons/${ic}.webp" alt=""><b>${n}</b><span>${t}</span></div>`;
  $("stats").innerHTML = st("document", CATALOG.filter(r => r.roles.includes(profile.role)).length, "рөліңізге қолжетімді") + st("analytics", dlToday, "бүгін жүктелді") + st("shield", myDevices.filter(d => d.state === "trusted").length, "сенімді құрылғы");
}

$("catalog").addEventListener("click", e => {
  const o = e.target.closest("[data-open]"), d = e.target.closest("[data-dl]");
  if (o) openReader(o.dataset.open);
  if (d) download(d.dataset.dl);
});

// Ресурсқа кіру: ережелер рөлді, мәртебені, тоқтатуды және сенімді құрылғыны тексереді
async function access(type, id) {
  await withProof((b, pid) => b.set(doc(collection(db, "events")), { uid: user.uid, email: user.email, type, resource: id, proof: pid, device: DEVICE, tz: TZ, dev: shortCode(devHash), sid: SID, at: serverTimestamp() }));
}
const watermark = () => `${user.email} · ${new Date().toLocaleString("kk-KZ")} · құрылғы ${shortCode(devHash)}`;
const denyText = (r, err) => blockedReason() || (r.roles.includes(profile.role) ? errText(err) : "сіздің рөліңіз бұл ресурстың лицензиясына кірмейді.");

async function openReader(id) {
  const r = CATALOG.find(x => x.id === id);
  try { await access("open", id); } catch (err) { toast("Ашуға болмайды: " + denyText(r, err)); return; }
  openRes = r;
  $("rdCover").innerHTML = cover(r);
  $("rdKind").textContent = KIND[r.kind];
  $("rdTitle").textContent = r.title;
  $("rdMeta").textContent = `${r.by} · ${r.year}`;
  $("rdDesc").textContent = r.desc;
  $("pgTitle").textContent = r.kind === "db" ? "Іздеу нәтижелері: access control" : "1-тарау. Кіріспе";
  $("pgText").textContent = "Бұл лицензиялық мәтіннің орнындағы оқу беті. Су белгісіне назар аударыңыз: әр ашылған және жүктелген бетте оқырманның поштасы, уақыт және құрылғы коды тұр. Егер файл ашық қолжетімділікке шықса, кітапхана оның қай аккаунттан алынғанын бірден көреді. Бұл іс жүзіндегі есептілік пен бас тартпау.";
  $("pgFoot").textContent = "Лицензия иесі: " + watermark();
  $("wm").innerHTML = Array(60).fill(`<span>${esc(watermark())}</span>`).join("");
  $("reader").hidden = false; $("rdClose").focus();
}
$("rdClose").onclick = () => $("reader").hidden = true;
$("reader").onclick = e => { if (e.target.id === "reader") $("reader").hidden = true; };
addEventListener("keydown", e => { if (e.key === "Escape") $("reader").hidden = true; });
$("rdDownload").onclick = () => openRes && download(openRes.id);

async function download(id) {
  const r = CATALOG.find(x => x.id === id);
  try { await access("download", id); } catch (err) { toast("Жүктеуге болмайды: " + denyText(r, err)); return; }
  const text = `${r.title}\n${r.by}, ${r.year}\n\nОқу файлы.\n\nЛицензия иесі: ${watermark()}\nФайлды үшінші тұлғаларға беру кітапхананы пайдалану ережелерін бұзады.\n`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  a.download = `${r.id}-${Date.now()}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Файл су белгісімен жүктелді, оқиға журналға жазылды");
}

$("simBot").onclick = async () => {
  toast("Бот іске қосылды: 0,3 с аралықпен 25 жүктеу");
  for (let i = 0; i < 25; i++) {
    try { await access("download", "sciencedirect"); } catch (err) { toast("Ботты сервер тоқтатты: " + (blockedReason() || errText(err))); break; }
    await new Promise(r => setTimeout(r, 300));
  }
};


// ---------- Журнал және сеанстар ----------
function renderMyLog() {
  const name = id => CATALOG.find(c => c.id === id)?.title || "";
  $("myLog").innerHTML = myEvents.slice(0, 100).map(e => `<tr><td>${fmt(e.at)}</td><td>${(EVT[e.type] || [esc(e.type)])[0]}</td><td>${esc(name(e.resource))}</td><td>${esc(e.device)}</td></tr>`).join("") || `<tr><td colspan="4">Әзірге бос</td></tr>`;
}
const activeSessions = () => mySessions.filter(s => !s.ended && s.lastSeen && Date.now() - s.lastSeen.toMillis() < 180000);
function renderSessions() {
  $("sessions").innerHTML = activeSessions().map(s => `<div class="sess ${s.id === SID ? "me" : ""}"><span><b>${esc(s.device)}</b> ${s.id === SID ? "(осы сеанс)" : `<button class="btn sec auto" style="margin:0 0 0 8px;min-height:34px" data-end="${s.id}" type="button">Аяқтау</button>`}</span><span class="mute">с ${fmt(s.startedAt)}</span></div>`).join("")
    + `<p class="mute">Бір мезгілде ${LIMITS.maxSessions} сеанстан көп болса, ортақ логиннің белгісі саналады.</p>`;
}
$("sessions").addEventListener("click", async e => { const b = e.target.closest("[data-end]"); if (!b) return; await updateDoc(doc(db, "sessions", b.dataset.end), { ended: true }).catch(err => toast(errText(err))); });

const fmtFull = ts => { if (!ts?.toDate) return ""; const d = ts.toDate(), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
const resName = id => CATALOG.find(c => c.id === id)?.title || "";
const evName = t => (EVT[t] || [t])[0].replace(/[«»]/g, "");
const EV_HEAD = ["Уақыт", "Пошта", "Оқиға", "Ресурс", "Құрылғы", "Уақыт белдеуі", "Құрылғы коды", "Сеанс"];
const evRow = e => [fmtFull(e.at), e.email, evName(e.type), resName(e.resource), e.device, e.tz, e.dev, e.sid];
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
$("csvMe").onclick = () => downloadCSV(`menin-zhurnalym-${stamp()}.csv`, EV_HEAD, myEvents.map(evRow));

// ---------- Шабуылды тексеру ----------
$("atkBot").onclick = () => { openTab("pCat"); $("simBot").scrollIntoView({ behavior: "smooth", block: "center" }); $("simBot").click(); };
$("atkPass").onclick = async () => {
  const url = location.href.split("#")[0];
  try { await navigator.clipboard.writeText(url); toast("Сілтеме көшірілді. Оны инкогнито терезеде немесе телефонда ашыңыз."); }
  catch (_) { toast("Мына сілтемені басқа браузерде ашыңыз: " + url); }
};

// ---------- Аномалия детекторы ----------
function runDetector() {
  if (!profile || !user || !started) return;
  const now = Date.now();
  const dl = myEvents.filter(e => e.type === "download" && e.at);
  const dlHour = dl.filter(e => now - e.at.toMillis() < 3600000).length;
  let streak = 0, bot = false;
  for (let i = 0; i < dl.length - 1; i++) {
    streak = (dl[i].at.toMillis() - dl[i + 1].at.toMillis()) / 1000 < LIMITS.botIntervalSec ? streak + 1 : 0;
    if (streak >= 4) { bot = true; break; }
  }
  let same = 0; for (const e of dl) { if (e.resource === dl[0].resource) same++; else break; }
  const sess = activeSessions().length;
  const devices = myDevices.filter(d => d.state !== "revoked").length;
  const pendings = myEvents.filter(e => e.type === "device-pending" && e.at && now - e.at.toMillis() < 864e5).length;
  const rules = [
    ["Жүктеу көлемі", `бір сағатта ${dlHour} PDF, шегі ${LIMITS.downloadsPerHour}`, dlHour > LIMITS.downloadsPerHour, 30],
    ["Бот ырғағы", `қатарынан 5 жүктеу, ${LIMITS.botIntervalSec} с-тан жиі`, bot, 30],
    ["Жүйелі айналып өту", `бір ресурс қатарынан ${same} рет жүктелді, шегі ${LIMITS.sameResourceRow}`, same > LIMITS.sameResourceRow, 20],
    ["Бір мезгілдегі сеанстар", `${sess} белсенді, шегі ${LIMITS.maxSessions}`, sess > LIMITS.maxSessions, 25],
    ["Құрылғылар саны", `${devices} құрылғы, шегі ${LIMITS.maxDevices}`, devices > LIMITS.maxDevices, 15],
    ["Жаңа құрылғылардан кіру әрекеттері", `тәулігіне ${pendings}, шегі 2`, pendings > 2, 20],
    ["«Шықты» мәртебесі", "есеп жүйесінің деректері", profile.status !== "active", 100]
  ];
  const score = Math.min(100, rules.reduce((a, r) => a + (r[2] ? r[3] : 0), 0));
  $("score").textContent = score;
  $("marker").style.left = `calc(${score}% - 2px)`;
  const v = score >= 70 ? ["var(--bad)", "Жоғары тәуекел: сеанс 15 минутқа тоқтатылды, кітапханашы дабыл алды"]
    : score >= 40 ? ["var(--warn)", "Орташа тәуекел: нақты жүйеде бұл жерде қайта растау сұралады"]
      : ["var(--ok)", "Норма: оқиғалар тек журналға жазылады"];
  $("verdict").style.background = v[0]; $("verdict").textContent = v[1];
  const RI = { "Жүктеу көлемі": "analytics", "Бот ырғағы": "bot", "Жүйелі айналып өту": "night", "Бір мезгілдегі сеанстар": "phone", "Құрылғылар саны": "phone", "Жаңа құрылғылардан кіру әрекеттері": "key", "«Шықты» мәртебесі": "role" };
  $("rules").innerHTML = rules.map(r => `<div class="rule ${r[2] ? "on" : ""}"><div class="ri"><img src="img/icons/${RI[r[0]] || "shield"}.webp" alt=""><div>${r[0]}<small>${esc(r[1])}</small></div></div><b>${r[2] ? "+" + r[3] : "0"}</b></div>`).join("");
  if (score >= 70 && profile.status === "active" && !suspended() && now - lastAlertAt > 60000) {
    lastAlertAt = now;
    addDoc(collection(db, "alerts"), { uid: user.uid, email: user.email, score, rules: rules.filter(r => r[2]).map(r => r[0]), device: DEVICE, at: serverTimestamp() }).catch(() => { });
    updateDoc(uref(), { suspendedUntil: Timestamp.fromMillis(now + 15 * 60000) }).catch(() => { });
    toast("Детектор: тәуекел " + score + ". Сеанс тоқтатылды.");
  }
}

// ---------- TOTP (жобада Identity Platform қосылса жұмыс істейді) ----------
function renderMfaState() {
  const f = multiFactor(user).enrolledFactors;
  $("mfaState").innerHTML = f.length
    ? `<p class="msg ok">Екінші фактор қосылды.</p>`
    : `<p class="mute">Firebase Identity Platform қажет. Онсыз құрылғыны жоғарыда сипатталған растау қорғайды.</p><button class="btn sec auto" id="enrollStart" type="button">Аутентификатор қосымшасын қосу</button>`;
  const b = $("enrollStart"); if (b) b.onclick = enrollStart;
}
async function enrollStart() {
  try {
    const session = await multiFactor(user).getSession();
    totpSecret = await TotpMultiFactorGenerator.generateSecret(session);
    const QR = (await import("https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm")).default;
    $("qr").src = await QR.toDataURL(totpSecret.generateQrCodeUrl(user.email, "Кітапхана"), { width: 200, margin: 1 });
    $("secretKey").textContent = totpSecret.secretKey;
    $("mfaEnroll").hidden = false; msg("secMsg", "");
  } catch (err) { msg("secMsg", err.code === "auth/requires-recent-login" ? "Шығып, қайта кіріңіз де, қайталаңыз." : "TOTP жобада қосылмаған (Identity Platform қажет). " + errText(err), "err"); }
}
$("enrollConfirm").onclick = async () => {
  try { await multiFactor(user).enroll(TotpMultiFactorGenerator.assertionForEnrollment(totpSecret, $("enrollCode").value.trim()), "Аутентификатор"); $("mfaEnroll").hidden = true; msg("secMsg", "Дайын.", "ok"); renderMfaState(); }
  catch (err) { msg("secMsg", errText(err), "err"); }
};

// ---------- Кітапханашы панелі: бақылау орталығы ----------
let admUsers = [], admEvents = [], admAlerts = [], admSessions = [], feedSeen = null, dashTimer = null;
const GROUP = { login: 0, "recovery-used": 0, "device-approved": 0, open: 1, download: 1, "device-pending": 2, "device-revoked": 2, "not-me": 2 };
const C3 = ["var(--ok)", "var(--ox2)", "var(--bad)"];
function startAdmin() {
  const sorted = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
  unsub.push(onSnapshot(query(collection(db, "alerts"), orderBy("at", "desc"), limit(300)), s => {
    admAlerts = sorted(s);
    $("alerts").innerHTML = admAlerts.map(a => `<tr><td>${fmt(a.at)}</td><td>${esc(a.email)}</td><td><b>${esc(a.score)}</b></td><td>${esc((a.rules || []).join(", "))}</td></tr>`).join("") || `<tr><td colspan="4">Дабыл жоқ</td></tr>`;
    renderDash();
  }));
  unsub.push(onSnapshot(collection(db, "users"), s => {
    admUsers = sorted(s);
    $("users").innerHTML = admUsers.map(u => {
      const susp = u.suspendedUntil && u.suspendedUntil.toMillis() > Date.now();
      return `<tr><td>${esc(u.email)}</td><td>${esc(ROLES[u.role] || u.role)}</td><td>${u.status === "active" ? "оқиды / жұмыс істейді" : "шықты"}${susp ? ", тоқтатылған" : ""}</td>
      <td><button data-u="${u.id}" data-set="status" data-v="${u.status === "active" ? "left" : "active"}" type="button">${u.status === "active" ? "«Шықты» деп белгілеу" : "Қалпына келтіру"}</button>
      ${Object.keys(ROLES).filter(r => r !== u.role).map(r => `<button data-u="${u.id}" data-set="role" data-v="${r}" type="button">${ROLES[r]}</button>`).join("")}
      ${susp ? `<button data-u="${u.id}" data-set="unsuspend" type="button">Тоқтатуды алу</button>` : ""}</td></tr>`;
    }).join("");
    renderDash();
  }));
  unsub.push(onSnapshot(query(collection(db, "events"), orderBy("at", "desc"), limit(500)), s => {
    admEvents = sorted(s);
    $("allLog").innerHTML = admEvents.slice(0, 150).map(e => `<tr><td>${fmt(e.at)}</td><td>${esc(e.email)}</td><td class="${(EVT[e.type] || [])[1] || ""}">${(EVT[e.type] || [esc(e.type)])[0]}</td><td>${esc(resName(e.resource))}</td><td>${esc(e.device)}</td></tr>`).join("");
    renderDash();
  }));
  unsub.push(onSnapshot(query(collection(db, "sessions"), orderBy("lastSeen", "desc"), limit(200)), s => { admSessions = sorted(s); renderDash(); }));
  clearInterval(dashTimer); dashTimer = setInterval(renderDash, 30000);
}
const ms = ts => ts?.toMillis ? ts.toMillis() : 0;
function renderDash() {
  if ($("pAdm").hidden && feedSeen) return;
  const now = Date.now(), day = now - 864e5;
  countUp($("kUsers"), admUsers.length);
  countUp($("kOnline"), admSessions.filter(x => !x.ended && now - ms(x.lastSeen) < 180000).length);
  countUp($("kEvents"), admEvents.filter(e => ms(e.at) > day).length);
  countUp($("kAlerts"), admAlerts.filter(a => ms(a.at) > day).length);
  countUp($("kSusp"), admUsers.filter(u => ms(u.suspendedUntil) > now).length);
  // сағаттар бойынша
  const h0 = new Date(now); h0.setMinutes(0, 0, 0);
  const start = h0.getTime() - 23 * 3600000, vals = [[], [], []];
  for (let i = 0; i < 24; i++) vals.forEach(v => v[i] = 0);
  admEvents.forEach(e => { const i = Math.floor((ms(e.at) - start) / 3600000); if (i >= 0 && i < 24 && GROUP[e.type] !== undefined) vals[GROUP[e.type]][i]++; });
  const labels = [...Array(24)].map((_, i) => String(new Date(start + i * 3600000).getHours()).padStart(2, "0") + ":00");
  barChart($("chHours"), labels, [{ name: "Кіру", color: C3[0], values: vals[0] }, { name: "Ашу және жүктеу", color: C3[1], values: vals[1] }, { name: "Құрылғы қаупі", color: C3[2], values: vals[2] }], { every: 4 });
  // дабыл себептері
  const cnt = {}; admAlerts.forEach(a => (a.rules || []).forEach(r => cnt[r] = (cnt[r] || 0) + 1));
  hbars($("chRules"), Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label, value })), "var(--bad)");
  // карта
  const logins = admEvents.filter(e => ["login", "device-pending", "recovery-used", "not-me"].includes(e.type) && ms(e.at) > now - 7 * 864e5);
  const usual = {};
  logins.forEach(e => { (usual[e.uid] ||= {})[e.tz] = (usual[e.uid][e.tz] || 0) + 1; });
  const top = uid => Object.entries(usual[uid] || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
  const pts = {}, arcs = [], last = {};
  [...logins].reverse().forEach(e => {
    const g = geoOf(e.tz); if (!g) return;
    const bad = e.type === "device-pending" || e.tz !== top(e.uid);
    const p = pts[g.city] ||= { ...g, n: 0, bad: false, users: new Set() };
    p.n++; p.bad ||= bad; p.users.add(e.email);
    const prev = last[e.uid];
    if (prev && prev.city !== g.city && ms(e.at) - prev.t < 864e5) arcs.push({ from: prev, to: g });
    last[e.uid] = { ...g, t: ms(e.at) };
  });
  worldMap($("map"), Object.values(pts).map(p => ({ ...p, label: `${p.city}: ${p.n} кіру, ${p.users.size} пайдаланушы` })), arcs.slice(-12));
  const unknown = logins.filter(e => !geoOf(e.tz)).length;
  if (unknown) $("map").insertAdjacentHTML("beforeend", `<p class="mute small">Белдеуі картада жоқ кірулер (мысалы, UTC): ${unknown}</p>`);
  // тікелей лента
  const items = [
    ...admEvents.slice(0, 30).map(e => ({ id: "e" + e.id, t: ms(e.at), at: e.at, cls: (EVT[e.type] || [])[1] || "", who: e.email, what: (EVT[e.type] || [esc(e.type)])[0], sub: resName(e.resource) || e.device })),
    ...admAlerts.slice(0, 10).map(a => ({ id: "a" + a.id, t: ms(a.at), at: a.at, cls: "ev-bad alert", who: a.email, what: `Дабыл: тәуекел ${esc(a.score)}`, sub: (a.rules || []).join(", ") }))
  ].sort((a, b) => b.t - a.t).slice(0, 25);
  const fresh = feedSeen ? new Set(items.filter(i => !feedSeen.has(i.id)).map(i => i.id)) : new Set();
  feedSeen = new Set(items.map(i => i.id));
  $("feed").innerHTML = items.map(i => `<li class="${i.cls} ${fresh.has(i.id) ? "new" : ""}"><time>${i.at?.toDate ? i.at.toDate().toLocaleTimeString("kk-KZ") : "…"}</time><div><b>${i.what}</b><span>${esc(i.who)} · ${esc(i.sub)}</span></div></li>`).join("") || `<li class="mute">Оқиға әзірге жоқ</li>`;
}
$("csvAll").onclick = () => downloadCSV(`audit-zhurnaly-${stamp()}.csv`, EV_HEAD, admEvents.map(evRow));
$("csvAlerts").onclick = () => downloadCSV(`dabyldar-${stamp()}.csv`, ["Уақыт", "Пошта", "Тәуекел", "Себептері", "Құрылғы"], admAlerts.map(a => [fmtFull(a.at), a.email, a.score, (a.rules || []).join(", "), a.device]));
document.addEventListener("themechange", () => { if (admUsers.length) renderDash(); });
$("users").addEventListener("click", async e => {
  const b = e.target.closest("button[data-u]"); if (!b) return;
  const ref = doc(db, "users", b.dataset.u);
  try {
    if (b.dataset.set === "unsuspend") await updateDoc(ref, { suspendedUntil: Timestamp.fromMillis(0) });
    else await updateDoc(ref, { [b.dataset.set]: b.dataset.v });
    toast("Өзгертілді");
  } catch (err) { toast(errText(err)); }
});
