import { fileTypeFromBlob } from "file-type";

export type MediaKind = "audio" | "video";
const detected = new WeakMap<File, Promise<MediaKind>>();

/** Use file signatures first: a missing or renamed extension must not change media kind. */
export function detectMediaKind(file: File): Promise<MediaKind> {
  const cached = detected.get(file);
  if (cached) return cached;
  const result = (async (): Promise<MediaKind> => {
    const format = await fileTypeFromBlob(file).catch(() => undefined);
    const mime = format?.mime ?? file.type;
    if (mime.startsWith("audio/")) return "audio";
    if (mime.startsWith("video/")) return "video";
    if (/\.(mp3|m4a|aac|wav|flac|ogg|opus|wma|aiff?)$/i.test(file.name)) return "audio";
    if (/\.(mp4|mov|webm|mkv|avi|m4v|mpeg|mpg)$/i.test(file.name)) return "video";
    throw new Error(`Couldn't identify "${file.name}" as music or video. Please export it as MP3 or MP4 and try again.`);
  })();
  detected.set(file, result);
  return result;
}