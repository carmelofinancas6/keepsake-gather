import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Film,
  FolderArchive,
  Heart,
  MessageCircle,
  QrCode,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { QrShareDialog } from "@/components/QrShareDialog";
import { MediaLightbox } from "@/components/MediaLightbox";
import { OriginalDownloadButton } from "@/components/OriginalDownloadButton";
import { AlbumImage } from "@/components/AlbumImage";
import { useEventRealtime } from "@/hooks/use-event-realtime";
import {
  buildAlbumZipBlob,
  deliverFile,
  downloadOriginalMedia,
  formatDuration,
  formatFileSize,
  getOrCreateGuestToken,
  hashGuestToken,
} from "@/lib/album";
import {
  deleteMediaWithFile,
  eventFeedQueryOptions,
  fetchEventById,
  type EnrichedMediaItem,
} from "@/lib/album-queries";

export const Route = createFileRoute("/_authenticated/host/$eventId")({
  head: () => ({
    meta: [
      { title: "Moderação do Evento — Lume" },
      {
        name: "description",
        content: "Modere mídias e comentários, pause envios, gere QR Code e baixe todos os originais.",
      },
      { property: "og:title", content: "Moderação do Evento — Lume" },
      {
        property: "og:description",
        content: "Modere mídias e comentários, pause envios, gere QR Code e baixe todos os originais.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HostEventModerationPage,
});

function HostEventModerationPage() {
  const { eventId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();

  const { data: event, isLoading: loadingEvent } = useQuery({
    queryKey: ["event", "id", eventId],
    queryFn: () => fetchEventById(eventId),
  });
  const { data: feed = [], isLoading: loadingFeed } = useQuery({
    ...eventFeedQueryOptions(eventId),
    enabled: Boolean(eventId),
  });

  useEventRealtime(eventId);

  const [qrOpen, setQrOpen] = useState(false);
  const [activeMediaId, setActiveMediaId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [zipBlob, setZipBlob] = useState<Blob | null>(null);
  const [guestHash, setGuestHash] = useState("");
  useEffect(() => { void hashGuestToken(getOrCreateGuestToken()).then(setGuestHash); }, []);
  const [zipProgress, setZipProgress] = useState({ done: 0, total: 0 });

  const activeMedia = activeMediaId ? (feed.find((m) => m.id === activeMediaId) ?? null) : null;
  const mediaVersion = feed.map((item) => item.id).join(",");
  useEffect(() => { setZipBlob(null); }, [mediaVersion]);

  async function handleToggleUploads(checked: boolean) {
    if (!event) return;
    const { error } = await supabase
      .from("events")
      .update({ uploads_enabled: checked, updated_at: new Date().toISOString() })
      .eq("id", event.id);
    if (error) {
      toast.error("Não foi possível alterar o status de envios.");
      return;
    }
    toast.success(checked ? "Envios dos convidados reabertos." : "Envios dos convidados pausados.");
    void queryClient.invalidateQueries({ queryKey: ["event", "id", eventId] });
    void queryClient.invalidateQueries({ queryKey: ["host-events"] });
  }

  async function handleSaveTitle(e: FormEvent) {
    e.preventDefault();
    if (!event || !editingTitle?.trim()) return;
    setSavingSettings(true);
    const { error } = await supabase
      .from("events")
      .update({ title: editingTitle.trim(), updated_at: new Date().toISOString() })
      .eq("id", event.id);
    setSavingSettings(false);
    if (error) {
      toast.error("Não foi possível salvar o nome.");
      return;
    }
    setEditingTitle(null);
    toast.success("Nome do evento atualizado.");
    void queryClient.invalidateQueries({ queryKey: ["event", "id", eventId] });
    void queryClient.invalidateQueries({ queryKey: ["host-events"] });
  }

  async function handleDeleteMedia(item: EnrichedMediaItem) {
    if (!window.confirm(`Remover "${item.original_filename}" enviada por ${item.guest_name}?`)) {
      return;
    }
    try {
      await deleteMediaWithFile(item);
      if (activeMediaId === item.id) setActiveMediaId(null);
      toast.success("Mídia removida do álbum.");
      void queryClient.invalidateQueries({ queryKey: ["event-feed", eventId] });
      void queryClient.invalidateQueries({ queryKey: ["host-events"] });
    } catch {
      toast.error("Erro ao remover a mídia.");
    }
  }

  async function handleDeleteComment(commentId: string) {
    const { error } = await supabase.from("media_comments").delete().eq("id", commentId);
    if (error) {
      toast.error("Erro ao remover comentário.");
      return;
    }
    toast.success("Comentário removido.");
    void queryClient.invalidateQueries({ queryKey: ["event-feed", eventId] });
  }

  async function handleDownloadAllZip() {
    if (!event || feed.length === 0) return;
    if (zipBlob) { await deliverFile(zipBlob, `${event.slug}-originais.zip`); return; }
    setZipBusy(true);
    setZipProgress({ done: 0, total: feed.length });
    try {
      const blob = await buildAlbumZipBlob(feed, (done, total) => setZipProgress({ done, total }));
      setZipBlob(blob);
      if (!window.matchMedia("(pointer: coarse)").matches) await deliverFile(blob, `${event.slug}-originais.zip`);
      toast.success("Pacote .zip em qualidade original baixado!");
    } catch {
      toast.error("Erro ao gerar o pacote .zip.");
    } finally {
      setZipBusy(false);
    }
  }

  if (loadingEvent) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Carregando painel do evento...</p>
      </div>
    );
  }

  if (!event || event.host_id !== user.id) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
        <h1 className="font-display text-3xl font-semibold">Evento não encontrado</h1>
        <Button asChild className="mt-4">
          <Link to="/host">Voltar aos meus eventos</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Button asChild variant="ghost" size="sm">
              <Link to="/host">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Eventos
              </Link>
            </Button>
            <span className="font-display text-2xl font-semibold">{event.title}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setQrOpen(true)}>
              <QrCode className="mr-1.5 h-4 w-4" />
              QR Code
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/e/$slug" params={{ slug: event.slug }}>
                <ExternalLink className="mr-1.5 h-4 w-4" />
                Ver como convidado
              </Link>
            </Button>
            {feed.length > 0 ? (
              <Button
                type="button"
                size="sm"
                onClick={handleDownloadAllZip}
                disabled={zipBusy}
              >
                <FolderArchive className="mr-1.5 h-4 w-4" />
                {zipBusy
                  ? `${zipProgress.done}/${zipProgress.total}...`
                  : zipBlob ? "Salvar .zip" : "Baixar tudo (.zip)"}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <section className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-card p-5 md:grid-cols-2">
          <form onSubmit={handleSaveTitle} className="flex flex-col gap-2">
            <Label htmlFor="host-title-edit">Nome do álbum</Label>
            <div className="flex gap-2">
              <Input
                id="host-title-edit"
                value={editingTitle ?? event.title}
                onChange={(e) => setEditingTitle(e.target.value)}
                maxLength={80}
              />
              <Button
                type="submit"
                variant="secondary"
                disabled={savingSettings || editingTitle === null || editingTitle.trim() === event.title}
              >
                Salvar
              </Button>
            </div>
          </form>

          <div className="flex items-center justify-between gap-4 rounded-lg bg-surface-warm/60 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">Envios de convidados</p>
              <p className="text-xs text-muted-foreground">
                {event.uploads_enabled
                  ? "Convidados podem subir fotos e vídeos agora."
                  : "Novos envios pausados. O álbum continua visível para downloads."}
              </p>
            </div>
            <Switch
              checked={event.uploads_enabled}
              onCheckedChange={(checked) => void handleToggleUploads(checked)}
              aria-label="Alternar envios de convidados"
            />
          </div>
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-3xl font-semibold">
              Moderação de mídias ({feed.length})
            </h2>
          </div>

          {loadingFeed ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="aspect-[4/3] animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : feed.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface-warm/40 px-6 py-14 text-center">
              <p className="text-sm text-muted-foreground">
                Nenhuma foto ou vídeo enviado ainda. Compartilhe o QR Code com seus convidados.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {feed.map((item) => (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => setActiveMediaId(item.id)}
                    className="relative block aspect-[4/3] w-full overflow-hidden bg-muted"
                  >
                    {item.media_type === "video" ? (
                      <>
                        <video
                          src={item.signedUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-hero-overlay/75 px-2.5 py-0.5 text-xs text-hero-text">
                          <Film className="h-3 w-3" />
                          {formatDuration(item.duration_seconds) || "Vídeo"}
                        </span>
                      </>
                    ) : (
                      <AlbumImage
                        src={item.displayUrl}
                        alt={item.original_filename}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-2 p-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{item.guest_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatFileSize(item.file_size)} ·{" "}
                        <Heart className="inline h-3 w-3" /> {item.likes.length} ·{" "}
                        <MessageCircle className="inline h-3 w-3" /> {item.comments.length}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <OriginalDownloadButton compact url={item.signedUrl} filename={item.original_filename} />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        aria-label={`Remover mídia de ${item.guest_name}`}
                        onClick={() => void handleDeleteMedia(item)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <QrShareDialog
        open={qrOpen}
        onOpenChange={setQrOpen}
        eventTitle={event.title}
        eventDate={event.event_date}
        slug={event.slug}
      />

      <MediaLightbox
        item={activeMedia}
        onClose={() => setActiveMediaId(null)}
        guestToken={guestHash}
        onToggleLike={(item) => {
          void (async () => {
            const token = getOrCreateGuestToken();
            const hashed = await hashGuestToken(token);
            const result = item.likes.some((like) => like.guest_token === hashed)
              ? await supabase.rpc("remove_guest_like", { p_media_id: item.id, p_token: token })
              : await supabase.from("media_likes").insert({ event_id: event.id, media_id: item.id, guest_name: "Anfitrião", guest_token: hashed });
            if (result.error) toast.error("Não foi possível atualizar a curtida.");
            void queryClient.invalidateQueries({ queryKey: ["event-feed", eventId] });
          })();
        }}
        onAddComment={async (mediaId, content) => {
          const { error } = await supabase.from("media_comments").insert({
            event_id: event.id,
            media_id: mediaId,
            guest_name: "Anfitrião",
            guest_token: await hashGuestToken(getOrCreateGuestToken()),
            content,
          });
          if (error) toast.error("Não foi possível comentar.");
          void queryClient.invalidateQueries({ queryKey: ["event-feed", eventId] });
        }}
        onDeleteMedia={(item) => void handleDeleteMedia(item)}
        onDeleteComment={(commentId) => void handleDeleteComment(commentId)}
      />
    </div>
  );
}