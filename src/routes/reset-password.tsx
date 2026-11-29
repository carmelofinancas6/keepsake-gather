import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Redefinir senha — Lume" },
    { name: "description", content: "Redefina a senha da sua conta de anfitrião no Lume." },
    { property: "og:title", content: "Redefinir senha — Lume" },
    { property: "og:description", content: "Redefina a senha da sua conta de anfitrião no Lume." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ResetPassword,
});

function ResetPassword() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) toast.error("Link inválido ou expirado. Solicite um novo e-mail de recuperação.");
    else setDone(true);
  }
  return <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-6">
    <Link to="/" className="font-display text-3xl">Lume</Link>
    <h1 className="text-4xl">{done ? "Senha atualizada" : "Redefinir senha"}</h1>
    {done ? <Button asChild><Link to="/host">Meus eventos</Link></Button> : <form onSubmit={submit} className="space-y-4">
      <Label htmlFor="new-password">Nova senha</Label>
      <Input id="new-password" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
      <Button disabled={busy} type="submit">{busy ? "Salvando..." : "Salvar senha"}</Button>
    </form>}
  </main>;
}