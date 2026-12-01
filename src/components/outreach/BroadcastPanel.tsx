import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Megaphone, Send, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { WhatsAppComposer } from "@/components/outreach/WhatsAppComposer";
import { useResendTemplates } from "@/components/outreach/OutreachRules";
import { invokeOutreach } from "@/lib/outreach-api";
import { buttonHint, RULE_VARIABLES, samplePreview } from "@/lib/outreach-rules";

type Contact = { id: string; name: string | null; phone: string | null; email: string | null; source: string | null; tags: string[] | null; created_at: string };
type Stage = { id: string; name: string; pipeline_id: string };
const BROADCAST_VARS = RULE_VARIABLES.filter((v) => /^(recipient|lead|owner|deal|tenant)\./.test(v.key))
  .map((v) => ({ key: v.key, label: v.label, tokenLabel: v.label }));

export function BroadcastPanel() {
  const queryClient = useQueryClient();
  const [channel, setChannel] = useState<"whatsapp" | "email">("whatsapp");
  const [search, setSearch] = useState("");
  const [stageId, setStageId] = useState("all");
  const [tag, setTag] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [subject, setSubject] = useState("");
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [startButton, setStartButton] = useState(false);
  const [buttonText, setButtonText] = useState("Iniciar atendimento");
  const [interval, setIntervalSec] = useState(20);
  const resend = useResendTemplates(channel === "email");

  const stages = useQuery<Stage[]>({
    queryKey: ["broadcast-stages"],
    queryFn: async () => {
      const { data, error } = await supabase.from("pipeline_stages_v2").select("id, name, pipeline_id").is("deleted_at", null).order("position");
      if (error) throw error;
      return (data ?? []) as Stage[];
    },
  });
  const pipelines = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ["broadcast-pipelines"],
    queryFn: async () => {
      const { data, error } = await supabase.from("pipelines").select("id, name").is("deleted_at", null).order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const contacts = useQuery<Contact[]>({
    queryKey: ["broadcast-contacts", search, stageId, tag],
    queryFn: async () => {
      let leadIds: string[] | null = null;
      if (stageId !== "all") {
        const { data, error } = await supabase.from("opportunities").select("lead_id").eq("stage_id", stageId).is("deleted_at", null).limit(2000);
        if (error) throw error;
        leadIds = [...new Set((data ?? []).map((o) => o.lead_id as string))];
        if (!leadIds.length) return [];
      }
      let q = supabase.from("leads").select("id, name, phone, email, source, tags, created_at").is("deleted_at", null)
        .order("created_at", { ascending: false }).limit(1000);
      if (leadIds) q = q.in("id", leadIds.slice(0, 1000));
      const term = search.trim();
      if (term) q = q.or(`name.ilike.%${term.replace(/[%,()]/g, " ")}%,phone.ilike.%${term.replace(/\D/g, "") || "__"}%,email.ilike.%${term.replace(/[%,()]/g, " ")}%`);
      if (tag.trim()) q = q.contains("tags", [tag.trim()]);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Contact[];
    },
  });

  const history = useQuery<{ broadcasts: Array<Record<string, any>> }>({
    queryKey: ["broadcast-history"],
    queryFn: () => invokeOutreach({ action: "broadcast-list" }),
    refetchInterval: 15_000,
  });

  const list = contacts.data ?? [];
  const reachable = (c: Contact) => channel === "email" ? !!c.email?.includes("@") : (c.phone ?? "").replace(/\D/g, "").length >= 10;
  const visibleReachable = useMemo(() => list.filter(reachable), [list, channel]); // eslint-disable-line react-hooks/exhaustive-deps
  const allSelected = visibleReachable.length > 0 && visibleReachable.every((c) => selected.has(c.id));

  const send = useMutation({
    mutationFn: () => invokeOutreach({
      action: "broadcast-create",
      name,
      channel,
      body,
      subject,
      resend_template_id: channel === "email" ? templateId : null,
      start_button: channel === "whatsapp" && startButton,
      button_text: buttonText,
      interval_seconds: interval,
      lead_ids: [...selected],
    }),
    onSuccess: (r: any) => {
      toast.success(`Disparo na fila: ${r.queued} contato(s)${r.skipped ? `, ${r.skipped} sem ${channel === "email" ? "e-mail" : "telefone"}` : ""}. Termina em ~${r.eta_minutes} min.`);
      setSelected(new Set());
      queryClient.invalidateQueries({ queryKey: ["broadcast-history"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha no disparo"),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => invokeOutreach({ action: "broadcast-cancel", broadcast_id: id }),
    onSuccess: (r: any) => {
      toast.success(`${r.cancelled} envio(s) cancelado(s).`);
      queryClient.invalidateQueries({ queryKey: ["broadcast-history"] });
    },
  });

  const preview = samplePreview(body) + (channel === "whatsapp" && startButton ? buttonHint(buttonText) : "");
  const canSend = selected.size > 0 && (channel === "whatsapp" ? !!body.trim() : (!!templateId || (!!body.trim() && !!subject.trim())));
  const stageLabel = (s: Stage) => `${pipelines.data?.find((p) => p.id === s.pipeline_id)?.name ?? ""} › ${s.name}`;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Megaphone className="h-5 w-5" />Disparo em massa</CardTitle>
          <CardDescription>Escolha os contatos, escreva a mensagem e envie por WhatsApp (Solo API) ou e-mail (Resend). Os envios saem espaçados para proteger o número.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <Input placeholder="Buscar nome, telefone, e-mail" value={search} onChange={(e) => setSearch(e.target.value)} className="sm:col-span-3" />
              <Select value={stageId} onValueChange={setStageId}>
                <SelectTrigger className="sm:col-span-2"><SelectValue placeholder="Etapa" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as etapas</SelectItem>
                  {(stages.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{stageLabel(s)}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Tag" value={tag} onChange={(e) => setTag(e.target.value)} />
            </div>
            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2">
                <Checkbox checked={allSelected} onCheckedChange={(c) => {
                  const next = new Set(selected);
                  for (const ct of visibleReachable) c ? next.add(ct.id) : next.delete(ct.id);
                  setSelected(next);
                }} />
                Selecionar os {visibleReachable.length} da lista
              </label>
              <span className="text-muted-foreground">{selected.size} selecionado(s)</span>
            </div>
            <div className="max-h-[420px] overflow-y-auto rounded-md border">
              {contacts.isLoading && <div className="flex justify-center p-6"><Loader2 className="h-5 w-5 animate-spin" /></div>}
              {list.map((c) => {
                const ok = reachable(c);
                return (
                  <label key={c.id} className={`flex items-center gap-3 border-b px-3 py-2 text-sm last:border-0 ${ok ? "" : "opacity-50"}`}>
                    <Checkbox disabled={!ok} checked={selected.has(c.id)} onCheckedChange={(v) => {
                      const next = new Set(selected);
                      v ? next.add(c.id) : next.delete(c.id);
                      setSelected(next);
                    }} />
                    <span className="min-w-0 flex-1 truncate">{c.name || "Sem nome"}</span>
                    <span className="truncate text-xs text-muted-foreground">{channel === "email" ? (c.email || "sem e-mail") : (c.phone || "sem telefone")}</span>
                  </label>
                );
              })}
              {!contacts.isLoading && !list.length && <p className="p-4 text-sm text-muted-foreground">Nenhum contato com esses filtros.</p>}
            </div>
            {list.length >= 1000 && <p className="text-xs text-muted-foreground">Mostrando os 1000 mais recentes — refine os filtros.</p>}
          </div>

          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1"><Label>Nome do disparo</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Reativação dezembro" /></div>
              <div className="space-y-1">
                <Label>Canal</Label>
                <Select value={channel} onValueChange={(v: "whatsapp" | "email") => { setChannel(v); setIntervalSec(v === "whatsapp" ? 20 : 1); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="whatsapp">WhatsApp (Solo API)</SelectItem>
                    <SelectItem value="email">E-mail (Resend)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {channel === "email" && (
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1"><Label>Assunto</Label><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
                <div className="space-y-1">
                  <Label>Template do Resend</Label>
                  <Select value={templateId ?? "none"} onValueChange={(v) => setTemplateId(v === "none" ? null : v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Sem template — texto abaixo</SelectItem>
                      {(resend.data?.templates ?? []).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {resend.data && !resend.data.connected && <p className="text-xs text-destructive">Resend não conectado (Integrações).</p>}
                </div>
              </div>
            )}
            {!(channel === "email" && templateId) && (
              <WhatsAppComposer id="broadcast-body" rows={8} value={body} onChange={setBody} variables={BROADCAST_VARS} preview={preview}
                previewLabel={channel === "email" ? "Prévia do e-mail" : "Prévia no WhatsApp"} placeholder="Olá, {{recipient.first_name}}! …" />
            )}
            {channel === "whatsapp" && (
              <div className="flex flex-wrap items-center gap-3 rounded-md border p-3">
                <Switch id="bc-button" checked={startButton} onCheckedChange={setStartButton} />
                <Label htmlFor="bc-button">Botão de atendimento</Label>
                <Input className="w-56" maxLength={20} disabled={!startButton} value={buttonText} onChange={(e) => setButtonText(e.target.value)} />
              </div>
            )}
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <Label>Intervalo entre envios (s)</Label>
                <Input type="number" min={0} max={3600} className="w-32" value={interval} onChange={(e) => setIntervalSec(Number(e.target.value) || 0)} />
              </div>
              <Button disabled={!canSend || send.isPending} onClick={() => confirm(`Enviar para ${selected.size} contato(s) por ${channel === "email" ? "e-mail" : "WhatsApp"}?`) && send.mutate()}>
                {send.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Disparar para {selected.size}
              </Button>
            </div>
            {channel === "whatsapp" && interval < 10 && <p className="text-xs text-amber-700">Intervalos curtos aumentam o risco de bloqueio do número no WhatsApp.</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Disparos recentes</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {(history.data?.broadcasts ?? []).map((b) => {
            const c = b.counts ?? {};
            return (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm">
                <div>
                  <div className="font-medium">{b.name} <Badge variant="secondary">{b.channel === "email" ? "E-mail" : "WhatsApp"}</Badge></div>
                  <p className="text-xs text-muted-foreground">{new Date(b.created_at).toLocaleString("pt-BR")} · {b.total} contato(s) · {c.sent ?? 0} enviados · {c.failed ?? 0} falhas · {(c.queued ?? 0) + (c.running ?? 0)} na fila{c.cancelled ? ` · ${c.cancelled} cancelados` : ""}</p>
                </div>
                {(c.queued ?? 0) > 0 && <Button size="sm" variant="outline" onClick={() => cancel.mutate(b.id)}><XCircle className="mr-1 h-4 w-4" />Cancelar restantes</Button>}
              </div>
            );
          })}
          {!history.data?.broadcasts?.length && <p className="text-sm text-muted-foreground">Nenhum disparo ainda.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
