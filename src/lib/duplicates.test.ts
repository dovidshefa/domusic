import { describe, expect, it } from "vitest";
import { findDuplicateGroups, findRenamedMatch, songFingerprint } from "./duplicates";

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
  it("does not match different titles sharing an artist or prefix", () => {
    expect(findRenamedMatch("Avraham Fried - Aleh Katan.mp3", [{ id: "1", song: "Avraham Fried - Tanya", artist: "Avraham Fried" }])).toBeUndefined();
    expect(findRenamedMatch("Shwekey - Racheim.mp3", [{ id: "1", song: "Shwekey - Maamin", artist: "Shwekey" }])).toBeUndefined();
    expect(findRenamedMatch("Wedding - Dance 2.mp3", [{ id: "1", song: "Wedding - Dance 1", artist: "Band" }])).toBeUndefined();
    expect(findRenamedMatch("Track 02.mp3", [{ id: "1", song: "Track 01", artist: "Unknown" }])).toBeUndefined();
  });
  it("does not confuse a trailing artist name with the title", () => {
    const vids = [{ id: "k", song: "Kum Hithalech - Baruch Levine Official ברוך לוין (720p)", artist: "Music Video", kind: "video" }];
    expect(findRenamedMatch("Shalom Aleichem - Baruch Levine Official ברוך לוין (720p).mp4", vids, "video")).toBeUndefined();
    expect(findRenamedMatch("Miami Boys Choir - Yerushalayim.mp3", [{ id: "y", song: "Freilach Band - Yerushalayim", artist: "Mordechai Shapiro" }])).toBeUndefined();
  });
  it("allows MP3 and MP4 with the same title but detects same-kind copies", () => {
    const songs = [{ id: "1", song: "Racheim", artist: "Shwekey", kind: "audio" }];
    expect(findRenamedMatch("Racheim.mp4", songs, "video")).toBeUndefined();
    expect(findRenamedMatch("01 - Shwekey - Racheim [HQ].mp3", songs, "audio")?.id).toBe("1");
    expect(findRenamedMatch("Racheim", songs, "video")).toBeUndefined();
    expect(findRenamedMatch("Racheim", songs, "audio")?.id).toBe("1");
  });
  it("keeps audio and video separate in the library duplicate review", () => {
    const items = [{ id: "a", song: "Racheim", artist: "Shwekey", kind: "audio" }, { id: "v", song: "Racheim", artist: "Shwekey", kind: "video" }];
    expect(findDuplicateGroups(items)).toEqual([]);
    expect(findDuplicateGroups([...items, { ...items[0], id: "a2", song: "Racheim", kind: "audio" }])).toHaveLength(1);
  });
});
