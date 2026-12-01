-- 20261201000100_sprint19_outreach_messaging.sql
-- Sprint 19 — Outreach do Rev substitui Jestor + n8n.
--
--   1. RESEND como integração por equipe (crm_integrations.provider = 'resend';
--      a chave mora no Vault, como a do Windsor).
--   2. MENSAGENS AUTOMÁTICAS (outreach_rules): evento do CRM -> mensagem para o
--      lead, quem indicou, o responsável, a equipe ou números fixos, por
--      WhatsApp (Solo API, com botão "Iniciar atendimento Solo") ou e-mail
--      (Resend: texto próprio ou template publicado). Eventos: lead entrou por
--      uma porta, indicação, proposta enviada, reunião agendada/realizada,
--      ganho, perdido. Os marcos vêm de funnel_events (a mesma verdade dos
--      relatórios); a entrada vem de lead_touches (a mesma da cadência).
--   3. FILA ÚNICA (outreach_messages) para tudo que não é passo de cadência:
--      regras, disparo em massa e e-mail avulso do CRM. O outreach-worker
--      (mesmo tick/cron) processa os dois.
--   4. DISPARO EM MASSA (outreach_broadcasts).
--   5. CADÊNCIA COM E-MAIL: cada passo escolhe o canal (whatsapp | email), e a
--      inscrição pode ter um canal pausado (paused_channels) pelo CRM.
--
-- Sem begin/commit próprios.

-- ============================================================================
-- 1. Resend
-- ============================================================================
alter table public.crm_integrations drop constraint if exists crm_integrations_provider_check;
alter table public.crm_integrations add constraint crm_integrations_provider_check
  check (provider = any (array['windsor', 'meta', 'resend']));

-- ============================================================================
-- 2. Regras
-- ============================================================================
create table if not exists public.outreach_rules (
  id                 uuid primary key default gen_random_uuid(),
  equipe_id          uuid not null references public.equipes(id) on delete cascade,
  name               text not null check (btrim(name) <> ''),
  enabled            boolean not null default false,
  event              text not null check (event in (
                       'lead_created', 'referral_created', 'proposal_sent',
                       'meeting_scheduled', 'meeting_done', 'won', 'lost')),
  -- lead_created: portas que disparam. Vazio = qualquer porta de formulário
  -- (webhook, meta_form, form) — nunca manual/whatsapp/agente/importação.
  entry_ids          uuid[] not null default '{}',
  -- Marcos: só negócios destas pipelines. Vazio = todas.
  pipeline_ids       uuid[] not null default '{}',
  recipient          text not null check (recipient in ('lead', 'referrer', 'owner', 'team', 'phones')),
  -- Telefones (WhatsApp) ou e-mails: o destino de recipient = 'phones' e, nos
  -- outros, "também enviar para".
  extra_to           text[] not null default '{}',
  channel            text not null check (channel in ('whatsapp', 'email')),
  body               text not null default '',
  subject            text,
  resend_template_id text,
  start_button       boolean not null default false,
  button_text        text not null default 'Iniciar atendimento Solo',
  delay_minutes      integer not null default 0 check (delay_minutes between 0 and 10080),
  -- Lead/indicador recebem a regra uma vez só por lead (boas-vindas não repete
  -- quando o lead volta). Falso = uma vez por evento (cada proposta nova).
  once_per_lead      boolean not null default true,
  -- {{indicacao.comissao}} = valor do negócio x este percentual.
  commission_percent numeric check (commission_percent is null or commission_percent between 0 and 100),
  -- Cadastro manual: a regra já vem marcada na tela de novo contato.
  manual_default     boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint outreach_rules_body check (
    (channel = 'whatsapp' and btrim(body) <> '')
    or (channel = 'email' and (nullif(btrim(coalesce(resend_template_id, '')), '') is not null or btrim(body) <> ''))),
  constraint outreach_rules_phones check (recipient <> 'phones' or cardinality(extra_to) > 0)
);
create index if not exists idx_outreach_rules_event on public.outreach_rules (equipe_id, event) where enabled;
alter table public.outreach_rules enable row level security;
grant select on public.outreach_rules to authenticated;
drop policy if exists team_outreach_rules on public.outreach_rules;
create policy team_outreach_rules on public.outreach_rules for select to authenticated
  using (equipe_id in (select equipe_id from public.profiles where user_id = (select auth.uid())));
drop trigger if exists update_outreach_rules_updated_at on public.outreach_rules;
create trigger update_outreach_rules_updated_at before update on public.outreach_rules
  for each row execute function public.update_updated_at_column();

-- ============================================================================
-- 3. Disparo em massa
-- ============================================================================
create table if not exists public.outreach_broadcasts (
  id                 uuid primary key default gen_random_uuid(),
  equipe_id          uuid not null references public.equipes(id) on delete cascade,
  name               text not null check (btrim(name) <> ''),
  channel            text not null check (channel in ('whatsapp', 'email')),
  body               text not null default '',
  subject            text,
  resend_template_id text,
  start_button       boolean not null default false,
  button_text        text not null default 'Iniciar atendimento Solo',
  interval_seconds   integer not null default 20 check (interval_seconds between 0 and 3600),
  total              integer not null default 0,
  created_by         uuid,
  created_at         timestamptz not null default now()
);
create index if not exists idx_outreach_broadcasts_team on public.outreach_broadcasts (equipe_id, created_at desc);
alter table public.outreach_broadcasts enable row level security;
grant select on public.outreach_broadcasts to authenticated;
drop policy if exists team_outreach_broadcasts on public.outreach_broadcasts;
create policy team_outreach_broadcasts on public.outreach_broadcasts for select to authenticated
  using (equipe_id in (select equipe_id from public.profiles where user_id = (select auth.uid())));

-- ============================================================================
-- 4. Fila
-- ============================================================================
create table if not exists public.outreach_messages (
  id                 uuid primary key default gen_random_uuid(),
  equipe_id          uuid not null references public.equipes(id) on delete cascade,
  kind               text not null check (kind in ('rule', 'broadcast', 'manual')),
  rule_id            uuid references public.outreach_rules(id) on delete set null,
  broadcast_id       uuid references public.outreach_broadcasts(id) on delete cascade,
  event              text,
  -- O lead do evento (contexto das variáveis).
  lead_id            uuid references public.leads(id) on delete cascade,
  opportunity_id     uuid references public.opportunities(id) on delete set null,
  -- Quem recebe: lead | referrer | owner | team | phones | contact.
  recipient_kind     text not null,
  -- Quando quem recebe é um lead (o próprio ou quem indicou): a mensagem entra no chat dele.
  recipient_lead_id  uuid references public.leads(id) on delete cascade,
  recipient_name     text,
  channel            text not null check (channel in ('whatsapp', 'email')),
  to_address         text not null check (btrim(to_address) <> ''),
  subject            text,
  body               text not null default '',
  resend_template_id text,
  start_button       boolean not null default false,
  button_text        text,
  dedupe_key         text unique,
  status             text not null default 'queued'
                       check (status in ('queued', 'running', 'sent', 'failed', 'skipped', 'cancelled')),
  run_after          timestamptz not null default now(),
  attempts           smallint not null default 0,
  claimed_at         timestamptz,
  finished_at        timestamptz,
  error              text,
  provider_message_id text,
  rendered_subject   text,
  rendered_body      text,
  created_by         uuid,
  created_at         timestamptz not null default now()
);
create index if not exists idx_outreach_messages_due on public.outreach_messages (run_after) where status = 'queued';
create index if not exists idx_outreach_messages_lead on public.outreach_messages (lead_id, created_at desc);
create index if not exists idx_outreach_messages_recipient_lead on public.outreach_messages (recipient_lead_id) where recipient_lead_id is not null;
create index if not exists idx_outreach_messages_broadcast on public.outreach_messages (broadcast_id) where broadcast_id is not null;
create index if not exists idx_outreach_messages_team on public.outreach_messages (equipe_id, created_at desc);
alter table public.outreach_messages enable row level security;
grant select on public.outreach_messages to authenticated;
drop policy if exists team_outreach_messages on public.outreach_messages;
create policy team_outreach_messages on public.outreach_messages for select to authenticated
  using (equipe_id in (select equipe_id from public.profiles where user_id = (select auth.uid())));

-- Endereço de envio: dígitos com DDI (WhatsApp) ou e-mail em minúsculas. Nulo = inválido.
create or replace function public._outreach_address(p_channel text, p_raw text)
returns text language plpgsql immutable set search_path = public as $$
declare d text;
begin
  if p_raw is null or btrim(p_raw) = '' then return null; end if;
  if p_channel = 'email' then
    d := lower(btrim(p_raw));
    return case when d ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then d else null end;
  end if;
  d := regexp_replace(p_raw, '\D', '', 'g');
  if length(d) in (10, 11) and left(btrim(p_raw), 1) <> '+' then d := '55' || d; end if;
  return case when length(d) between 12 and 15 then d else null end;
end $$;

-- ----------------------------------------------------------------------------
-- Enfileira UMA regra para um evento: resolve os destinatários agora (o texto
-- e as variáveis são resolvidos na hora do envio, com o dado mais novo).
-- ----------------------------------------------------------------------------
create or replace function public._outreach_enqueue_rule(
  p_rule public.outreach_rules, p_lead uuid, p_opp uuid, p_event_ref text, p_by uuid default null)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_count integer := 0;
  v_opp   uuid := p_opp;
  r       record;
  v_addr  text;
  v_key   text;
begin
  if v_opp is null and p_lead is not null then
    select o.id into v_opp from public.opportunities o
     where o.lead_id = p_lead and o.equipe_id = p_rule.equipe_id and o.deleted_at is null
     order by (o.status = 'open') desc, o.created_at desc limit 1;
  end if;

  for r in
    select 'lead'::text as kind, l.id as rlead, l.name, l.phone, l.email
      from public.leads l
     where p_rule.recipient = 'lead' and l.id = p_lead and l.deleted_at is null
    union all
    select 'referrer', rl.id, rl.name, rl.phone, rl.email
      from public.leads l join public.leads rl on rl.id = l.referred_by_lead_id and rl.deleted_at is null
     where p_rule.recipient = 'referrer' and l.id = p_lead
    union all
    select 'owner', null, p.nome_completo, p.telefone, coalesce(nullif(p.contact_email, ''), p.email)
      from public.profiles p
     where p_rule.recipient = 'owner' and p.equipe_id = p_rule.equipe_id
       and p.id = coalesce((select o.owner_id from public.opportunities o where o.id = v_opp),
                           (select l.responsible_id from public.leads l where l.id = p_lead))
    union all
    select 'team', null, p.nome_completo, p.telefone, coalesce(nullif(p.contact_email, ''), p.email)
      from public.profiles p
     where p_rule.recipient = 'team' and p.equipe_id = p_rule.equipe_id
       and p.access_status = 'active' and p.user_id is not null
    union all
    -- Números/e-mails fixos: o destino da regra 'phones', ou "também enviar para" nas outras.
    select 'phones', null, null, x, x from unnest(p_rule.extra_to) x
  loop
    v_addr := public._outreach_address(p_rule.channel, case when p_rule.channel = 'email' then r.email else r.phone end);
    if v_addr is null then continue; end if;
    v_key := 'rule:' || p_rule.id || ':' ||
             case when p_rule.once_per_lead and r.kind in ('lead', 'referrer') then 'lead:' || coalesce(p_lead::text, '-')
                  else coalesce(p_event_ref, gen_random_uuid()::text) end
             || ':' || v_addr;
    insert into public.outreach_messages (
      equipe_id, kind, rule_id, event, lead_id, opportunity_id, recipient_kind, recipient_lead_id,
      recipient_name, channel, to_address, subject, body, resend_template_id, start_button, button_text,
      dedupe_key, run_after, created_by)
    values (
      p_rule.equipe_id, 'rule', p_rule.id, p_rule.event, p_lead, v_opp, r.kind, r.rlead,
      r.name, p_rule.channel, v_addr, p_rule.subject, p_rule.body, nullif(btrim(coalesce(p_rule.resend_template_id, '')), ''),
      p_rule.channel = 'whatsapp' and p_rule.start_button, p_rule.button_text,
      left(v_key, 500), now() + make_interval(mins => p_rule.delay_minutes), p_by)
    on conflict (dedupe_key) do nothing;
    if found then v_count := v_count + 1; end if;
  end loop;
  return v_count;
end $$;
revoke all on function public._outreach_enqueue_rule(public.outreach_rules, uuid, uuid, text, uuid) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- Dispara as regras de um evento. p_rule_ids = escolha manual (cadastro pela
-- tela): ignora o filtro de porta, mas só regras deste time e deste evento.
-- ----------------------------------------------------------------------------
create or replace function public._outreach_fire(
  p_equipe uuid, p_event text, p_lead uuid, p_opp uuid, p_event_ref text,
  p_entry uuid default null, p_rule_ids uuid[] default null, p_by uuid default null)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_rule     public.outreach_rules;
  v_kind     text;
  v_pipeline uuid;
  v_total    integer := 0;
begin
  if p_entry is not null then
    select e.kind into v_kind from public.crm_entries e where e.id = p_entry and e.equipe_id = p_equipe;
  end if;
  if p_opp is not null then
    select o.pipeline_id into v_pipeline from public.opportunities o where o.id = p_opp;
  end if;
  for v_rule in
    select * from public.outreach_rules r
     where r.equipe_id = p_equipe and r.event = p_event
       and (case when p_rule_ids is null then r.enabled else r.id = any (p_rule_ids) end)
  loop
    if p_rule_ids is null and p_event = 'lead_created' then
      if cardinality(v_rule.entry_ids) > 0 then
        if p_entry is null or not (p_entry = any (v_rule.entry_ids)) then continue; end if;
      elsif coalesce(v_kind, '') not in ('webhook', 'meta_form', 'form') then
        continue;
      end if;
    end if;
    if cardinality(v_rule.pipeline_ids) > 0 and p_event not in ('lead_created', 'referral_created')
       and (v_pipeline is null or not (v_pipeline = any (v_rule.pipeline_ids))) then
      continue;
    end if;
    begin
      v_total := v_total + public._outreach_enqueue_rule(v_rule, p_lead, p_opp, p_event_ref, p_by);
    exception when others then
      raise warning 'outreach rule % falhou: %', v_rule.id, sqlerrm;
    end;
  end loop;
  return v_total;
end $$;
revoke all on function public._outreach_fire(uuid, text, uuid, uuid, text, uuid, uuid[], uuid) from public, anon, authenticated;

-- Entrada por uma porta (mesma fonte da cadência: lead_touches).
create or replace function public._outreach_rules_on_touch()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_kind text; v_ref uuid;
begin
  if new.entry_id is null then return new; end if;
  select e.kind into v_kind from public.crm_entries e where e.id = new.entry_id;
  -- Cadastro pela tela: quem cadastra escolhe (outreach fire-rules).
  if v_kind is null or v_kind = 'manual' then return new; end if;
  if not exists (select 1 from public.outreach_rules r where r.equipe_id = new.equipe_id and r.enabled
                  and r.event in ('lead_created', 'referral_created')) then
    return new;
  end if;
  perform public._outreach_fire(new.equipe_id, 'lead_created', new.lead_id, new.opportunity_id,
                                'touch:' || new.id, new.entry_id);
  select l.referred_by_lead_id into v_ref from public.leads l where l.id = new.lead_id;
  if v_ref is not null then
    perform public._outreach_fire(new.equipe_id, 'referral_created', new.lead_id, new.opportunity_id,
                                  'referral:' || new.lead_id, new.entry_id);
  end if;
  return new;
exception when others then
  raise warning 'outreach rules on_touch: %', sqlerrm;
  return new;
end $$;
drop trigger if exists trg_lead_touches_outreach_rules on public.lead_touches;
create trigger trg_lead_touches_outreach_rules after insert on public.lead_touches
  for each row execute function public._outreach_rules_on_touch();

-- Indicação gravada depois, por um processo do sistema (formulário público, API).
create or replace function public._outreach_rules_on_referral()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then return new; end if;
  perform public._outreach_fire(new.equipe_id, 'referral_created', new.id, null, 'referral:' || new.id);
  return new;
exception when others then
  raise warning 'outreach rules on_referral: %', sqlerrm;
  return new;
end $$;
drop trigger if exists trg_leads_outreach_referral on public.leads;
create trigger trg_leads_outreach_referral after update of referred_by_lead_id on public.leads
  for each row when (old.referred_by_lead_id is null and new.referred_by_lead_id is not null and new.deleted_at is null)
  execute function public._outreach_rules_on_referral();

-- Marcos do funil. Um mesmo marco no mesmo negócio no mesmo dia (etapa + artefato) dispara uma vez.
create or replace function public._outreach_rules_on_funnel()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_lead uuid;
begin
  if new.event not in ('proposal_sent', 'meeting_scheduled', 'meeting_done', 'won', 'lost') then return new; end if;
  if new.source in ('import', 'recompute', 'timer') or new.occurred_at < now() - interval '2 days' then return new; end if;
  if not exists (select 1 from public.outreach_rules r where r.equipe_id = new.equipe_id and r.enabled and r.event = new.event) then
    return new;
  end if;
  v_lead := coalesce(new.lead_id, (select o.lead_id from public.opportunities o where o.id = new.opportunity_id));
  perform public._outreach_fire(new.equipe_id, new.event, v_lead, new.opportunity_id,
    'opp:' || new.opportunity_id || ':' || new.event || ':' || to_char(new.occurred_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'));
  return new;
exception when others then
  raise warning 'outreach rules on_funnel: %', sqlerrm;
  return new;
end $$;
drop trigger if exists trg_funnel_events_outreach_rules on public.funnel_events;
create trigger trg_funnel_events_outreach_rules after insert on public.funnel_events
  for each row execute function public._outreach_rules_on_funnel();

-- ----------------------------------------------------------------------------
-- Worker: reivindica / conclui
-- ----------------------------------------------------------------------------
create or replace function public.crm_outreach_messages_claim(p_limit integer default 20)
returns setof public.outreach_messages
language plpgsql security definer set search_path = public as $$
declare v_now timestamptz := clock_timestamp();
begin
  -- Morreu no meio: entrega incerta, não reenvia sozinho.
  update public.outreach_messages set status = 'failed', error = 'interrompido: entrega incerta', finished_at = v_now
   where status = 'running' and claimed_at < v_now - interval '5 minutes';
  -- Lead apagado.
  update public.outreach_messages m set status = 'cancelled', error = 'lead_deleted', finished_at = v_now
    from public.leads l
   where m.status = 'queued' and m.run_after <= v_now
     and l.id = coalesce(m.recipient_lead_id, m.lead_id) and l.deleted_at is not null
     and m.recipient_kind in ('lead', 'referrer', 'contact');
  -- Opt-out (WhatsApp).
  update public.outreach_messages m set status = 'skipped', error = 'opted_out', finished_at = v_now
   where m.status = 'queued' and m.run_after <= v_now and m.channel = 'whatsapp'
     and m.recipient_kind in ('lead', 'referrer', 'contact')
     and exists (select 1 from public.contact_opt_outs o
                  where o.equipe_id = m.equipe_id and o.phone_normalized = public.normalize_phone_br(m.to_address));
  return query
  with due as (
    select m.id from public.outreach_messages m
     where m.status = 'queued' and m.run_after <= v_now
     order by m.run_after
     limit greatest(coalesce(p_limit, 20), 1)
     for update skip locked
  )
  update public.outreach_messages m
     set status = 'running', claimed_at = v_now, attempts = m.attempts + 1
    from due where m.id = due.id
  returning m.*;
end $$;
revoke all on function public.crm_outreach_messages_claim(integer) from public, anon, authenticated;

create or replace function public.crm_outreach_message_finish(
  p_id uuid, p_status text, p_error text, p_provider_message_id text,
  p_subject text, p_body text, p_retry_after timestamptz default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_retry_after is not null then
    update public.outreach_messages
       set status = 'queued', run_after = p_retry_after, error = p_error, claimed_at = null
     where id = p_id and attempts < 3;
    if found then return; end if;
  end if;
  update public.outreach_messages
     set status = p_status, error = p_error, provider_message_id = p_provider_message_id,
         rendered_subject = p_subject, rendered_body = p_body, finished_at = clock_timestamp()
   where id = p_id;
end $$;
revoke all on function public.crm_outreach_message_finish(uuid, text, text, text, text, text, timestamptz) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- Variáveis de uma mensagem, resolvidas na hora do envio.
-- ----------------------------------------------------------------------------
create or replace function public._outreach_money(v numeric)
returns text language sql immutable as $$
  select case when v is null then '' else
    'R$ ' || translate(to_char(v, 'FM999,999,999,990.00'), ',.', '.,') end
$$;

create or replace function public._outreach_record_vars(p_opp uuid, p_kind text)
returns jsonb language sql stable security definer set search_path = public as $$
  -- O artefato (proposta/contrato) mais recente do negócio, por chave de coluna.
  select coalesce((
    select jsonb_object_agg(c->>'key',
             case when jsonb_typeof(r.data -> (c->>'field_id')) in ('string', 'number', 'boolean')
                  then r.data ->> (c->>'field_id') else '' end)
      from public.custom_table_records r
      join public.custom_tables t on t.id = r.table_id and t.artifact_kind = p_kind and t.deleted_at is null
      cross join lateral jsonb_array_elements(case when jsonb_typeof(t.table_schema) = 'array' then t.table_schema else '[]'::jsonb end) c
     where r.id = (select r2.id from public.custom_table_records r2
                     join public.custom_tables t2 on t2.id = r2.table_id and t2.artifact_kind = p_kind
                    where r2.opportunity_id = p_opp and r2.deleted_at is null
                    order by r2.updated_at desc limit 1)
       and nullif(c->>'key', '') is not null
  ), '{}'::jsonb)
$$;
revoke all on function public._outreach_record_vars(uuid, text) from public, anon, authenticated;

create or replace function public._outreach_context(
  p_equipe uuid, p_lead uuid, p_opp uuid, p_rule uuid, p_recipient_name text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  l        public.leads;
  rl       public.leads;
  o        public.opportunities;
  ow       public.profiles;
  r        public.outreach_rules;
  v_team   record;
  v_stage  text;
  v_pipe   text;
  v_canal  text;
  v_link   text;
  v_prop   jsonb;
  v_cont   jsonb;
  v_value  numeric;
  v_first  text;
begin
  select * into l from public.leads where id = p_lead and equipe_id = p_equipe;
  if l.referred_by_lead_id is not null then
    select * into rl from public.leads where id = l.referred_by_lead_id;
  end if;
  if p_opp is not null then
    select * into o from public.opportunities where id = p_opp and equipe_id = p_equipe;
  elsif p_lead is not null then
    select * into o from public.opportunities x where x.lead_id = p_lead and x.deleted_at is null
     order by (x.status = 'open') desc, x.created_at desc limit 1;
  end if;
  select * into ow from public.profiles p
   where p.id = coalesce(o.owner_id, l.responsible_id) and p.equipe_id = p_equipe;
  select * into r from public.outreach_rules where id = p_rule;
  select e.nome, e.niche into v_team from public.equipes e where e.id = p_equipe;
  if o.id is not null then
    select s.name into v_stage from public.pipeline_stages_v2 s where s.id = o.stage_id;
    select p.name into v_pipe from public.pipelines p where p.id = o.pipeline_id;
    v_link := 'https://' || coalesce(nullif(v_team.niche, 'default'), 'rev') || '.soloventures.com.br/crm?pipeline='
              || o.pipeline_id || '&opp=' || o.id;
    v_prop := public._outreach_record_vars(o.id, 'proposal');
    v_cont := public._outreach_record_vars(o.id, 'contract');
  end if;
  select c.acquisition_channel into v_canal from public.v_lead_channel c where c.lead_id = l.id;
  v_value := coalesce(o.value, nullif(v_prop->>'preco_total', '')::numeric);
  v_first := split_part(btrim(coalesce(p_recipient_name, l.name, '')), ' ', 1);

  return jsonb_build_object(
    'lead', jsonb_build_object(
      'name', coalesce(l.name, ''), 'first_name', split_part(btrim(coalesce(l.name, '')), ' ', 1),
      'phone', coalesce(l.phone, ''), 'email', coalesce(l.email, ''),
      'source', coalesce(l.source, ''), 'channel', coalesce(v_canal, l.origin_category, ''),
      'origin_detail', coalesce(l.origin_detail, ''),
      'observations', coalesce(nullif(btrim(l.observations), ''), 'Sem observações'),
      'created_at', coalesce(to_char(l.created_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'), '')),
    'referrer', jsonb_build_object(
      'name', coalesce(rl.name, ''), 'first_name', split_part(btrim(coalesce(rl.name, '')), ' ', 1),
      'phone', coalesce(rl.phone, '')),
    'owner', jsonb_build_object(
      'name', coalesce(ow.nome_completo, 'Equipe ' || coalesce(v_team.nome, '')),
      'first_name', split_part(btrim(coalesce(ow.nome_completo, 'Equipe')), ' ', 1),
      'phone', coalesce(ow.telefone, ''), 'email', coalesce(nullif(ow.contact_email, ''), ow.email, '')),
    'deal', jsonb_build_object(
      'title', coalesce(o.title, l.name, ''), 'value', public._outreach_money(v_value),
      'stage', coalesce(v_stage, ''), 'pipeline', coalesce(v_pipe, ''), 'link', coalesce(v_link, ''),
      'proposal_link', coalesce(nullif(v_prop->>'link_pdf', ''), ''),
      'closed_at', coalesce(to_char(o.closed_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'), '')),
    'proposta', coalesce(v_prop, '{}'::jsonb),
    'contrato', coalesce(v_cont, '{}'::jsonb),
    'indicacao', jsonb_build_object(
      'comissao', case when r.commission_percent is not null and v_value is not null
                       then public._outreach_money(round(v_value * r.commission_percent / 100, 2)) else '' end,
      'percentual', coalesce(r.commission_percent::text || '%', '')),
    'recipient', jsonb_build_object('name', coalesce(p_recipient_name, l.name, ''), 'first_name', v_first),
    'tenant', jsonb_build_object('name', coalesce(v_team.nome, ''))
  );
end $$;
revoke all on function public._outreach_context(uuid, uuid, uuid, uuid, text) from public, anon, authenticated;

create or replace function public.outreach_message_context(p_message uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public._outreach_context(m.equipe_id, m.lead_id, m.opportunity_id, m.rule_id, m.recipient_name)
    from public.outreach_messages m where m.id = p_message
$$;
revoke all on function public.outreach_message_context(uuid) from public, anon, authenticated;

-- Contexto de um lead (passo de e-mail da cadência, prévia na tela).
create or replace function public.outreach_lead_context(p_lead uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public._outreach_context(l.equipe_id, l.id, null, null, l.name) from public.leads l where l.id = p_lead
$$;
revoke all on function public.outreach_lead_context(uuid) from public, anon, authenticated;

-- ============================================================================
-- 5. Cadência com e-mail e pausa por canal
-- ============================================================================
alter table public.cadence_steps
  add column if not exists channel text not null default 'whatsapp',
  add column if not exists email_subject text,
  add column if not exists resend_template_id text,
  add column if not exists start_button boolean not null default false;
alter table public.cadence_steps drop constraint if exists cadence_steps_channel_check;
alter table public.cadence_steps add constraint cadence_steps_channel_check check (channel in ('whatsapp', 'email'));

alter table public.cadence_enrollments
  add column if not exists paused_channels text[] not null default '{}';


create or replace function public.crm_outreach_save_sequence(p_equipe_id uuid, p_sequence jsonb, p_steps jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_id    uuid := nullif(btrim(coalesce(p_sequence->>'id', '')), '')::uuid;
  v_seq   public.cadence_sequences;
  v_steps jsonb;
begin
  if p_equipe_id is null then
    raise exception 'equipe_id obrigatório' using errcode = '22023';
  end if;
  if jsonb_typeof(p_steps) is distinct from 'array' or jsonb_array_length(p_steps) = 0 then
    raise exception 'A sequência precisa ter pelo menos uma mensagem.' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.cadence_sequences (
      equipe_id, name, active, trigger_event, trigger_entry_ids,
      trigger_stage_id, reenroll, stop_on_reply, stop_on_stage_change
    ) values (
      p_equipe_id,
      p_sequence->>'name',
      coalesce((p_sequence->>'active')::boolean, false),
      p_sequence->>'trigger_event',
      coalesce(array(select jsonb_array_elements_text(p_sequence->'trigger_entry_ids'))::uuid[], '{}'),
      nullif(p_sequence->>'trigger_stage_id', '')::uuid,
      coalesce(p_sequence->>'reenroll', 'once_per_lead'),
      coalesce((p_sequence->>'stop_on_reply')::boolean, true),
      coalesce((p_sequence->>'stop_on_stage_change')::boolean, true)
    )
    returning * into v_seq;
  else
    update public.cadence_sequences set
      name                 = p_sequence->>'name',
      active               = coalesce((p_sequence->>'active')::boolean, false),
      trigger_event        = p_sequence->>'trigger_event',
      trigger_entry_ids    = coalesce(array(select jsonb_array_elements_text(p_sequence->'trigger_entry_ids'))::uuid[], '{}'),
      trigger_stage_id     = nullif(p_sequence->>'trigger_stage_id', '')::uuid,
      reenroll             = coalesce(p_sequence->>'reenroll', 'once_per_lead'),
      stop_on_reply        = coalesce((p_sequence->>'stop_on_reply')::boolean, true),
      stop_on_stage_change = coalesce((p_sequence->>'stop_on_stage_change')::boolean, true)
    where id = v_id and equipe_id = p_equipe_id
    returning * into v_seq;
    if not found then
      raise exception 'Sequência inexistente neste time' using errcode = 'P0002';
    end if;
  end if;

  insert into public.cadence_steps (sequence_id, equipe_id, position, offset_minutes, message_template, active,
                                    channel, email_subject, resend_template_id, start_button)
  select v_seq.id, p_equipe_id,
         (s->>'position')::smallint, (s->>'offset_minutes')::integer, s->>'message_template', true,
         coalesce(nullif(s->>'channel', ''), 'whatsapp'), nullif(btrim(coalesce(s->>'email_subject', '')), ''),
         nullif(btrim(coalesce(s->>'resend_template_id', '')), ''), coalesce((s->>'start_button')::boolean, false)
    from jsonb_array_elements(p_steps) s
  on conflict (sequence_id, position) do update set
    offset_minutes     = excluded.offset_minutes,
    message_template   = excluded.message_template,
    channel            = excluded.channel,
    email_subject      = excluded.email_subject,
    resend_template_id = excluded.resend_template_id,
    start_button       = excluded.start_button,
    active             = true;

  update public.cadence_steps st set active = false
   where st.sequence_id = v_seq.id
     and st.active
     and st.position not in (select (s->>'position')::smallint from jsonb_array_elements(p_steps) s);

  select coalesce(jsonb_agg(to_jsonb(st) order by st.position), '[]'::jsonb)
    into v_steps
    from public.cadence_steps st
   where st.sequence_id = v_seq.id and st.active;

  return to_jsonb(v_seq) || jsonb_build_object('steps', v_steps);
end;
$function$;

-- ============================================================================
-- 6. Tick: o mesmo worker processa cadência e fila
-- ============================================================================
create or replace function public._outreach_tick()
 returns bigint
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_url    text;
  v_secret text;
begin
  if not exists (select 1 from public.outreach_jobs where status = 'queued' and run_after <= clock_timestamp())
     and not exists (select 1 from public.outreach_messages where status = 'queued' and run_after <= clock_timestamp()) then
    return null;
  end if;

  select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'outreach_worker_url';
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'outreach_worker_secret';
  if nullif(btrim(v_url), '') is null or nullif(btrim(v_secret), '') is null then
    raise warning 'outreach tick: faltam os segredos outreach_worker_url/outreach_worker_secret no Vault';
    return null;
  end if;

  return net.http_post(
    url := btrim(v_url),
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-outreach-secret', btrim(v_secret)),
    timeout_milliseconds := 10000
  );
end;
$function$;

-- Texto do botão de resposta dos passos de cadência (as regras têm o próprio).
alter table public.conversation_opener_settings
  add column if not exists start_button_text text not null default 'Iniciar atendimento';
