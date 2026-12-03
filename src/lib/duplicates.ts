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
export function findDuplicateGroups<T extends { id: string; song: string; artist?: string | null }>(items: T[]): T[][] {
  const byTitle = new Map<string, T[]>();
  for (const t of items) {
    const k = normalizeTitle(t.song);
    if (!k) continue;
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
  s = s.replace(new RegExp(`\\b(${TAG_WORDS})\\b`, "gi"), " ");
  s = s.replace(/^\s*(track\s*)?\d{1,3}\s*[-.)_:]+\s*/i, ""); // "01 - ", "1. ", "Track 02 - "
  s = s.replace(/^\s*track\s*\d{1,3}\s+/i, "");
  return s.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Possible titles hidden in a name: whole thing, and each side of "Artist - Title". */
function candidates(raw: string): string[] {
  const out = new Set<string>();
  const full = songFingerprint(raw);
  if (full) out.add(full);
  const parts = raw.replace(/\.[a-z0-9]{2,4}$/i, "").split(/\s[-–—|]\s|\s?[–—|]\s?/);
  if (parts.length > 1) for (const p of parts) { const f = songFingerprint(p); if (f.length >= 3) out.add(f); }
  return [...out];
}

export type MatchTarget = { id: string; song: string; artist?: string | null };

/** Returns the first target that is the same song as `fileName`, even when renamed. */
export function findRenamedMatch<T extends MatchTarget>(fileName: string, targets: T[]): T | undefined {
  const fileKeys = candidates(fileName);
  if (fileKeys.length === 0) return undefined;
  const fileTokens = new Set(songFingerprint(fileName).split(" ").filter(Boolean));
  for (const t of targets) {
    const keys = candidates(t.song);
    if (keys.some((k) => fileKeys.includes(k))) return t;
    // all words of the known title appear in the file name (plus at most the artist and a couple of extras)
    const words = (keys[0] ?? "").split(" ").filter(Boolean);
    const artistWords = new Set(songFingerprint(t.artist ?? "").split(" ").filter(Boolean));
    const extras = [...fileTokens].filter((w) => !words.includes(w) && !artistWords.has(w)).length;
    if (words.length >= 2 && words.join("").length >= 6 && words.every((w) => fileTokens.has(w)) && extras <= 1) return t;
  }
  return undefined;
}
