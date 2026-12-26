// Telia puts everything in the title: "Name: Episode name (S1 E2). Genre, genre. Country, 2020".
const GENRES = new Set(("apie gamtą|biografinis|detektyvas|dokumentika|drama|fantastinis|istorinis|kataklizmų|karinis|"
  + "komedija|kriminalinis|melodrama|mistinis|muzikinis|nuotykių|orai|pokalbiai|siaubo|sportas|trileris|vaikams|veiksmo|"
  + "vesternas|visai šeimai|erotinis|animacinis").split("|"));
const EPISODE = /\s*\((S\d+ E\d+|\d+ epizodas)\)/;
const ORIGIN = /^(?:\p{Lu}[\p{L} ]+, )?\d{4}$/u;
// Names can end in "!" or "?", so split after any sentence end and drop only the full stop.
const sentences = (s) => s.split(/(?<=[.!?])\s+/).filter(Boolean);
const noStop = (s) => s.replace(/\.$/, "");

const genresOf = (part) => {
  const list = noStop(part).split(",").map((g) => g.trim().toLowerCase()).filter((g) => !/^\d{4}$/.test(g));
  return list.length && list.every((g) => GENRES.has(g)) ? list : null;
};

export function parseTitle(raw) {
  const text = raw.trim();
  const episode = text.match(EPISODE);
  let name, rest;
  if (episode) {
    name = text.slice(0, episode.index);
    rest = sentences(text.slice(episode.index + episode[0].length).replace(/^\.\s*/, ""));
  } else {
    const parts = sentences(text);
    let cut = parts.findIndex((p, i) => i > 0 && genresOf(p));
    if (cut < 0) cut = parts.length > 1 && ORIGIN.test(parts.at(-1)) ? parts.length - 1 : parts.length;
    name = noStop(parts.slice(0, cut).join(" "));
    rest = parts.slice(cut);
  }
  const genres = rest.map(genresOf).find(Boolean) || [];
  const origin = rest.filter((p) => !genresOf(p)).map(noStop).join(". ");
  return { name, episode: episode?.[1] || "", genres, origin };
}
