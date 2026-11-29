import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  Film,
  FolderArchive,
  Heart,
  MessageCircle,
  QrCode,
  Upload,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { GuestNameDialog } from "@/components/GuestNameDialog";
import { QrShareDialog } from "@/components/QrShareDialog";
import { UploadQueueModal } from "@/components/UploadQueueModal";
import { MediaLightbox } from "@/components/MediaLightbox";
import { useEventRealtime } from "@/hooks/use-event-realtime";
import {
  buildAlbumZipBlob,
  deliverFile,
  downloadOriginalMedia,
  formatDuration,
  formatEventDate,
  formatFileSize,
  getOrCreateGuestToken,
  getSavedGuestName,
  saveGuestName,
} from "@/lib/album";
import {
  eventBySlugQueryOptions,
  eventFeedQueryOptions,
  type EnrichedMediaItem,
} from "@/lib/album-queries";

export const Route = createFileRoute("/e/$slug")({
  head: ({ params }) => ({
    meta: [
      { title: `Álbum ${params.slug} — Lume` },
      {
        name: "description",
        content: "Veja, curta, comente e baixe fotos e vídeos do evento em qualidade original.",
      },
      { property: "og:title", content: `Álbum ${params.slug} — Lume` },
      {
        property: "og:description",
        content: "Veja, curta, comente e baixe fotos e vídeos do evento em qualidade original.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GuestEventAlbumPage,
});

function GuestEventAlbumPage() {
  const { slug } = Route.useParams();
  const queryClient = useQueryClient();

  const { data: event, isLoading: loadingEvent } = useQuery(eventBySlugQueryOptions(slug));
  const { data: feed = [], isLoading: loadingFeed } = useQuery({
    ...eventFeedQueryOptions(event?.id ?? ""),
    enabled: Boolean(event?.id),
  });

  useEventRealtime(event?.id);

  const [guestToken, setGuestToken] = useState("");
  const [guestName, setGuestName] = useState("");
  const [nameDialogOpen, setNameDialogOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [activeMediaId, setActiveMediaId] = useState<string | null>(null);
  const [zipState, setZipState] = useState<{
    busy: boolean;
    done: number;
    total: number;
    readyBlob: Blob | null;
  }>({ busy: false, done: 0, total: 0, readyBlob: null });

  useEffect(() => {
    setGuestToken(getOrCreateGuestToken());
    const saved = getSavedGuestName();
    setGuestName(saved);
    if (!saved && event) {
      setNameDialogOpen(true);
    }
  }, [event]);

  const activeMedia = activeMediaId ? (feed.find((m) => m.id === activeMediaId) ?? null) : null;

  function requireGuestName(action: () => void) {
    if (guestName.trim().length >= 2) {
      action();
      return;
    }
    setPendingAction(() => action);
    setNameDialogOpen(true);
  }

  function handleSaveGuestName(name: string) {
    const clean = saveGuestName(name);
    setGuestName(clean);
    if (pendingAction) {
      const fn = pendingAction;
      setPendingAction(null);
      fn();
    }
  }

  async function handleToggleLike(item: EnrichedMediaItem) {
    requireGuestName(async () => {
      if (!event) return;
      const token = guestToken || getOrCreateGuestToken();
      const name = guestName || getSavedGuestName();
      const existing = item.likes.find((l) => l.guest_token === token);
      if (existing) {
        const { error } = await supabase
          .from("media_likes")
          .delete()
          .eq("media_id", item.id)
          .eq("guest_token", token);
        if (error) toast.error("Não foi possível atualizar a curtida.");
      } else {
        const { error } = await supabase.from("media_likes").insert({
          event_id: event.id,
          media_id: item.id,
          guest_token: token,
          guest_name: name,
        });
        if (error) toast.error("Não foi possível curtir agora.");
      }
      void queryClient.invalidateQueries({ queryKey: ["event-feed", event.id] });
    });
  }

  async function handleAddComment(mediaId: string, content: string) {
    if (!event) return;
    const name = guestName || getSavedGuestName();
    if (!name) {
      setNameDialogOpen(true);
      return;
    }
    const token = guestToken || getOrCreateGuestToken();
    const { error } = await supabase.from("media_comments").insert({
      event_id: event.id,
      media_id: mediaId,
      guest_name: name,
      guest_token: token,
      content,
    });
    if (error) {
      toast.error("Não foi possível enviar o comentário.");
      return;
    }
    void queryClient.invalidateQueries({ queryKey: ["event-feed", event.id] });
  }

  async function handlePrepareZip() {
    if (!event || feed.length === 0) return;
    if (zipState.readyBlob) {
      await deliverFile(zipState.readyBlob, `${event.slug}-originais.zip`);
      setZipState({ busy: false, done: 0, total: 0, readyBlob: null });
      return;
    }
    setZipState({ busy: true, done: 0, total: feed.length, readyBlob: null });
    try {
      const blob = await buildAlbumZipBlob(feed, (done, total) => {
        setZipState({ busy: true, done, total, readyBlob: null });
      });
      setZipState({ busy: false, done: feed.length, total: feed.length, readyBlob: blob });
      await deliverFile(blob, `${event.slug}-originais.zip`);
      toast.success("Pacote .zip em qualidade original pronto!");
    } catch {
      setZipState({ busy: false, done: 0, total: 0, readyBlob: null });
      toast.error("Erro ao gerar o pacote .zip.");
    }
  }

  if (loadingEvent) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Carregando álbum...</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
        <h1 className="font-display text-4xl font-semibold text-foreground">Álbum não encontrado</h1>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          Confira o código ou peça ao anfitrião o link atualizado do evento.
        </p>
        <Button asChild className="mt-6">
          <Link to="/">Voltar ao início</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/85 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link to="/" className="font-display text-2xl font-semibold text-foreground">
            Lume
          </Link>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setNameDialogOpen(true)}
            >
              <User className="mr-1.5 h-4 w-4" />
              {guestName || "Informar nome"}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setQrOpen(true)}>
              <QrCode className="mr-1.5 h-4 w-4" />
              QR Code
            </Button>
          </div>
        </div>
      </header>

      <section className="border-b border-border bg-surface-warm/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-end md:justify-between">
          <div>
            {event.event_date ? (
              <p className="text-xs font-semibold tracking-[0.18em] uppercase text-primary">
                {formatEventDate(event.event_date)}
              </p>
            ) : null}
            <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight text-foreground sm:text-6xl">
              {event.title}
            </h1>
            {event.description ? (
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
                {event.description}
              </p>
            ) : null}
            <p className="mt-3 text-xs text-muted-foreground">
              {feed.length} {feed.length === 1 ? "mídia" : "mídias"} em qualidade original · Feed ao vivo
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {event.uploads_enabled ? (
              <Button
                type="button"
                size="lg"
                onClick={() => requireGuestName(() => setUploadOpen(true))}
              >
                <Upload className="mr-2 h-4 w-4" />
                Enviar fotos e vídeos
              </Button>
            ) : (
              <span className="rounded-md border border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
                Envios pausados pelo anfitrião
              </span>
            )}

            {feed.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={handlePrepareZip}
                disabled={zipState.busy}
              >
                <FolderArchive className="mr-2 h-4 w-4" />
                {zipState.busy
                  ? `Compactando ${zipState.done}/${zipState.total}...`
                  : zipState.readyBlob
                    ? "Salvar .zip"
                    : "Baixar tudo (.zip)"}
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {loadingFeed ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="aspect-[4/5] animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : feed.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface-warm/40 px-6 py-16 text-center">
            <h2 className="font-display text-3xl font-semibold text-foreground">
              O álbum ainda está esperando o primeiro registro
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Envie a primeira foto ou vídeo na qualidade original para começar o feed em tempo real.
            </p>
            {event.uploads_enabled ? (
              <Button
                type="button"
                className="mt-6"
                onClick={() => requireGuestName(() => setUploadOpen(true))}
              >
                <Upload className="mr-2 h-4 w-4" />
                Enviar primeira mídia
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {feed.map((item) => {
              const isLiked = item.likes.some((l) => l.guest_token === guestToken);
              return (
                <article
                  key={item.id}
                  className="group overflow-hidden rounded-xl border border-border bg-card shadow-xs transition-shadow hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={() => setActiveMediaId(item.id)}
                    className="relative block aspect-[4/5] w-full overflow-hidden bg-muted text-left"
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
                        <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-hero-overlay/75 px-2.5 py-1 text-xs font-medium text-hero-text">
                          <Film className="h-3.5 w-3.5" />
                          {formatDuration(item.duration_seconds) || "Vídeo"}
                        </span>
                      </>
                    ) : (
                      <img
                        src={item.signedUrl}
                        alt={item.caption ?? `Foto enviada por ${item.guest_name}`}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    )}
                  </button>

                  <div className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {item.guest_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.width && item.height ? `${item.width}×${item.height} · ` : ""}
                          {formatFileSize(item.file_size)}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        aria-label="Baixar original"
                        onClick={() => {
                          if (!item.signedUrl) return;
                          void downloadOriginalMedia(item.signedUrl, item.original_filename).catch(
                            () => toast.error("Erro ao baixar arquivo."),
                          );
                        }}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                    </div>

                    {item.caption ? (
                      <p className="line-clamp-2 text-sm text-foreground/90">{item.caption}</p>
                    ) : null}

                    <div className="flex items-center gap-4 pt-1 text-xs text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => void handleToggleLike(item)}
                        className={`inline-flex items-center gap-1.5 transition-colors hover:text-primary ${
                          isLiked ? "font-medium text-primary" : ""
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${isLiked ? "fill-current" : ""}`} />
                        {item.likes.length}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveMediaId(item.id)}
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                      >
                        <MessageCircle className="h-4 w-4" />
                        {item.comments.length}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <GuestNameDialog
        open={nameDialogOpen}
        onOpenChange={setNameDialogOpen}
        eventTitle={event.title}
        initialName={guestName}
        onSave={handleSaveGuestName}
      />

      <QrShareDialog
        open={qrOpen}
        onOpenChange={setQrOpen}
        eventTitle={event.title}
        eventDate={event.event_date}
        slug={event.slug}
      />

      <UploadQueueModal
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        eventId={event.id}
        guestName={guestName || "Convidado"}
        guestToken={guestToken || getOrCreateGuestToken()}
        onUploaded={() => void queryClient.invalidateQueries({ queryKey: ["event-feed", event.id] })}
      />

      <MediaLightbox
        item={activeMedia}
        onClose={() => setActiveMediaId(null)}
        guestToken={guestToken}
        onToggleLike={(item) => void handleToggleLike(item)}
        onAddComment={handleAddComment}
      />
    </div>
  );
}