// Builds the TV guide from Telia Play's public web API:
//   <dir>/YYYY-MM-DD.json  { channelId: [[start, end, title, desc, genres, image, info, age, family], ...] }
//                          info: episode, country, year; age: 7, 14, 18 or 0 if unknown; family: 1 for family films
//   <dir>/index.json       { updated, days: [{ d, v }], channels: [{ id, group, title, logo }] }
// Telia serves about 16 past days, so the whole history is rebuilt on every run.
//
// Run: node scripts/fetch-epg.mjs [dir]     (default dir: public/data)

import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { addDays, dayStart, local, tvDay } from "../public/time.js";
import { CHANNELS, isRussian } from "./channels.mjs";
import { isFamilyFilm } from "./family.mjs";
import { parseTitle } from "./title.mjs";

const HISTORY_DAYS = 14;
const AHEAD_DAYS = 9;
const PARALLEL = 4;
const API = "https://www.teliaplay.lt/api";
const LOGO = "V3Channel4";

const dir = resolve(process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), "../public/data"));

async function post(path, body) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${API}/${path}`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (attempt === 3) throw new Error(`${e.message} for ${path}`);
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
}

const offered = new Map((await post("channel/all-channels-v3", [LOGO])).channels.map((c) => [c.chId, c]));
const channels = [];
for (const [group, ids] of CHANNELS) for (const id of ids) {
  const c = offered.get(id);
  const sound = c?.descriptionEn?.match(/Dubbing:([^<]*)/i)?.[1] || "";
  if (!/lithuanian/i.test(sound)) {
    console.warn(`Skipping channel ${id} ${c?.chanName || ""}: ${c ? `sound track is "${sound.trim()}"` : "no longer offered"}`);
    continue;
  }
  const logo = c.imageSources?.v3Channel4;
  channels.push({ id, group, title: c.chanName, logo: logo ? `${API}/images?${logo}` : "" });
}

const today = tvDay(Date.now() / 1000);
const first = addDays(today, -HISTORY_DAYS), last = addDays(today, AHEAD_DAYS);
const from = dayStart(first), to = dayStart(addDays(last, 1));
const range = [from, to].map((t) => encodeURIComponent(new Date(t * 1000).toISOString()));

const ENTITIES = { amp: "&", quot: '"', lt: "<", gt: ">", nbsp: " ", "#39": "'" };
const plainText = (html) => (html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
  .replace(/&(amp|quot|lt|gt|nbsp|#39);/g, (_, e) => ENTITIES[e]).replace(/\n{3,}/g, "\n\n").trim();
const ageOf = (rating) => (rating === "S" ? 18 : Number(rating?.match(/\d+/)?.[0] || 0));
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const days = new Map(); // date -> { channelId: programmes }
const queue = [...channels];
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  for (let ch; (ch = queue.shift());) {
    const byStart = new Map();
    for (const p of await post(`epg/guide?channelId=${ch.id}&dateFrom=${range[0]}&dateTo=${range[1]}`, [])) {
      const start = Date.parse(p.progStart) / 1000, end = Date.parse(p.progEnd) / 1000;
      let desc = plainText(p.description);
      if (/[а-яё]{3}/iu.test(desc)) desc = ""; // a few descriptions are only in Russian
      if (start < from || start >= to || !(end > start) || !p.title || isRussian(p.title, desc)) continue;
      const { name, episode, genres, origin } = parseTitle(plainText(p.title));
      const age = ageOf(p.ageRating);
      const family = isFamilyFilm({ group: ch.group, name, episode, genres, age, minutes: (end - start) / 60, hour: local(start).hour });
      const image = p.imageName?.match(/^https?:\/\/images\.media-press[\w.-]*\/([\w.-]+)$/)?.[1] || "";
      byStart.set(start, [start, end, name, desc, capital(genres.join(", ")), image, [episode, origin].filter(Boolean).join(" · "), age, family ? 1 : 0]);
    }
    for (const p of [...byStart.values()].sort((a, b) => a[0] - b[0])) {
      const date = tvDay(p[0]);
      if (!days.has(date)) days.set(date, {});
      (days.get(date)[ch.id] ??= []).push(p);
    }
    console.log(`${ch.title}: ${byStart.size} programmes`);
  }
}));

// Write nothing unless today looks complete, so that a failed run keeps the published guide.
const covered = Object.keys(days.get(today) || {}).length;
if (covered < 15) throw new Error(`Only ${covered} channels have listings for today (${today}) - refusing to update`);

await mkdir(dir, { recursive: true });
for (const name of await readdir(dir)) if (/^\d{4}-\d\d-\d\d\.json$/.test(name)) await rm(join(dir, name));
const index = [];
for (const [d, byChannel] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
  const json = JSON.stringify(byChannel);
  await writeFile(join(dir, `${d}.json`), json);
  index.push({ d, v: createHash("sha1").update(json).digest("hex").slice(0, 8) }); // lets browsers cache a day until it changes
}
await writeFile(join(dir, "index.json"), JSON.stringify({ updated: new Date().toISOString(), days: index, channels }));
console.log(`${index[0].d} -> ${index.at(-1).d} (${index.length} days), ${channels.length} channels`);
