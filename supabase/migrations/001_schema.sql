-- =====================================================================
-- Matemática Fácil — plataforma de cursos
-- Esquema principal: perfis, cursos, vendas, matrículas, progresso,
-- quizzes, comentários, certificados, cupons e afiliados.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Perfis
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  phone text,
  role text not null default 'student' check (role in ('student','admin')),
  created_at timestamptz not null default now()
);

-- E-mail(s) que viram administrador automaticamente ao se cadastrar
create table public.admin_emails (
  email text primary key
);
insert into public.admin_emails(email) values ('demetriusgil286@gmail.com'), ('raulvilera@gmail.com');

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, email, full_name, phone, role)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    new.raw_user_meta_data->>'phone',
    case when exists(select 1 from public.admin_emails a where a.email = lower(new.email)) then 'admin' else 'student' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Impede que um aluno mude o próprio papel para admin
create or replace function public.protect_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and not public.is_admin()
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     and auth.uid() is not null then
    raise exception 'Sem permissão para alterar o papel do usuário';
  end if;
  return new;
end $$;
create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_role();

-- ---------------------------------------------------------------------
-- Cursos, módulos e aulas
-- ---------------------------------------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  subtitle text,
  description text,
  level text not null default 'Fundamental I',
  age_range text,
  hours integer not null default 0,
  price_cents integer not null default 0 check (price_cents >= 0),
  compare_cents integer,
  color text not null default '#3b82f6',
  symbol text not null default '+',
  access_days integer not null default 365,
  published boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  position integer not null default 0
);
create index on public.modules(course_id);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  module_id uuid not null references public.modules(id) on delete cascade,
  title text not null,
  description text,
  video_url text,
  material_url text,
  duration_min integer not null default 0,
  is_preview boolean not null default false,
  position integer not null default 0
);
create index on public.lessons(course_id);
create index on public.lessons(module_id);

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  question text not null,
  options jsonb not null default '[]'::jsonb,
  correct_index integer not null default 0,
  explanation text,
  position integer not null default 0
);
create index on public.quiz_questions(lesson_id);

-- ---------------------------------------------------------------------
-- Cupons e afiliados
-- ---------------------------------------------------------------------
create table public.coupons (
  code text primary key,
  percent_off integer check (percent_off between 0 and 100),
  amount_off_cents integer check (amount_off_cents >= 0),
  max_uses integer,
  uses integer not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.affiliates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references public.profiles(id) on delete cascade,
  code text unique not null,
  commission_percent integer not null default 20 check (commission_percent between 0 and 90),
  pix_key text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Pedidos, pagamentos e matrículas
-- ---------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  email text,
  status text not null default 'pending' check (status in ('pending','paid','cancelled','refunded','expired')),
  method text check (method in ('pix','checkout','free')),
  subtotal_cents integer not null default 0,
  discount_cents integer not null default 0,
  total_cents integer not null default 0,
  coupon_code text references public.coupons(code) on delete set null,
  affiliate_id uuid references public.affiliates(id) on delete set null,
  commission_cents integer not null default 0,
  commission_paid boolean not null default false,
  mp_payment_id text,
  mp_preference_id text,
  checkout_url text,
  pix_qr text,
  pix_qr_base64 text,
  pix_expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.orders(user_id);
create index on public.orders(status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  course_id uuid not null references public.courses(id),
  title text not null,
  price_cents integer not null
);
create index on public.order_items(order_id);

create table public.enrollments (
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  source text not null default 'purchase',
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

create table public.payment_events (
  id text primary key,
  order_id uuid,
  status text,
  payload jsonb,
  received_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Aprendizagem: progresso, quizzes, comentários, certificados
-- ---------------------------------------------------------------------
create table public.lesson_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  completed_at timestamptz,
  last_seen_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  score integer not null,
  total integer not null,
  answers jsonb,
  created_at timestamptz not null default now()
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  author_name text,
  body text not null check (length(body) between 1 and 2000),
  is_staff boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.comments(lesson_id);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  student_name text not null,
  course_title text not null,
  hours integer not null,
  issued_at timestamptz not null default now(),
  unique (user_id, course_id)
);

-- ---------------------------------------------------------------------
-- Configurações do site (texto, contato, chave PIX exibida)
-- ---------------------------------------------------------------------
create table public.settings (
  id integer primary key default 1 check (id = 1),
  site_title text not null default 'Matemática Fácil',
  site_subtitle text not null default 'Cursos completos de educação básica para todas as idades',
  contact_phone text default '(11) 9999-9999',
  contact_whatsapp text default '5511999999999',
  contact_email text default 'contato@matematicafacil.com',
  affiliate_default_percent integer not null default 20,
  updated_at timestamptz not null default now()
);
insert into public.settings(id) values (1);
