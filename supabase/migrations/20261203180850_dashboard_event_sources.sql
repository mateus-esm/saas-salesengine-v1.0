-- Dashboard sources are selected per pipeline and milestone. Read-time projection
-- keeps the operational funnel log and automation dispatch independent of reporting.
alter table public.pipelines add column dashboard_sources jsonb not null default '{}'
  check (jsonb_typeof(dashboard_sources) = 'object');

create function public.crm_set_dashboard_source(p_pipeline_id uuid, p_metric text, p_rule jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  pipe public.pipelines%rowtype;
begin
  select * into strict pipe from public.pipelines where id = p_pipeline_id and deleted_at is null for update;
  if p_metric is null or p_metric not in ('qualified','meeting_scheduled','meeting_done','no_show','proposal_sent') then
    raise exception 'Indicador inválido';
  end if;
  if p_rule is not null then
    case p_rule->>'kind'
      when 'action' then
        if not exists (select from public.custom_tables t cross join lateral jsonb_array_elements(t.actions) a
          where t.equipe_id = pipe.equipe_id and t.deleted_at is null and t.id::text = p_rule->>'table'
            and a->>'id' = p_rule->>'action') then raise exception 'Botão inválido'; end if;
      when 'field' then
        if not exists (select from jsonb_array_elements(pipe.custom_fields_schema) f
             where f->>'field_id' = p_rule->>'flag' and f->>'type' = 'boolean' and f->>'is_deleted' is distinct from 'true')
          or not exists (select from jsonb_array_elements(pipe.custom_fields_schema) f
             where f->>'field_id' = p_rule->>'date' and f->>'type' in ('date','datetime') and f->>'is_deleted' is distinct from 'true')
          then raise exception 'Selecione uma marcação e uma data deste pipeline'; end if;
      when 'manual' then null;
      when 'agenda' then
        if p_metric <> 'meeting_scheduled' then raise exception 'Indicador inválido para agenda'; end if;
      else raise exception 'Fonte inválida';
    end case;
  end if;
  update public.pipelines set dashboard_sources = case when p_rule is null then dashboard_sources - p_metric
    else jsonb_set(dashboard_sources, array[p_metric], p_rule) end where id = pipe.id;
  if not found then raise exception 'Sem permissão para editar este pipeline'; end if;
end $$;
revoke all on function public.crm_set_dashboard_source(uuid,text,jsonb) from public, anon;
grant execute on function public.crm_set_dashboard_source(uuid,text,jsonb) to authenticated, service_role;

-- Accept CRM date-only values and ISO datetimes. An invalid legacy field is
-- missing evidence, and must never break metrics for the rest of the team.
create function public._dashboard_field_time(raw text) returns timestamptz
language plpgsql stable strict security invoker set search_path = '' as $$
begin
  if raw ~ '^\d{4}-\d{2}-\d{2}$' then
    return raw::date::timestamp at time zone 'America/Fortaleza';
  elsif raw ~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}' then
    if raw ~ '(Z|[+-]\d{2}:?\d{2})$' then return raw::timestamptz; end if;
    return raw::timestamp at time zone 'America/Fortaleza';
  end if;
  return null;
exception when invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value then return null;
end $$;
revoke all on function public._dashboard_field_time(text) from public, anon, authenticated;

create view public._dashboard_funnel_events with (security_invoker = true) as
with events as not materialized (
select fe.equipe_id, fe.opportunity_id, fe.event, fe.occurred_at, fe.owner_id,
       false as appointment_date
  from public.funnel_events fe left join public.pipelines p on p.id = fe.pipeline_id and p.equipe_id = fe.equipe_id
 where not (coalesce(p.dashboard_sources, '{}'::jsonb) ? fe.event)
    or (p.dashboard_sources->fe.event->>'kind' = 'manual' and fe.source = 'manual')
union all
select o.equipe_id, o.id, rule.key, a.finished_at, public._opportunity_owner_at(o.id, a.finished_at), false
  from public.artifact_action_runs a
  join public.custom_table_records r on r.id = a.record_id and r.table_id = a.table_id and r.equipe_id = a.equipe_id
  join public.opportunities o on o.id = r.opportunity_id and o.equipe_id = r.equipe_id
  join public.pipelines p on p.id = o.pipeline_id and p.equipe_id = o.equipe_id
  cross join lateral jsonb_each(p.dashboard_sources) rule
 where rule.value->>'kind' = 'action' and rule.value->>'table' = a.table_id::text
   and rule.value->>'action' = a.action_id::text and a.status = 'completed' and a.finished_at is not null
union all
select o.equipe_id, o.id, rule.key, d.at, public._opportunity_owner_at(o.id, d.at), true
  from public.opportunities o join public.pipelines p on p.id = o.pipeline_id and p.equipe_id = o.equipe_id
  cross join lateral jsonb_each(p.dashboard_sources) rule
  cross join lateral (select public._dashboard_field_time(o.custom_data->>(rule.value->>'date')) as at) d
 where rule.value->>'kind' = 'field' and o.custom_data->>(rule.value->>'flag') = 'true' and d.at is not null
union all
select o.equipe_id, o.id, 'meeting_scheduled', a.starts_at, public._opportunity_owner_at(o.id, a.starts_at), true
  from public.agenda_events a join public.opportunities o on o.id = a.opportunity_id and o.equipe_id = a.equipe_id
  join public.pipelines p on p.id = o.pipeline_id and p.equipe_id = o.equipe_id
 where p.dashboard_sources->'meeting_scheduled'->>'kind' = 'agenda'
   and a.deleted_at is null and a.type = 'meeting'
), first_proposals as (
  -- Deduplicate before the reporting window and seller filter. Later sends,
  -- including other documents on the same deal, belong to the first send's cohort.
  select distinct on (equipe_id, opportunity_id) *
    from events
   where event = 'proposal_sent'
   order by equipe_id, opportunity_id, occurred_at, owner_id nulls last
)
select * from events where event <> 'proposal_sent'
union all
select * from first_proposals;
revoke all on public._dashboard_funnel_events from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public._funnel_milestones_core(p_equipe uuid, p_restrict uuid, p_from timestamp with time zone, p_to timestamp with time zone, p_granularity text DEFAULT 'day'::text, p_pipeline_ids uuid[] DEFAULT NULL::uuid[], p_responsible_ids uuid[] DEFAULT NULL::uuid[], p_channels text[] DEFAULT NULL::text[], p_timezone text DEFAULT 'America/Sao_Paulo'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_step   interval;
  v_first  date;
  v_last   date;
  v_result jsonb;
begin
  -- Lista fechada: p_granularity vai para date_trunc.
  if p_granularity not in ('day', 'week', 'month') then
    raise exception 'invalid_granularity: %', p_granularity using errcode = '22023';
  end if;
  v_step  := case p_granularity when 'week' then interval '1 week'
                                when 'month' then interval '1 month'
                                else interval '1 day' end;
  -- Baldes em DIAS LOCAIS: date_trunc sobre timestamptz usaria o fuso da sessão
  -- (UTC no Supabase) e jogaria a reunião das 22h de Brasília no dia seguinte.
  v_first := date_trunc(p_granularity, (p_from at time zone p_timezone))::date;
  v_last  := date_trunc(p_granularity, ((p_to - interval '1 microsecond') at time zone p_timezone))::date;

  with
  opps as (
    select o.id, o.pipeline_id
      from public.opportunities o
      join public.leads l on l.id = o.lead_id
      join public.v_lead_channel c on c.lead_id = l.id
     where o.equipe_id = p_equipe
       and o.deleted_at is null
       and l.deleted_at is null
       and (p_pipeline_ids is null or o.pipeline_id = any(p_pipeline_ids))
       and (p_channels is null or c.acquisition_channel = any(p_channels))
  ),
  ev as (
    select fe.opportunity_id, fe.event, fe.owner_id, o.pipeline_id,
           date_trunc(p_granularity, (fe.occurred_at at time zone p_timezone))::date as bucket
      from public._dashboard_funnel_events fe
      join opps o on o.id = fe.opportunity_id
     where fe.equipe_id = p_equipe
       and fe.event in ('qualified', 'proposal_sent', 'meeting_scheduled', 'meeting_done', 'no_show', 'won')
       and fe.occurred_at >= p_from and fe.occurred_at < p_to
       and (p_restrict is null or fe.owner_id = p_restrict)
       and (p_responsible_ids is null or fe.owner_id = any(p_responsible_ids))
       -- Mesma regra do get_funnel_series: um ganho depois reaberto não conta.
       and not (fe.event = 'won' and exists (
             select 1 from public.funnel_events reo
              where reo.opportunity_id = fe.opportunity_id
                and reo.event = 'reopened'
                and reo.occurred_at > fe.occurred_at))
  ),
  -- Um só passe, quatro recortes: total, por balde, por vendedor, por pipeline.
  agg as (
    select grouping(ev.bucket)      as g_bucket,
           grouping(ev.owner_id)    as g_owner,
           grouping(ev.pipeline_id) as g_pipe,
           ev.bucket, ev.owner_id, ev.pipeline_id,
           jsonb_build_object(
             'qualified',         count(*) filter (where ev.event = 'qualified'),
             'proposal_sent',     count(*) filter (where ev.event = 'proposal_sent'),
             'meeting_scheduled', count(*) filter (where ev.event = 'meeting_scheduled'),
             'meeting_done',      count(*) filter (where ev.event = 'meeting_done'),
             'no_show',           count(*) filter (where ev.event = 'no_show'),
             'won',               count(distinct ev.opportunity_id) filter (where ev.event = 'won')
           ) as counts
      from ev
     group by grouping sets ((), (ev.bucket), (ev.owner_id), (ev.pipeline_id))
  ),
  zero as (
    select '{"qualified":0,"proposal_sent":0,"meeting_scheduled":0,"meeting_done":0,"no_show":0,"won":0}'::jsonb as z
  ),
  buckets as (
    select g::date as bucket from generate_series(v_first, v_last, v_step) g
  ),
  first_seen as (
    select fe.event, min(fe.occurred_at) as first_at
      from public._dashboard_funnel_events fe
      join opps o on o.id = fe.opportunity_id
     where fe.equipe_id = p_equipe
       and fe.event in ('qualified', 'proposal_sent', 'meeting_scheduled', 'meeting_done', 'no_show', 'won')
     group by fe.event
  )
  select jsonb_build_object(
    'period',      jsonb_build_object('from', p_from, 'to', p_to),
    'granularity', p_granularity,
    'timezone',    p_timezone,
    'totals',      coalesce((select a.counts from agg a where a.g_bucket = 1 and a.g_owner = 1 and a.g_pipe = 1),
                            (select z from zero)),
    'series',      coalesce((
                     select jsonb_agg(
                              coalesce(a.counts, (select z from zero))
                              || jsonb_build_object(
                                   'bucket',     to_char(b.bucket, 'YYYY-MM-DD'),
                                   'bucket_end', ((b.bucket + v_step)::timestamp at time zone p_timezone))
                              order by b.bucket)
                       from buckets b
                       left join agg a on a.g_bucket = 0 and a.bucket = b.bucket), '[]'::jsonb),
    'by_seller',   coalesce((
                     select jsonb_agg(
                              a.counts || jsonb_build_object(
                                'seller_id',   a.owner_id,
                                'seller_name', case when a.owner_id is null then 'Não atribuído'
                                                    else coalesce(pr.nome_completo, 'Usuário removido') end)
                              order by pr.nome_completo nulls last)
                       from agg a
                       left join public.profiles pr on pr.id = a.owner_id
                      where a.g_owner = 0 and a.g_bucket = 1 and a.g_pipe = 1), '[]'::jsonb),
    'by_pipeline', coalesce((
                     select jsonb_agg(
                              a.counts || jsonb_build_object(
                                'pipeline_id',   a.pipeline_id,
                                'pipeline_name', coalesce(pl.name, 'Pipeline removido'))
                              order by pl.name nulls last)
                       from agg a
                       left join public.pipelines pl on pl.id = a.pipeline_id
                      where a.g_pipe = 0 and a.g_bucket = 1 and a.g_owner = 1), '[]'::jsonb),
    -- O primeiro evento de cada marco no escopo da equipe/pipeline/canal (sem
    -- recorte de vendedor nem de janela): é um fato sobre a SÉRIE, não sobre o
    -- período pedido.
    'since',       (select jsonb_object_agg(m.e, fs.first_at)
                      from unnest(array['qualified', 'proposal_sent', 'meeting_scheduled',
                                        'meeting_done', 'no_show', 'won']) m(e)
                      left join first_seen fs on fs.event = m.e)
  ) into v_result;

  return v_result;
end;
$function$
;

CREATE OR REPLACE FUNCTION public._funnel_overview_core(p_equipe uuid, p_restrict uuid, p_from timestamp with time zone, p_to timestamp with time zone, p_pipeline_ids uuid[] DEFAULT NULL::uuid[], p_responsible_ids uuid[] DEFAULT NULL::uuid[], p_channels text[] DEFAULT NULL::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record;
begin
  with
  -- Contatos do tenant (e do canal). Sem filtro de responsável: o contato não tem.
  leads_all as (
    select l.id, l.created_at
      from public.leads l
      join public.v_lead_channel c on c.lead_id = l.id
     where l.equipe_id = p_equipe
       and l.deleted_at is null
       and (p_channels is null or c.acquisition_channel = any(p_channels))
  ),
  opps_all as (
    select o.id, o.lead_id, o.value, o.status, o.created_at, o.closed_at, o.owner_id
      from public.opportunities o
      join leads_all la on la.id = o.lead_id
     where o.equipe_id = p_equipe
       and o.deleted_at is null
       and (p_pipeline_ids is null or o.pipeline_id = any(p_pipeline_ids))
  ),
  -- ESTADO: o dono atual.
  scoped_opps as (
    select o.* from opps_all o
     where (p_restrict is null or o.owner_id = p_restrict)
       and (p_responsible_ids is null or o.owner_id = any(p_responsible_ids))
  ),
  -- CONTATO: quem tem algum negócio do responsável.
  scoped_leads as (
    select la.* from leads_all la
     where (p_pipeline_ids is null and p_restrict is null and p_responsible_ids is null)
        or exists (
          select 1 from opps_all o
           where o.lead_id = la.id
             and (p_restrict is null or o.owner_id = p_restrict)
             and (p_responsible_ids is null or o.owner_id = any(p_responsible_ids))
        )
  ),
  -- EVENTO: o dono do momento.
  ev as (
    select fe.event, fe.opportunity_id, fe.appointment_date,
           (fe.occurred_at at time zone 'America/Fortaleza')::date as meeting_day
      from public._dashboard_funnel_events fe
      join opps_all o on o.id = fe.opportunity_id
     where fe.equipe_id = p_equipe
       and fe.occurred_at >= p_from
       and fe.occurred_at <  p_to
       and (p_restrict is null or fe.owner_id = p_restrict)
       and (p_responsible_ids is null or fe.owner_id = any(p_responsible_ids))
       and not (fe.event in ('won', 'lost') and exists (
             select 1 from public.funnel_events reo
              where reo.opportunity_id = fe.opportunity_id
                and reo.event = 'reopened'
                and reo.occurred_at > fe.occurred_at))
  ),
  -- Only an appointment date can link a scheduled meeting to its outcome.
  -- The CRM records a manual outcome once per deal and local calendar day.
  meeting_days as (
    select opportunity_id, meeting_day, bool_or(event = 'meeting_scheduled') as scheduled,
           bool_or(event = 'meeting_done') as attended, bool_or(event = 'no_show') as absent,
           bool_or(event = 'meeting_scheduled' and not appointment_date) as undated_booking
      from ev where event in ('meeting_scheduled','meeting_done','no_show') group by 1,2
  ),
  attendance as (
    select case when not bool_or(undated_booking) then
             round(100.0 * count(*) filter (where scheduled and attended) / nullif(count(*) filter (where scheduled),0),1) end as show_rate,
           case when not bool_or(undated_booking) then
             round(100.0 * count(*) filter (where scheduled and absent and not attended) / nullif(count(*) filter (where scheduled),0),1) end as no_show_rate
      from meeting_days
  ),
  -- Preserve the existing volume-based definition for pipelines that still
  -- use the original meeting milestones. A configured scope uses dated cohorts.
  meeting_config as (
    select exists (select from public.pipelines p where p.equipe_id = p_equipe
      and (p_pipeline_ids is null or p.id = any(p_pipeline_ids))
      and p.dashboard_sources ?| array['meeting_scheduled','meeting_done','no_show']) as configured
  ),
  won  as (select distinct e.opportunity_id from ev e where e.event = 'won'),
  lost as (select distinct e.opportunity_id from ev e where e.event = 'lost'),
  -- Receita: o livro-razão do período (T31), pelo dono do momento do lançamento.
  rev as (
    select coalesce(sum(re.amount), 0) as v
      from public.revenue_entries re
      join opps_all o on o.id = re.opportunity_id
     where re.equipe_id = p_equipe
       and re.recognized_at >= p_from and re.recognized_at < p_to
       and (p_restrict is null or re.owner_id = p_restrict)
       and (p_responsible_ids is null or re.owner_id = any(p_responsible_ids))
  ),
  tp as (
    select count(*) as n
      from public.touchpoints t
      join scoped_leads sl on sl.id = t.lead_id
     where t.contact_date >= ((p_from at time zone 'America/Sao_Paulo')::date)
       and t.contact_date <= (((p_to - interval '1 microsecond') at time zone 'America/Sao_Paulo')::date)
  )
  select
    (select count(*) from scoped_leads where created_at >= p_from and created_at < p_to) as new_leads,
    (select count(*) from scoped_opps  where created_at >= p_from and created_at < p_to) as new_opportunities,
    (select count(*) from ev where event = 'qualified')         as qualified,
    (select count(*) from ev where event = 'proposal_sent')     as proposals_sent,
    (select count(*) from ev where event = 'meeting_scheduled') as meetings_scheduled,
    (select count(*) from ev where event = 'meeting_done')      as meetings_done,
    (select count(*) from ev where event = 'no_show')           as no_shows,
    (select count(*) from won)                                  as deals_won,
    (select count(*) from lost)                                 as deals_lost,
    -- Receita: a do livro-razão (itens, ajustes e estornos), não o valor de hoje do negócio.
    (select v from rev)                                         as won_value,
    (select coalesce(sum(o.value), 0) from opps_all o join lost x on x.opportunity_id = o.id) as lost_value,
    (select coalesce(sum(o.value), 0) from scoped_opps o where o.status = 'open') as open_value,
    (select count(*) from scoped_opps o where o.status = 'open')                  as open_count,
    (select coalesce(avg(extract(epoch from (o.closed_at - o.created_at)) / 86400), 0)
       from opps_all o join won w on w.opportunity_id = o.id
      where o.closed_at is not null)                            as avg_cycle_days,
    (select n from tp)                                          as touchpoints,
    (select configured from meeting_config) as configured_meetings,
    (select show_rate from attendance) as show_rate,
    (select no_show_rate from attendance) as no_show_rate
  into r;

  return jsonb_build_object(
    'period',             jsonb_build_object('from', p_from, 'to', p_to),
    'new_leads',          r.new_leads,
    'new_opportunities',  r.new_opportunities,
    'qualified',          r.qualified,
    'proposals_sent',     r.proposals_sent,
    'meetings_scheduled', r.meetings_scheduled,
    'meetings_done',      r.meetings_done,
    'no_shows',           r.no_shows,
    'deals_won',          r.deals_won,
    'deals_lost',         r.deals_lost,
    'won_value',          round(r.won_value, 2),
    'lost_value',         round(r.lost_value, 2),
    'open_value',         round(r.open_value, 2),
    'open_count',         r.open_count,
    'touchpoints',        r.touchpoints,
    'avg_ticket',         case when r.deals_won > 0 then round(r.won_value / r.deals_won, 2) end,
    'win_rate',           case when (r.deals_won + r.deals_lost) > 0
                               then round(100.0 * r.deals_won / (r.deals_won + r.deals_lost), 1) end,
    'no_show_rate',       case when r.configured_meetings then r.no_show_rate
                               when r.no_shows <= r.meetings_scheduled then round(100.0*r.no_shows/nullif(r.meetings_scheduled,0),1) end,
    'show_rate',          case when r.configured_meetings then r.show_rate
                               when r.meetings_done <= r.meetings_scheduled then round(100.0*r.meetings_done/nullif(r.meetings_scheduled,0),1) end,
    'lead_to_won_rate',   case when r.new_leads > 0
                               then round(100.0 * r.deals_won / r.new_leads, 1) end,
    'avg_cycle_days',     case when r.deals_won > 0 then round(r.avg_cycle_days::numeric, 1) end,
    'touchpoints_per_lead', case when r.new_leads > 0
                               then round(r.touchpoints::numeric / r.new_leads, 1) end
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.crm_record_meeting_outcome(p_opportunity_id uuid, p_outcome text, p_agenda_event_id uuid DEFAULT NULL::uuid, p_occurred_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_team    uuid;
  v_ev      public.agenda_events;
  v_opp     uuid := p_opportunity_id;
  v_event   text;
  v_at      timestamptz;
  v_id      bigint;
  v_tz      text := 'America/Sao_Paulo';
begin
  select p.equipe_id into v_team from public.profiles p where p.id = auth.uid();
  if v_team is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  if p_outcome is not null and p_outcome not in ('done', 'no_show', 'technical_visit') then
    raise exception 'invalid_outcome: %', p_outcome using errcode = '22023';
  end if;

  if p_agenda_event_id is not null then
    select * into v_ev from public.agenda_events e
     where e.id = p_agenda_event_id and e.equipe_id = v_team and e.deleted_at is null
     for update;
    if v_ev.id is null then
      raise exception 'agenda_event_not_found' using errcode = 'P0002';
    end if;
  elsif p_outcome is null then
    raise exception 'outcome_required' using errcode = '22023';
  end if;

  -- Mesmo desfecho de novo: nada muda (o botão já está marcado).
  if v_ev.id is not null and v_ev.outcome is not distinct from p_outcome then
    return jsonb_build_object('funnel_event_id', v_ev.outcome_event_id, 'opportunity_id', v_ev.opportunity_id,
                              'outcome', v_ev.outcome, 'already_recorded', true);
  end if;

  -- Correção: some a linha manual que este evento tinha gravado.
  if v_ev.outcome_event_id is not null then
    delete from public.funnel_events fe
     where fe.id = v_ev.outcome_event_id
       and fe.equipe_id = v_team
       and fe.source = 'manual';
  end if;

  if p_outcome is null then
    update public.agenda_events
       set outcome = null, outcome_at = null, outcome_by = null, outcome_event_id = null
     where id = v_ev.id;
    return jsonb_build_object('funnel_event_id', null, 'opportunity_id', v_ev.opportunity_id,
                              'outcome', null, 'already_recorded', false);
  end if;

  -- O negócio: o informado; senão o do evento; senão o aberto mais recente do lead.
  if v_opp is null and v_ev.id is not null then
    v_opp := v_ev.opportunity_id;
    if v_opp is null and v_ev.lead_id is not null then
      select o.id into v_opp
        from public.opportunities o
       where o.lead_id = v_ev.lead_id and o.equipe_id = v_team
         and o.deleted_at is null and o.status = 'open'
       order by o.created_at desc
       limit 1;
    end if;
  end if;
  if v_opp is null then
    raise exception 'opportunity_required' using errcode = 'P0002';
  end if;
  -- Serializa cliques no card e em eventos diferentes da mesma oportunidade.
  -- A trava da agenda sozinha não protege a consulta seguida de INSERT.
  perform 1 from public.opportunities o
   where o.id = v_opp and o.equipe_id = v_team and o.deleted_at is null
   for update;
  if not found then
    raise exception 'opportunity_not_found' using errcode = 'P0002';
  end if;

  v_event := case p_outcome when 'no_show' then 'no_show' else 'meeting_done' end;
  v_at := coalesce(p_occurred_at,
                   case when v_ev.id is not null then least(v_ev.starts_at, now()) end,
                   now());

  -- Exclusão mútua: o desfecho OPOSTO já existe para este negócio neste dia (a
  -- linha do próprio evento já foi apagada acima, então não conta).
  if exists (
    select 1 from public.funnel_events fe
     where fe.opportunity_id = v_opp
       and fe.event = case v_event when 'no_show' then 'meeting_done' else 'no_show' end
       and (fe.source = 'manual' or not exists (
            select 1 from public.pipelines p where p.id = fe.pipeline_id
              and p.dashboard_sources ? fe.event))
       and (fe.occurred_at at time zone v_tz)::date = (v_at at time zone v_tz)::date
  ) then
    raise exception 'outcome_conflict: já existe % para este negócio neste dia; desfaça antes',
      case v_event when 'no_show' then 'reunião realizada' else 'no-show' end
      using errcode = '23P01';
  end if;

  -- Mesmo marco, mesmo negócio, mesmo dia local: já contado (duplo clique, ou a
  -- etapa mapeada já gravou a reunião hoje).
  select fe.id into v_id
    from public.funnel_events fe
   where fe.opportunity_id = v_opp
     and fe.event = v_event
     and (fe.source = 'manual' or not exists (
            select 1 from public.pipelines p where p.id = fe.pipeline_id
              and p.dashboard_sources ? fe.event))
       and (fe.occurred_at at time zone v_tz)::date = (v_at at time zone v_tz)::date
   order by fe.id
   limit 1;

  if v_id is null then
    -- O caminho manual que já existe: refaz a checagem de equipe e grava source='manual'.
    v_id := public.record_funnel_event(v_opp, v_event::text, v_at::timestamptz);
    if v_ev.id is not null then
      update public.agenda_events
         set outcome = p_outcome, outcome_at = now(), outcome_by = auth.uid(),
             opportunity_id = v_opp, outcome_event_id = v_id
       where id = v_ev.id;
    end if;
    return jsonb_build_object('funnel_event_id', v_id, 'opportunity_id', v_opp,
                              'outcome', p_outcome, 'event', v_event, 'already_recorded', false);
  end if;

  -- Já contado por outro caminho: o evento da agenda mostra o desfecho, mas não
  -- é dono da linha (outcome_event_id nulo) — desfazer aqui não apaga a etapa.
  if v_ev.id is not null then
    update public.agenda_events
       set outcome = p_outcome, outcome_at = now(), outcome_by = auth.uid(),
           opportunity_id = v_opp, outcome_event_id = null
     where id = v_ev.id;
  end if;
  return jsonb_build_object('funnel_event_id', v_id, 'opportunity_id', v_opp,
                            'outcome', p_outcome, 'event', v_event, 'already_recorded', true);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.get_funnel_breakdown(p_dimension text, p_from timestamp with time zone, p_to timestamp with time zone, p_pipeline_ids uuid[] DEFAULT NULL::uuid[], p_responsible_ids uuid[] DEFAULT NULL::uuid[], p_channels text[] DEFAULT NULL::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_equipe   uuid;
  v_restrict uuid;
  v_result   jsonb;
begin
  select s.v_equipe, s.v_restrict into v_equipe, v_restrict from public._funnel_scope() s;

  if p_dimension not in ('pipeline', 'responsible', 'channel', 'contact_channel', 'origin_group', 'loss_reason',
                         'product', 'campaign', 'platform', 'entry') then
    raise exception 'invalid_dimension: %', p_dimension using errcode = '22023';
  end if;

  with
  opps_all as (
    select o.id, o.value, o.status, o.pipeline_id, o.lost_reason, o.created_at, o.owner_id,
           c.acquisition_channel, c.contact_channel, c.acquisition_group,
           coalesce(cp.name, 'Sem campanha') as campaign_label,
           coalesce(public._crm_platform_label(l.origin_platform), 'Sem plataforma') as platform_label,
           coalesce(en.name, 'Sem entrada') as entry_label
      from public.opportunities o
      join public.leads l on l.id = o.lead_id
      join public.v_lead_channel c on c.lead_id = l.id
      left join public.crm_campaigns cp on cp.id = l.campaign_id
      left join public.crm_entries en on en.id = l.entry_id
     where o.equipe_id = v_equipe
       and o.deleted_at is null
       and l.deleted_at is null
       and (p_pipeline_ids is null or o.pipeline_id = any(p_pipeline_ids))
       and (p_channels is null or c.acquisition_channel = any(p_channels))
  ),
  -- Estado: uma linha por negócio; o responsável é o dono atual.
  state_rows as (
    select
      case p_dimension
        when 'pipeline'        then coalesce(pl.name, 'Sem pipeline')
        when 'responsible'     then coalesce(pr.nome_completo, 'Não atribuído')
        when 'channel'         then o.acquisition_channel
        when 'contact_channel' then o.contact_channel
        when 'origin_group'    then coalesce(o.acquisition_group, 'Não classificado')
        when 'loss_reason'     then coalesce(o.lost_reason, 'Não informado')
        when 'campaign'        then o.campaign_label
        when 'platform'        then o.platform_label
        when 'entry'           then o.entry_label
      end as label,
      o.id, o.value, o.status, o.created_at
      from opps_all o
      left join public.pipelines pl on pl.id = o.pipeline_id
      left join public.profiles  pr on pr.id = o.owner_id
     where (v_restrict is null or o.owner_id = v_restrict)
       and (p_responsible_ids is null or o.owner_id = any(p_responsible_ids))
       and p_dimension <> 'product'
  ),
  -- Evento: uma linha por evento na janela; o responsável é o dono do momento.
  event_rows as (
    select
      case p_dimension
        when 'pipeline'        then coalesce(pl.name, 'Sem pipeline')
        when 'responsible'     then coalesce(pr.nome_completo, 'Não atribuído')
        when 'channel'         then o.acquisition_channel
        when 'contact_channel' then o.contact_channel
        when 'origin_group'    then coalesce(o.acquisition_group, 'Não classificado')
        when 'loss_reason'     then coalesce(o.lost_reason, 'Não informado')
        when 'campaign'        then o.campaign_label
        when 'platform'        then o.platform_label
        when 'entry'           then o.entry_label
      end as label,
      fe.opportunity_id, fe.event, o.value
      from public._dashboard_funnel_events fe
      join opps_all o on o.id = fe.opportunity_id
      left join public.pipelines pl on pl.id = o.pipeline_id
      left join public.profiles  pr on pr.id = fe.owner_id
     where fe.equipe_id = v_equipe
       and fe.occurred_at >= p_from and fe.occurred_at < p_to
       and (v_restrict is null or fe.owner_id = v_restrict)
       and (p_responsible_ids is null or fe.owner_id = any(p_responsible_ids))
       and p_dimension <> 'product'
       and not (fe.event in ('won', 'lost') and exists (
             select 1 from public.funnel_events reo
              where reo.opportunity_id = fe.opportunity_id
                and reo.event = 'reopened'
                and reo.occurred_at > fe.occurred_at))
  ),
  state_agg as (
    select label,
           count(*) filter (where created_at >= p_from and created_at < p_to) as new_opportunities,
           count(*) filter (where status = 'open')                             as open_count,
           coalesce(sum(value) filter (where status = 'open'), 0)              as open_value
      from state_rows
     group by label
  ),
  event_agg as (
    select label,
           count(*) filter (where event = 'proposal_sent')                   as proposals_sent,
           count(*) filter (where event = 'meeting_done')                    as meetings_done,
           count(*) filter (where event = 'no_show')                         as no_shows,
           count(distinct opportunity_id) filter (where event = 'won')       as deals_won,
           count(distinct opportunity_id) filter (where event = 'lost')      as deals_lost
      from event_rows
     group by label
  ),
  -- Receita: o livro-razão do período, cortado pela dimensão. Produto = o item do
  -- catálogo (ou a linha avulsa; sem itens, "Sem item").
  rev_rows as (
    select
      case p_dimension
        when 'pipeline'        then coalesce(pl.name, 'Sem pipeline')
        when 'responsible'     then coalesce(pr.nome_completo, 'Não atribuído')
        when 'channel'         then o.acquisition_channel
        when 'contact_channel' then o.contact_channel
        when 'origin_group'    then coalesce(o.acquisition_group, 'Não classificado')
        when 'loss_reason'     then coalesce(o.lost_reason, 'Não informado')
        when 'product'         then coalesce(ci.name, oi.name, 'Sem item')
        when 'campaign'        then o.campaign_label
        when 'platform'        then o.platform_label
        when 'entry'           then o.entry_label
      end as label,
      re.opportunity_id, re.amount
      from public.revenue_entries re
      join opps_all o on o.id = re.opportunity_id
      left join public.pipelines          pl on pl.id = o.pipeline_id
      left join public.profiles           pr on pr.id = re.owner_id
      left join public.catalog_items      ci on ci.id = re.catalog_item_id
      left join public.opportunity_items  oi on oi.id = re.opportunity_item_id
     where re.equipe_id = v_equipe
       and re.recognized_at >= p_from and re.recognized_at < p_to
       and (v_restrict is null or re.owner_id = v_restrict)
       and (p_responsible_ids is null or re.owner_id = any(p_responsible_ids))
  ),
  won_agg as (
    select label, coalesce(sum(net), 0) as won_value, count(*) filter (where net > 0) as revenue_deals
      from (select label, opportunity_id, sum(amount) as net from rev_rows group by label, opportunity_id) x
     group by label
  ),
  rolled as (
    select coalesce(s.label, e.label, w.label)    as label,
           coalesce(s.new_opportunities, 0)       as new_opportunities,
           coalesce(s.open_count, 0)              as open_count,
           coalesce(s.open_value, 0)              as open_value,
           coalesce(e.proposals_sent, 0)          as proposals_sent,
           coalesce(e.meetings_done, 0)           as meetings_done,
           coalesce(e.no_shows, 0)                as no_shows,
           case when p_dimension = 'product' then coalesce(w.revenue_deals, 0)
                else coalesce(e.deals_won, 0) end as deals_won,
           coalesce(e.deals_lost, 0)              as deals_lost,
           coalesce(w.won_value, 0)               as won_value
      from state_agg s
      full join event_agg e on coalesce(e.label, '') = coalesce(s.label, '')
      full join won_agg w on coalesce(w.label, '') = coalesce(s.label, e.label, '')
  )
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'label',             label,
             'new_opportunities', new_opportunities,
             'open_count',        open_count,
             'open_value',        round(open_value, 2),
             'proposals_sent',    proposals_sent,
             'meetings_done',     meetings_done,
             'no_shows',          no_shows,
             'deals_won',         deals_won,
             'deals_lost',        deals_lost,
             'won_value',         round(won_value, 2),
             'win_rate',          case when (deals_won + deals_lost) > 0
                                       then round(100.0 * deals_won / (deals_won + deals_lost), 1) end
           ) order by won_value desc, deals_won desc, label
         ), '[]'::jsonb)
    into v_result
    from rolled;

  return v_result;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.get_funnel_series(p_from timestamp with time zone, p_to timestamp with time zone, p_granularity text DEFAULT 'day'::text, p_pipeline_ids uuid[] DEFAULT NULL::uuid[], p_responsible_ids uuid[] DEFAULT NULL::uuid[], p_channels text[] DEFAULT NULL::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_equipe   uuid;
  v_restrict uuid;
  v_step     interval;
  v_result   jsonb;
begin
  select s.v_equipe, s.v_restrict into v_equipe, v_restrict from public._funnel_scope() s;

  -- Validated before use: p_granularity is passed to date_trunc, and a closed
  -- list is what keeps a dropdown value from reaching a SQL builtin unchecked.
  if p_granularity not in ('day', 'week', 'month') then
    raise exception 'invalid_granularity: %', p_granularity using errcode = '22023';
  end if;

  v_step := case p_granularity
              when 'week'  then interval '1 week'
              when 'month' then interval '1 month'
              else interval '1 day'
            end;

  with
  leads_all as (
    select l.id, l.created_at
      from public.leads l
      join public.v_lead_channel c on c.lead_id = l.id
     where l.equipe_id = v_equipe
       and l.deleted_at is null
       and (p_channels is null or c.acquisition_channel = any(p_channels))
  ),
  opps_all as (
    select o.id, o.lead_id, o.value, o.owner_id
      from public.opportunities o
      join leads_all la on la.id = o.lead_id
     where o.equipe_id = v_equipe
       and o.deleted_at is null
       and (p_pipeline_ids is null or o.pipeline_id = any(p_pipeline_ids))
  ),
  scoped_leads as (
    select la.* from leads_all la
     where (p_pipeline_ids is null and v_restrict is null and p_responsible_ids is null)
        or exists (
          select 1 from opps_all o
           where o.lead_id = la.id
             and (v_restrict is null or o.owner_id = v_restrict)
             and (p_responsible_ids is null or o.owner_id = any(p_responsible_ids))
        )
  ),
  scoped_events as (
    select fe.opportunity_id, fe.event, fe.occurred_at
      from public._dashboard_funnel_events fe
      join opps_all o on o.id = fe.opportunity_id
     where fe.equipe_id = v_equipe
       and fe.occurred_at >= p_from and fe.occurred_at < p_to
       and (v_restrict is null or fe.owner_id = v_restrict)
       and (p_responsible_ids is null or fe.owner_id = any(p_responsible_ids))
       and not (fe.event in ('won', 'lost') and exists (
             select 1 from public.funnel_events reo
              where reo.opportunity_id = fe.opportunity_id
                and reo.event = 'reopened'
                and reo.occurred_at > fe.occurred_at))
  ),
  buckets as (
    select generate_series(
             date_trunc(p_granularity, p_from),
             date_trunc(p_granularity, p_to - interval '1 microsecond'),
             v_step
           ) as bucket
  ),
  lead_counts as (
    select date_trunc(p_granularity, sl.created_at) as bucket, count(*) as n
      from scoped_leads sl
     where sl.created_at >= p_from and sl.created_at < p_to
     group by 1
  ),
  event_counts as (
    select date_trunc(p_granularity, se.occurred_at) as bucket,
           count(*) filter (where se.event = 'proposal_sent')     as proposals,
           count(*) filter (where se.event = 'meeting_scheduled') as meetings_scheduled,
           count(*) filter (where se.event = 'meeting_done')      as meetings_done,
           count(*) filter (where se.event = 'no_show')           as no_shows,
           count(distinct se.opportunity_id) filter (where se.event = 'won')  as won,
           count(distinct se.opportunity_id) filter (where se.event = 'lost') as lost
      from scoped_events se
     group by 1
  ),
  won_value as (
    select date_trunc(p_granularity, re.recognized_at) as bucket,
           coalesce(sum(re.amount), 0) as v
      from public.revenue_entries re
      join opps_all o on o.id = re.opportunity_id
     where re.equipe_id = v_equipe
       and re.recognized_at >= p_from and re.recognized_at < p_to
       and (v_restrict is null or re.owner_id = v_restrict)
       and (p_responsible_ids is null or re.owner_id = any(p_responsible_ids))
     group by 1
  )
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'bucket',             b.bucket,
             'new_leads',          coalesce(lc.n, 0),
             'proposals_sent',     coalesce(ec.proposals, 0),
             'meetings_scheduled', coalesce(ec.meetings_scheduled, 0),
             'meetings_done',      coalesce(ec.meetings_done, 0),
             'no_shows',           coalesce(ec.no_shows, 0),
             'deals_won',          coalesce(ec.won, 0),
             'deals_lost',         coalesce(ec.lost, 0),
             'won_value',          round(coalesce(wv.v, 0), 2)
           ) order by b.bucket
         ), '[]'::jsonb)
    into v_result
    from buckets b
    left join lead_counts  lc on lc.bucket = b.bucket
    left join event_counts ec on ec.bucket = b.bucket
    left join won_value    wv on wv.bucket = b.bucket;

  return v_result;
end;
$function$
;
