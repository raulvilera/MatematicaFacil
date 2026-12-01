-- Conteúdo inicial de exemplo (edite ou apague pelo painel do administrador)
do $$
declare
  c record; m1 uuid; m2 uuid; l uuid;
begin
  for c in select * from (values
    ('fundamental-1','Matemática Fundamental I','Números, operações e frações com material visual','Fundamental I','6 a 10 anos',40,14700,19700,'#3b82f6','1+1',1),
    ('fundamental-2','Matemática Fundamental II','Do número inteiro à introdução da álgebra','Fundamental II','11 a 14 anos',60,18700,24700,'#1d4ed8','x=?',2),
    ('ensino-medio','Matemática Ensino Médio','Funções, trigonometria, geometria e probabilidade','Ensino Médio','15 a 17 anos',80,22700,29700,'#1e3a8a','f(x)',3),
    ('preparatorio-enem','Preparatório ENEM','Os conteúdos que mais caem, com provas resolvidas','Ensino Médio','Vestibulandos',50,19700,26700,'#0f766e','Σ',4),
    ('matematica-adultos','Matemática Básica para Adultos','Do zero, no seu ritmo, para o dia a dia e concursos','Adultos','18 anos ou mais',30,12700,16700,'#b45309','%',5),
    ('reforco-fracoes','Reforço: Frações sem medo','Frações com desenhos, jogos e exercícios para imprimir','Fundamental II','9 a 14 anos',12,5700,8700,'#7c3aed','½',6)
  ) as t(slug,title,subtitle,level,age,hours,price,compare,color,symbol,pos)
  loop
    insert into public.courses(slug,title,subtitle,description,level,age_range,hours,price_cents,compare_cents,color,symbol,published,position)
    values (c.slug,c.title,c.subtitle,
      c.subtitle || '. Videoaulas curtas, exercícios com gabarito comentado, quizzes ao fim das aulas e certificado de conclusão.',
      c.level,c.age,c.hours,c.price,c.compare,c.color,c.symbol,true,c.pos)
    on conflict (slug) do nothing;
  end loop;

  for c in select id, slug from public.courses where not exists(select 1 from public.modules m where m.course_id = courses.id) loop
    insert into public.modules(course_id,title,position) values (c.id,'Módulo 1: Revisão da base',1) returning id into m1;
    insert into public.modules(course_id,title,position) values (c.id,'Módulo 2: Praticando',2) returning id into m2;
    insert into public.lessons(course_id,module_id,title,description,duration_min,is_preview,position)
      values (c.id,m1,'Boas-vindas e como estudar','Como o curso funciona e como aproveitar as aulas.',6,true,1);
    insert into public.lessons(course_id,module_id,title,description,duration_min,position)
      values (c.id,m1,'Conceitos essenciais','Os conceitos que sustentam o restante do curso.',14,2) returning id into l;
    insert into public.quiz_questions(lesson_id,question,options,correct_index,explanation,position) values
      (l,'Quanto é 3/4 de 20?','["10","15","12","16"]',1,'20 ÷ 4 = 5; 5 × 3 = 15.',1),
      (l,'Qual número é maior?','["0,5","0,45","0,09","0,405"]',0,'0,5 = 0,50, que é maior que 0,45.',2);
    insert into public.lessons(course_id,module_id,title,description,duration_min,position)
      values (c.id,m2,'Exercícios resolvidos','Resolução passo a passo de exercícios típicos.',18,1);
    insert into public.lessons(course_id,module_id,title,description,duration_min,position)
      values (c.id,m2,'Desafio final','Lista de desafios para fechar o curso.',12,2);
  end loop;
end $$;

insert into public.coupons(code, percent_off, max_uses, active) values ('BEMVINDO10', 10, null, true)
on conflict do nothing;
