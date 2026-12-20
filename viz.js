// Графиктер, кірулер картасы, CSV экспорты және тақырып: қосымша мен демо-режимге ортақ.
// Сыртқы кітапханасыз, таза SVG.

const NS = "http://www.w3.org/2000/svg";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- Тақырып (ашық / қараңғы) ----------
export function initTheme(btn) {
  const saved = (() => { try { return localStorage.getItem("theme"); } catch (_) { return null; } })();
  const dark = saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  const apply = d => {
    document.documentElement.dataset.theme = d ? "dark" : "light";
    if (btn) { btn.textContent = d ? "☀" : "☾"; btn.setAttribute("aria-label", d ? "Ашық тақырып" : "Қараңғы тақырып"); btn.title = btn.getAttribute("aria-label"); }
  };
  apply(dark);
  if (btn) btn.onclick = () => {
    const d = document.documentElement.dataset.theme !== "dark";
    try { localStorage.setItem("theme", d ? "dark" : "light"); } catch (_) { }
    apply(d);
    document.dispatchEvent(new Event("themechange"));
  };
}

// Санды біртіндеп өсіру
export function countUp(el, to) {
  const from = Number(el.dataset.v || 0); el.dataset.v = to;
  if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = to; return; }
  const t0 = performance.now(), d = 500;
  const step = t => { const k = Math.min(1, (t - t0) / d); el.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// ---------- Бағаналы диаграмма (жинақталған) ----------
// labels: X осіндегі белгілер; series: [{ name, color, values }]
export function barChart(el, labels, series, { height = 190, every = 3 } = {}) {
  const W = 640, H = height, L = 30, B = 22, T = 10, n = labels.length;
  const tot = labels.map((_, i) => series.reduce((a, s) => a + (s.values[i] || 0), 0));
  const max = Math.max(4, ...tot), nice = Math.ceil(max / 4) * 4;
  const bw = (W - L) / n, y = v => T + (H - T - B) * (1 - v / nice);
  let g = "";
  for (let k = 0; k <= 4; k++) { const v = nice * k / 4; g += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${v}</text>`; }
  labels.forEach((lb, i) => {
    let acc = 0;
    series.forEach(s => {
      const v = s.values[i] || 0; if (!v) return;
      const y0 = y(acc), y1 = y(acc + v); acc += v;
      g += `<rect x="${L + i * bw + bw * .15}" y="${y1}" width="${bw * .7}" height="${Math.max(1, y0 - y1 - .6)}" rx="2" fill="${s.color}" style="animation-delay:${i * 12}ms"><title>${esc(lb)} · ${esc(s.name)}: ${v}</title></rect>`;
    });
    if (i % every === 0) g += `<text x="${L + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle" class="ax">${esc(lb)}</text>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(series.map(s => s.name).join(", "))}">${g}</svg>`
    + `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}</div>`;
}

// ---------- Көлденең бағандар ----------
export function hbars(el, items, color = "var(--ox)") {
  if (!items.length) { el.innerHTML = `<p class="mute">Әзірге дерек жоқ</p>`; return; }
  const max = Math.max(...items.map(i => i.value));
  el.innerHTML = items.map(i => `<div class="hb"><span>${esc(i.label)}</span><div><i style="width:${Math.max(4, i.value / max * 100)}%;background:${i.color || color}"></i></div><b>${i.value}</b></div>`).join("");
}

// ---------- Кірулер картасы ----------
const MAP = { W: 180, H: 69, S: 2, LAT0: 80, b64: "AAAAAAIe8P///wAA8AAAAAA8AAAAAAAAAAAwAjw////4AAIAAAAAAHAAAAAAAAAAAKgvwAf//wAAAAADAAP/wAHIAAAAAADoj38AP/+gAAAAAEAH///MAAAAgBgAAfw3/gD/+gAAAAAEHe///+/9gBAP/6/nbcrwD/+AAAH/Ah7H////////4H//////g8H/gAAAf/6//f////////Mf/////9H4D4AeAA+ev///////////AP/////4A0B4AAAD5/////////////Af3////gHgA4AAAD5///////////LwAHgH///gHkAAAACG4/////////+AIAABAC///4D+AAAAGAx/////////4A4AAAABf///n/gAAAOCB/////////4A4AAAAAf///3/wAAAbH//////////9AgAAAAAP/////wAAAD///////////9AAAAAAAB////8YAAAB///////////8AAAAAAAD////8EAAAB///vv//////5AAAAAAAD////2AAAAB/f5fP//////wAAAAAAAD////gAAAAfxnwPP//////jAAAAAAAD///+AAAAAPCb3/n/////+AAAAAAAAD///8AAAAAfAJf/H////+ECAAAAAAAB///8AAAAAGDRf/n/////mMAAAAAAAA///8AAAAAH+Ai///////E8AAAAAAAAf//wAAAAAP/AA///////BgAAAAAAAAP//gAAAAAf/73///////gAAAAAAAAAD/AQAAAAAf//9/f/////gAAAAAAAAAF+AQAAAAB///+/n/////AAAAAAAAAAC+AAAAAAB///+fwH///+AAAAAAAAAAAeAwAAAAD////f/D///8gAAAAAAAAAAeGEAAAAD////v+B/j/AAAAAAAAAAAAPMAwAAAD////n+AfB+gAAAAAAAAAAAD8AAAAAD////34AeBfAgAAAAAAAAAAAPAAAAAH////3gAcAfAgAAAAAAAAAAADAAAAAD////6AAcAfggAAAAAAAAAAABBwAAAD////8wAMATAIAAAAAAAAAAAAr/AAAB/////gAIASAAAAAAAAAAAAAAH/gAAA/////gACAAAIAAAAAAAAAAAAH/8AAAYH///AAAAsGAAAAAAAAAAAAAH/+AAAAB//+AAAAUOAAAAAAAAAAAAAP/+AAAAB//8AAAAc+gAAAAAAAAAAAAP//gAAAD//4AAAAMeBgAAAAAAAAAAAP//8AAAB//wAAAAGdCuAAAAAAAAAAAf///AAAA//wAAAACAAHgAAAAAAAAAAP///gAAA//wAAAAB4AHwgAAAAAAAAAH///AAAA//wAAAAACIDQIAAAAAAAAAH//+AAAAf/wAAAAAAAAAAAAAAAAAAAD//+AAAA//wgAAAAABxAAAAAAAAAAAD//8AAAA//wgAAAAAHxgBAAAAAAAAAA//8AAAA//jgAAAAAf/gAAAAAAAAAAAf/8AAAA//DgAAAAAf/gAAAAAAAAAAAf/8AAAAf/DAAAAAD//4CAAAAAAAAAAf/wAAAAf/DAAAAAH//4AAAAAAAAAAAf/AAAAAf+DAAAAAH//8AAAAAAAAAAAf/AAAAAP8AAAAAAH//+AAAAAAAAAAA/+AAAAAP8AAAAAAH//+AAAAAAAAAAA/8AAAAAH4AAAAAAD//+AAAAAAAAAAA/8AAAAAHwAAAAAADwf8AAAAAAAAAAA/gAAAAAAAAAAAAACAP4AAAAAAAAAAB/wAAAAAAAAAAAAAAAD4AEAAAAAAAAB+AAAAAAAAAAAAAAAAAAAGAAAAAAAAB6AAAAAAAAAAAAAAAAAwAMAAAAAAAAA8AAAAAAAAAAAAAAAAAQAYAAAAAAAAB4AAAAAAAAAAAAAAAAAAAwAAAAAAAAB4AAAAAAAAAAAAAAAAAAAAAAAAAAAADwAAAAAAAAAACAAAAAAAAAAAAAAAAABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" };
let dotsPath = null;
function land() {
  if (dotsPath) return dotsPath;
  const bytes = atob(MAP.b64); let d = "";
  for (let r = 0; r < MAP.H; r++) for (let c = 0; c < MAP.W; c++) {
    const i = r * MAP.W + c;
    if ((bytes.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1) d += `M${c * 4 + 2} ${r * 4 + 2}h0`;
  }
  return dotsPath = d;
}
const px = (lon, lat) => [(lon + 180) / MAP.S * 4, (MAP.LAT0 - lat) / MAP.S * 4];

// Уақыт белдеуі бойынша шамамен орналасқан жер (браузер IP-ді көрсетпейді)
const TZ = {
  "Asia/Almaty": [76.9, 43.25, "Алматы"], "Asia/Qostanay": [63.6, 53.2, "Қостанай"], "Asia/Aqtobe": [57.2, 50.3, "Ақтөбе"],
  "Asia/Aqtau": [51.2, 43.65, "Ақтау"], "Asia/Atyrau": [51.9, 47.1, "Атырау"], "Asia/Oral": [51.4, 51.2, "Орал"], "Asia/Qyzylorda": [65.5, 44.85, "Қызылорда"],
  "Asia/Tashkent": [69.2, 41.3, "Ташкент"], "Asia/Bishkek": [74.6, 42.9, "Бішкек"], "Asia/Novosibirsk": [82.9, 55.0, "Новосибирск"], "Asia/Omsk": [73.4, 55.0, "Омбы"],
  "Europe/Moscow": [37.6, 55.75, "Мәскеу"], "Europe/Istanbul": [29.0, 41.0, "Стамбул"], "Europe/Berlin": [13.4, 52.5, "Берлин"], "Europe/London": [-0.1, 51.5, "Лондон"],
  "Europe/Paris": [2.35, 48.85, "Париж"], "Asia/Dubai": [55.3, 25.2, "Дубай"], "Asia/Shanghai": [121.5, 31.2, "Шанхай"], "Asia/Tokyo": [139.7, 35.7, "Токио"],
  "Asia/Seoul": [127.0, 37.55, "Сеул"], "Asia/Kolkata": [77.2, 28.6, "Дели"], "Africa/Lagos": [3.4, 6.45, "Лагос"], "America/New_York": [-74.0, 40.7, "Нью-Йорк"],
  "America/Los_Angeles": [-118.2, 34.05, "Лос-Анджелес"], "America/Sao_Paulo": [-46.6, -23.55, "Сан-Паулу"], "Asia/Singapore": [103.8, 1.35, "Сингапур"]
};
TZ["Asia/Astana"] = [71.45, 51.15, "Астана"];
export const geoOf = tz => TZ[tz] ? { lon: TZ[tz][0], lat: TZ[tz][1], city: TZ[tz][2] } : null;
export const CITY = Object.fromEntries(Object.values(TZ).map(([lon, lat, city]) => [city, { lon, lat, city }]));

// points: [{ lon, lat, label, n, bad }], arcs: [{ from:{lon,lat}, to:{lon,lat} }]
// Әдепкіде Еуразия мен Африканы көрсетеміз: Қазақстан ортада, ірірек
export function worldMap(el, points, arcs = [], view = { lon0: -25, lon1: 150, lat0: 72, lat1: -38 }) {
  const [vx0, vy0] = px(view.lon0, view.lat0), [vx1, vy1] = px(view.lon1, view.lat1);
  let g = `<path d="${land()}" class="land"/>`;
  arcs.forEach(a => {
    const [x1, y1] = px(a.from.lon, a.from.lat), [x2, y2] = px(a.to.lon, a.to.lat);
    const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - Math.hypot(x2 - x1, y2 - y1) * .3;
    g += `<path d="M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}" class="arc"/>`;
  });
  points.forEach(p => {
    const [x, y] = px(p.lon, p.lat), r = Math.min(14, 4 + Math.sqrt(p.n || 1) * 1.6);
    g += `<g class="pt ${p.bad ? "bad" : ""}"><circle cx="${x}" cy="${y}" r="${r}" class="halo"/><circle cx="${x}" cy="${y}" r="${Math.max(3.5, r / 2.2)}" class="core"/><title>${esc(p.label)}</title></g>`;
  });
  el.innerHTML = `<svg viewBox="${vx0} ${vy0} ${vx1 - vx0} ${vy1 - vy0}" class="map" role="img" aria-label="Кірулер картасы">${g}</svg>`;
}

// ---------- CSV экспорты (Excel кириллицаны дұрыс ашуы үшін BOM және «;») ----------
export function downloadCSV(name, header, rows) {
  const cell = v => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const text = "\uFEFF" + [header, ...rows].map(r => r.map(cell).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Сандарды бос орынмен бөлу: 15 225
export const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
