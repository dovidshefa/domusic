import { describe, expect, it } from "vitest";
import { detectMediaKind } from "./media-kind";

describe("upload media kind", () => {
  it("identifies an extensionless MP3 from its bytes", async () => {
    const header = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 0xff, 0xfb, 0x90, 0x64, ...new Array<number>(64).fill(0)]);
    expect(await detectMediaKind(new File([header], "Same Title"))).toBe("audio");
  });
  it("identifies an extensionless MP4 from its bytes", async () => {
    const header = new Uint8Array([0, 0, 0, 24, ...Array.from("ftypisom", (c) => c.charCodeAt(0)), 0, 0, 0, 0, ...Array.from("isommp42", (c) => c.charCodeAt(0))]);
    expect(await detectMediaKind(new File([header], "Same Title"))).toBe("video");
  });
  it("uses MIME or extension when no signature is available", async () => {
    expect(await detectMediaKind(new File([new Uint8Array(32)], "Same Title", { type: "video/mp4" }))).toBe("video");
    expect(await detectMediaKind(new File([new Uint8Array(32)], "Same Title.mp3"))).toBe("audio");
  });
  it("does not silently classify an unknown extensionless file as audio", async () => {
    await expect(detectMediaKind(new File([new Uint8Array(32)], "Unknown"))).rejects.toThrow("Couldn't identify");
  });
});