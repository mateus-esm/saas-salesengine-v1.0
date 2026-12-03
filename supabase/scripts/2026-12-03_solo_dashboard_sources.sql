-- Bind the existing Solo Energia pipeline to its published fields and document button.
-- Resolve stable identifiers once. A later rename does not change the dashboard.
do $$
declare
  pipe public.pipelines%rowtype;
  team uuid;
  sent jsonb;
  field_date text;
  done_flag text;
  scheduled_flag text;
begin
  select id into strict team from public.equipes where nome = 'Solo Energia';
  select * into strict pipe from public.pipelines
    where equipe_id = team and name = 'Solo Energia | Usinas - MMGD' and deleted_at is null;
  select jsonb_build_object('kind','action','table',t.id,'action',a->>'id') into strict sent
    from public.custom_tables t cross join lateral jsonb_array_elements(t.actions) a
    where t.equipe_id = team and t.deleted_at is null and t.artifact_kind = 'proposal'
      and t.name = 'Propostas Comerciais' and a->>'label' = 'Enviar Proposta';
  select f->>'field_id' into strict field_date from jsonb_array_elements(pipe.custom_fields_schema) f
    where f->>'label' = 'Data da reunião' and f->>'type' = 'date' and f->>'is_deleted' is distinct from 'true';
  select f->>'field_id' into strict done_flag from jsonb_array_elements(pipe.custom_fields_schema) f
    where f->>'label' = 'Reunião Realizada' and f->>'type' = 'boolean' and f->>'is_deleted' is distinct from 'true';
  select f->>'field_id' into strict scheduled_flag from jsonb_array_elements(pipe.custom_fields_schema) f
    where f->>'label' = 'Reunião Agendada' and f->>'type' = 'boolean' and f->>'is_deleted' is distinct from 'true';
  perform public.crm_set_dashboard_source(pipe.id, 'proposal_sent', sent);
  perform public.crm_set_dashboard_source(pipe.id, 'meeting_scheduled', jsonb_build_object('kind','field','flag',scheduled_flag,'date',field_date));
  perform public.crm_set_dashboard_source(pipe.id, 'meeting_done', jsonb_build_object('kind','field','flag',done_flag,'date',field_date));
  perform public.crm_set_dashboard_source(pipe.id, 'no_show', '{"kind":"manual"}');
end $$;
