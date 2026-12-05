import logoAsset from "@/assets/lchaim-logo-refined.png.asset.json";

export function trackArtwork(cover?: string | null, artistPicture?: string | null): string {
  if (artistPicture) return artistPicture;
  if (!cover?.trim() || /(?:^|\/\/)picsum\.photos(?:\/|$)/i.test(cover)) return logoAsset.url;
  return cover;
}