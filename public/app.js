import { addDays, dayStart, local, tvDay } from "./time.js";

const IMAGE = (name) => `https://images.media-press-ssl.cloud/${name}`;
const MAX_RESULTS = 200;

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
};
const now = () => Date.now() / 1000;
const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } },
};
const dateFmt = (options) => {
  const f = new Intl.DateTimeFormat("lt", { timeZone: "UTC", ...options });
  return (date) => f.format(new Date(`${date}T12:00Z`));
};
const weekday = dateFmt({ weekday: "short" });
const dayMonth = dateFmt({ month: "2-digit", day: "2-digit" });
const longDate = dateFmt({ weekday: "long", month: "long", day: "numeric" });

let index;
let groups = []; // channel group names, in display order
let favourites = new Set(store.get("favourites", []));
const state = {
  date: null,
  family: false, // show only family films; stays on when the day changes
  allDays: false, // with family films: every day, or only the selected one
  group: store.get("group", favourites.size ? "fav" : "Lietuvos"),
  query: "",
};

const today = () => tvDay(now());
/** True when the page lists several days, so no single day is selected. */
const spansDays = () => !!state.query || (state.family && state.allDays);
const hasDay = (date) => index.days.some((x) => x.d === date);

const cache = new Map();
function loadDay(date) {
  const day = index.days.find((x) => x.d === date);
  if (!day) return Promise.resolve({});
  const url = `data/${date}.json?v=${day.v}`;
  if (!cache.has(url)) {
    const p = fetch(url).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return cache.get(url);
}

function notice(text) { $("notice").textContent = text; $("notice").hidden = !text; }

function inGroup(ch) {
  if (state.group === "all") return true;
  if (state.group === "fav") return favourites.has(ch.id);
  return ch.group === state.group;
}

// ---- controls ----

function renderDays() {
  const t = today();
  $("days").replaceChildren(...index.days.map(({ d }) => {
    const label = d === t ? "Šiandien" : d === addDays(t, -1) ? "Vakar" : d === addDays(t, 1) ? "Rytoj" : weekday(d);
    const a = el("a", { href: `#${d}`, className: d > t ? "upcoming" : "" }, el("b", {}, label), el("span", {}, dayMonth(d)));
    if (d === state.date && !spansDays()) a.setAttribute("aria-current", "date");
    return a;
  }));
  const strip = $("days"), current = strip.querySelector("[aria-current]");
  if (current) strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
}

function chip(label, pressed, onclick) {
  const b = el("button", { type: "button", onclick }, label);
  b.setAttribute("aria-pressed", pressed);
  return b;
}

function renderFilters() {
  $("filters").hidden = !!state.query;
  $("modes").replaceChildren(chip("Šeimos filmai", state.family, () => { state.family = state.allDays = !state.family; render(); }));
  const pick = (g) => () => { state.group = g; store.set("group", g); render(); };
  $("groups").replaceChildren(
    chip("★ Mėgstami", state.group === "fav", pick("fav")),
    ...groups.map((g) => chip(g, state.group === g, pick(g))),
    chip("Visi", state.group === "all", pick("all")));
}

// ---- programme rows ----

const length = ([start, end]) => {
  const m = Math.round((end - start) / 60), h = Math.floor(m / 60);
  return [h && `${h} val.`, m % 60 && `${m % 60} min.`].filter(Boolean).join(" ");
};
const age = (p) => (p[7] ? `N-${p[7]}` : "");

function row(p, ch, showChannel) {
  const [start, end, title, , genres] = p, t = now();
  const live = start <= t && t < end;
  const b = el("button", { type: "button", className: `row${live ? " live" : start > t ? " upcoming" : ""}`, onclick: () => openDetails(p, ch) },
    el("time", {}, local(start).hhmm),
    el("span", { className: "what" }, el("span", { className: "title" }, title),
      showChannel ? el("small", {}, [ch.title, length(p), age(p)].filter(Boolean).join(" · ")) : genres ? el("small", {}, genres) : null));
  if (live) {
    const bar = el("span", { className: "progress" });
    bar.style.setProperty("--done", `${((t - start) / (end - start)) * 100}%`);
    b.append(bar);
  }
  return b;
}

function channelCard(ch, list) {
  const fav = favourites.has(ch.id);
  const star = el("button", {
    type: "button", className: "star", textContent: fav ? "★" : "☆",
    onclick: () => { if (!favourites.delete(ch.id)) favourites.add(ch.id); store.set("favourites", [...favourites]); render(); },
  });
  star.setAttribute("aria-label", `${ch.title}: mėgstamas kanalas`);
  star.setAttribute("aria-pressed", fav);
  return el("section", { className: "channel" },
    el("h3", {}, ch.logo ? el("img", { src: ch.logo, alt: "", loading: "lazy", onerror() { this.remove(); } }) : null, el("span", {}, ch.title), star),
    ...(list.length ? list.map((p) => row(p, ch)) : [el("p", { className: "empty" }, "Programos nėra")]));
}

let renderId = 0;
async function render() {
  const id = ++renderId;
  renderDays();
  renderFilters();
  if (state.query) {
    const q = plain(state.query);
    return renderList(id, `Paieška: ${state.query}`, index.days, index.channels, (p) => plain(p[2]).includes(q));
  }
  if (state.family) {
    const days = state.allDays ? index.days : index.days.filter(({ d }) => d === state.date);
    return renderList(id, "Šeimos filmai", days, index.channels.filter(inGroup), (p) => p[8]);
  }
  $("heading").textContent = longDate(state.date);
  try {
    const isToday = state.date === today();
    const [day, before] = await Promise.all([loadDay(state.date), isToday ? loadDay(addDays(state.date, -1)) : {}]);
    if (id !== renderId) return;
    const channels = index.channels.filter(inGroup);
    const start = dayStart(state.date);
    $("content").className = "grid";
    $("content").replaceChildren(...channels.map((ch) => {
      // At 05:00 a programme from the previous TV day may still be running.
      const running = (before[ch.id] || []).filter((p) => p[1] > start);
      return channelCard(ch, [...running, ...(day[ch.id] || [])]);
    }));
    if (!channels.length) $("content").replaceChildren(el("p", { className: "empty" }, "Pažymėkite kanalus žvaigždute ☆ ir jie atsiras čia."));
  } catch {
    if (id === renderId) $("content").replaceChildren(el("p", { className: "empty" }, "Šios dienos nepavyko įkelti. Patikrinkite interneto ryšį."));
  }
}

/** Matching programmes from the given days, grouped by day. */
async function renderList(id, heading, days, channels, matches) {
  $("heading").textContent = heading;
  $("content").className = "results";
  const loaded = await Promise.allSettled(days.map(({ d }) => loadDay(d)));
  if (id !== renderId) return;
  let count = 0;
  const sections = [];
  days.forEach(({ d }, i) => {
    const hits = [];
    for (const ch of channels) for (const p of loaded[i].value?.[ch.id] || []) {
      if (matches(p)) hits.push([p, ch]);
    }
    count += hits.length;
    if (hits.length) sections.push([d, hits.sort((a, b) => a[0][0] - b[0][0])]);
  });
  // Newest recordings first, then what has not aired yet.
  const t = today();
  const ordered = [...sections.filter(([d]) => d <= t).reverse(), ...sections.filter(([d]) => d > t)];
  let left = MAX_RESULTS;
  const nodes = [];
  for (const [d, hits] of ordered) {
    if (left <= 0) break;
    nodes.push(el("section", { className: "channel" }, el("h3", {}, longDate(d)), ...hits.slice(0, left).map(([p, ch]) => row(p, ch, true))));
    left -= hits.length;
  }
  const failed = loaded.filter((r) => r.status === "rejected").length;
  $("content").replaceChildren(
    el("p", { className: "empty" }, (count ? `Rasta: ${count}${count > MAX_RESULTS ? `, rodoma ${MAX_RESULTS}` : ""}` : "Nieko nerasta")
      + (failed ? `. Nepavyko įkelti dienų: ${failed}` : "")),
    spansDays() ? "" : chip("Rodyti visas dienas", false, () => { state.allDays = true; render(); }),
    ...nodes);
}

// ---- details ----

function openDetails(p, ch) {
  const [start, end, title, desc, genres, image, info] = p;
  const img = $("d-image");
  img.hidden = true;
  img.onload = () => { img.hidden = false; };
  if (image) img.src = IMAGE(image); else img.removeAttribute("src");
  $("d-when").textContent = `${ch.title} · ${longDate(local(start).date)}, ${local(start).hhmm}–${local(end).hhmm}`;
  $("d-title").textContent = title;
  $("d-info").textContent = info;
  $("d-genres").textContent = [genres, age(p)].filter(Boolean).join(" · ");
  $("d-desc").textContent = desc || "Aprašymo nėra.";
  $("d-more").onclick = () => { $("details").close(); $("search").value = title; setQuery(title); scrollTo(0, 0); };
  $("details").showModal();
  $("details").scrollTop = 0;
}
$("d-close").onclick = () => $("details").close();
$("details").onclick = (e) => { if (e.target === $("details")) $("details").close(); };

// ---- state changes ----

function setQuery(text) {
  const q = text.trim();
  state.query = q.length >= 2 ? q : "";
  render();
}
let typing;
$("search").oninput = (e) => { clearTimeout(typing); typing = setTimeout(() => setQuery(e.target.value), 200); };

function fromHash() {
  const wanted = location.hash.slice(1);
  state.date = hasDay(wanted) ? wanted : hasDay(today()) ? today() : index.days.at(-1).d;
  state.allDays = false;
  $("search").value = "";
  state.query = "";
  render();
}
addEventListener("hashchange", () => { fromHash(); scrollTo(0, 0); });
// The address does not change when the day is already in it, so go from a list of several days to that day here.
$("days").addEventListener("click", (e) => {
  if (spansDays() && e.target.closest("a")?.hash === `#${state.date}`) { e.preventDefault(); fromHash(); }
});

async function loadIndex() {
  const res = await fetch("data/index.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  index = await res.json();
  groups = [...new Set(index.channels.map((c) => c.group))];
  if (!["fav", "all", ...groups].includes(state.group)) state.group = groups[0];
  const updated = Date.parse(index.updated) / 1000;
  $("footer").textContent = `Atnaujinta ${local(updated).date} ${local(updated).hhmm}. Duomenys: Telia Play, MIDI plano kanalai su lietuvišku garsu. Laikai – Lietuvos laiku, diena prasideda 5 val.`;
  notice(now() - updated > 2 * 86400 ? "Programa neatnaujinta ilgiau nei dvi dienas – laikai gali būti pasikeitę." : "");
}

// Download every day in the background so history and search work offline.
async function prefetch() {
  if (navigator.connection?.saveData || !navigator.serviceWorker) return;
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
  }
  for (const { d, v } of index.days) await fetch(`data/${d}.json?v=${v}`).catch(() => {});
}

let shownDay, lastIndexLoad = 0;
async function refresh() {
  if (document.hidden || !shownDay) return; // hidden, or still starting up
  if (now() - lastIndexLoad > 3600) {
    lastIndexLoad = now();
    await loadIndex().then(prefetch, () => {});
  }
  if (shownDay !== today()) { // the TV day rolled over while the page was open
    const follow = state.date === shownDay;
    shownDay = today();
    if (follow || !hasDay(state.date)) { history.replaceState(null, "", location.pathname); if (!spansDays()) return fromHash(); }
  }
  if (!spansDays() && state.date === today() && !$("details").open) render();
}
document.addEventListener("visibilitychange", refresh);
setInterval(refresh, 60_000);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
try {
  await loadIndex();
  lastIndexLoad = now();
  shownDay = today();
  fromHash();
  prefetch();
} catch {
  notice("Nepavyko įkelti programos. Patikrinkite interneto ryšį ir atnaujinkite puslapį.");
}
