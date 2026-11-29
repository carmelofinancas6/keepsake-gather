import { extractMediaMetadata, type MediaMetadata } from "@/lib/album";
import { isHeicFile } from "@/lib/media-format";

/** Only the separate display copy is converted; the input File is never changed. */
export async function prepareMediaPreview(file: File): Promise<{
  metadata: MediaMetadata;
  preview: File | null;
}> {
  if (!isHeicFile(file)) {
    return { metadata: await extractMediaMetadata(file), preview: null };
  }
  // Browser-only decoder: never evaluate libheif during SSR.
  const { heicTo } = await import("heic-to/csp");
  const blob = await heicTo({ blob: file, type: "image/jpeg", quality: 0.9 });
  const preview = new File([blob], `${file.name}.preview.jpg`, { type: "image/jpeg" });
  return { metadata: await extractMediaMetadata(preview), preview };
}