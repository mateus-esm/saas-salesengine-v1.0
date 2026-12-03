import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCustomTables } from "@/hooks/useCustomTables";
import { supabase } from "@/integrations/supabase/client";
import { FUNNEL_EVENT_LABELS } from "@/types/dashboard";
import type { DashboardSource, Pipeline } from "@/types/pipelines";

const metrics = ["meeting_done", "meeting_scheduled", "no_show", "proposal_sent", "qualified"];
type Option = { id: string; label: string; rule: DashboardSource | null };

function sourceId(rule?: DashboardSource | null) {
  if (rule?.kind === "action") return [rule.table, rule.action].join("/");
  if (rule?.kind === "field") return rule.flag;
  return rule?.kind ?? "default";
}

export function DashboardSourcesEditor({ pipeline }: { pipeline: Pipeline }) {
  const [metric, setMetric] = useState("meeting_done");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DashboardSource | null | undefined>();
  const { tables, error: tablesError } = useCustomTables();
  const cache = useQueryClient();
  const saved = pipeline.dashboard_sources?.[metric] ?? null;
  const selected = draft === undefined ? saved : draft;
  const fields = (pipeline.custom_fields_schema ?? []).filter((field) => !field.is_deleted);
  const dates = fields.filter((field) => field.type === "date" || String(field.type) === "datetime");
  const options: Option[] = [
    { id: "default", label: "Marcos do funil (padrão)", rule: null },
    { id: "manual", label: "Registro manual · " + FUNNEL_EVENT_LABELS[metric], rule: { kind: "manual" } },
  ];
  if (metric === "meeting_scheduled") {
    options.push({ id: "agenda", label: "Reunião vinculada na agenda", rule: { kind: "agenda" } });
  }
  for (const table of tables) {
    for (const action of table.actions) {
      const rule = { kind: "action" as const, table: table.id, action: action.id };
      options.push({ id: sourceId(rule), label: table.name + " · " + action.label, rule });
    }
  }
  for (const field of fields.filter((f) => f.type === "boolean")) {
    const rule = { kind: "field" as const, flag: field.field_id, date: dates.length === 1 ? dates[0].field_id : "" };
    options.push({ id: sourceId(rule), label: "Campo · " + field.label, rule });
  }
  const save = useMutation({
    mutationFn: async () => {
      // The generated client types predate this RPC.
      const { error } = await (supabase as any).rpc("crm_set_dashboard_source", {
        p_pipeline_id: pipeline.id, p_metric: metric, p_rule: selected,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all(["pipelines", "funnel_overview", "funnel_milestones", "funnel_breakdown", "funnel_series", "funnel_map_status"]
        .map((key) => cache.invalidateQueries({ queryKey: [key] })));
      setDraft(undefined);
      toast.success("Fonte do indicador salva");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const label = options.find((option) => option.id === sourceId(selected))?.label ?? "Fonte arquivada";
  return (
    <fieldset disabled={save.isPending} className="space-y-2 border-t pt-3">
      <legend className="text-sm font-medium">Fontes dos indicadores</legend>
      <p className="text-xs text-muted-foreground">A fonte escolhida vale para todos os períodos deste pipeline.</p>
      <label className="block text-xs">Indicador
        <select className="mt-1 block w-full rounded-md border bg-background p-2" value={metric}
          onChange={(e) => { setMetric(e.target.value); setDraft(undefined); }}>
          {metrics.map((key) => <option key={key} value={key}>{FUNNEL_EVENT_LABELS[key]}</option>)}
        </select>
      </label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild><Button type="button" size="sm" variant="outline" aria-label={"Fonte do indicador · " + label}>{label}</Button></PopoverTrigger>
        <PopoverContent align="start" className="p-0">
          <Command>
            <CommandInput placeholder="Buscar botão, campo ou registro…" />
            <CommandList>
              <CommandEmpty>Nenhuma fonte encontrada.</CommandEmpty>
              {options.map((option) => <CommandItem key={option.id} value={option.label + " " + option.id}
                onSelect={() => { setDraft(option.rule); setOpen(false); }}>{option.label}</CommandItem>)}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {tablesError && <p role="alert" className="text-xs">Falha ao carregar os botões da equipe.</p>}
      {selected?.kind === "field" && <label className="block text-xs">Data do indicador
        <select className="mt-1 block w-full rounded-md border bg-background p-2" value={selected.date}
          onChange={(e) => setDraft({ ...selected, date: e.target.value })}>
          <option value="">Escolha o campo de data</option>
          {dates.map((field) => <option key={field.field_id} value={field.field_id}>{field.label}</option>)}
        </select>
      </label>}
      {metric === "proposal_sent" && <p className="text-xs text-muted-foreground">Cada oportunidade conta uma vez, no período do primeiro envio registrado pela fonte escolhida.</p>}
      {metric !== "proposal_sent" && selected?.kind === "action" && <p className="text-xs text-muted-foreground">Cada execução concluída conta uma vez.</p>}
      {selected?.kind === "field" && <p className="text-xs text-muted-foreground">Conta o negócio quando o campo está marcado, no período da data informada.</p>}
      <Button size="sm" type="button" className="block" disabled={draft === undefined || (selected?.kind === "field" && !dates.some(f => f.field_id === selected.date))}
        onClick={() => save.mutate()}>Salvar fonte</Button>
    </fieldset>
  );
}
