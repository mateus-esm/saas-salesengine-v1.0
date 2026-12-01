import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useResendTemplates } from "@/components/outreach/OutreachRules";
import { invokeOutreach } from "@/lib/outreach-api";

const DEFAULT_KEYS = ["link_calendario", "link_whatsapp", "link_contato", "link_calculadora", "link_video", "nome_fundador"];

/** Sprint 19 — integração Resend (e-mail) da equipe. */
export function ResendIntegrationCard() {
  const queryClient = useQueryClient();
  const status = useResendTemplates(true);
  const [apiKey, setApiKey] = useState("");
  const [from, setFrom] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [bcc, setBcc] = useState("");
  const [defaults, setDefaults] = useState("");
  const [testTo, setTestTo] = useState("");

  useEffect(() => {
    const s = (status.data?.settings ?? {}) as Record<string, any>;
    setFrom(s.from ?? "");
    setReplyTo(s.reply_to ?? "");
    setBcc((s.bcc ?? []).join("\n"));
    const d = s.template_defaults ?? {};
    const keys = [...new Set([...DEFAULT_KEYS, ...Object.keys(d)])];
    setDefaults(keys.map((k) => `${k}=${d[k] ?? ""}`).join("\n"));
  }, [status.data]);

  const parseDefaults = () => Object.fromEntries(
    defaults.split("\n").map((l) => l.trim()).filter((l) => l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
  );
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["resend-integration"] });

  const save = useMutation({
    mutationFn: () => invokeOutreach({
      action: "resend-connect",
      api_key: apiKey.trim() || undefined,
      settings: { from, reply_to: replyTo, bcc, template_defaults: parseDefaults() },
    }),
    onSuccess: async () => {
      setApiKey("");
      await refresh();
      queryClient.invalidateQueries({ queryKey: ["outreach-rules"] });
      toast.success("Resend salvo.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha"),
  });
  const disconnect = useMutation({
    mutationFn: () => invokeOutreach({ action: "resend-disconnect" }),
    onSuccess: async () => {
      await refresh();
      toast.success("Resend desconectado.");
    },
  });
  const test = useMutation({
    mutationFn: () => invokeOutreach({ action: "resend-test", to: testTo }),
    onSuccess: () => toast.success("E-mail de teste enviado."),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha"),
  });

  const connected = status.data?.connected === true;
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2"><Mail className="h-5 w-5" />Resend (e-mail)</CardTitle>
          <CardDescription>Envia os e-mails das cadências, mensagens automáticas, disparos e do CRM pelo seu domínio verificado no Resend.</CardDescription>
        </div>
        {connected ? <Badge className="gap-1"><CheckCircle2 className="h-3 w-3" />Conectado</Badge> : <Badge variant="secondary">Desconectado</Badge>}
      </CardHeader>
      <CardContent className="space-y-4">
        {status.isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
          <>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <Label>Chave da API {connected && <span className="text-xs text-muted-foreground">(salva — preencha só para trocar)</span>}</Label>
                <Input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="re_..." autoComplete="off" />
              </div>
              <div className="space-y-1"><Label>Remetente</Label><Input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="Empresa <comercial@seudominio.com.br>" /></div>
              <div className="space-y-1"><Label>Responder para (opcional)</Label><Input value={replyTo} onChange={(e) => setReplyTo(e.target.value)} /></div>
              <div className="space-y-1"><Label>Cópia oculta (um por linha)</Label><Textarea rows={2} value={bcc} onChange={(e) => setBcc(e.target.value)} /></div>
            </div>
            <div className="space-y-1">
              <Label>Variáveis fixas dos templates (chave=valor)</Label>
              <Textarea rows={6} className="font-mono text-xs" value={defaults} onChange={(e) => setDefaults(e.target.value)} />
              <p className="text-xs text-muted-foreground">Mandadas a todo template do Resend junto com name, link_proposta, potencia, valor e nome_consultor (preenchidos pelo CRM).</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => save.mutate()} disabled={save.isPending || (!connected && !apiKey.trim())}>{save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{connected ? "Salvar" : "Conectar"}</Button>
              {connected && <Button variant="outline" onClick={() => confirm("Desconectar o Resend? E-mails param de sair.") && disconnect.mutate()}>Desconectar</Button>}
            </div>
            {connected && (
              <div className="flex flex-wrap items-end gap-2 border-t pt-3">
                <div className="space-y-1"><Label>Enviar teste para</Label><Input value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="voce@empresa.com" className="w-72" /></div>
                <Button variant="outline" disabled={!testTo || test.isPending} onClick={() => test.mutate()}>Enviar teste</Button>
                <p className="basis-full text-xs text-muted-foreground">
                  Templates publicados: {(status.data?.templates ?? []).length}{status.data?.templates_error ? ` (erro ao listar: ${status.data.templates_error})` : ""}
                </p>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
