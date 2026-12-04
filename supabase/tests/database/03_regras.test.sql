-- Regras de agenda, evolução, aplicação, RPCs, storage, views e auditoria (como terapeuta A, aal2).
begin;
create extension if not exists pgtap with schema extensions;
grant execute on all functions in schema extensions to authenticated;
select plan(42);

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

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","clinica_id":"c1000000-0000-4000-8000-000000000001","papel":"terapeuta"}', true);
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

-- agendar_sessoes
select is((select count(*)::int from public.agendar_sessoes('{"paciente_id":"9a000000-0000-4000-8000-000000000001","data":"2030-02-04","inicio":"09:00","nota":"recorrente"}', 3)),
  3, 'agendar_sessoes cria N semanas');
select is((select array_agg(data order by data) from public.sessao where nota = 'recorrente'),
  array['2030-02-04', '2030-02-11', '2030-02-18']::date[], 'semanas consecutivas no mesmo dia');
select throws_ok($$select public.agendar_sessoes('{"paciente_id":"9a000000-0000-4000-8000-000000000002","data":"2030-01-28","inicio":"09:30","nota":"conflito"}', 3)$$,
  '23P01', null, 'agendar_sessoes falha inteira se uma semana sobrepõe');
select is((select count(*)::int from public.sessao where nota = 'conflito'), 0, 'nenhuma sessão criada após o conflito');
select throws_ok($$select public.agendar_sessoes('{"paciente_id":"9a000000-0000-4000-8000-000000000001","data":"2030-03-04","inicio":"09:00"}', 0)$$,
  'P0001', null, 'agendar_sessoes exige 1..52 semanas');

-- -------------------------------------------------------------- evolução
select throws_ok($$insert into public.evolucao (paciente_id, temas, risco) values ('9a000000-0000-4000-8000-000000000001', 't', 2)$$,
  '23514', null, 'risco 2 sem combinados rejeitado');
select throws_ok($$insert into public.evolucao (paciente_id, temas, risco, combinados) values ('9a000000-0000-4000-8000-000000000001', 't', 2, '   ')$$,
  '23514', null, 'risco 2 com combinados em branco rejeitado');
select lives_ok($$insert into public.evolucao (paciente_id, temas, risco, combinados) values ('9a000000-0000-4000-8000-000000000001', 't', 2, 'contato com responsável hoje')$$,
  'risco 2 com combinados aceito');

-- sessão passada sem evolução aparece em sessao_pendente; com evolução vira realizada e sai
insert into public.sessao (id, paciente_id, data, inicio) values
  ('5e000000-0000-4000-8000-000000000002', '9a000000-0000-4000-8000-000000000001', '2020-01-06', '10:00');
select results_eq($$select id, fim from public.sessao_pendente$$,
  $$values ('5e000000-0000-4000-8000-000000000002'::uuid, '10:50'::time)$$, 'sessao_pendente lista sessão passada sem evolução');
select results_eq($$select previstas, presentes, percentual from public.frequencia_semanal where semana = '2020-01-06'$$,
  $$values (1, 0, 0)$$, 'frequencia_semanal antes da evolução');
insert into public.evolucao (paciente_id, sessao_id, data, temas, risco) values
  ('9a000000-0000-4000-8000-000000000001', '5e000000-0000-4000-8000-000000000002', '2020-01-06', 't', 0);
select is((select status from public.sessao where id = '5e000000-0000-4000-8000-000000000002'), 'realizada', 'evolução marca sessão como realizada');
select is((select count(*)::int from public.sessao_pendente), 0, 'sessao_pendente vazia após evolução');
select results_eq($$select previstas, presentes, percentual from public.frequencia_semanal where semana = '2020-01-06'$$,
  $$values (1, 1, 100)$$, 'frequencia_semanal depois da evolução');
select throws_ok($$insert into public.evolucao (paciente_id, sessao_id, temas, risco) values ('9a000000-0000-4000-8000-000000000002', '5e000000-0000-4000-8000-000000000001', 't', 0)$$,
  '23503', null, 'evolução não aponta para sessão de outro paciente');

-- objetivo
insert into public.objetivo (id, paciente_id, texto) values ('0b000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000001', 'o');
update public.objetivo set status = 'alcancado' where id = '0b000000-0000-4000-8000-000000000001';
select isnt((select alcancado_em from public.objetivo where id = '0b000000-0000-4000-8000-000000000001'), null, 'alcancado_em preenchido');

-- ------------------------------------------------------------- aplicação
select throws_ok($$insert into public.aplicacao (paciente_id, instrumento_codigo, pontuacao) values ('9a000000-0000-4000-8000-000000000001', 'PHQ-A', 10)$$,
  '23514', null, 'PHQ-A sem item9 rejeitado');
select throws_ok($$insert into public.aplicacao (paciente_id, instrumento_codigo, pontuacao, item9) values ('9a000000-0000-4000-8000-000000000001', 'SCARED', 10, 0)$$,
  '23514', null, 'item9 fora do PHQ-A rejeitado');
select lives_ok($$insert into public.aplicacao (paciente_id, instrumento_codigo, pontuacao, item9) values ('9a000000-0000-4000-8000-000000000001', 'PHQ-A', 10, 1)$$,
  'PHQ-A com item9 aceito');
select lives_ok($$select public.registrar_aplicacao('{"paciente_id":"9a000000-0000-4000-8000-000000000001","instrumento_codigo":"SCARED","pontuacao":12,"dominios":null}')$$,
  'registrar_aplicacao aceita dominios null em instrumento sem domínios');
select throws_ok($$insert into public.aplicacao (paciente_id, instrumento_codigo, pontuacao) values ('9a000000-0000-4000-8000-000000000001', 'SCARED', 83)$$,
  'P0001', null, 'pontuação acima do máximo rejeitada');
select throws_ok($$insert into public.aplicacao (paciente_id, instrumento_codigo, pontuacao, foto_path) values ('9a000000-0000-4000-8000-000000000001', 'SCARED', 10, 'outra/pasta/x.jpg')$$,
  '23514', null, 'foto_path fora do próprio escopo rejeitado');
select throws_ok($$select public.registrar_aplicacao('{"paciente_id":"9a000000-0000-4000-8000-000000000001","instrumento_codigo":"SOCIALLY_SAVVY","dominios":[10,0,0,0,0,0,0]}')$$,
  'P0001', null, 'contagem de domínio acima do máximo rejeitada');
select throws_ok($$select public.registrar_aplicacao('{"paciente_id":"9a000000-0000-4000-8000-000000000001","instrumento_codigo":"SOCIALLY_SAVVY","dominios":[1,2]}')$$,
  'P0001', null, 'domínios incompletos rejeitados');
select lives_ok($$select public.registrar_aplicacao('{"paciente_id":"9a000000-0000-4000-8000-000000000001","instrumento_codigo":"SOCIALLY_SAVVY","dominios":[9,24,18,6,24,23,6]}')$$,
  'registrar_aplicacao com todos os domínios');
select results_eq($$select a.pontuacao::int, count(d.*)::int from public.aplicacao a join public.aplicacao_dominio d on d.aplicacao_id = a.id
                    where a.instrumento_codigo = 'SOCIALLY_SAVVY' group by a.pontuacao$$,
  $$values (110, 7)$$, 'Socially Savvy: pontuação = soma dos 7 domínios gravados');

-- ----------------------------------------------------------- criar_paciente
select lives_ok($$select public.criar_paciente('{"nome":"Nova","queixa":"q","responsavel":{"nome":"Mãe","parentesco":"mãe"},"consentimento":{"versao_texto":"termo-v1","canal":"digital"}}')$$,
  'criar_paciente');
select is((select count(*)::int from public.paciente p join public.responsavel r on r.paciente_id = p.id and r.principal
           join public.consentimento c on c.responsavel_id = r.id and c.finalidade = 'tratamento' where p.nome = 'Nova'),
  1, 'criar_paciente grava paciente + responsável principal + consentimento');

-- ---------------------------------------------------------------- storage
select lives_ok($$insert into storage.objects (bucket_id, name) values ('aplicacao-foto', 'c1000000-0000-4000-8000-000000000001/a1000000-0000-4000-8000-000000000001/f.jpg')$$,
  'upload na própria pasta');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('aplicacao-foto', 'c1000000-0000-4000-8000-000000000001/b1000000-0000-4000-8000-000000000001/f.jpg')$$,
  '42501', null, 'upload na pasta de outra terapeuta rejeitado');

-- ------------------------------------------------------------- auditoria
update public.paciente set queixa = 'SEGREDO-CLINICO' where id = '9a000000-0000-4000-8000-000000000001';
reset role;
select ok((select campos @> array['queixa'] from private.auditoria where tabela = 'paciente' and operacao = 'UPDATE'
           and registro_id = '9a000000-0000-4000-8000-000000000001'),
  'auditoria registra nomes das colunas alteradas');
select is((select count(*)::int from private.auditoria a where to_jsonb(a)::text like '%SEGREDO-CLINICO%'), 0,
  'auditoria não guarda valores');
select is((select usuario_id from private.auditoria where tabela = 'paciente' and operacao = 'UPDATE' limit 1),
  'a1000000-0000-4000-8000-000000000001'::uuid, 'auditoria registra quem alterou');

select * from finish();
rollback;
