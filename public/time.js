// Vilnius-local time helpers, shared by the page and the Node scripts.
export const TZ = "Europe/Vilnius";
// A "TV day" runs 05:00 -> 05:00, so late-night films belong to the evening before.
export const DAY_START_HOUR = 5;

const fmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** Vilnius date, hour and HH:MM of a unix timestamp (seconds). */
export function local(t) {
  const o = {};
  for (const p of fmt.formatToParts(new Date(t * 1000))) o[p.type] = p.value;
  return { date: `${o.year}-${o.month}-${o.day}`, hour: +o.hour, hhmm: `${o.hour}:${o.minute}` };
}

export function addDays(date, n) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Unix seconds of a whole Vilnius hour on a date (DST-safe). */
export function at(date, hour) {
  const [y, m, d] = date.split("-").map(Number);
  for (const off of [2, 3]) {
    const t = Date.UTC(y, m - 1, d, hour - off) / 1000;
    const l = local(t);
    if (l.date === date && l.hour === hour) return t;
  }
  throw new Error(`No ${hour}:00 on ${date}`);
}

export const dayStart = (date) => at(date, DAY_START_HOUR);

/** TV day a timestamp belongs to. */
export function tvDay(t) {
  const l = local(t);
  return l.hour < DAY_START_HOUR ? addDays(l.date, -1) : l.date;
}
