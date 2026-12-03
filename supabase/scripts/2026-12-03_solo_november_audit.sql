-- November 2026, America/Fortaleza. Read-only check against the original CRM records.
-- Keys refer to the Solo Energia MMGD fields and to the Enviar Proposta action.
with period as (
  select timestamptz '2026-11-01 00:00 America/Fortaleza' as starts_at,
         timestamptz '2026-12-01 00:00 America/Fortaleza' as ends_at
), pipeline as (
  select p.id, p.equipe_id from public.pipelines p join public.equipes e on e.id = p.equipe_id
   where e.nome = 'Solo Energia' and p.name = 'Solo Energia | Usinas - MMGD' and p.deleted_at is null
), deals as (
  select o.* from public.opportunities o join pipeline p on p.id = o.pipeline_id and p.equipe_id = o.equipe_id
    join public.leads l on l.id = o.lead_id and l.equipe_id = o.equipe_id
   where l.deleted_at is null and o.deleted_at is null
), leads_created as (
  select l.id from public.leads l join pipeline p on p.equipe_id = l.equipe_id cross join period w
   where l.deleted_at is null and l.created_at >= w.starts_at and l.created_at < w.ends_at
), meetings as (
  select o.custom_data->>'75375bbc-b880-4612-b88f-61ac38185eaa' = 'true' as scheduled,
         o.custom_data->>'4da1b90e-e345-4061-9e32-7b56f691ecef' = 'true' as attended
    from deals o cross join period w
    cross join lateral (select o.custom_data->>'1d2328fb-6ae3-419d-ac1b-36867017d390' as raw) dt
   where case when pg_input_is_valid(dt.raw,'timestamptz') then
     dt.raw::timestamptz >= w.starts_at and dt.raw::timestamptz < w.ends_at end
), all_sends as (
  select a.id, a.record_id, d.id as included_deal, a.finished_at
    from public.artifact_action_runs a join pipeline p on p.equipe_id = a.equipe_id
    join public.custom_table_records r on r.id = a.record_id and r.equipe_id = a.equipe_id and r.table_id = a.table_id
    left join deals d on d.id = r.opportunity_id
   where a.table_id = '59032742-1a8a-4128-95ab-9a511ccdcb6d'
     and a.action_id = '3796d57b-8cf4-44b5-8f23-8fdaaa2fd054' and a.status = 'completed'
     and a.finished_at is not null
), sends as (
  select s.* from all_sends s cross join period w
   where s.finished_at >= w.starts_at and s.finished_at < w.ends_at
), first_sends as (
  select included_deal, min(finished_at) as first_sent_at from all_sends
   where included_deal is not null group by included_deal
)
select (select count(*) from leads_created) as team_new_leads,
       (select count(*) from leads_created l where exists (select from deals d where d.lead_id = l.id)) as pipeline_new_leads,
       (select count(*) from meetings where scheduled) as scheduled,
       (select count(*) from meetings where attended) as attended,
       (select count(*) from meetings where scheduled and attended) as scheduled_and_attended,
       (select round(100.0 * count(*) filter (where scheduled and attended) / nullif(count(*) filter (where scheduled),0),1) from meetings) as show_rate,
       (select count(*) from sends) as team_completed_sends,
       (select count(included_deal) from sends) as pipeline_completed_sends,
       (select count(distinct record_id) from sends where included_deal is not null) as pipeline_distinct_documents,
       (select count(distinct included_deal) from sends) as opportunities_with_any_send,
       (select count(*) from first_sends cross join period w
         where first_sent_at >= w.starts_at and first_sent_at < w.ends_at) as proposals_sent;
