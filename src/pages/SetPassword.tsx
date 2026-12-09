import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell } from "@/components/brand/AuthShell";
import { RevFins } from "@/components/brand/RevFins";
import { useTenant } from "@/contexts/TenantContext";
import { useTenantTheme } from "@/hooks/useTenantTheme";
import { CheckCircle2, MailCheck } from "lucide-react";

/**
 * Sprint 8.2 — definir a senha e entrar.
 *
 * POR QUE ESTA PÁGINA EXISTE
 *
 * As boas-vindas diziam "o acesso foi enviado para o seu e-mail" e paravam aí.
 * A mensagem chega no WhatsApp, e a partir dali a pessoa depende de um e-mail
 * que pode estar no spam — ou que não saiu, porque o domínio do Resend ainda
 * não está verificado. Um cliente que acabou de assinar ficava sem entrar no
 * produto por causa disso.
 *
 * DOIS CAMINHOS, PORQUE SÃO DUAS SITUAÇÕES REAIS
 *
 *   1. Veio pelo link do e-mail de convite. O Supabase devolve a pessoa aqui
 *      com os tokens no fragmento da URL e o SDK abre a sessão sozinho
 *      (detectSessionInUrl). Já dá para escolher a senha.
 *
 *   2. Veio pelo link do WhatsApp, sem sessão nenhuma. Aí a página pede o
 *      e-mail e dispara o envio do link. É o mesmo destino: a pessoa volta
 *      para cá com sessão e cai no caminho 1.
 *
 * A resposta ao pedido de link é sempre a mesma, exista o e-mail ou não: dizer
 * "esse e-mail não está cadastrado" numa página pública transforma o
 * formulário num verificador de quem é cliente do Rev.
 */
export default function SetPassword() {
  const navigate = useNavigate();
  const { tenant } = useTenant();
  useTenantTheme();

  /** null enquanto o SDK ainda não decidiu se há sessão no link. */
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;

    // O SDK processa o fragmento da URL de forma assíncrona. Perguntar uma vez
    // só correria contra ele e mostraria o formulário de e-mail para quem
    // acabou de chegar pelo convite; o listener cobre a corrida.
    supabase.auth.getSession().then(({ data }) => {
      if (active) setHasSession(!!data.session);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setHasSession(!!session);
    });

    return () => { active = false; sub.subscription.unsubscribe(); };
  }, []);

  const requestLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Informe o seu e-mail.");
      return;
    }
    setBusy(true);
    try {
      await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/definir-senha`,
      });
      // Sucesso declarado sem consultar nada: ver o comentário do topo.
      setEmailSent(true);
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirm) {
      toast.error("As duas senhas não são iguais.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setDone(true);
      toast.success("Senha definida! Bem-vindo.");
      // A sessão do convite já é uma sessão válida: a pessoa entra direto, sem
      // digitar de novo o que acabou de escolher.
      setTimeout(() => navigate("/home"), 1200);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar a senha.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      copilotState={busy ? "working" : done ? "winning" : "idle"}
      title={done ? "Tudo pronto!" : "Defina sua senha"}
      description={
        done
          ? "Estamos abrindo o seu ambiente."
          : hasSession
            ? `Escolha a senha de acesso ao ${tenant.name}.`
            : "Enviamos um link para o seu e-mail para confirmar que é você."
      }
      footer={
        <>
          Já tem senha?{" "}
          <button type="button" className="text-primary hover:underline" onClick={() => navigate("/login")}>
            Entrar
          </button>
        </>
      }
    >
      {hasSession === null ? (
        <div className="flex justify-center py-8">
          <RevFins size="lg" label="Carregando" />
        </div>
      ) : done ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <CheckCircle2 className="h-10 w-10 text-primary" />
          <p className="text-sm text-muted-foreground">
            Sua senha foi salva e você já está conectado.
          </p>
        </div>
      ) : hasSession ? (
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="senha" className="font-medium">Nova senha</Label>
            <Input
              id="senha"
              type="password"
              autoComplete="new-password"
              placeholder="pelo menos 8 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 bg-card"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirma" className="font-medium">Repita a senha</Label>
            <Input
              id="confirma"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="h-11 bg-card"
            />
          </div>
          <Button type="submit" className="h-11 w-full font-semibold" disabled={busy}>
            {busy ? <RevFins label="Salvando" className="text-primary-foreground" /> : "Salvar e entrar"}
          </Button>
        </form>
      ) : emailSent ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <MailCheck className="h-10 w-10 text-primary" />
          <p className="text-sm text-muted-foreground">
            Se <strong className="text-foreground">{email}</strong> tiver acesso ao {tenant.name},
            o link para definir a senha chega em instantes. Confira também a caixa de spam.
          </p>
          <Button variant="ghost" size="sm" onClick={() => setEmailSent(false)}>
            Usar outro e-mail
          </Button>
        </div>
      ) : (
        <form onSubmit={requestLink} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email" className="font-medium">Seu e-mail</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="seu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 bg-card"
            />
            <p className="text-[11px] text-muted-foreground">
              Use o mesmo e-mail que você informou ao aceitar a proposta.
            </p>
          </div>
          <Button type="submit" className="h-11 w-full font-semibold" disabled={busy}>
            {busy ? <RevFins label="Enviando" className="text-primary-foreground" /> : "Receber o link de acesso"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
