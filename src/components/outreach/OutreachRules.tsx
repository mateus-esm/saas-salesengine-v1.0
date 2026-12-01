import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail, MessageCircle, Pencil, Plus, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { WhatsAppComposer } from "@/components/outreach/WhatsAppComposer";
import { invokeOutreach, type ResendTemplate } from "@/lib/outreach-api";
import {
  buttonHint,
  emptyRule,
  EVENT_LABEL,
  type OutreachRule,
  RECIPIENT_LABEL,
  RULE_VARIABLES,
  type RuleEvent,
  type RuleRecipient,
  samplePreview,
} from "@/lib/outreach-rules";

type ListResponse = {
  rules: OutreachRule[];
  entries: Array<{ id: string; name: string; kind: string }>;
  pipelines: Array<{ id: string; name: string }>;
  resend_connected: boolean;
  resend_from: string | null;
  start_button_text: string;
};

const variables = RULE_VARIABLES.map((v) => ({ key: v.key, label: v.label, tokenLabel: v.label }));

export function useResendTemplates(enabled = true) {
  return useQuery<{ connected: boolean; templates?: ResendTemplate[]; templates_error?: string | null; settings?: Record<string, unknown> }>({
    queryKey: ["resend-integration"],
    queryFn: () => invokeOutreach({ action: "resend-get" }),
    enabled,
    staleTime: 60_000,
  });
}

export function OutreachRules() {
  const queryClient = useQueryClient();
  const query = useQuery<ListResponse>({ queryKey: ["outreach-rules"], queryFn: () => invokeOutreach({ action: "list-rules" }) });
  const resend = useResendTemplates(!!query.data?.resend_connected);
  const [draft, setDraft] = useState<OutreachRule | null>(null);
  const [extraText, setExtraText] = useState("");
  const [buttonText, setButtonText] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["outreach-rules"] });
  const save = useMutation({
    mutationFn: (rule: OutreachRule) => invokeOutreach({ action: "upsert-rule", rule: { ...rule, extra_to: extraText } }),
    onSuccess: async () => {
      await refresh();
      setDraft(null);
      toast.success("Mensagem automática salva.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível salvar."),
  });
  const toggle = useMutation({
    mutationFn: (rule: OutreachRule) => invokeOutreach({ action: "upsert-rule", rule }),
    onSuccess: refresh,
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha"),
  });
  const remove = useMutation({
    mutationFn: (id: string) => invokeOutreach({ action: "delete-rule", rule_id: id }),
    onSuccess: async () => {
      await refresh();
      toast.success("Mensagem apagada.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha"),
  });
  const saveButton = useMutation({
    mutationFn: (value: string) => invokeOutreach({ action: "update-button-text", start_button_text: value }),
    onSuccess: async () => {
      await refresh();
      setButtonText(null);
      toast.success("Texto do botão salvo.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha"),
  });

  if (query.isLoading) return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (query.error || !query.data) return <p className="text-destructive">Falha ao carregar: {(query.error as Error)?.message}</p>;
  const data = query.data;
  const defaultButton = data.start_button_text || "Iniciar atendimento";

  const open = (rule?: OutreachRule) => {
    const base = rule ? { ...emptyRule(defaultButton), ...rule } : emptyRule(defaultButton);
    setDraft(base);
    setExtraText((base.extra_to ?? []).join("\n"));
  };

  const grouped = (Object.keys(EVENT_LABEL) as RuleEvent[])
    .map((event) => ({ event, rules: data.rules.filter((r) => r.event === event) }))
    .filter((g) => g.rules.length);

  const preview = draft
    ? samplePreview(draft.body) + (draft.channel === "whatsapp" && draft.start_button ? buttonHint(draft.button_text) : "")
    : "";

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2"><Zap className="h-5 w-5" />Mensagens automáticas</CardTitle>
            <CardDescription>
              Quando algo acontece no CRM (lead novo, indicação, proposta, reunião, fechamento), o Rev envia a mensagem para o lead,
              para quem indicou, para o responsável ou para a equipe — por WhatsApp (Solo API) ou e-mail (Resend).
            </CardDescription>
          </div>
          <Button onClick={() => open()}><Plus className="mr-2 h-4 w-4" />Nova mensagem</Button>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex flex-wrap items-end gap-2 rounded-md border p-3">
            <div className="space-y-1">
              <Label htmlFor="default-button">Texto padrão do botão de atendimento (máx. 20)</Label>
              <Input id="default-button" maxLength={20} className="w-64" value={buttonText ?? defaultButton} onChange={(e) => setButtonText(e.target.value)} />
            </div>
            <Button variant="outline" disabled={buttonText === null || saveButton.isPending} onClick={() => buttonText !== null && saveButton.mutate(buttonText)}>Salvar</Button>
            <p className="basis-full text-xs text-muted-foreground">
              O botão aparece nas mensagens com “botão de atendimento”. Quando o cliente toca, chega o texto do botão — use uma palavra que o agente reconhece (ex.: “Solo”) para ele começar o atendimento.
            </p>
          </div>
          {!data.resend_connected && (
            <p className="text-xs text-amber-700">E-mail: conecte o Resend em Integrações para usar mensagens por e-mail.</p>
          )}
        </CardContent>
      </Card>

      {grouped.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma mensagem automática ainda.</p>}
      {grouped.map((group) => (
        <Card key={group.event}>
          <CardHeader className="pb-2"><CardTitle className="text-base">{EVENT_LABEL[group.event]}</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {group.rules.map((rule) => {
              const s = rule.stats_30d ?? {};
              return (
                <div key={rule.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-medium">
                      {rule.channel === "email" ? <Mail className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
                      <span className="truncate">{rule.name}</span>
                      <Badge variant="secondary">{RECIPIENT_LABEL[rule.recipient]}</Badge>
                      {rule.start_button && <Badge variant="outline">botão</Badge>}
                      {rule.delay_minutes > 0 && <Badge variant="outline">+{rule.delay_minutes} min</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      30 dias: {s.sent ?? 0} enviadas · {s.failed ?? 0} falhas · {s.queued ?? 0} na fila{s.skipped ? ` · ${s.skipped} puladas` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={rule.enabled} aria-label="Ativa" onCheckedChange={(enabled) => toggle.mutate({ ...rule, enabled })} />
                    <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => open(rule)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label="Apagar" onClick={() => rule.id && confirm(`Apagar “${rule.name}”?`) && remove.mutate(rule.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>{draft?.id ? "Editar mensagem automática" : "Nova mensagem automática"}</DialogTitle></DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1"><Label>Nome</Label><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Boas-vindas ao lead" /></div>
                <div className="flex items-end gap-2"><Switch id="rule-enabled" checked={draft.enabled} onCheckedChange={(enabled) => setDraft({ ...draft, enabled })} /><Label htmlFor="rule-enabled">Ativa</Label></div>
                <div className="space-y-1">
                  <Label>Quando</Label>
                  <Select value={draft.event} onValueChange={(event: RuleEvent) => setDraft({ ...draft, event })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{(Object.keys(EVENT_LABEL) as RuleEvent[]).map((e) => <SelectItem key={e} value={e}>{EVENT_LABEL[e]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Para quem</Label>
                  <Select value={draft.recipient} onValueChange={(recipient: RuleRecipient) => setDraft({ ...draft, recipient })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{(Object.keys(RECIPIENT_LABEL) as RuleRecipient[]).map((r) => <SelectItem key={r} value={r}>{RECIPIENT_LABEL[r]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Canal</Label>
                  <Select value={draft.channel} onValueChange={(channel: "whatsapp" | "email") => setDraft({ ...draft, channel })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="whatsapp">WhatsApp (Solo API)</SelectItem>
                      <SelectItem value="email" disabled={!data.resend_connected}>E-mail (Resend){!data.resend_connected ? " — conecte em Integrações" : ""}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Enviar depois de (minutos)</Label>
                  <Input type="number" min={0} max={10080} value={draft.delay_minutes} onChange={(e) => setDraft({ ...draft, delay_minutes: Number(e.target.value) || 0 })} />
                </div>
              </div>

              {(
                <div className="space-y-1">
                  <Label>{draft.recipient === "phones" ? "" : "Também enviar para — "}{draft.channel === "email" ? "e-mails" : "números com DDI e DDD"} (um por linha{draft.recipient === "phones" ? "" : ", opcional"})</Label>
                  <Textarea rows={3} value={extraText} onChange={(e) => setExtraText(e.target.value)} placeholder={draft.channel === "email" ? "comercial@empresa.com" : "5585999990000"} />
                </div>
              )}

              {draft.event === "lead_created" && (
                <div className="space-y-1">
                  <Label>Portas de entrada (fonte)</Label>
                  <p className="text-xs text-muted-foreground">Nenhuma marcada = qualquer formulário (webhook, landing page, Meta). Cadastro manual nunca dispara sozinho: quem cadastra escolhe na tela.</p>
                  <div className="grid gap-1 sm:grid-cols-2">
                    {data.entries.filter((e) => e.kind !== "manual").map((entry) => (
                      <label key={entry.id} className="flex items-center gap-2 text-sm">
                        <Checkbox checked={draft.entry_ids.includes(entry.id)} onCheckedChange={(c) => setDraft({ ...draft, entry_ids: c ? [...draft.entry_ids, entry.id] : draft.entry_ids.filter((id) => id !== entry.id) })} />
                        {entry.name} <span className="text-xs text-muted-foreground">({entry.kind})</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {!["lead_created", "referral_created"].includes(draft.event) && data.pipelines.length > 1 && (
                <div className="space-y-1">
                  <Label>Pipelines (nenhuma = todas)</Label>
                  <div className="grid gap-1 sm:grid-cols-2">
                    {data.pipelines.map((p) => (
                      <label key={p.id} className="flex items-center gap-2 text-sm">
                        <Checkbox checked={draft.pipeline_ids.includes(p.id)} onCheckedChange={(c) => setDraft({ ...draft, pipeline_ids: c ? [...draft.pipeline_ids, p.id] : draft.pipeline_ids.filter((id) => id !== p.id) })} />
                        {p.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {draft.channel === "email" && (
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1"><Label>Assunto</Label><Input value={draft.subject ?? ""} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} placeholder="Sua proposta, {{recipient.first_name}}" /></div>
                  <div className="space-y-1">
                    <Label>Template do Resend (opcional)</Label>
                    <Select value={draft.resend_template_id ?? "none"} onValueChange={(v) => setDraft({ ...draft, resend_template_id: v === "none" ? null : v })}>
                      <SelectTrigger><SelectValue placeholder="Texto próprio" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sem template — usar o texto abaixo</SelectItem>
                        {(resend.data?.templates ?? []).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}{t.status && t.status !== "published" ? ` (${t.status})` : ""}</SelectItem>)}
                        {draft.resend_template_id && !(resend.data?.templates ?? []).some((t) => t.id === draft.resend_template_id) && (
                          <SelectItem value={draft.resend_template_id}>{draft.resend_template_id}</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {!(draft.channel === "email" && draft.resend_template_id) && (
                <div className="space-y-1">
                  <Label htmlFor="rule-body">Mensagem</Label>
                  <WhatsAppComposer
                    id="rule-body"
                    rows={8}
                    value={draft.body}
                    onChange={(body) => setDraft({ ...draft, body })}
                    variables={variables}
                    preview={preview}
                    previewLabel={draft.channel === "email" ? "Prévia do e-mail · dados de exemplo" : "Prévia no WhatsApp · dados de exemplo"}
                  />
                </div>
              )}
              {draft.channel === "email" && draft.resend_template_id && (
                <p className="text-xs text-muted-foreground">O template recebe: name, nome, link_proposta, potencia, valor, nome_consultor e as variáveis fixas definidas na integração Resend.</p>
              )}

              {draft.channel === "whatsapp" && (
                <div className="flex flex-wrap items-center gap-3 rounded-md border p-3">
                  <Switch id="rule-button" checked={draft.start_button} onCheckedChange={(start_button) => setDraft({ ...draft, start_button })} />
                  <Label htmlFor="rule-button">Botão de atendimento</Label>
                  <Input className="w-56" maxLength={20} value={draft.button_text} onChange={(e) => setDraft({ ...draft, button_text: e.target.value })} disabled={!draft.start_button} />
                </div>
              )}

              <div className="grid gap-3 md:grid-cols-2">
                {["lead", "referrer"].includes(draft.recipient) && (
                  <label className="flex items-center gap-2 text-sm"><Checkbox checked={draft.once_per_lead} onCheckedChange={(c) => setDraft({ ...draft, once_per_lead: c === true })} />Uma vez só por lead</label>
                )}
                {["lead_created", "referral_created"].includes(draft.event) && (
                  <label className="flex items-center gap-2 text-sm"><Checkbox checked={draft.manual_default} onCheckedChange={(c) => setDraft({ ...draft, manual_default: c === true })} />Já marcada no cadastro manual</label>
                )}
                {draft.recipient === "referrer" && (
                  <div className="space-y-1">
                    <Label>Comissão da indicação (%) — para {"{{indicacao.comissao}}"}</Label>
                    <Input type="number" min={0} max={100} step="0.1" value={draft.commission_percent ?? ""} onChange={(e) => setDraft({ ...draft, commission_percent: e.target.value === "" ? null : Number(e.target.value) })} />
                  </div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDraft(null)}>Cancelar</Button>
            <Button disabled={!draft || save.isPending} onClick={() => draft && save.mutate(draft)}>{save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
