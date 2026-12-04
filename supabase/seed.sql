-- Dados FICTÍCIOS do protótipo, só para desenvolvimento local (supabase db reset).
-- NUNCA rodar no remoto.
--
-- Logins locais (senha de teste, só local): Senha-local-123
--   ana@exemplo.test    admin + terapeuta, 5 pacientes
--   bruno@exemplo.test  terapeuta sem pacientes (para ver o isolamento)
-- MFA TOTP é obrigatório (aal2): o front faz o enroll no primeiro login.
--
-- O protótipo fixa "hoje" em qua 02/12/2026 (semana de 30/11). Todas as datas são deslocadas
-- para a semana atual, mantendo os mesmos dias da semana.

do $$
declare
  v_clinica uuid := '11111111-1111-1111-1111-111111111111';
  v_ana     uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  v_bruno   uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  v_hoje    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_segunda date := v_hoje - (extract(isodow from v_hoje)::int - 1);
  v_desloc  int  := v_segunda - date '2026-11-30';
  r record;
begin
  insert into public.clinica (id, nome) values (v_clinica, 'Consultório Ana Moreira');

  -- convites primeiro: o trigger de auth.users cria o membro a partir deles
  insert into public.convite (clinica_id, email, papel, criado_por) values
    (v_clinica, 'ana@exemplo.test', 'admin', null),
    (v_clinica, 'bruno@exemplo.test', 'terapeuta', null);

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
         extensions.crypt('Senha-local-123', extensions.gen_salt('bf')), now(),
         '{"provider":"email","providers":["email"]}', jsonb_build_object('nome', u.nome), now(), now(),
         '', '', '', ''
  from (values (v_ana, 'ana@exemplo.test', 'Ana Moreira'),
               (v_bruno, 'bruno@exemplo.test', 'Bruno Lima')) as u (id, email, nome);

  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
         'email', now(), now(), now()
  from auth.users u where u.id in (v_ana, v_bruno);

  update public.membro set registro_crp = '06/123456' where usuario_id = v_ana;

  -- ------------------------------------------------------------ pacientes
  create temp table seed_paciente (chave text primary key, id uuid default gen_random_uuid()) on commit drop;
  insert into seed_paciente (chave) values ('rafael'), ('livia'), ('helena'), ('tomas'), ('cecilia');

  insert into public.paciente (id, clinica_id, terapeuta_id, nome, nascimento, escola, queixa, inicio, situacao, situacao_nota, pausa_ate)
  select sp.id, v_clinica, v_ana, p.nome, p.nascimento, p.escola, p.queixa, p.inicio, p.situacao, p.nota, p.pausa_ate + v_desloc
  from (values
    ('rafael',  'Rafael Souza',    date '2011-03-10', '1º ano do ensino médio', 'Ansiedade social',              date '2026-08-01', 'ativo', null, null::date),
    ('livia',   'Lívia Martins',   date '2017-06-22', '4º ano do fundamental',  'Ansiedade de separação',        date '2026-03-01', 'ativo', null, null),
    ('helena',  'Helena Prado',    date '2015-04-02', '6º ano do fundamental',  'Luto (perda do avô)',           date '2026-05-01', 'ativo', null, null),
    ('tomas',   'Tomás Ribeiro',   date '2010-09-15', '2º ano do ensino médio', 'Sintomas depressivos',          date '2026-07-01', 'ativo', null, null),
    ('cecilia', 'Cecília Andrade', date '2013-07-30', '8º ano do fundamental',  'Sintomas obsessivo-compulsivos', date '2026-10-01', 'pausa',
     'Em pausa até 15/12 (viagem da família)', date '2026-12-15')
  ) as p (chave, nome, nascimento, escola, queixa, inicio, situacao, nota, pausa_ate)
  join seed_paciente sp using (chave);

  -- responsável principal + consentimento de tratamento
  for r in
    select sp.id as paciente_id, x.nome, x.parentesco, x.telefone
    from (values
      ('rafael', 'Cláudia', 'mãe', '+5511987654321'),
      ('livia',  'Juliana', 'mãe', '+5511912345678'),
      ('helena', 'Paulo',   'pai', '+5511998887766'),
      ('tomas',  'André',   'pai', '+5511977771234'),
      ('cecilia','Renata',  'mãe', '+5511966665544')
    ) as x (chave, nome, parentesco, telefone)
    join seed_paciente sp using (chave)
  loop
    with resp as (
      insert into public.responsavel (clinica_id, terapeuta_id, paciente_id, nome, parentesco, telefone, principal)
      values (v_clinica, v_ana, r.paciente_id, r.nome, r.parentesco, r.telefone, true)
      returning id
    )
    insert into public.consentimento (clinica_id, terapeuta_id, paciente_id, responsavel_id, finalidade, versao_texto, canal)
    select v_clinica, v_ana, r.paciente_id, resp.id, 'tratamento', 'termo-v1-2026-12', 'presencial_assinado' from resp;
  end loop;

  -- ------------------------------------------------------------ objetivos
  insert into public.objetivo (clinica_id, terapeuta_id, paciente_id, texto, status, desde)
  select v_clinica, v_ana, sp.id, o.texto, o.status, o.desde
  from (values
    ('rafael',  'Apresentar trabalhos em sala sem faltar no dia', 'em_andamento', date '2026-08-01'),
    ('rafael',  'Pedir ajuda ao professor quando tiver dúvida',   'em_andamento', date '2026-09-01'),
    ('rafael',  'Reconhecer pensamentos catastróficos',           'alcancado',    date '2026-08-01'),
    ('livia',   'Dormir no próprio quarto sem a mãe por perto',   'em_andamento', date '2026-03-01'),
    ('livia',   'Nomear o que sente com as cartas das emoções',   'alcancado',    date '2026-03-01'),
    ('helena',  'Voltar a brincar com os amigos no recreio',      'em_andamento', date '2026-06-01'),
    ('helena',  'Falar sobre o avô sem evitar o assunto',         'em_andamento', date '2026-05-01'),
    ('tomas',   'Manter a rotina de sono nos dias de aula',       'em_andamento', date '2026-07-01'),
    ('tomas',   'Voltar a jogar futebol com os amigos',           'nao_iniciado', date '2026-11-01'),
    ('cecilia', 'Reduzir as checagens da mochila antes da aula',  'em_andamento', date '2026-10-01')
  ) as o (chave, texto, status, desde)
  join seed_paciente sp using (chave);

  -- --------------------------------------------------------------- agenda
  -- Semana-modelo do protótipo (d: 0 = segunda); pend = fica sem evolução na semana atual.
  create temp table seed_semana (d int, chave text, inicio time, tipo text, nota text, pend boolean) on commit drop;
  insert into seed_semana values
    (0, 'rafael', '14:00', 'crianca', 'Apresentações na escola', false),
    (0, 'tomas',  '16:00', 'crianca', 'Rotina de sono', false),
    (1, 'livia',  '09:30', 'crianca', 'Sessão lúdica', false),
    (1, 'tomas',  '16:00', 'crianca', 'Humor e escola', true),
    (2, 'helena', '08:00', 'crianca', 'Luto e volta ao recreio', true),
    (2, 'livia',  '09:30', 'crianca', 'Sessão lúdica sobre a hora de dormir', false),
    (2, 'rafael', '14:00', 'crianca', 'Exposição: falar em sala', false),
    (2, 'tomas',  '16:00', 'crianca', 'Rotina de sono e humor', false),
    (3, 'helena', '18:00', 'resp',    'Orientação ao pai', false),
    (4, 'helena', '08:00', 'crianca', 'Recreio e amizades', false),
    (4, 'livia',  '09:30', 'resp',    'Sessão com a mãe', false),
    (4, 'rafael', '15:00', 'resp',    'Sessão com os responsáveis', false),
    (5, 'livia',  '10:00', 'familia', 'Sessão com a família', false);

  -- Faltas que geram a "frequência em queda" de Helena e Tomás (semana relativa, dia).
  create temp table seed_falta (k int, d int, chave text, status text) on commit drop;
  insert into seed_falta values
    (-3, 3, 'helena', 'falta'), (-2, 4, 'helena', 'falta'), (-1, 4, 'helena', 'falta'),
    (-4, 1, 'tomas', 'falta'), (-3, 0, 'tomas', 'falta'),
    (-2, 1, 'tomas', 'falta_sem_aviso'), (-1, 1, 'tomas', 'falta_sem_aviso');

  -- 8 semanas passadas, a atual e a próxima
  insert into public.sessao (clinica_id, terapeuta_id, paciente_id, data, inicio, duracao_min, tipo, nota, status)
  select v_clinica, v_ana, sp.id, v_segunda + 7 * g.k + s.d, s.inicio, 50, s.tipo, s.nota,
         case
           when f.status is not null then f.status
           when ((v_segunda + 7 * g.k + s.d) + s.inicio + interval '50 minutes') at time zone 'America/Sao_Paulo' > now() then 'agendada'
           when g.k = 0 and s.pend then 'agendada'
           else 'realizada'
         end
  from generate_series(-8, 1) as g (k)
  cross join seed_semana s
  join seed_paciente sp using (chave)
  left join seed_falta f on f.k = g.k and f.d = s.d and f.chave = s.chave;

  -- ------------------------------------------------------------ evoluções
  -- Evoluções escritas no protótipo; se cai num dia de sessão do paciente, fica ligada a ela.
  create temp table seed_evolucao (chave text, data date, temas text, intervencoes text, combinados text, risco int, humor int) on commit drop;
  insert into seed_evolucao
  select chave, data + v_desloc, temas, intervencoes, combinados, risco, humor
  from (values
    ('rafael', date '2026-11-25', 'Apresentação em sala', 'Trouxe o registro de pensamentos da semana. Previu que travaria na apresentação de história e falou por dois minutos.', 'Levantar a mão uma vez na aula de sexta e anotar o que sentiu.', 0, 3),
    ('rafael', date '2026-11-18', 'Sono antes de prova', 'Relata dormir por volta de 00h30 em véspera de prova. Revisamos higiene do sono e a técnica de adiar a preocupação para um horário fixo.', null, 0, null),
    ('rafael', date '2026-11-11', 'Pensamentos catastróficos', 'Identificou sozinho dois pensamentos catastróficos e formulou alternativas mais realistas.', null, 0, null),
    ('rafael', date '2026-11-04', 'Apresentação em sala', 'Montamos a escada de exposição: ler em voz alta para a família, depois para um colega, depois para a turma.', null, 0, null),
    ('livia',  date '2026-12-02', 'Hora de dormir', 'Brincou com bonecos de uma história sobre a hora de dormir. A mãe relata três noites no próprio quarto nesta semana.', 'Mãe mantém o quadro de estrelas; devolutiva com os responsáveis em 10/12.', 0, 4),
    ('livia',  date '2026-11-25', 'Emoções', 'Usou as cartas para dizer que sente medo quando a mãe sai de casa à noite.', null, 0, null),
    ('helena', date '2026-11-28', 'Recreio', 'Contou que voltou a jogar queimada no recreio. Disse que ficou cansada, mas gostou.', 'Trazer uma foto ou objeto do avô para a próxima sessão.', 0, 3),
    ('helena', date '2026-11-21', 'Falar sobre o avô', 'Trouxe fotos da pescaria com o avô e desenhou o lago. Chorou e disse que foi bom lembrar.', null, 0, null),
    ('tomas',  date '2026-11-25', 'Rotina de sono', 'Dormiu antes da meia-noite em 3 de 5 dias de aula. Relata humor melhor no fim de semana, mas disse que "às vezes não vê sentido" nas segundas.', 'Perguntar de novo sobre as segundas-feiras; combinar contato com o pai se o relato voltar.', 1, 2),
    ('cecilia',date '2026-11-18', 'Checagens', 'Registrou cerca de 15 checagens da mochila por manhã.', 'Meta de 10 checagens até a volta da viagem, com apoio da mãe.', 0, 3)
  ) as e (chave, data, temas, intervencoes, combinados, risco, humor)
  where data + v_desloc <= v_hoje;

  -- uma evolução por sessão realizada (a escrita no protótipo, ou uma curta com a nota da sessão)
  insert into public.evolucao (clinica_id, terapeuta_id, paciente_id, sessao_id, data, duracao_min, tipo, temas, intervencoes, combinados, risco, humor)
  select distinct on (s.id) v_clinica, v_ana, s.paciente_id, s.id, s.data, s.duracao_min, s.tipo,
         coalesce(e.temas, s.nota), e.intervencoes, e.combinados, coalesce(e.risco, 0), e.humor
  from public.sessao s
  join seed_paciente sp on sp.id = s.paciente_id
  left join seed_evolucao e on e.chave = sp.chave and e.data = s.data and s.tipo = 'crianca'
  where s.status = 'realizada'
  order by s.id, s.inicio;

  -- as que não casam com sessão (sábado, paciente em pausa) entram soltas
  insert into public.evolucao (clinica_id, terapeuta_id, paciente_id, data, temas, intervencoes, combinados, risco, humor)
  select v_clinica, v_ana, sp.id, e.data, e.temas, e.intervencoes, e.combinados, e.risco, e.humor
  from seed_evolucao e
  join seed_paciente sp using (chave)
  where not exists (
    select 1 from public.evolucao ev where ev.paciente_id = sp.id and ev.data = e.data and ev.intervencoes = e.intervencoes
  );

  -- ----------------------------------------------------------- aplicações
  insert into public.aplicacao (clinica_id, terapeuta_id, paciente_id, instrumento_codigo, data, pontuacao, item9)
  select v_clinica, v_ana, sp.id, a.instrumento, a.data + v_desloc, a.pontuacao,
         case when a.instrumento = 'PHQ-A' then a.item9 end
  from (values
    ('rafael','SCARED',date '2026-08-12',41,0),('rafael','SCARED',date '2026-08-26',39,0),('rafael','SCARED',date '2026-09-09',37,0),
    ('rafael','SCARED',date '2026-09-23',34,0),('rafael','SCARED',date '2026-10-07',31,0),('rafael','SCARED',date '2026-10-21',29,0),
    ('rafael','SCARED',date '2026-11-04',27,0),('rafael','SCARED',date '2026-11-11',25,0),('rafael','SCARED',date '2026-11-25',22,0),
    ('helena','PHQ-A',date '2026-05-20',14,0),('helena','PHQ-A',date '2026-06-17',13,0),('helena','PHQ-A',date '2026-07-15',13,0),
    ('helena','PHQ-A',date '2026-08-19',11,0),('helena','PHQ-A',date '2026-10-14',10,0),('helena','PHQ-A',date '2026-11-21',9,0),
    ('tomas','PHQ-A',date '2026-07-08',18,0),('tomas','PHQ-A',date '2026-07-22',17,0),('tomas','PHQ-A',date '2026-08-12',15,0),
    ('tomas','PHQ-A',date '2026-09-02',14,0),('tomas','PHQ-A',date '2026-09-30',12,0),('tomas','PHQ-A',date '2026-10-28',12,0),
    ('tomas','PHQ-A',date '2026-11-25',10,1),
    ('cecilia','SCARED',date '2026-10-14',33,0),('cecilia','SCARED',date '2026-10-28',29,0),('cecilia','SCARED',date '2026-11-18',27,0)
  ) as a (chave, instrumento, data, pontuacao, item9)
  join seed_paciente sp using (chave);

  -- ------------------------------------------------------ acompanhamentos
  insert into public.acompanhamento (clinica_id, terapeuta_id, paciente_id, tipo, instrumento_codigo, previsto_para, descricao)
  select v_clinica, v_ana, sp.id, x.tipo, x.instrumento, x.previsto + v_desloc, x.descricao
  from (values
    ('livia',  'devolutiva',  null,     date '2026-12-10', 'Devolutiva aos responsáveis'),
    ('rafael', 'reaplicacao', 'SCARED', date '2026-12-16', 'Reaplicar SCARED'),
    ('tomas',  'reaplicacao', 'PHQ-A',  date '2026-12-17', 'Reaplicar PHQ-A')
  ) as x (chave, tipo, instrumento, previsto, descricao)
  join seed_paciente sp using (chave);
end;
$$;
