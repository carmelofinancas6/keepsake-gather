import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deliverFile } from "@/lib/album";

export function OriginalDownloadButton({ url, filename, compact = false }: { url: string; filename: string; compact?: boolean }) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setBlob(null); }, [url]);

  async function click() {
    if (blob) {
      await deliverFile(blob, filename);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Não foi possível baixar o original.");
      const ready = await response.blob();
      setBlob(ready);
      if (!window.matchMedia("(pointer: coarse)").matches) await deliverFile(ready, filename);
      else toast.success("Original pronto. Toque em Salvar original.");
    } catch {
      toast.error("Não foi possível baixar o original. Atualize o álbum e tente novamente.");
    } finally { setBusy(false); }
  }

  return <Button type="button" variant={compact ? "ghost" : "outline"} size={compact ? "icon" : "sm"} className={compact ? "h-8 w-8 shrink-0" : ""} disabled={busy || !url} aria-label={blob ? "Salvar original" : "Baixar original"} title={blob ? "Salvar original" : "Baixar original"} onClick={() => void click()}>
    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
    {compact ? null : <span>{busy ? "Preparando..." : blob ? "Salvar original" : "Baixar original"}</span>}
  </Button>;
}