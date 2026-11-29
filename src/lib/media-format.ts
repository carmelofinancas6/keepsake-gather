type FileIdentity = { name: string; type: string };

export function isHeicFile(file: FileIdentity): boolean {
  return /\.(heic|heif)$/i.test(file.name) || /^image\/(heic|heif)(-sequence)?$/i.test(file.type);
}

export function isAcceptedMedia(file: FileIdentity): boolean {
  return isHeicFile(file) || file.type.startsWith("image/") || file.type.startsWith("video/");
}

export function mediaMimeType(file: FileIdentity): string {
  if (isHeicFile(file)) {
    return /\.heif$/i.test(file.name) || /^image\/heif/i.test(file.type) ? "image/heif" : "image/heic";
  }
  return file.type || "application/octet-stream";
}

export function previewStoragePath(originalPath: string): string {
  return `${originalPath}.preview.jpg`;
}

export function mediaStoragePaths(originalPath: string, mimeType = ""): string[] {
  return isHeicFile({ name: originalPath, type: mimeType })
    ? [originalPath, previewStoragePath(originalPath)]
    : [originalPath];
}