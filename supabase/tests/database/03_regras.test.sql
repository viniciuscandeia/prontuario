-- Regras de agenda, prontuário (sem delete, janela de 24 h, retificação), aplicação, RPCs, storage,
-- views e auditoria. Atua como terapeuta A.
begin;
create extension if not exists pgtap with schema extensions;
grant execute on all functions in schema extensions to authenticated;
select plan(61);

insert into public.clinica (id, nome) values ('c1000000-0000-4000-8000-000000000001', 'Clínica X');
insert into public.convite (clinica_id, email, papel, criado_por) values
  ('c1000000-0000-4000-8000-000000000001', 'a@x.test', 'terapeuta', null),
  ('c1000000-0000-4000-8000-000000000001', 'b@x.test', 'terapeuta', null);
insert into auth.users (id, email) values
  ('a1000000-0000-4000-8000-000000000001', 'a@x.test'),
  ('b1000000-0000-4000-8000-000000000001', 'b@x.test');
insert into public.paciente (id, clinica_id, terapeuta_id, nome, queixa) values
  ('9a000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'P1', 'q'),
  ('9a000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'P2', 'q'),
  ('9b000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'PB', 'q');
-- sessão de B no mesmo horário que A vai usar: terapeutas diferentes não conflitam
insert into public.sessao (clinica_id, terapeuta_id, paciente_id, data, inicio) values
  ('c1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', '9b000000-0000-4000-8000-000000000001', '2030-01-07', '10:00');
-- evolução antiga (criada há 25 h) e objetivo vinculado a ela
insert into public.objetivo (id, clinica_id, terapeuta_id, paciente_id, texto) values
  ('0b000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000001', 'o');
insert into public.evolucao (id, clinica_id, terapeuta_id, paciente_id, temas, risco, criado_em) values
  ('e0000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000001', 'antiga', 0, now() - interval '25 hours');
insert into public.evolucao_objetivo (clinica_id, terapeuta_id, evolucao_id, objetivo_id) values
  ('c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', '0b000000-0000-4000-8000-000000000001');
-- consentimento de foto só para P2
insert into public.responsavel (id, clinica_id, terapeuta_id, paciente_id, nome, parentesco, principal) values
  ('7e000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000002', 'Mãe', 'mãe', true);
insert into public.consentimento (clinica_id, terapeuta_id, paciente_id, responsavel_id, finalidade, versao_texto, canal) values
  ('c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000002', '7e000000-0000-4000-8000-000000000002', 'registro_foto', 'v1', 'digital');

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","clinica_id":"c1000000-0000-4000-8000-000000000001","papel":"terapeuta"}', true);
set local role authenticated;

-- ---------------------------------------------------------------- agenda
-- 2030-01-07 é segunda; 2030-01-06 é domingo
select lives_ok($$insert into public.sessao (id, paciente_id, data, inicio) values ('5e000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000001', '2030-01-07', '10:00')$$,
  'sessão válida (e outra terapeuta no mesmo horário não conflita)');
select is((select periodo from public.sessao where id = '5e000000-0000-4000-8000-000000000001'),
  tstzrange('2030-01-07 13:00+00', '2030-01-07 13:50+00'), 'periodo calculado no fuso de São Paulo');
select throws_ok($$insert into public.sessao (paciente_id, data, inicio) values ('9a000000-0000-4000-8000-000000000002', '2030-01-07', '10:30')$$,
  '23P01', null, 'sobreposição rejeitada (23P01)');
select lives_ok($$update public.sessao set status = 'cancelada' where id = '5e000000-0000-4000-8000-000000000001'$$, 'cancela sessão');
select lives_ok($$insert into public.sessao (paciente_id, data, inicio) values ('9a000000-0000-4000-8000-000000000002', '2030-01-07', '10:30')$$,
  'sessão cancelada não conta na sobreposição');
select throws_ok($$insert into public.sessao (paciente_id, data, inicio) values ('9a000000-0000-4000-8000-000000000001', '2030-01-06', '10:00')$$,
  '23514', null, 'domingo rejeitado');
select throws_ok($$insert into public.sessao (paciente_id, data, inicio) values ('9a000000-0000-4000-8000-000000000001', '2030-01-08', '07:30')$$,
  '23514', null, 'antes das 08:00 rejeitado');
select throws_ok($$insert into public.sessao (paciente_id, data, inicio) values ('9a000000-0000-4000-8000-000000000001', '2030-01-08', '19:30')$$,
  '23514', null, 'terminar depois das 20:00 rejeitado');
select lives_ok($$insert into public.sessao (paciente_id, data, inicio) values ('9a000000-0000-4000-8000-000000000001', '2030-01-08', '19:10')$$,
  'terminar às 20:00 aceito');
select throws_ok($$insert into public.sessao (paciente_id, data, inicio, duracao_min) values ('9a000000-0000-4000-8000-000000000001', '2030-01-09', '10:00', 40)$$,
  '23514', null, 'duração fora da lista rejeitada');
select throws_ok($$delete from public.sessao where id = '5e000000-0000-4000-8000-000000000001'$$, '42501', null, 'sessão não se apaga');

-- agendar_sessoes
select is((select count(*)::int from public.agendar_sessoes(p_paciente_id => '9a000000-0000-4000-8000-000000000001',
             p_data => '2030-02-04', p_inicio => '09:00', p_nota => 'recorrente', p_quantidade => 3::smallint)),
  3, 'agendar_sessoes cria N semanas');
select is((select array_agg(data order by data) from public.sessao where nota = 'recorrente'),
  array['2030-02-04', '2030-02-11', '2030-02-18']::date[], 'semanas consecutivas no mesmo dia');
select throws_ok($$select public.agendar_sessoes(p_paciente_id => '9a000000-0000-4000-8000-000000000002', p_data => '2030-01-28',
                     p_inicio => '09:30', p_nota => 'conflito', p_quantidade => 3::smallint)$$,
  '23P01', null, 'agendar_sessoes falha inteira se uma semana sobrepõe');
select is((select count(*)::int from public.sessao where nota = 'conflito'), 0, 'nenhuma sessão criada após o conflito');
select throws_ok($$select public.agendar_sessoes(p_paciente_id => '9a000000-0000-4000-8000-000000000001', p_data => '2030-03-04',
                     p_inicio => '09:00', p_quantidade => 27::smallint)$$,
  'P0001', null, 'agendar_sessoes aceita só 1..26 semanas');

select count(*) from public.agendar_sessoes(p_paciente_id => '9a000000-0000-4000-8000-000000000001',
             p_data => '2030-05-06', p_inicio => '16:00', p_nota => 'quinz', p_quantidade => 3::smallint, p_frequencia => 'quinzenal');
select is((select array_agg(data order by data) from public.sessao where nota = 'quinz'),
  array['2030-05-06', '2030-05-20', '2030-06-03']::date[], 'quinzenal: +14 dias');
-- 5ª terça de jul/2030 (30); ago tem só 4: usa a última (27); set: 24
select count(*) from public.agendar_sessoes(p_paciente_id => '9a000000-0000-4000-8000-000000000001',
             p_data => '2030-07-30', p_inicio => '17:00', p_nota => 'mensal', p_quantidade => 3::smallint, p_frequencia => 'mensal');
select is((select array_agg(data order by data) from public.sessao where nota = 'mensal'),
  array['2030-07-30', '2030-08-27', '2030-09-24']::date[], 'mensal: mesmo dia da semana, 5ª cai na última');

-- -------------------------------------------------------------- evolução
select throws_ok($$insert into public.evolucao (paciente_id, temas, risco) values ('9a000000-0000-4000-8000-000000000001', 't', 2)$$,
  '23514', null, 'risco 2 sem combinados rejeitado');
select throws_ok($$insert into public.evolucao (paciente_id, temas, risco, combinados) values ('9a000000-0000-4000-8000-000000000001', 't', 2, '   ')$$,
  '23514', null, 'risco 2 com combinados em branco rejeitado');
select lives_ok($$insert into public.evolucao (paciente_id, temas, risco, combinados) values ('9a000000-0000-4000-8000-000000000001', 'recente', 2, 'contato com responsável hoje')$$,
  'risco 2 com combinados aceito');
select throws_ok($$insert into public.evolucao (paciente_id, temas, risco, criado_em) values ('9a000000-0000-4000-8000-000000000001', 't', 0, '2099-01-01')$$,
  '42501', null, 'cliente não define criado_em');
with u as (update public.evolucao set intervencoes = 'editada' where temas = 'recente' returning 1) select is(count(*)::int, 1, 'evolução editável nas 24 h') from u;
with u as (update public.evolucao set temas = 'editada' where id = 'e0000000-0000-4000-8000-000000000001' returning 1) select is(count(*)::int, 0, 'evolução não editável depois de 24 h') from u;
select throws_ok($$delete from public.evolucao where temas = 'recente'$$, '42501', null, 'evolução não se apaga');
select lives_ok($$insert into public.evolucao (paciente_id, temas, risco, retifica_id) values ('9a000000-0000-4000-8000-000000000001', 'corrigida', 0, 'e0000000-0000-4000-8000-000000000001')$$,
  'retificação = nova evolução com retifica_id');
select throws_ok($$delete from public.evolucao_objetivo where evolucao_id = 'e0000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'desvincular objetivo depois de 24 h rejeitado');
insert into public.evolucao_objetivo (evolucao_id, objetivo_id) select id, '0b000000-0000-4000-8000-000000000001' from public.evolucao where temas = 'recente';
select lives_ok($$delete from public.evolucao_objetivo where evolucao_id = (select id from public.evolucao where temas = 'recente')$$,
  'desvincular objetivo nas 24 h aceito');

-- sessão passada: pendente e não informada até ter evolução
insert into public.sessao (id, paciente_id, data, inicio) values
  ('5e000000-0000-4000-8000-000000000002', '9a000000-0000-4000-8000-000000000001', '2020-01-06', '10:00'),
  ('5e000000-0000-4000-8000-000000000003', '9a000000-0000-4000-8000-000000000001', '2020-01-07', '10:00');
select results_eq($$select id, fim from public.sessao_pendente order by data$$,
  $$values ('5e000000-0000-4000-8000-000000000002'::uuid, '10:50'::time), ('5e000000-0000-4000-8000-000000000003'::uuid, '10:50'::time)$$,
  'sessao_pendente lista sessões passadas sem evolução');
select results_eq($$select previstas, presentes, nao_informadas, percentual from public.frequencia_semanal where semana = '2020-01-06'$$,
  $$values (0, 0, 2, null::int)$$, 'frequência não conta sessão sem marcação');
insert into public.evolucao (paciente_id, sessao_id, data, temas, risco) values
  ('9a000000-0000-4000-8000-000000000001', '5e000000-0000-4000-8000-000000000002', '2020-01-06', 't', 0);
update public.sessao set status = 'falta' where id = '5e000000-0000-4000-8000-000000000003';
select is((select status from public.sessao where id = '5e000000-0000-4000-8000-000000000002'), 'realizada', 'evolução marca sessão como realizada');
select is((select count(*)::int from public.sessao_pendente), 0, 'sessao_pendente vazia após evolução e falta');
select results_eq($$select previstas, presentes, nao_informadas, percentual from public.frequencia_semanal where semana = '2020-01-06'$$,
  $$values (2, 1, 0, 50)$$, 'frequência conta presença e falta informadas');
select throws_ok($$insert into public.evolucao (paciente_id, sessao_id, temas, risco) values ('9a000000-0000-4000-8000-000000000002', '5e000000-0000-4000-8000-000000000001', 't', 0)$$,
  '23503', null, 'evolução não aponta para sessão de outro paciente');

-- objetivo
update public.objetivo set status = 'alcancado' where id = '0b000000-0000-4000-8000-000000000001';
select isnt((select alcancado_em from public.objetivo where id = '0b000000-0000-4000-8000-000000000001'), null, 'alcancado_em preenchido');
select throws_ok($$delete from public.objetivo where id = '0b000000-0000-4000-8000-000000000001'$$, '42501', null, 'objetivo não se apaga');

-- ------------------------------------------------------------- aplicação
select throws_ok($$insert into public.aplicacao (paciente_id, instrumento_codigo, pontuacao) values ('9a000000-0000-4000-8000-000000000001', 'SCARED', 10)$$,
  '42501', null, 'aplicação não se grava direto, só pela RPC');
select throws_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000001', p_instrumento_codigo => 'PHQ-A', p_data => '2030-01-07', p_pontuacao => 10::smallint)$$,
  '23514', null, 'PHQ-A sem item9 rejeitado');
select throws_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000001', p_instrumento_codigo => 'SCARED', p_data => '2030-01-07', p_pontuacao => 10::smallint, p_item9 => 0::smallint)$$,
  '23514', null, 'item9 fora do PHQ-A rejeitado');
select lives_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000001', p_instrumento_codigo => 'PHQ-A', p_data => '2030-01-07', p_pontuacao => 10::smallint, p_item9 => 1::smallint)$$,
  'PHQ-A com item9 aceito');
select throws_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000001', p_instrumento_codigo => 'SCARED', p_data => '2030-01-07', p_pontuacao => 83::smallint)$$,
  'P0001', null, 'pontuação acima do máximo rejeitada');
select throws_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000001', p_instrumento_codigo => 'SOCIALLY_SAVVY', p_data => '2030-01-07', p_dominios => '{10,0,0,0,0,0,0}')$$,
  'P0001', null, 'contagem de domínio acima do máximo rejeitada');
select throws_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000001', p_instrumento_codigo => 'SOCIALLY_SAVVY', p_data => '2030-01-07', p_dominios => '{1,2}')$$,
  'P0001', null, 'domínios incompletos rejeitados');
select lives_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000001', p_instrumento_codigo => 'SOCIALLY_SAVVY', p_data => '2030-01-07', p_dominios => '{9,24,18,6,24,23,6}')$$,
  'registrar_aplicacao com todos os domínios');
select results_eq($$select a.pontuacao::int, count(d.*)::int from public.aplicacao a join public.aplicacao_dominio d on d.aplicacao_id = a.id
                    where a.instrumento_codigo = 'SOCIALLY_SAVVY' group by a.pontuacao$$,
  $$values (110, 7)$$, 'Socially Savvy: pontuação = soma dos 7 domínios gravados');
select throws_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000001', p_instrumento_codigo => 'SCARED', p_data => '2030-01-07', p_pontuacao => 10::smallint,
                     p_foto_path => 'c1000000-0000-4000-8000-000000000001/a1000000-0000-4000-8000-000000000001/9a000000-0000-4000-8000-000000000001/f.jpg')$$,
  'P0001', 'Sem consentimento do responsável para registrar foto.', 'foto sem consentimento registro_foto rejeitada');
select lives_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000002', p_instrumento_codigo => 'SCARED', p_data => '2030-01-07', p_pontuacao => 10::smallint,
                     p_foto_path => 'c1000000-0000-4000-8000-000000000001/a1000000-0000-4000-8000-000000000001/9a000000-0000-4000-8000-000000000002/f.jpg')$$,
  'foto com consentimento registro_foto aceita');
select throws_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000002', p_instrumento_codigo => 'SCARED', p_data => '2030-01-07', p_pontuacao => 10::smallint,
                     p_foto_path => 'outra/pasta/f.jpg')$$,
  '23514', null, 'foto_path fora do próprio escopo rejeitado');
select throws_ok($$delete from public.aplicacao$$, '42501', null, 'aplicação não se apaga');
select throws_ok($$update public.aplicacao set pontuacao = 0$$, '42501', null, 'aplicação não se altera');

-- ----------------------------------------------------------- criar_paciente
select lives_ok($$select public.criar_paciente(p_nome => 'Nova', p_nascimento => null, p_escola => null, p_queixa => 'q',
                    p_resp_nome => 'Mãe', p_resp_parentesco => 'mãe', p_resp_telefone => null,
                    p_consent_versao => 'termo-v1', p_consent_canal => 'digital', p_consent_foto => true)$$,
  'criar_paciente');
select results_eq($$select c.finalidade from public.paciente p join public.responsavel r on r.paciente_id = p.id and r.principal
                    join public.consentimento c on c.responsavel_id = r.id where p.nome = 'Nova' order by 1$$,
  $$values ('registro_foto'), ('tratamento')$$, 'criar_paciente grava responsável principal + consentimentos');

-- ---------------------------------------------------------------- storage
select lives_ok($$insert into storage.objects (bucket_id, name) values ('aplicacao-foto', 'c1000000-0000-4000-8000-000000000001/a1000000-0000-4000-8000-000000000001/9a000000-0000-4000-8000-000000000002/g.jpg')$$,
  'upload na própria pasta, paciente com consentimento de foto');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('aplicacao-foto', 'c1000000-0000-4000-8000-000000000001/b1000000-0000-4000-8000-000000000001/9a000000-0000-4000-8000-000000000002/f.jpg')$$,
  '42501', null, 'upload na pasta de outra terapeuta rejeitado');

-- ------------------------------------------------------------- auditoria
update public.paciente set queixa = 'SEGREDO-CLINICO' where id = '9a000000-0000-4000-8000-000000000001';
reset role;
select ok((select campos @> array['queixa'] from private.auditoria where tabela = 'paciente' and operacao = 'UPDATE'
           and registro_id = '9a000000-0000-4000-8000-000000000001'),
  'auditoria registra nomes das colunas alteradas');
select is((select count(*)::int from private.auditoria a where to_jsonb(a)::text like '%SEGREDO-CLINICO%'), 0,
  'auditoria não guarda valores');
select results_eq($$select usuario_id, papel_bd from private.auditoria where tabela = 'paciente' and operacao = 'UPDATE'$$,
  $$values ('a1000000-0000-4000-8000-000000000001'::uuid, 'authenticated')$$, 'auditoria registra quem alterou e com que papel');

-- apagar_paciente
select set_config('t.novo', public.criar_paciente('Engano', null, 'e', 'q', 'R', 'mãe', '11999999999', 'v1', 'digital', true)::text, true);
select count(*) from public.agendar_sessoes(p_paciente_id => current_setting('t.novo')::uuid, p_data => '2031-03-03', p_inicio => '08:00', p_quantidade => 2::smallint);
select lives_ok(format('select public.apagar_paciente(%L)', current_setting('t.novo')), 'apaga paciente sem registro clínico');
select is((select count(*)::int from public.paciente where id = current_setting('t.novo')::uuid)
        + (select count(*)::int from public.sessao where paciente_id = current_setting('t.novo')::uuid), 0, 'paciente e sessões agendadas somem');
select throws_ok($$select public.apagar_paciente('9a000000-0000-4000-8000-000000000001')$$, 'P0001', null, 'com registro clínico não apaga');
select throws_ok($$select public.apagar_paciente('9a000000-0000-4000-8000-0000000000ff')$$, '42501', null, 'fora do escopo não apaga');

select * from finish();
rollback;
