import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, LogOut, Plus, QrCode, Shield, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { QrShareDialog } from "@/components/QrShareDialog";
import { formatEventDate, generateEventSlug, normalizeEventSlug } from "@/lib/album";
import { fetchEventFeed, hostEventsQueryOptions, type EventRow } from "@/lib/album-queries";
import { mediaStoragePaths } from "@/lib/media-format";

export const Route = createFileRoute("/_authenticated/host/")({
  head: () => ({
    meta: [
      { title: "Meus Eventos — Área do Anfitrião · Lume" },
      {
        name: "description",
        content: "Crie novos álbuns colaborativos, gere QR Codes e modere fotos dos seus eventos.",
      },
      { property: "og:title", content: "Meus Eventos — Lume" },
      {
        property: "og:description",
        content: "Crie novos álbuns colaborativos, gere QR Codes e modere fotos dos seus eventos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HostDashboardPage,
});

function HostDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: events = [], isLoading } = useQuery(hostEventsQueryOptions());

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [description, setDescription] = useState("");
  const [customSlug, setCustomSlug] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [qrEvent, setQrEvent] = useState<EventRow | null>(null);

  async function handleCreateEvent(e: FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      toast.error("Informe o nome do evento.");
      return;
    }
    setSubmitting(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada. Entre novamente.");

      const slug = customSlug.trim()
        ? normalizeEventSlug(customSlug)
        : generateEventSlug(trimmedTitle);
      if (!slug) throw new Error("Informe um código válido para o link do evento.");

      const { data, error } = await supabase
        .from("events")
        .insert({
          host_id: user.id,
          title: trimmedTitle,
          slug,
          event_date: eventDate || null,
          description: description.trim() || null,
        })
        .select("*")
        .single();

      if (error) {
        if (error.code === "23505") {
          throw new Error("Este código de link já está em uso. Escolha outro.");
        }
        throw error;
      }

      toast.success("Álbum do evento criado!");
      setCreateOpen(false);
      setTitle("");
      setEventDate("");
      setDescription("");
      setCustomSlug("");
      void queryClient.invalidateQueries({ queryKey: ["host-events"] });
      if (data) {
        void navigate({ to: "/host/$eventId", params: { eventId: data.id } });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao criar evento.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteEvent(ev: EventRow) {
    if (!window.confirm(`Excluir o álbum "${ev.title}" e todas as suas fotos?`)) return;
    try {
      const items = await fetchEventFeed(ev.id);
      for (let offset = 0; offset < items.length; offset += 100) {
        const { error } = await supabase.storage.from("event-media").remove(items.slice(offset, offset + 100).flatMap((item) => mediaStoragePaths(item.storage_path, item.mime_type)));
        if (error) throw error;
      }
    } catch {
      toast.error("Não foi possível excluir os arquivos. Tente novamente.");
      return;
    }
    const { error } = await supabase.from("events").delete().eq("id", ev.id);
    if (error) {
      toast.error("Não foi possível excluir o evento.");
      return;
    }
    toast.success("Evento excluído.");
    void queryClient.invalidateQueries({ queryKey: ["host-events"] });
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    void navigate({ to: "/" });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="font-display text-2xl font-semibold text-foreground">
            Lume
          </Link>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Novo evento
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={handleSignOut}>
              <LogOut className="mr-1.5 h-4 w-4" />
              Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-4xl font-semibold sm:text-5xl">Meus eventos</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Gerencie seus álbuns colaborativos, compartilhe o QR Code e modere as mídias enviadas.
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-48 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-border bg-surface-warm/40 px-6 py-16 text-center">
            <h2 className="font-display text-3xl font-semibold">Crie seu primeiro álbum</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Em segundos você terá um link e um QR Code prontos para os convidados enviarem fotos e
              vídeos sem perder qualidade.
            </p>
            <Button type="button" className="mt-6" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Criar álbum do evento
            </Button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => (
              <article
                key={ev.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display text-2xl font-semibold text-foreground">
                      {ev.title}
                    </h2>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        ev.uploads_enabled
                          ? "bg-primary/15 text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {ev.uploads_enabled ? "Aberto" : "Pausado"}
                    </span>
                  </div>
                  {ev.event_date ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatEventDate(ev.event_date)}
                    </p>
                  ) : null}
                  <p className="mt-2 text-xs text-muted-foreground">
                    /e/{ev.slug} · {ev.mediaCount} {ev.mediaCount === 1 ? "mídia" : "mídias"}
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <Button asChild size="sm" className="flex-1">
                    <Link to="/host/$eventId" params={{ eventId: ev.id }}>
                      <Shield className="mr-1.5 h-3.5 w-3.5" />
                      Moderar
                    </Link>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setQrEvent(ev)}>
                    <QrCode className="mr-1.5 h-3.5 w-3.5" />
                    QR
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link to="/e/$slug" params={{ slug: ev.slug }}>
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span className="sr-only">Abrir álbum</span>
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => void handleDeleteEvent(ev)}
                    aria-label={`Excluir ${ev.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-3xl font-semibold">
              Novo álbum de evento
            </DialogTitle>
            <DialogDescription>
              Configure o nome e a data. O link e o QR Code serão gerados automaticamente.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateEvent} className="mt-2 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="event-title">Nome do evento</Label>
              <Input
                id="event-title"
                placeholder="Ex.: Casamento Ana & Pedro"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={80}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-date">Data (opcional)</Label>
              <Input
                id="event-date"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-slug">Código do link (opcional)</Label>
              <Input
                id="event-slug"
                placeholder="Ex.: casamento-ana-pedro"
                value={customSlug}
                onChange={(e) => setCustomSlug(e.target.value)}
                maxLength={48}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-desc">Mensagem de boas-vindas (opcional)</Label>
              <Textarea
                id="event-desc"
                placeholder="Compartilhe seus melhores momentos da noite!"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={240}
                rows={3}
              />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Criando..." : "Criar álbum"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {qrEvent ? (
        <QrShareDialog
          open={Boolean(qrEvent)}
          onOpenChange={(open) => !open && setQrEvent(null)}
          eventTitle={qrEvent.title}
          eventDate={qrEvent.event_date}
          slug={qrEvent.slug}
        />
      ) : null}
    </div>
  );
}