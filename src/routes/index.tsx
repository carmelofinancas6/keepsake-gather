import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Camera, Download, QrCode, ShieldCheck } from "lucide-react";
import heroCelebration from "@/assets/hero-celebration.jpg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeEventSlug } from "@/lib/album";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Lume — Álbum Colaborativo de Eventos em Qualidade Original" },
      {
        name: "description",
        content:
          "Crie o álbum colaborativo do seu casamento, festa ou viagem. Convidados entram sem senha pelo QR Code e sobem fotos e vídeos sem compressão.",
      },
      { property: "og:title", content: "Lume — Álbum Colaborativo em Qualidade Original" },
      {
        property: "og:description",
        content:
          "Convidados entram sem senha pelo QR Code e compartilham fotos e vídeos em resolução original, em tempo real.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");

  function handleOpenEvent(e: FormEvent) {
    e.preventDefault();
    const raw = code.trim();
    const extracted = raw.includes("/e/") ? (raw.split("/e/")[1] ?? "") : raw;
    const slug = normalizeEventSlug(extracted.split(/[?#]/)[0] ?? "");
    if (!slug) {
      setCodeError("Digite o código ou link do evento para entrar.");
      return;
    }
    setCodeError("");
    void navigate({ to: "/e/$slug", params: { slug } });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <section className="relative flex min-h-[88vh] flex-col justify-between overflow-hidden bg-hero-overlay text-hero-text">
        <img
          src={heroCelebration}
          alt="Convidados celebrando e fotografando sob luzes quentes"
          width={1920}
          height={1088}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-60"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-hero-overlay/75 via-hero-overlay/45 to-hero-overlay/90" />

        <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
          <Link to="/" className="font-display text-3xl font-semibold tracking-tight text-hero-text">
            Lume
          </Link>
          <nav className="flex items-center gap-3">
            <Button asChild variant="ghost" className="text-hero-text hover:bg-hero-text/10 hover:text-hero-text">
              <Link to="/auth">Entrar</Link>
            </Button>
            <Button asChild>
              <Link to="/host">Área do anfitrião</Link>
            </Button>
          </nav>
        </header>

        <div className="relative z-10 mx-auto w-full max-w-6xl px-6 py-16 sm:py-24">
          <p className="text-xs font-semibold tracking-[0.22em] uppercase text-gold">
            Álbum colaborativo · Sem compressão
          </p>
          <h1 className="mt-4 max-w-3xl font-display text-5xl leading-[1.03] font-semibold tracking-tight text-hero-text sm:text-7xl">
            Cada olhar do seu evento, na qualidade original.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-hero-text/85 sm:text-lg">
            Seus convidados escaneiam o QR Code, informam apenas o nome e enviam fotos e vídeos
            intactos para o feed ao vivo — prontos para curtir, comentar e baixar.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-12 px-6 text-base">
              <Link to="/host">
                Criar álbum do evento
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>

          <form onSubmit={handleOpenEvent} className="mt-10 max-w-md">
            <label htmlFor="event-code-input" className="block text-xs font-medium tracking-wide uppercase text-hero-text/75">
              Já tem o código do evento?
            </label>
            <div className="mt-2 flex gap-2">
              <Input
                id="event-code-input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Ex.: casamento-ana-pedro"
                className="h-11 border-hero-text/25 bg-hero-overlay/55 text-hero-text placeholder:text-hero-text/50"
              />
              <Button type="submit" variant="secondary" className="h-11 shrink-0 px-5">
                Abrir álbum
              </Button>
            </div>
            {codeError ? <p className="mt-1.5 text-xs text-gold">{codeError}</p> : null}
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="max-w-2xl">
          <h2 className="font-display text-4xl font-semibold text-foreground sm:text-5xl">
            Feito para festas, casamentos, aniversários e viagens
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <QrCode className="h-6 w-6 text-primary" />
            <h3 className="mt-4 font-display text-2xl font-semibold">Entrada sem senha</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Gere o QR Code pronto para imprimir nas mesas. O convidado informa o nome e já participa.
            </p>
          </div>

          <div>
            <Camera className="h-6 w-6 text-primary" />
            <h3 className="mt-4 font-display text-2xl font-semibold">Zero compressão</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Fotos e vídeos sobem com barra de progresso mantendo resolução e arquivo originais intactos.
            </p>
          </div>

          <div>
            <Download className="h-6 w-6 text-primary" />
            <h3 className="mt-4 font-display text-2xl font-semibold">Download individual ou .zip</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Baixe qualquer foto original em um clique ou leve o álbum inteiro em um pacote compactado.
            </p>
          </div>

          <div>
            <ShieldCheck className="h-6 w-6 text-primary" />
            <h3 className="mt-4 font-display text-2xl font-semibold">Moderação do anfitrião</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Acompanhe o feed em tempo real, remova mídias impróprias e controle quando os envios ficam abertos.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-surface-warm/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 text-sm text-muted-foreground sm:flex-row">
          <span className="font-display text-xl font-semibold text-foreground">Lume</span>
          <span>Álbuns colaborativos em qualidade original</span>
        </div>
      </footer>
    </div>
  );
}
