-- =====================================================================
-- Segurança (RLS) e funções da plataforma
-- =====================================================================

create or replace function public.is_enrolled(p_course uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.enrollments e
    where e.user_id = auth.uid() and e.course_id = p_course
      and (e.expires_at is null or e.expires_at > now())
  );
$$;

alter table public.profiles        enable row level security;
alter table public.admin_emails    enable row level security;
alter table public.courses         enable row level security;
alter table public.modules         enable row level security;
alter table public.lessons         enable row level security;
alter table public.quiz_questions  enable row level security;
alter table public.coupons         enable row level security;
alter table public.affiliates      enable row level security;
alter table public.orders          enable row level security;
alter table public.order_items     enable row level security;
alter table public.enrollments     enable row level security;
alter table public.payment_events  enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.quiz_attempts   enable row level security;
alter table public.comments        enable row level security;
alter table public.certificates    enable row level security;
alter table public.settings        enable row level security;

-- Perfis
create policy profiles_sel on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_upd on public.profiles for update to authenticated using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

create policy admin_emails_all on public.admin_emails for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Catálogo
create policy courses_sel on public.courses for select to anon, authenticated using (published or public.is_admin());
create policy courses_adm on public.courses for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy modules_sel on public.modules for select to anon, authenticated
  using (public.is_admin() or exists(select 1 from public.courses c where c.id = course_id and c.published));
create policy modules_adm on public.modules for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Conteúdo da aula (vídeo, material) só para matriculados, aulas grátis ou admin
create policy lessons_sel on public.lessons for select to anon, authenticated
  using (public.is_admin() or public.is_enrolled(course_id)
         or (is_preview and exists(select 1 from public.courses c where c.id = course_id and c.published)));
create policy lessons_adm on public.lessons for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy quiz_adm on public.quiz_questions for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Cupons e afiliados
create policy coupons_adm on public.coupons for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy aff_sel on public.affiliates for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy aff_upd_own on public.affiliates for update to authenticated using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
create policy aff_adm on public.affiliates for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Pedidos (criados apenas pela função de pagamento no servidor)
create policy orders_sel on public.orders for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy orders_adm on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy items_sel on public.order_items for select to authenticated
  using (public.is_admin() or exists(select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));

-- Matrículas
create policy enr_sel on public.enrollments for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy enr_adm on public.enrollments for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy pe_adm on public.payment_events for select to authenticated using (public.is_admin());

-- Progresso
create policy prog_sel on public.lesson_progress for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy prog_ins on public.lesson_progress for insert to authenticated with check (user_id = auth.uid() and (public.is_enrolled(course_id) or public.is_admin()));
create policy prog_upd on public.lesson_progress for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy prog_del on public.lesson_progress for delete to authenticated using (user_id = auth.uid());

create policy qa_sel on public.quiz_attempts for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- Comentários
create policy com_sel on public.comments for select to authenticated using (public.is_admin() or public.is_enrolled(course_id));
create policy com_ins on public.comments for insert to authenticated with check (user_id = auth.uid() and (public.is_admin() or public.is_enrolled(course_id)));
create policy com_del on public.comments for delete to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.comments_fill()
returns trigger language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid();
  new.user_id := auth.uid();
  new.author_name := coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1), 'Aluno');
  new.is_staff := coalesce(p.role = 'admin', false);
  select course_id into new.course_id from public.lessons where id = new.lesson_id;
  return new;
end $$;
create trigger comments_fill before insert on public.comments for each row execute function public.comments_fill();

-- Certificados
create policy cert_sel on public.certificates for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- Configurações
create policy settings_sel on public.settings for select to anon, authenticated using (true);
create policy settings_upd on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
-- Funções chamadas pelo site
-- =====================================================================

-- Sumário público do curso (sem links de vídeo)
create or replace function public.course_outline(p_course uuid)
returns table(id uuid, module_id uuid, module_title text, module_position int, title text, duration_min int, is_preview boolean, pos int, has_quiz boolean)
language sql stable security definer set search_path = public as $$
  select l.id, m.id, m.title, m.position, l.title, l.duration_min, l.is_preview, l.position,
         exists(select 1 from public.quiz_questions q where q.lesson_id = l.id)
  from public.lessons l
  join public.modules m on m.id = l.module_id
  join public.courses c on c.id = l.course_id
  where l.course_id = p_course and (c.published or public.is_admin())
  order by m.position, l.position;
$$;

-- Quiz sem as respostas
create or replace function public.get_quiz(p_lesson uuid)
returns table(id uuid, question text, options jsonb, pos int)
language plpgsql stable security definer set search_path = public as $$
declare v_course uuid; v_prev boolean;
begin
  select course_id, is_preview into v_course, v_prev from public.lessons where lessons.id = p_lesson;
  if not (public.is_admin() or public.is_enrolled(v_course) or coalesce(v_prev, false)) then
    raise exception 'Acesso negado';
  end if;
  return query select q.id, q.question, q.options, q.position
    from public.quiz_questions q where q.lesson_id = p_lesson order by q.position;
end $$;

-- Corrige o quiz no servidor
create or replace function public.submit_quiz(p_lesson uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_course uuid; v_score int := 0; v_total int := 0; v_res jsonb := '[]'::jsonb; q record; a int;
begin
  if auth.uid() is null then raise exception 'Faça login'; end if;
  select course_id into v_course from public.lessons where id = p_lesson;
  if not (public.is_admin() or public.is_enrolled(v_course)) then raise exception 'Acesso negado'; end if;
  for q in select * from public.quiz_questions where lesson_id = p_lesson order by position loop
    v_total := v_total + 1;
    a := nullif(p_answers->>(q.id::text), '')::int;
    if a = q.correct_index then v_score := v_score + 1; end if;
    v_res := v_res || jsonb_build_object('id', q.id, 'correct', q.correct_index, 'chosen', a, 'ok', a = q.correct_index, 'explanation', q.explanation);
  end loop;
  insert into public.quiz_attempts(user_id, lesson_id, score, total, answers) values (auth.uid(), p_lesson, v_score, v_total, p_answers);
  return jsonb_build_object('score', v_score, 'total', v_total, 'results', v_res);
end $$;

-- Valida cupom (prévia no carrinho; o valor final é recalculado no servidor)
create or replace function public.check_coupon(p_code text, p_subtotal int)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.coupons; d int;
begin
  select * into c from public.coupons where upper(code) = upper(trim(p_code));
  if not found or not c.active or (c.expires_at is not null and c.expires_at < now())
     or (c.max_uses is not null and c.uses >= c.max_uses) then
    return jsonb_build_object('valid', false, 'message', 'Cupom inválido ou expirado');
  end if;
  d := least(p_subtotal, coalesce(round(p_subtotal * coalesce(c.percent_off,0) / 100.0)::int, 0) + coalesce(c.amount_off_cents, 0));
  return jsonb_build_object('valid', true, 'code', c.code, 'discount_cents', d);
end $$;

-- Aluno vira afiliado
create or replace function public.become_affiliate(p_pix text)
returns public.affiliates language plpgsql security definer set search_path = public, extensions as $$
declare r public.affiliates; v_code text; v_pct int;
begin
  if auth.uid() is null then raise exception 'Faça login'; end if;
  select * into r from public.affiliates where user_id = auth.uid();
  if found then
    update public.affiliates set pix_key = p_pix where id = r.id returning * into r;
    return r;
  end if;
  select affiliate_default_percent into v_pct from public.settings where id = 1;
  loop
    v_code := lower(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
    exit when not exists(select 1 from public.affiliates where code = v_code);
  end loop;
  insert into public.affiliates(user_id, code, commission_percent, pix_key)
  values (auth.uid(), v_code, coalesce(v_pct, 20), p_pix) returning * into r;
  return r;
end $$;

-- Resumo do afiliado (sem expor dados dos compradores)
create or replace function public.affiliate_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.affiliates;
begin
  select * into a from public.affiliates where user_id = auth.uid();
  if not found then return null; end if;
  return jsonb_build_object(
    'code', a.code, 'commission_percent', a.commission_percent, 'pix_key', a.pix_key,
    'sales', (select count(*) from orders where affiliate_id = a.id and status = 'paid'),
    'pending_cents', coalesce((select sum(commission_cents) from orders where affiliate_id = a.id and status = 'paid' and not commission_paid), 0),
    'paid_cents', coalesce((select sum(commission_cents) from orders where affiliate_id = a.id and status = 'paid' and commission_paid), 0),
    'recent', coalesce((select jsonb_agg(r) from (select paid_at, total_cents, commission_cents, commission_paid
       from orders where affiliate_id = a.id and status = 'paid' order by paid_at desc limit 20) r), '[]'::jsonb));
end $$;

-- Emite certificado quando todas as aulas foram concluídas
create or replace function public.issue_certificate(p_course uuid)
returns public.certificates language plpgsql security definer set search_path = public, extensions as $$
declare r public.certificates; v_total int; v_done int; c public.courses; p public.profiles;
begin
  if auth.uid() is null then raise exception 'Faça login'; end if;
  select * into r from public.certificates where user_id = auth.uid() and course_id = p_course;
  if found then return r; end if;
  if not public.is_enrolled(p_course) then raise exception 'Você não está matriculado neste curso'; end if;
  select count(*) into v_total from public.lessons where course_id = p_course;
  select count(*) into v_done from public.lesson_progress
    where user_id = auth.uid() and course_id = p_course and completed_at is not null;
  if v_total = 0 or v_done < v_total then
    raise exception 'Conclua todas as aulas para emitir o certificado (% de %)', v_done, v_total;
  end if;
  select * into c from public.courses where id = p_course;
  select * into p from public.profiles where id = auth.uid();
  insert into public.certificates(code, user_id, course_id, student_name, course_title, hours)
  values (upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 10)), auth.uid(), p_course,
          coalesce(nullif(p.full_name, ''), p.email), c.title, c.hours)
  returning * into r;
  return r;
end $$;

-- Verificação pública de certificado
create or replace function public.verify_certificate(p_code text)
returns table(code text, student_name text, course_title text, hours int, issued_at timestamptz)
language sql stable security definer set search_path = public as $$
  select code, student_name, course_title, hours, issued_at from public.certificates where code = upper(trim(p_code));
$$;

-- Painel do administrador
create or replace function public.admin_dashboard(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.is_admin() then raise exception 'Acesso negado'; end if;
  select jsonb_build_object(
    'revenue_cents', coalesce((select sum(total_cents) from orders where status = 'paid' and paid_at >= now() - make_interval(days => p_days)), 0),
    'revenue_all_cents', coalesce((select sum(total_cents) from orders where status = 'paid'), 0),
    'paid_orders', (select count(*) from orders where status = 'paid' and paid_at >= now() - make_interval(days => p_days)),
    'pending_orders', (select count(*) from orders where status = 'pending' and created_at >= now() - make_interval(days => p_days)),
    'students', (select count(distinct user_id) from enrollments),
    'new_users', (select count(*) from profiles where created_at >= now() - make_interval(days => p_days)),
    'commission_open_cents', coalesce((select sum(commission_cents) from orders where status = 'paid' and not commission_paid), 0),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', d::date, 'cents', coalesce(s.cents, 0)) order by d)
       from generate_series((now() - make_interval(days => p_days - 1))::date, now()::date, interval '1 day') d
       left join (select paid_at::date as day, sum(total_cents) cents from orders where status = 'paid' group by 1) s on s.day = d::date), '[]'::jsonb),
    'top_courses', coalesce((select jsonb_agg(t) from (
        select oi.title, count(*) as sales, sum(oi.price_cents) as cents
        from order_items oi join orders o on o.id = oi.order_id
        where o.status = 'paid' group by oi.title order by sales desc limit 6) t), '[]'::jsonb)
  ) into v;
  return v;
end $$;

-- =====================================================================
-- Funções de pagamento: usadas SOMENTE pelo servidor (service_role)
-- =====================================================================
create or replace function public.complete_order(p_order uuid, p_payment_id text)
returns boolean language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then return false; end if;
  if o.status = 'paid' then return true; end if;
  update public.orders set status = 'paid', paid_at = now(), mp_payment_id = coalesce(p_payment_id, mp_payment_id)
    where id = p_order;
  insert into public.enrollments(user_id, course_id, order_id, source, expires_at)
    select o.user_id, oi.course_id, o.id, 'purchase',
           case when c.access_days > 0 then now() + make_interval(days => c.access_days) end
    from public.order_items oi join public.courses c on c.id = oi.course_id
    where oi.order_id = o.id
  on conflict (user_id, course_id) do update
    set order_id = excluded.order_id, expires_at = excluded.expires_at, source = 'purchase';
  if o.coupon_code is not null then
    update public.coupons set uses = uses + 1 where code = o.coupon_code;
  end if;
  return true;
end $$;

create or replace function public.revoke_order(p_order uuid, p_status text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.orders set status = p_status where id = p_order;
  delete from public.enrollments where order_id = p_order and source = 'purchase';
  return true;
end $$;

revoke all on function public.complete_order(uuid, text) from public, anon, authenticated;
revoke all on function public.revoke_order(uuid, text) from public, anon, authenticated;
grant execute on function public.complete_order(uuid, text) to service_role;
grant execute on function public.revoke_order(uuid, text) to service_role;
revoke all on function public.handle_new_user() from public, anon, authenticated;
