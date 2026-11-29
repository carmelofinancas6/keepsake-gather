import { useState, type FormEvent } from "react";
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

interface GuestNameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventTitle: string;
  initialName?: string;
  onSave: (name: string) => void;
}

export function GuestNameDialog({
  open,
  onOpenChange,
  eventTitle,
  initialName = "",
  onSave,
}: GuestNameDialogProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState("");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Informe seu nome com pelo menos 2 letras.");
      return;
    }
    setError("");
    onSave(trimmed);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl font-semibold">
            Bem-vindo ao álbum
          </DialogTitle>
          <DialogDescription>
            Informe apenas seu nome para curtir, comentar e enviar fotos e vídeos em{" "}
            <span className="font-medium text-foreground">{eventTitle}</span>. Sem senha.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="guest-name-input">Seu nome</Label>
            <Input
              id="guest-name-input"
              placeholder="Ex.: Mariana Silva"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              autoFocus
            />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
          </div>
          <Button type="submit" className="w-full">
            Entrar no álbum
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}