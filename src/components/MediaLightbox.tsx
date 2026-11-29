import { useState, type FormEvent } from "react";
import { Download, Heart, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { downloadOriginalMedia, formatDuration, formatFileSize } from "@/lib/album";
import type { EnrichedMediaItem } from "@/lib/album-queries";

interface MediaLightboxProps {
  item: EnrichedMediaItem | null;
  onClose: () => void;
  guestToken: string;
  onToggleLike: (item: EnrichedMediaItem) => void;
  onAddComment: (mediaId: string, content: string) => Promise<void>;
  onDeleteMedia?: (item: EnrichedMediaItem) => void;
  onDeleteComment?: (commentId: string) => void;
}

export function MediaLightbox({
  item,
  onClose,
  guestToken,
  onToggleLike,
  onAddComment,
  onDeleteMedia,
  onDeleteComment,
}: MediaLightboxProps) {
  const [commentText, setCommentText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);

  if (!item) return null;

  const isLiked = item.likes.some((l) => l.guest_token === guestToken);
  const resolutionLabel =
    item.width && item.height ? `${item.width} × ${item.height}` : "Original";
  const durationLabel = formatDuration(item.duration_seconds);

  async function handleCommentSubmit(e: FormEvent) {
    e.preventDefault();
    if (!item) return;
    const trimmed = commentText.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      await onAddComment(item.id, trimmed);
      setCommentText("");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownload() {
    if (!item || !item.signedUrl) return;
    setDownloading(true);
    try {
      await downloadOriginalMedia(item.signedUrl, item.original_filename);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao baixar mídia.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto p-0 sm:max-w-5xl">
        <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr]">
          <div className="flex min-h-[320px] items-center justify-center bg-hero-overlay p-3 lg:min-h-[540px]">
            {item.media_type === "video" ? (
              <video
                src={item.signedUrl}
                controls
                playsInline
                className="max-h-[76vh] w-full rounded-md object-contain"
              />
            ) : (
              <img
                src={item.signedUrl}
                alt={item.caption ?? item.original_filename}
                className="max-h-[76vh] w-full rounded-md object-contain"
              />
            )}
          </div>

          <div className="flex flex-col justify-between border-t border-border bg-card p-5 lg:border-t-0 lg:border-l">
            <div className="space-y-4">
              <DialogHeader className="text-left">
                <DialogTitle className="font-display text-2xl font-semibold">
                  {item.guest_name}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {resolutionLabel} · {formatFileSize(item.file_size)}
                  {durationLabel ? ` · ${durationLabel}` : ""} · Qualidade original
                </DialogDescription>
              </DialogHeader>

              {item.caption ? (
                <p className="text-sm text-foreground">{item.caption}</p>
              ) : null}

              <div className="flex flex-wrap items-center gap-2 border-y border-border py-3">
                <Button
                  type="button"
                  variant={isLiked ? "default" : "outline"}
                  size="sm"
                  onClick={() => onToggleLike(item)}
                >
                  <Heart className={`mr-1.5 h-4 w-4 ${isLiked ? "fill-current" : ""}`} />
                  {item.likes.length} {item.likes.length === 1 ? "curtida" : "curtidas"}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownload}
                  disabled={downloading || !item.signedUrl}
                >
                  <Download className="mr-1.5 h-4 w-4" />
                  {downloading ? "Baixando..." : "Baixar original"}
                </Button>

                {onDeleteMedia ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => onDeleteMedia(item)}
                  >
                    <Trash2 className="mr-1.5 h-4 w-4" />
                    Remover
                  </Button>
                ) : null}
              </div>

              <div className="space-y-3">
                <h3 className="font-sans text-xs font-semibold tracking-wider uppercase text-muted-foreground">
                  Comentários ({item.comments.length})
                </h3>
                <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
                  {item.comments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Seja o primeiro a comentar esta lembrança.
                    </p>
                  ) : (
                    item.comments.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-start justify-between gap-2 rounded-lg bg-surface-warm/70 px-3 py-2 text-sm"
                      >
                        <div>
                          <span className="font-medium text-foreground">{c.guest_name}</span>
                          <p className="mt-0.5 text-foreground/90">{c.content}</p>
                        </div>
                        {onDeleteComment ? (
                          <button
                            type="button"
                            onClick={() => onDeleteComment(c.id)}
                            className="shrink-0 text-muted-foreground hover:text-destructive"
                            aria-label="Remover comentário"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <form onSubmit={handleCommentSubmit} className="mt-4 flex items-center gap-2 pt-3 border-t border-border">
              <Input
                placeholder="Escreva um comentário..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                maxLength={500}
                disabled={submitting}
              />
              <Button type="submit" size="icon" disabled={submitting || !commentText.trim()}>
                <Send className="h-4 w-4" />
                <span className="sr-only">Enviar comentário</span>
              </Button>
            </form>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}