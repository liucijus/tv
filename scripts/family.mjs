// Decides whether a programme is a film for the whole family, from Telia's genres, age rating and length.
const FAMILY = ["visai šeimai", "vaikams", "animacinis"];
const NOT_FAMILY = ["siaubo", "erotinis", "dokumentika", "apie gamtą"];
const MAX_AGE = 7;                 // N-14 and S are out
const MIN_MINUTES = 60;            // shorter ones are cartoon episodes
const EARLIEST = 5, LATEST = 22;   // start hours; night repeats are out
// Corrections by title. ALWAYS: family films that Telia does not tag as such.
const ALWAYS = [
  /^Haris Poteris/, /^Pasaka apie/, /^Mavka\b/, /^Vonka$/, /^Pelenė$/, /^Undinėlė$/, /^Šv\. Mikalojaus nuotykiai$/, /Bethoveno/, /^Dogtanjanas/,
];
const NEVER = [];

export function isFamilyFilm({ group, name, episode, genres, age, minutes, hour }) {
  if (group === "Kiti") return false; // regional and music channels show studio programmes, not films
  if (episode || minutes < MIN_MINUTES || hour < EARLIEST || hour >= LATEST) return false;
  if (age > MAX_AGE || genres.some((g) => NOT_FAMILY.includes(g)) || NEVER.some((t) => t.test(name))) return false;
  if (group === "Vaikams" || ALWAYS.some((t) => t.test(name))) return true;
  // Romantic TV dramas are often tagged "visai šeimai" as well.
  if (genres.includes("melodrama") && !genres.includes("komedija")) return false;
  return genres.some((g) => FAMILY.includes(g));
}
