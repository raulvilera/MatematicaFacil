-- =====================================================================
-- Payment Splits — Sistema de divisão automática 50/50 entre dois sócios
-- =====================================================================

-- Configuração dos sócios e suas contas do Mercado Pago
create table public.payment_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  mp_access_token text not null, -- token específico desta conta MP
  mp_account_id text,            -- ID da conta MP (opcional, para rastreamento)
  pix_key text,                  -- chave PIX para transferências
  percentage integer not null default 50 check (percentage >= 0 and percentage <= 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on public.payment_partners(active);

-- Histórico de divisões de pagamento
create table public.payment_splits (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  payment_id text not null,                    -- ID do pagamento no MP
  total_cents integer not null check (total_cents > 0),

  partner_1_id uuid not null references public.payment_partners(id),
  partner_1_percent integer not null,
  partner_1_cents integer not null,
  partner_1_transfer_id text,                  -- ID da transferência no MP/PIX
  partner_1_transfer_status text,              -- pending, completed, failed

  partner_2_id uuid not null references public.payment_partners(id),
  partner_2_percent integer not null,
  partner_2_cents integer not null,
  partner_2_transfer_id text,
  partner_2_transfer_status text,

  created_at timestamptz not null default now(),
  completed_at timestamptz,
  metadata jsonb default '{}'::jsonb
);

create index on public.payment_splits(order_id);
create index on public.payment_splits(payment_id);
create index on public.payment_splits(partner_1_id);
create index on public.payment_splits(partner_2_id);
create index on public.payment_splits(created_at);

-- Log de tentativas de transferência (para auditoria e retry)
create table public.transfer_logs (
  id uuid primary key default gen_random_uuid(),
  payment_split_id uuid not null references public.payment_splits(id) on delete cascade,
  partner_id uuid not null references public.payment_partners(id),
  amount_cents integer not null,
  method text not null, -- 'mp_transfer' ou 'pix'
  status text not null, -- pending, completed, failed, retrying
  error_message text,
  mp_response jsonb,
  attempted_at timestamptz not null default now(),
  completed_at timestamptz
);

create index on public.transfer_logs(payment_split_id);
create index on public.transfer_logs(partner_id);
create index on public.transfer_logs(status);

-- Trigger para atualizar updated_at em payment_partners
create or replace function public.update_payment_partners_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger payment_partners_update_timestamp before update on public.payment_partners
  for each row execute function public.update_payment_partners_updated_at();

-- Função para registrar uma divisão de pagamento
create or replace function public.register_payment_split(
  p_order_id uuid,
  p_payment_id text,
  p_total_cents integer
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_split_id uuid;
  v_partner_1 record;
  v_partner_2 record;
begin
  -- Busca os dois sócios ativos
  select * into v_partner_1 from public.payment_partners where active = true order by created_at limit 1;
  select * into v_partner_2 from public.payment_partners where active = true and id != v_partner_1.id order by created_at limit 1;

  if v_partner_1 is null or v_partner_2 is null then
    raise exception 'Configuração de sócios incompleta. Adicione dois sócios ativos.';
  end if;

  -- Calcula a divisão 50/50
  insert into public.payment_splits (
    order_id, payment_id, total_cents,
    partner_1_id, partner_1_percent, partner_1_cents,
    partner_2_id, partner_2_percent, partner_2_cents,
    partner_1_transfer_status, partner_2_transfer_status
  ) values (
    p_order_id, p_payment_id, p_total_cents,
    v_partner_1.id, 50, (p_total_cents * 50) / 100,
    v_partner_2.id, 50, (p_total_cents * 50) / 100,
    'pending', 'pending'
  ) returning id into v_split_id;

  return v_split_id;
end $$;
