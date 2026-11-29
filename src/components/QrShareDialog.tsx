import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, Printer, Share2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { deliverFile, formatEventDate } from "@/lib/album";

interface QrShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventTitle: string;
  eventDate?: string | null;
  slug: string;
}

export function QrShareDialog({
  open,
  onOpenChange,
  eventTitle,
  eventDate,
  slug,
}: QrShareDialogProps) {
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/e/${slug}` : `/e/${slug}`;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void QRCode.toDataURL(shareUrl, {
      width: 640,
      margin: 2,
      errorCorrectionLevel: "H",
      color: { dark: "#1f1914", light: "#fffdf9" },
    }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [open, shareUrl]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Link do evento copiado!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  }

  async function handleNativeShare() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: eventTitle,
          text: `Acesse o álbum colaborativo de ${eventTitle} para ver e enviar fotos em qualidade original:`,
          url: shareUrl,
        });
        return;
      } catch (e) {
        if ((e as DOMException).name === "AbortError") return;
      }
    }
    await handleCopy();
  }

  async function handleDownloadPngCard() {
    if (!qrDataUrl) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#faf7f2";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#d9cfc2";
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);

    ctx.fillStyle = "#8a5a2b";
    ctx.font = "600 28px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ÁLBUM COLABORATIVO · QUALIDADE ORIGINAL", 540, 150);

    ctx.fillStyle = "#1f1914";
    ctx.font = "600 64px Georgia, serif";
    ctx.fillText(eventTitle.slice(0, 32), 540, 250);

    if (eventDate) {
      ctx.fillStyle = "#6e6256";
      ctx.font = "400 32px sans-serif";
      ctx.fillText(formatEventDate(eventDate), 540, 310);
    }

    const img = new Image();
    img.src = qrDataUrl;
    await img.decode();
    ctx.drawImage(img, 220, 390, 640, 640);

    ctx.fillStyle = "#1f1914";
    ctx.font = "600 36px sans-serif";
    ctx.fillText("Escaneie para ver e enviar suas fotos", 540, 1130);

    ctx.fillStyle = "#6e6256";
    ctx.font = "400 26px sans-serif";
    ctx.fillText("Sem senha · Informe apenas seu nome", 540, 1185);
    ctx.fillText(shareUrl, 540, 1290);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/png"),
    );
    if (blob) {
      await deliverFile(blob, `qrcode-${slug}.png`);
      toast.success("Cartão QR Code salvo em PNG.");
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-3xl font-semibold">
              QR Code do evento
            </DialogTitle>
            <DialogDescription>
              Imprima para as mesas ou envie o link direto para seus convidados entrarem sem senha.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center gap-4 py-2">
            <div className="rounded-xl border border-border bg-card p-5 text-center shadow-xs">
              <p className="font-display text-2xl font-semibold text-foreground">{eventTitle}</p>
              {eventDate ? (
                <p className="mt-0.5 text-xs text-muted-foreground">{formatEventDate(eventDate)}</p>
              ) : null}
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Code para ${eventTitle}`}
                  className="mx-auto my-4 h-56 w-56 rounded-md"
                />
              ) : (
                <div className="mx-auto my-4 h-56 w-56 animate-pulse rounded-md bg-muted" />
              )}
              <p className="text-xs text-muted-foreground">
                Escaneie com a câmera do celular para enviar e baixar fotos originais
              </p>
            </div>

            <div className="flex w-full items-center gap-2 rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              <span className="truncate flex-1">{shareUrl}</span>
              <Button type="button" variant="ghost" size="sm" onClick={handleCopy}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span className="sr-only">Copiar link</span>
              </Button>
            </div>

            <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-3">
              <Button type="button" variant="outline" onClick={handleNativeShare}>
                <Share2 className="mr-1.5 h-4 w-4" />
                Compartilhar
              </Button>
              <Button type="button" variant="outline" onClick={handleDownloadPngCard}>
                <Download className="mr-1.5 h-4 w-4" />
                Salvar PNG
              </Button>
              <Button type="button" onClick={() => window.print()}>
                <Printer className="mr-1.5 h-4 w-4" />
                Imprimir
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {open && qrDataUrl ? (
        <div id="lume-printable-qr-card" className="hidden text-center">
          <p className="text-xs font-semibold tracking-[0.2em] uppercase text-primary">
            Álbum Colaborativo · Qualidade Original
          </p>
          <h1 className="mt-3 font-display text-5xl font-semibold text-foreground">{eventTitle}</h1>
          {eventDate ? (
            <p className="mt-1 text-base text-muted-foreground">{formatEventDate(eventDate)}</p>
          ) : null}
          <img
            src={qrDataUrl}
            alt={`QR Code para ${eventTitle}`}
            className="my-8 h-72 w-72 rounded-lg border border-border p-3"
          />
          <p className="text-lg font-medium text-foreground">
            Escaneie para ver e enviar suas fotos e vídeos
          </p>
          <p className="mt-1 text-sm text-muted-foreground">Sem senha · Informe apenas seu nome</p>
          <p className="mt-6 text-xs text-muted-foreground">{shareUrl}</p>
        </div>
      ) : null}
    </>
  );
}