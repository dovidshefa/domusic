/** Normalize a song title for duplicate matching (case, spacing, punctuation, "(official video)" tags). */
export function normalizeTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,4}$/, "")
    .replace(/[([](official|lyrics?|audio|video|hd|hq|4k|music video|visualizer)[^)\]]*[)\]]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function dupKey(song: string, artist?: string | null): string {
  const a = (artist ?? "").toLowerCase();
  const generic = !a || a === "your upload" || a === "unknown";
  return normalizeTitle(song) + "|" + (generic ? "" : normalizeTitle(a));
}

/** Groups items sharing the same title (and same artist when both are known). */
export function findDuplicateGroups<T extends { id: string; song: string; artist?: string | null; kind?: string }>(items: T[]): T[][] {
  const byTitle = new Map<string, T[]>();
  for (const t of items) {
    const title = normalizeTitle(t.song);
    if (!title) continue;
    const k = `${t.kind ?? "unknown"}|${title}`;
    byTitle.set(k, [...(byTitle.get(k) ?? []), t]);
  }
  const groups: T[][] = [];
  for (const list of byTitle.values()) {
    if (list.length < 2) continue;
    const byArtist = new Map<string, T[]>();
    const generic: T[] = [];
    for (const t of list) {
      const k = dupKey(t.song, t.artist).split("|")[1];
      if (!k) generic.push(t);
      else byArtist.set(k, [...(byArtist.get(k) ?? []), t]);
    }
    if (byArtist.size <= 1) groups.push(list);
    else for (const g of byArtist.values()) if (g.length + generic.length > 1) groups.push([...g, ...generic]);
  }
  return groups;
}

const TAG_WORDS =
  "official|lyrics?|lyric video|audio|video|clip|hd|hq|4k|8k|\\d{3,4}p|\\d{2,3}\\s?kbps|music video|visualizer|live|remaster(?:ed)?|explicit|clean|full|version|prod[^)\\]]*|קליפ|רשמי|מילים";

/** Aggressive cleanup of a file name or title so renamed copies of one song compare equal. */
export function songFingerprint(raw: string): string {
  let s = raw.normalize("NFKC").toLowerCase();
  s = s.replace(/\.(mp3|m4a|aac|wav|flac|ogg|opus|wma|mp4|mov|webm|mkv|avi)$/i, "");
  s = s.replace(/[\u0591-\u05C7]/g, ""); // Hebrew niqqud / cantillation
  s = s.replace(/[_]+/g, " ");
  s = s.replace(/[([{][^)\]}]*[)\]}]/g, (m) => (new RegExp(`(${TAG_WORDS}|feat|ft\\.?)`, "i").test(m) ? " " : m));
  s = s.replace(/\s(feat\.?|ft\.?|featuring)\s.*$/i, " ");
  s = s.replace(/(^|\s)(?:קליפ|רשמי|מילים)(?=\s|$)/gu, "$1");
  s = s.replace(new RegExp(`\\b(${TAG_WORDS})\\b`, "gi"), " ");
  s = s.replace(/^\s*(track\s*)?\d{1,3}\s*[-.)_:]+\s*/i, ""); // "01 - ", "1. ", "Track 02 - "
  s = s.replace(/^\s*track\s*\d{1,3}\s+/i, "");
  return s.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function parts(raw: string): string[] {
  return raw.replace(/\.[a-z0-9]{2,4}$/i, "").split(/\s[-–—|]\s|\s?[–—|]\s?/).map(songFingerprint).filter(Boolean);
}

function cleanParts(raw: string): string[] {
  const p = parts(raw);
  while (p.length > 1 && /^(?:track\s*)?\d{1,3}$/.test(p[0] ?? "")) p.shift();
  return p;
}

const GENERIC_ARTIST = /^(your upload|music video|unknown|)$/;

function sameArtist(part: string, artist: string): boolean {
  if (!artist || GENERIC_ARTIST.test(artist)) return false;
  return part === artist || part.includes(artist) || artist.includes(part);
}

function stripArtist(title: string, artist: string): string {
  return artist && !GENERIC_ARTIST.test(artist) && title.startsWith(`${artist} `) ? title.slice(artist.length + 1) : title;
}

export type MatchTarget = { id: string; song: string; artist?: string | null; kind?: string };

/**
 * Returns the first target that is the same song as `fileName`, even when renamed.
 * Every part of the name must match; a part may be dropped only when it is the known artist.
 */
export function findRenamedMatch<T extends MatchTarget>(fileName: string, targets: T[], kind?: "audio" | "video"): T | undefined {
  const inc = cleanParts(fileName);
  if (!inc.length) return undefined;
  for (const t of targets) {
    if (kind && t.kind !== kind) continue;
    const artist = songFingerprint(t.artist ?? "");
    const known = cleanParts(t.song).map((x) => stripArtist(x, artist));
    const mine = inc.map((x) => stripArtist(x, artist));
    if (!known.length || known.every((k) => /^(?:track\s*)?\d+$/i.test(k))) continue;
    const a = [...mine].sort().join("|"), b = [...known].sort().join("|");
    if (a === b) return t;
    // "Title" vs "Artist - Title" (either direction): the extra part must be this song's artist.
    const [short, long] = mine.length < known.length ? [mine, known] : [known, mine];
    if (short.length === 1 && long.length === 2) {
      const i = long.indexOf(short[0] ?? "");
      if (i >= 0 && sameArtist(long[1 - i] ?? "", artist)) return t;
    }
  }
  return undefined;
}
