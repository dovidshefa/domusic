import { describe, expect, it } from "vitest";
import { findRenamedMatch, songFingerprint } from "./duplicates";

const lib = [
  { id: "a", song: "Racheim", artist: "Shwekey" },
  { id: "b", song: "Hallelu", artist: "Ishay Ribo" },
  { id: "c", song: "אני מאמין", artist: "Avraham Fried" },
];

describe("renamed duplicate detection", () => {
  it("catches track numbers, tags and artist prefixes", () => {
    expect(findRenamedMatch("01. Shwekey - Racheim (Official Video) [HQ].mp3", lib)?.id).toBe("a");
    expect(findRenamedMatch("Track 02 - hallelu_1080p.mp4", lib)?.id).toBe("b");
    expect(findRenamedMatch("Ishay Ribo – Hallelu (Lyrics).m4a", lib)?.id).toBe("b");
  });
  it("ignores Hebrew vowel marks", () => {
    expect(songFingerprint("אֲנִי מַאֲמִין")).toBe("אני מאמין");
    expect(findRenamedMatch("אֲנִי מַאֲמִין - קליפ רשמי.mp3", lib)?.id).toBe("c");
  });
  it("does not flag different songs", () => {
    expect(findRenamedMatch("Shwekey - Vehi Sheamda.mp3", lib)).toBeUndefined();
    expect(findRenamedMatch("Racheim Aleinu Medley Part 2 Live Wedding.mp3", [{ id: "x", song: "Racheim Aleinu", artist: "" }])).toBeUndefined();
  });
});
