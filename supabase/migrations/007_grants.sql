-- Projetos novos do Supabase não dão mais acesso automático às tabelas para
-- o site (papéis anon e authenticated). Estas permissões só abrem a porta:
-- quem vê ou altera cada linha continua decidido pelas regras de RLS.

grant usage on schema public to anon, authenticated, service_role;

-- Visitantes (sem login): só o catálogo e as configurações públicas
grant select on public.courses, public.modules, public.lessons, public.settings to anon;

-- Usuários logados: todas as tabelas da plataforma, sempre filtradas pela RLS
grant select, insert, update, delete on
  public.profiles, public.admin_emails, public.courses, public.modules, public.lessons,
  public.quiz_questions, public.coupons, public.affiliates, public.orders, public.order_items,
  public.enrollments, public.payment_events, public.lesson_progress, public.quiz_attempts,
  public.comments, public.certificates, public.settings
to authenticated;

-- Servidor (funções de pagamento)
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Funções chamadas pelo site
grant execute on function
  public.is_admin(), public.is_enrolled(uuid), public.course_outline(uuid),
  public.check_coupon(text, integer), public.verify_certificate(text)
to anon, authenticated;
grant execute on function
  public.get_quiz(uuid), public.submit_quiz(uuid, jsonb), public.become_affiliate(text),
  public.affiliate_stats(), public.issue_certificate(uuid), public.admin_dashboard(integer)
to authenticated;

-- Continuam exclusivas do servidor
revoke execute on function public.complete_order(uuid, text) from public, anon, authenticated;
revoke execute on function public.revoke_order(uuid, text) from public, anon, authenticated;
