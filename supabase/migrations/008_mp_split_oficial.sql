-- =====================================================================
-- Split oficial do Mercado Pago (marketplace / OAuth)
-- Conta A (plataforma): dona da aplicação no Mercado Pago, recebe a
--   comissão (application_fee / marketplace_fee) de cada venda.
-- Conta B (sócio): conecta-se uma vez pelo login do Mercado Pago (OAuth).
--   As vendas são criadas em nome dela e o Mercado Pago separa a
--   comissão da conta A automaticamente, no momento do pagamento.
-- Tokens ficam em tabelas sem nenhum acesso pelo site (só o servidor).
-- =====================================================================

create table if not exists public.mp_connection (
  id integer primary key default 1 check (id = 1),
  mp_user_id text not null,
  mp_email text,
  mp_nickname text,
  access_token text not null,
  refresh_token text,
  public_key text,
  expires_at timestamptz,
  connected_by uuid references public.profiles(id) on delete set null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mp_oauth_states (
  state text primary key,
  code_verifier text,
  user_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.mp_connection enable row level security;
alter table public.mp_oauth_states enable row level security;
revoke all on public.mp_connection, public.mp_oauth_states from anon, authenticated;
grant all on public.mp_connection, public.mp_oauth_states to service_role;

-- Configuração da divisão
alter table public.settings
  add column if not exists split_enabled boolean not null default false,
  add column if not exists split_platform_percent numeric(5,2) not null default 50,
  add column if not exists mp_fee_pix_percent numeric(5,2) not null default 0.99,
  add column if not exists mp_fee_card_percent numeric(5,2) not null default 4.98;

-- Registro de quanto cada conta recebeu em cada venda
alter table public.orders
  add column if not exists seller_mp_user_id text,
  add column if not exists platform_fee_cents integer not null default 0,
  add column if not exists mp_fee_cents integer not null default 0,
  add column if not exists seller_net_cents integer not null default 0;

-- Situação da conexão para o painel (sem expor tokens)
create or replace function public.mp_split_status()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.mp_connection; s public.settings;
begin
  if not public.is_admin() then raise exception 'Acesso negado'; end if;
  select * into c from public.mp_connection where id = 1;
  select * into s from public.settings where id = 1;
  return jsonb_build_object(
    'connected', c.mp_user_id is not null,
    'mp_user_id', c.mp_user_id, 'mp_email', c.mp_email, 'mp_nickname', c.mp_nickname,
    'connected_at', c.connected_at, 'expires_at', c.expires_at,
    'split_enabled', s.split_enabled, 'split_platform_percent', s.split_platform_percent,
    'mp_fee_pix_percent', s.mp_fee_pix_percent, 'mp_fee_card_percent', s.mp_fee_card_percent,
    'totals', (select jsonb_build_object(
        'orders', count(*),
        'gross_cents', coalesce(sum(total_cents), 0),
        'platform_cents', coalesce(sum(platform_fee_cents), 0),
        'seller_cents', coalesce(sum(seller_net_cents), 0),
        'mp_fee_cents', coalesce(sum(mp_fee_cents), 0))
      from public.orders where status = 'paid' and seller_mp_user_id is not null));
end $$;

revoke all on function public.mp_split_status() from public, anon;
grant execute on function public.mp_split_status() to authenticated;
