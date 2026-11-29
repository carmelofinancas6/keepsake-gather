import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { CheckCircle2, Film, Image as ImageIcon, Upload, X, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  extractMediaMetadata,
  formatFileSize,
  hashGuestToken,
  uploadOriginalFileWithProgress,
} from "@/lib/album";
import { isAcceptedMedia, mediaMimeType, previewStoragePath } from "@/lib/media-format";
import { prepareMediaPreview } from "@/lib/heic-preview";

interface UploadQueueModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  guestName: string;
  guestToken: string;
  onUploaded: () => void;
}

interface QueueItem {
  id: string;
  file: File;
  progress: number;
  status: "pending" | "uploading" | "done" | "error";
  errorMessage?: string;
}

export function UploadQueueModal({
  open,
  onOpenChange,
  eventId,
  guestName,
  guestToken,
  onUploaded,
}: UploadQueueModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [caption, setCaption] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  function addFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const accepted: QueueItem[] = [];
    let rejectedCount = 0;
    for (const file of Array.from(files)) {
      if (isAcceptedMedia(file)) {
        accepted.push({
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          progress: 0,
          status: "pending",
        });
      } else {
        rejectedCount++;
      }
    }
    if (rejectedCount > 0) {
      toast.error(`${rejectedCount} arquivo(s) ignorado(s): envie apenas fotos ou vídeos.`);
    }
    if (accepted.length > 0) {
      setQueue((prev) => [...prev, ...accepted]);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    addFiles(e.target.files);
    e.target.value = "";
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
  }

  function removeItem(id: string) {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleStartUpload() {
    const pending = queue.filter((q) => q.status === "pending" || q.status === "error");
    if (pending.length === 0) return;
    setIsUploading(true);
    let successCount = 0;

    for (const item of pending) {
      setQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: "uploading", progress: 2, errorMessage: "" } : q)),
      );
      try {
        let prepared: Awaited<ReturnType<typeof prepareMediaPreview>>;
        let previewUnavailable = false;
        try {
          prepared = await prepareMediaPreview(item.file);
        } catch {
          // A decoder failure must not prevent preserving the original.
          prepared = { metadata: await extractMediaMetadata(item.file), preview: null };
          previewUnavailable = true;
        }
        const meta = prepared.metadata;
        const uploaded = await uploadOriginalFileWithProgress({
            eventId,
            file: item.file,
            onProgress: (percent) => {
              setQueue((prev) =>
                prev.map((q) => (q.id === item.id ? { ...q, progress: Math.max(2, Math.round(percent * 0.9)) } : q)),
              );
            },
          });
        if (prepared.preview) {
          const { error } = await supabase.storage.from("event-media").upload(
            previewStoragePath(uploaded.storagePath), prepared.preview, { contentType: "image/jpeg" },
          );
          if (error) previewUnavailable = true;
        }

        const { error: dbErr } = await supabase.from("media_items").insert({
          event_id: eventId,
          guest_name: guestName,
          guest_token: await hashGuestToken(guestToken),
          media_type: meta.mediaType,
          storage_path: uploaded.storagePath,
          original_filename: item.file.name,
          mime_type: mediaMimeType(item.file),
          file_size: item.file.size,
          width: meta.width,
          height: meta.height,
          duration_seconds: meta.durationSeconds,
          caption: caption.trim() || null,
        });
        if (dbErr) throw dbErr;
        if (previewUnavailable) toast.warning(`${item.file.name}: original salvo, mas não foi possível gerar a prévia.`);

        successCount++;
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: "done", progress: 100 } : q)),
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erro ao enviar arquivo.";
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: "error", errorMessage: message } : q,
          ),
        );
      }
    }

    setIsUploading(false);
    if (successCount > 0) {
      onUploaded();
      toast.success(
        successCount === 1
          ? "Mídia enviada em qualidade original!"
          : `${successCount} mídias enviadas em qualidade original!`,
      );
    }
  }

  function handleClose(nextOpen: boolean) {
    if (!nextOpen && !isUploading) {
      setQueue([]);
      setCaption("");
    }
    if (!isUploading) onOpenChange(nextOpen);
  }

  const pendingCount = queue.filter((q) => q.status === "pending" || q.status === "error").length;
  const allDone = queue.length > 0 && queue.every((q) => q.status === "done");

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl font-semibold">
            Enviar fotos e vídeos
          </DialogTitle>
          <DialogDescription>
            Seus arquivos são enviados intactos, sem compressão, mantendo resolução original.
          </DialogDescription>
        </DialogHeader>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => !isUploading && inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
            isDragging ? "border-primary bg-primary/5" : "border-border bg-surface-warm/60 hover:border-primary/60"
          }`}
        >
          <Upload className="h-7 w-7 text-primary" />
          <p className="mt-3 text-sm font-medium text-foreground">
            Clique para escolher ou arraste suas fotos e vídeos
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            JPG, PNG, HEIC, WEBP, MP4, MOV · Qualidade original preservada
          </p>
          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/*,.heic,.heif"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {queue.length > 0 ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="upload-caption">Legenda opcional</Label>
              <Input
                id="upload-caption"
                placeholder="Ex.: Brinde da meia-noite!"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                disabled={isUploading}
                maxLength={180}
              />
            </div>

            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {queue.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-border bg-card p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {item.file.type.startsWith("video/") ? (
                        <Film className="h-4 w-4 shrink-0 text-primary" />
                      ) : (
                        <ImageIcon className="h-4 w-4 shrink-0 text-primary" />
                      )}
                      <span className="truncate font-medium text-foreground">{item.file.name}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        {formatFileSize(item.file.size)}
                      </span>
                      {item.status === "done" ? (
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                      ) : item.status === "error" ? (
                        <AlertCircle className="h-4 w-4 text-destructive" />
                      ) : !isUploading ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeItem(item.id)}
                          className="text-muted-foreground hover:text-foreground"
                          aria-label={`Remover ${item.file.name}`}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {item.status === "uploading" || item.status === "done" ? (
                    <div className="mt-2 flex items-center gap-2">
                      <Progress value={item.progress} className="h-1.5 flex-1" />
                      <span className="w-9 text-right text-xs text-muted-foreground">
                        {item.progress}%
                      </span>
                    </div>
                  ) : null}

                  {item.errorMessage ? (
                    <p className="mt-1 text-xs text-destructive">{item.errorMessage}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex justify-end gap-2">
          {allDone ? (
            <Button type="button" onClick={() => handleClose(false)}>
              Concluir
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleClose(false)}
                disabled={isUploading}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleStartUpload}
                disabled={isUploading || pendingCount === 0}
              >
                {isUploading
                  ? "Enviando..."
                  : `Enviar ${pendingCount > 0 ? `(${pendingCount})` : ""}`}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}