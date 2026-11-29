import { useState } from "react";
import { ImageOff } from "lucide-react";

export function AlbumImage({ src, alt, className, loading }: {
  src: string;
  alt: string;
  className: string;
  loading?: "lazy" | "eager";
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!src || failedUrl === src) {
    return (
      <span className="flex h-full min-h-48 w-full flex-col items-center justify-center gap-2 text-muted-foreground" role="img" aria-label={alt}>
        <ImageOff className="h-8 w-8" />
        <span className="text-sm">Prévia indisponível</span>
      </span>
    );
  }
  return <img src={src} alt={alt} className={className} loading={loading} onError={() => setFailedUrl(src)} />;
}