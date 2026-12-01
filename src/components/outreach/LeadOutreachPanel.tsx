import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail, MessageCircle, Pause, Play, Send, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useResendTemplates } from "@/components/outreach/OutreachRules";
import { invokeOutreach } from "@/lib/outreach-api";
import { RULE_VARIABLES } from "@/lib/outreach-rules";

type Job = { id: string; step_position: number; status: string; run_after: string; skip_reason: string | null; step?: { channel?: string } | null };
type Enrollment = {
  id: string;
  status: string;
  paused_channels: string[];
  started_at: string;
  cancel_reason: string | null;
  sequence: { id: string; name: string } | null;
  outreach_jobs: Job[];
};
type Msg = {
  id: string; kind: string; event: string | null; channel: string; to_address: string; recipient_kind: string;
  status: string; error: string | null; created_at: string; rendered_subject: string | null;
  rule?: { name: string } | null; broadcast?: { name: string } | null;
};

const STATUS: Record<string, string> = { queued: "na fila", running: "enviando", sent: "enviada", failed: "falhou", skipped: "pulada", cancelled: "cancelada", unknown: "incerta" };

/** Sprint 19 — cadências do lead (pausar WhatsApp/e-mail) e mensagens enviadas pelo Rev. */
export function LeadOutreachPanel({ leadId, opportunityId }: { leadId: string; opportunityId?: string | null }) {
  const queryClient = useQueryClient();
  const [emailOpen, setEmailOpen] = useState(false);
  const key = ["lead-outreach", leadId];
  const query = useQuery<{ lead: { email: string | null }; enrollments: Enrollment[]; messages: Msg[] }>({
    queryKey: key,
    queryFn: () => invokeOutreach({ action: "lead-outreach", lead_id: leadId }),
    enabled: !!leadId,
  });
  const pause = useMutation({
    mutationFn: (v: { enrollment_id: string; channel: string; paused: boolean }) => invokeOutreach({ action: "pause-channel", ...v }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha"),
  });
  const cancel = useMutation({
    mutationFn: (enrollmentId: string) => invokeOutreach({ action: "cancel", enrollment_id: enrollmentId }),
    onSuccess: () => {
      toast.success("Cadência encerrada para este lead.");
      queryClient.invalidateQueries({ queryKey: key });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha"),
  });

  if (!leadId) return null;
  const active = (query.data?.enrollments ?? []).filter((e) => e.status === "active");

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Outreach</h4>
        <Button size="sm" variant="outline" onClick={() => setEmailOpen(true)}><Mail className="mr-1 h-4 w-4" />Enviar e-mail</Button>
      </div>
      {query.isLoading && <Loader2 className="h-4 w-4 animate-spin" />}

      {active.map((e) => {
        const pending = e.outreach_jobs.filter((j) => j.status === "queued");
        const channels = new Set(e.outreach_jobs.map((j) => j.step?.channel ?? "whatsapp"));
        return (
          <div key={e.id} className="space-y-2 rounded-md bg-muted/50 p-2 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">Cadência: {e.sequence?.name ?? "—"}</span>
              <span className="text-xs text-muted-foreground">{pending.length} mensagem(ns) pendente(s)</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["whatsapp", "email"] as const).filter((c) => channels.has(c)).map((c) => {
                const paused = e.paused_channels.includes(c);
                return (
                  <Button key={c} size="sm" variant={paused ? "secondary" : "outline"} disabled={pause.isPending}
                    onClick={() => pause.mutate({ enrollment_id: e.id, channel: c, paused: !paused })}>
                    {paused ? <Play className="mr-1 h-3 w-3" /> : <Pause className="mr-1 h-3 w-3" />}
                    {paused ? "Retomar" : "Pausar"} {c === "email" ? "e-mail" : "WhatsApp"}
                  </Button>
                );
              })}
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => confirm("Encerrar a cadência deste lead?") && cancel.mutate(e.id)}>
                <XCircle className="mr-1 h-3 w-3" />Encerrar
              </Button>
            </div>
          </div>
        );
      })}
      {!query.isLoading && !active.length && <p className="text-xs text-muted-foreground">Nenhuma cadência ativa.</p>}

      {(query.data?.messages ?? []).length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Mensagens do Rev</p>
          {(query.data?.messages ?? []).slice(0, 10).map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-1 truncate">
                {m.channel === "email" ? <Mail className="h-3 w-3 shrink-0" /> : <MessageCircle className="h-3 w-3 shrink-0" />}
                {m.rule?.name ?? m.broadcast?.name ?? (m.kind === "manual" ? (m.rendered_subject ?? "E-mail") : m.event)}
                <span className="text-muted-foreground">→ {m.to_address}</span>
              </span>
              <Badge variant={m.status === "failed" ? "destructive" : "secondary"} title={m.error ?? undefined}>{STATUS[m.status] ?? m.status}</Badge>
            </div>
          ))}
        </div>
      )}

      <SendEmailDialog open={emailOpen} onOpenChange={setEmailOpen} leadId={leadId} opportunityId={opportunityId} defaultTo={query.data?.lead.email ?? ""}
        onSent={() => queryClient.invalidateQueries({ queryKey: key })} />
    </div>
  );
}

export function SendEmailDialog({ open, onOpenChange, leadId, opportunityId, defaultTo, onSent }: {
  open: boolean; onOpenChange: (o: boolean) => void; leadId: string; opportunityId?: string | null; defaultTo: string; onSent?: () => void;
}) {
  const resend = useResendTemplates(open);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: () => invokeOutreach({ action: "send-email", lead_id: leadId, opportunity_id: opportunityId ?? null, to: to || defaultTo, subject, body, resend_template_id: templateId }),
    onSuccess: (r: any) => {
      toast.success(r.status === "sent" ? "E-mail enviado." : "E-mail na fila de envio.");
      setSubject(""); setBody(""); setTemplateId(null); setPreview(null);
      onOpenChange(false);
      onSent?.();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha no envio"),
  });
  const doPreview = async () => {
    try {
      const r = await invokeOutreach({ action: "preview", lead_id: leadId, text: body, subject });
      setPreview(`${r.subject ? "Assunto: " + r.subject + "\n\n" : ""}${r.text}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha na prévia");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Enviar e-mail</DialogTitle></DialogHeader>
        {resend.data && !resend.data.connected ? (
          <p className="text-sm text-destructive">Conecte o Resend em Integrações para enviar e-mails pelo CRM.</p>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1"><Label>Para</Label><Input value={to || defaultTo} onChange={(e) => setTo(e.target.value)} /></div>
              <div className="space-y-1">
                <Label>Template do Resend</Label>
                <Select value={templateId ?? "none"} onValueChange={(v) => setTemplateId(v === "none" ? null : v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Escrever o e-mail</SelectItem>
                    {(resend.data?.templates ?? []).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1"><Label>Assunto</Label><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
            {!templateId && (
              <div className="space-y-1">
                <Label>Mensagem</Label>
                <Textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Olá, {{lead.first_name}}! …" />
                <div className="flex flex-wrap gap-1">
                  {RULE_VARIABLES.filter((v) => /^(lead|owner|deal|proposta|tenant)\./.test(v.key)).map((v) => (
                    <Button key={v.key} type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => setBody(body + `{{${v.key}}}`)}>{v.label}</Button>
                  ))}
                </div>
              </div>
            )}
            {preview && <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">{preview}</pre>}
          </div>
        )}
        <DialogFooter>
          {!templateId && <Button variant="outline" disabled={!body.trim()} onClick={doPreview}>Prévia com dados reais</Button>}
          <Button disabled={send.isPending || (!templateId && (!subject.trim() || !body.trim()))} onClick={() => send.mutate()}>
            {send.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
