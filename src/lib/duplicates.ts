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

/** Only the title side is a candidate; a shared artist/prefix is never a song match. */
function titleKey(raw: string, artist?: string | null): string {
  const parts = raw.replace(/\.[a-z0-9]{2,4}$/i, "").split(/\s[-–—|]\s|\s?[–—|]\s?/)
    .map(songFingerprint).filter(Boolean);
  let title = parts.length > 1 ? (parts.at(-1) ?? "") : songFingerprint(raw);
  const artistKey = songFingerprint(artist ?? "");
  if (artistKey && title.startsWith(`${artistKey} `)) title = title.slice(artistKey.length + 1);
  return title;
}

export type MatchTarget = { id: string; song: string; artist?: string | null; kind?: string };

/** Returns the first target that is the same song as `fileName`, even when renamed. */
export function findRenamedMatch<T extends MatchTarget>(fileName: string, targets: T[], kind?: "audio" | "video"): T | undefined {
  for (const t of targets) {
    if (kind && t.kind !== kind) continue;
    const known = titleKey(t.song, t.artist);
    const incoming = titleKey(fileName, t.artist);
    // Empty and generic track-number-only names aren't enough evidence to block an upload.
    if (!known || !incoming || /^(?:track\s*)?\d+$/i.test(known)) continue;
    if (incoming === known) return t;
  }
  return undefined;
}
