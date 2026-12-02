-- Funções auxiliares para gerenciar divisões de pagamento

-- Obter estatísticas de divisões por período
create or replace function public.get_split_stats(
  p_start_date timestamptz default now() - interval '30 days',
  p_end_date timestamptz default now()
)
returns table (
  total_payments bigint,
  total_amount_cents bigint,
  total_transferred_cents bigint,
  pending_transfers bigint,
  failed_transfers bigint,
  success_rate numeric
) language sql stable as $$
  select
    count(distinct ps.id)::bigint as total_payments,
    coalesce(sum(ps.total_cents), 0)::bigint as total_amount_cents,
    coalesce(
      sum(case
        when ps.partner_1_transfer_status = 'completed' then ps.partner_1_cents else 0
      end) +
      sum(case
        when ps.partner_2_transfer_status = 'completed' then ps.partner_2_cents else 0
      end),
      0
    )::bigint as total_transferred_cents,
    count(case when ps.partner_1_transfer_status = 'pending' or ps.partner_2_transfer_status = 'pending' then 1 end)::bigint as pending_transfers,
    count(case when ps.partner_1_transfer_status = 'failed' or ps.partner_2_transfer_status = 'failed' then 1 end)::bigint as failed_transfers,
    round(
      (count(case when ps.partner_1_transfer_status = 'completed' and ps.partner_2_transfer_status = 'completed' then 1 end)::numeric /
       nullif(count(distinct ps.id), 0)) * 100,
      2
    )::numeric as success_rate
  from public.payment_splits ps
  join public.orders o on ps.order_id = o.id
  where ps.created_at between p_start_date and p_end_date;
$$;

-- Obter estatísticas por sócio
create or replace function public.get_partner_stats(
  p_partner_id uuid,
  p_start_date timestamptz default now() - interval '30 days',
  p_end_date timestamptz default now()
)
returns table (
  partner_name text,
  partner_email text,
  total_transfers bigint,
  total_amount_cents bigint,
  successful_transfers bigint,
  failed_transfers bigint,
  pending_transfers bigint
) language sql stable as $$
  select
    pp.name,
    pp.email,
    count(distinct ps.id)::bigint as total_transfers,
    coalesce(sum(
      case
        when ps.partner_1_id = p_partner_id then ps.partner_1_cents
        when ps.partner_2_id = p_partner_id then ps.partner_2_cents
        else 0
      end
    ), 0)::bigint as total_amount_cents,
    count(case
      when (ps.partner_1_id = p_partner_id and ps.partner_1_transfer_status = 'completed') or
           (ps.partner_2_id = p_partner_id and ps.partner_2_transfer_status = 'completed')
      then 1
    end)::bigint as successful_transfers,
    count(case
      when (ps.partner_1_id = p_partner_id and ps.partner_1_transfer_status = 'failed') or
           (ps.partner_2_id = p_partner_id and ps.partner_2_transfer_status = 'failed')
      then 1
    end)::bigint as failed_transfers,
    count(case
      when (ps.partner_1_id = p_partner_id and ps.partner_1_transfer_status = 'pending') or
           (ps.partner_2_id = p_partner_id and ps.partner_2_transfer_status = 'pending')
      then 1
    end)::bigint as pending_transfers
  from public.payment_splits ps
  join public.payment_partners pp on pp.id = p_partner_id
  join public.orders o on ps.order_id = o.id
  where ps.created_at between p_start_date and p_end_date
  group by pp.id, pp.name, pp.email;
$$;

-- Reprocessar transferências que falharam
create or replace function public.retry_failed_splits(
  p_max_retries int default 3
)
returns table (
  split_id uuid,
  partner_id uuid,
  retry_count int,
  status text
) language plpgsql security definer set search_path = public as $$
declare
  v_split record;
  v_partner record;
  v_retry_count int;
begin
  for v_split in
    select distinct ps.* from public.payment_splits ps
    where (ps.partner_1_transfer_status = 'failed' or ps.partner_2_transfer_status = 'failed')
    limit 50
  loop
    -- Verificar quantas vezes já tentou
    select count(*) into v_retry_count
    from public.transfer_logs
    where payment_split_id = v_split.id and status in ('failed', 'retrying');

    if v_retry_count < p_max_retries then
      -- Marcar como "retrying"
      update public.payment_splits
      set
        partner_1_transfer_status = case when partner_1_transfer_status = 'failed' then 'pending' else partner_1_transfer_status end,
        partner_2_transfer_status = case when partner_2_transfer_status = 'failed' then 'pending' else partner_2_transfer_status end
      where id = v_split.id;

      return query select v_split.id, v_split.partner_1_id, v_retry_count, 'queued_for_retry'::text;
    else
      return query select v_split.id, v_split.partner_1_id, v_retry_count, 'max_retries_exceeded'::text;
    end if;
  end loop;
end $$;

-- Validar configuração de sócios
create or replace function public.validate_partners_config()
returns table (
  is_valid boolean,
  message text,
  partners_count int
) language sql stable as $$
  select
    count(*) = 2 and
    bool_and(active) and
    bool_and(mp_access_token is not null and mp_access_token != '') as is_valid,
    case
      when count(*) = 0 then 'Nenhum sócio configurado'
      when count(*) = 1 then 'Apenas 1 sócio configurado. Precisa de 2.'
      when count(*) > 2 then format('Mais de 2 sócios configurados: %s', count(*))
      when not bool_and(active) then 'Nem todos os sócios estão ativos'
      when not bool_and(mp_access_token is not null and mp_access_token != '') then 'Algum sócio sem token do MP'
      else 'Configuração válida'
    end as message,
    count(*)::int as partners_count
  from public.payment_partners;
$$;

-- Corrigir percentuais se necessário
create or replace function public.validate_split_percentuals()
returns table (
  split_id uuid,
  partner_1_percent int,
  partner_2_percent int,
  total_percent int,
  is_valid boolean
) language sql stable as $$
  select
    id,
    partner_1_percent,
    partner_2_percent,
    partner_1_percent + partner_2_percent,
    (partner_1_percent + partner_2_percent) = 100
  from public.payment_splits
  where (partner_1_percent + partner_2_percent) != 100;
$$;

-- Conciliar pagamentos não divididos
create or replace function public.reconcile_unsplit_payments()
returns table (
  order_id uuid,
  payment_id text,
  total_cents int,
  status text
) language sql as $$
  select
    o.id as order_id,
    o.mp_payment_id as payment_id,
    o.total_cents,
    'created_split'::text
  from public.orders o
  where o.status = 'paid'
    and o.total_cents > 0
    and not exists (
      select 1 from public.payment_splits ps
      where ps.order_id = o.id
    );
$$;
