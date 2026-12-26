// Channels of the "MIDI Telia Play+" plan that have a Lithuanian sound track, in display order.
// Plan: https://www.telia.lt/privatiems/televizija/ismanioji/kanalai/midi (checked 2026-12-25)
// Numbers are Telia Play channel ids. fetch-epg.mjs also checks the sound track on every run
// and drops a channel that no longer has Lithuanian.
export const CHANNELS = [
  ["Lietuvos", [
    1000, // LRT Televizija
    1300, // LNK
    1200, // TV3
    1400, // BTV
    1700, // Lietuvos rytas TV
    1600, // TV6
    1500, // TV1
    10061, // TV8
    9006, // Info TV
    1100, // LRT Plius
    1000019826, // Delfi TV
    1000020226, // 2TV
    1800, // Balticum TV
    1019720, // Balticum Platinum
  ]],
  ["Vaikams", [
    1000020326, // Kidzone
    4750, // Nickelodeon
  ]],
  ["Sportas", [
    10003, // Sport1
    1000050215, // Sport2
  ]],
  ["Kiti", [
    10027, // Žvaigždė
    10060, // LRT Lituanica
    2100, // Pūkas TV
    10700, // Marijampolės TV
    2200, // Etaplius TV
    10020, // Seimas tiesiogiai
  ]],
];

/** Programmes in Russian on otherwise Lithuanian channels. */
export const isRussian = (title, description) =>
  /^Rusų gatvė/.test(title) || /rusų kalba(?!\p{L})/iu.test(`${title} ${description}`) || /[а-яё]{3}/iu.test(title);
