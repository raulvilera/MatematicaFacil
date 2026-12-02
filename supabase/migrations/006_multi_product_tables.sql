-- =====================================================================
-- Tabelas para Plataforma Multi-Produto de Educação
-- Suporta: Cursos, Ocorrências, Formulários, Modelos 3D, Simuladores
-- Todas com divisão automática 50/50 entre sócios
-- =====================================================================

-- =====================================================================
-- 1. PLATAFORMA DE REGISTRO DE OCORRÊNCIAS
-- =====================================================================

create table public.incident_platforms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  description text,
  features text[],                    -- ['discipline', 'medical', 'incidents', 'parents_notification']
  price_cents integer not null check (price_cents >= 0),
  compare_cents integer,
  category text not null,              -- 'school', 'university', 'hospital'
  user_limit integer,                  -- quantos usuários podem usar
  published boolean default false,
  created_at timestamptz default now()
);

create table public.incident_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  incident_platform_id uuid not null references public.incident_platforms(id) on delete cascade,
  order_id uuid references public.orders(id),
  status text default 'active',       -- active, expired, cancelled
  role text not null,                 -- 'admin', 'teacher', 'parent', 'student'
  expires_at timestamptz,
  created_at timestamptz default now()
);

create index on public.incident_access(user_id);
create index on public.incident_access(incident_platform_id);

-- =====================================================================
-- 2. FORMULÁRIOS COM INTEGRAÇÕES
-- =====================================================================

create table public.custom_forms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  price_cents integer not null check (price_cents >= 0),
  category text,                       -- 'assessment', 'survey', 'registration', 'feedback'
  form_type text not null,             -- 'basic', 'advanced', 'with_integration'
  integration_type text,               -- 'google_forms', 'typeform', 'microsoft_forms', 'none'
  integration_config jsonb,            -- {api_key, form_id, webhook_url}
  is_public boolean default false,
  published boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.form_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  form_id uuid not null references public.custom_forms(id) on delete cascade,
  order_id uuid references public.orders(id),
  status text default 'active',       -- active, expired, cancelled
  can_view boolean default true,
  can_respond boolean default true,
  can_export boolean default false,
  expires_at timestamptz,
  created_at timestamptz default now()
);

create table public.form_responses (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.custom_forms(id) on delete cascade,
  respondent_id uuid references auth.users(id) on delete set null,
  respondent_email text,
  responses jsonb not null,            -- {question_id: answer, ...}
  submitted_at timestamptz default now()
);

create index on public.custom_forms(owner_id);
create index on public.form_access(user_id);
create index on public.form_responses(form_id);

-- =====================================================================
-- 3. MODELO 3D DO CORPO HUMANO
-- =====================================================================

create table public.anatomy_3d_models (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text unique not null,
  description text,
  price_cents integer not null check (price_cents >= 0),
  compare_cents integer,
  language text default 'pt-BR',       -- pt-BR, en-US, es-ES
  system text not null,                 -- 'full_body', 'skeletal', 'muscular', 'nervous', 'circulatory', 'digestive', 'respiratory'
  model_url text not null,              -- caminho para o arquivo .glb ou similar
  model_file_size_mb integer,
  with_quiz boolean default true,
  with_annotations boolean default true,
  published boolean default false,
  created_at timestamptz default now()
);

create table public.anatomy_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  model_id uuid not null references public.anatomy_3d_models(id) on delete cascade,
  order_id uuid references public.orders(id),
  status text default 'active',       -- active, expired, cancelled
  expires_at timestamptz,
  created_at timestamptz default now()
);

create table public.anatomy_quiz_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  model_id uuid not null references public.anatomy_3d_models(id) on delete cascade,
  score integer,                       -- 0-100
  total_questions integer,
  correct_answers integer,
  time_spent_seconds integer,
  completed_at timestamptz default now()
);

create index on public.anatomy_3d_models(language);
create index on public.anatomy_access(user_id);
create index on public.anatomy_quiz_results(user_id);

-- =====================================================================
-- 4. SIMULADORES 3D (Experimentos e Prática)
-- =====================================================================

create table public.simulations (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text unique not null,
  description text,
  subject text not null,                -- 'physics', 'chemistry', 'biology', 'mathematics'
  difficulty text not null,             -- 'beginner', 'intermediate', 'advanced'
  price_cents integer not null check (price_cents >= 0),
  compare_cents integer,
  simulation_type text not null,        -- 'experiment', 'practice', 'game', 'challenge'
  model_url text not null,              -- arquivo .glb ou similar
  with_ar boolean default false,        -- realidade aumentada
  estimated_time_minutes integer,
  published boolean default false,
  created_at timestamptz default now()
);

create table public.simulator_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  simulator_id uuid not null references public.simulations(id) on delete cascade,
  order_id uuid references public.orders(id),
  status text default 'active',       -- active, expired, cancelled
  expires_at timestamptz,
  created_at timestamptz default now()
);

create table public.simulation_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  simulator_id uuid not null references public.simulations(id) on delete cascade,
  attempt_number integer default 1,
  score integer,                       -- 0-100
  success boolean,
  time_spent_seconds integer,
  parameters jsonb,                    -- variáveis da simulação
  results jsonb,                        -- resultados obtidos
  attempted_at timestamptz default now()
);

create table public.simulation_leaderboard (
  id uuid primary key default gen_random_uuid(),
  simulator_id uuid not null references public.simulations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  highest_score integer,
  total_attempts integer,
  average_score numeric,
  rank integer,
  updated_at timestamptz default now()
);

create index on public.simulations(subject);
create index on public.simulations(difficulty);
create index on public.simulator_access(user_id);
create index on public.simulation_attempts(user_id);
create index on public.simulation_leaderboard(simulator_id);

-- =====================================================================
-- 5. ATUALIZAR TABELA ORDERS PARA SUPORTAR TODOS OS PRODUTOS
-- =====================================================================

-- Se a tabela já existe, adicione estas colunas:
-- alter table public.orders add column product_type text;
-- alter table public.orders add column product_id uuid;

-- Se criando nova:
-- (Já incluído no migration 001_schema.sql, apenas referência aqui)

-- =====================================================================
-- 6. FUNÇÃO: Registrar Acesso Automático por Tipo de Produto
-- =====================================================================

create or replace function public.grant_product_access(
  p_order_id uuid,
  p_user_id uuid,
  p_product_type text,
  p_product_id uuid,
  p_expires_at timestamptz default null
)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  case p_product_type
    when 'course' then
      insert into public.enrollments (user_id, course_id, order_id, expires_at)
      values (p_user_id, p_product_id, p_order_id, p_expires_at)
      on conflict do nothing;

    when 'incident_platform' then
      insert into public.incident_access (user_id, incident_platform_id, order_id, expires_at, role)
      values (p_user_id, p_product_id, p_order_id, p_expires_at, 'admin')
      on conflict do nothing;

    when 'forms' then
      insert into public.form_access (user_id, form_id, order_id, expires_at)
      values (p_user_id, p_product_id, p_order_id, p_expires_at)
      on conflict do nothing;

    when 'anatomy_3d' then
      insert into public.anatomy_access (user_id, model_id, order_id, expires_at)
      values (p_user_id, p_product_id, p_order_id, p_expires_at)
      on conflict do nothing;

    when 'simulator' then
      insert into public.simulator_access (user_id, simulator_id, order_id, expires_at)
      values (p_user_id, p_product_id, p_order_id, p_expires_at)
      on conflict do nothing;

    else
      raise exception 'Tipo de produto desconhecido: %', p_product_type;
  end case;

  return true;
end $$;

-- =====================================================================
-- 7. FUNÇÃO: Obter Preço do Produto (qualquer tipo)
-- =====================================================================

create or replace function public.get_product_price(
  p_product_type text,
  p_product_id uuid
)
returns integer language sql stable as $$
  select case p_product_type
    when 'course' then (select price_cents from public.courses where id = p_product_id)
    when 'incident_platform' then (select price_cents from public.incident_platforms where id = p_product_id)
    when 'forms' then (select price_cents from public.custom_forms where id = p_product_id)
    when 'anatomy_3d' then (select price_cents from public.anatomy_3d_models where id = p_product_id)
    when 'simulator' then (select price_cents from public.simulations where id = p_product_id)
    else null
  end;
$$;

-- =====================================================================
-- 8. ESTATÍSTICAS CONSOLIDADAS
-- =====================================================================

create or replace function public.get_revenue_by_product(
  p_start_date timestamptz default now() - interval '30 days',
  p_end_date timestamptz default now()
)
returns table (
  product_type text,
  total_sales bigint,
  total_revenue_cents bigint,
  total_revenue_brl numeric,
  socio_1_revenue_brl numeric,
  socio_2_revenue_brl numeric
) language sql stable as $$
  select
    o.product_type,
    count(distinct o.id)::bigint as total_sales,
    coalesce(sum(o.total_cents), 0)::bigint as total_revenue_cents,
    coalesce(sum(o.total_cents), 0) / 100.0::numeric as total_revenue_brl,
    coalesce(sum(ps.partner_1_cents), 0) / 100.0::numeric as socio_1_revenue_brl,
    coalesce(sum(ps.partner_2_cents), 0) / 100.0::numeric as socio_2_revenue_brl
  from public.orders o
  left join public.payment_splits ps on ps.order_id = o.id
  where o.status = 'paid'
    and o.created_at between p_start_date and p_end_date
  group by o.product_type
  order by total_revenue_cents desc;
$$;

-- =====================================================================
-- 9. TRIGGERS PARA ATUALIZAR TIMESTAMPS
-- =====================================================================

create or replace function public.update_timestamp()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger update_custom_forms_timestamp before update on public.custom_forms
  for each row execute function public.update_timestamp();

-- =====================================================================
-- FIM DOS MODELOS DE MULTI-PRODUTO
-- =====================================================================
