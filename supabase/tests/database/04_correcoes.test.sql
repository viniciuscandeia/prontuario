-- Correções da revisão: foto (consentimento, sem sobrescrever/apagar ligada), revogação definitiva,
-- retificação única e do mesmo paciente, vínculo de objetivo, horário, grants de coluna e os
-- caminhos de escrita do front (api.ts) como authenticated.
begin;
create extension if not exists pgtap with schema extensions;
grant execute on all functions in schema extensions to authenticated;
select plan(43);

insert into public.clinica (id, nome) values ('c1000000-0000-4000-8000-000000000001', 'Clínica X');
insert into public.convite (clinica_id, email, papel, criado_por) values
  ('c1000000-0000-4000-8000-000000000001', 'a@x.test', 'terapeuta', null);
insert into public.convite (clinica_id, email, papel, criado_por) values
  ('c1000000-0000-4000-8000-000000000001', 'adm@x.test', 'admin', null),
  ('c1000000-0000-4000-8000-000000000001', 'b@x.test', 'terapeuta', null);
insert into auth.users (id, email) values
  ('a1000000-0000-4000-8000-000000000001', 'a@x.test'),
  ('ad000000-0000-4000-8000-000000000001', 'adm@x.test'),
  ('b1000000-0000-4000-8000-000000000001', 'b@x.test');
insert into public.paciente (id, clinica_id, terapeuta_id, nome, queixa) values
  ('9a000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'P1', 'q'),
  ('9a000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'P2', 'q');
insert into public.responsavel (id, clinica_id, terapeuta_id, paciente_id, nome, parentesco, principal) values
  ('7e000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000001', 'Pai', 'pai', true),
  ('7e000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000002', 'Mãe', 'mãe', true);
-- foto autorizada só para P2
insert into public.consentimento (id, clinica_id, terapeuta_id, paciente_id, responsavel_id, finalidade, versao_texto, canal) values
  ('c0000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000002', '7e000000-0000-4000-8000-000000000002', 'registro_foto', 'v1', 'digital');
insert into public.objetivo (id, clinica_id, terapeuta_id, paciente_id, texto) values
  ('0b000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000001', 'o1'),
  ('0b000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000002', 'o2');
insert into public.evolucao (id, clinica_id, terapeuta_id, paciente_id, temas, risco, criado_em) values
  ('e0000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000001', 'antiga P1', 0, now() - interval '25 hours'),
  ('e0000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000002', 'antiga P2', 0, now() - interval '25 hours');

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","clinica_id":"c1000000-0000-4000-8000-000000000001","papel":"terapeuta"}', true);
set local role authenticated;

-- ------------------------------------------------------------------- foto
select throws_ok($$insert into storage.objects (bucket_id, name) values ('aplicacao-foto', 'c1000000-0000-4000-8000-000000000001/a1000000-0000-4000-8000-000000000001/9a000000-0000-4000-8000-000000000001/x.jpg')$$,
  '42501', null, 'upload sem consentimento de foto do paciente rejeitado');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('aplicacao-foto', 'c1000000-0000-4000-8000-000000000001/a1000000-0000-4000-8000-000000000001/x.jpg')$$,
  '42501', null, 'upload fora da pasta de paciente rejeitado');
select lives_ok($$insert into storage.objects (bucket_id, name) values
  ('aplicacao-foto', 'c1000000-0000-4000-8000-000000000001/a1000000-0000-4000-8000-000000000001/9a000000-0000-4000-8000-000000000002/ligada.jpg'),
  ('aplicacao-foto', 'c1000000-0000-4000-8000-000000000001/a1000000-0000-4000-8000-000000000001/9a000000-0000-4000-8000-000000000002/solta.jpg')$$,
  'upload com consentimento aceito');
select lives_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000002', p_instrumento_codigo => 'SCARED', p_data => '2030-01-07', p_pontuacao => 10::smallint,
                     p_foto_path => 'c1000000-0000-4000-8000-000000000001/a1000000-0000-4000-8000-000000000001/9a000000-0000-4000-8000-000000000002/ligada.jpg')$$,
  'aplicação liga a foto');
-- P1 também autoriza foto: assim quem recusa é a constraint do caminho, não a checagem de consentimento
insert into public.consentimento (paciente_id, responsavel_id, finalidade, versao_texto, canal)
  values ('9a000000-0000-4000-8000-000000000001', '7e000000-0000-4000-8000-000000000001', 'registro_foto', 'v1', 'digital');
select throws_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000001', p_instrumento_codigo => 'SCARED', p_data => '2030-01-07', p_pontuacao => 10::smallint,
                     p_foto_path => 'c1000000-0000-4000-8000-000000000001/a1000000-0000-4000-8000-000000000001/9a000000-0000-4000-8000-000000000002/solta.jpg')$$,
  '23514', null, 'foto da pasta de outro paciente não liga (ck_aplicacao_foto_path)');
set local storage.allow_delete_query = 'true';
select lives_ok($$delete from storage.objects where name like '%/ligada.jpg'$$, 'delete da foto ligada não falha...');
select is((select count(*)::int from storage.objects where name like '%/ligada.jpg'), 1, '...mas não apaga (RLS)');
select lives_ok($$delete from storage.objects where name like '%/solta.jpg'$$, 'delete de foto solta');
select is((select count(*)::int from storage.objects where name like '%/solta.jpg'), 0, 'foto solta apagada');
select lives_ok($$update storage.objects set name = name where name like '%/ligada.jpg'$$, 'update de foto não falha...');
reset role;
select is((select count(*)::int from storage.objects where name like '%/ligada.jpg' and updated_at > created_at), 0, '...mas não sobrescreve (sem política de update)');
set local role authenticated;

-- ---------------------------------------------------------- consentimento
select lives_ok($$update public.consentimento set revogado_em = '2000-01-01' where id = 'c0000000-0000-4000-8000-000000000002'$$, 'revoga consentimento');
select ok((select revogado_em > now() - interval '1 minute' from public.consentimento where id = 'c0000000-0000-4000-8000-000000000002'),
  'data da revogação é a do servidor');
select throws_ok($$update public.consentimento set revogado_em = null where id = 'c0000000-0000-4000-8000-000000000002'$$,
  'P0001', null, 'revogação não se desfaz');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('aplicacao-foto', 'c1000000-0000-4000-8000-000000000001/a1000000-0000-4000-8000-000000000001/9a000000-0000-4000-8000-000000000002/depois.jpg')$$,
  '42501', null, 'upload depois da revogação rejeitado');
select lives_ok($$insert into public.consentimento (paciente_id, responsavel_id, finalidade, versao_texto, canal)
                  values ('9a000000-0000-4000-8000-000000000002', '7e000000-0000-4000-8000-000000000002', 'registro_foto', 'v2', 'digital')$$,
  'nova autorização (autorizarFoto)');
select throws_ok($$insert into public.consentimento (paciente_id, responsavel_id, finalidade, versao_texto, canal, concedido_em)
                  values ('9a000000-0000-4000-8000-000000000002', '7e000000-0000-4000-8000-000000000002', 'tratamento', 'v2', 'digital', '2000-01-01')$$,
  '42501', null, 'concedido_em não vem do cliente');

-- ------------------------------------------------------------- retificação
select lives_ok($$insert into public.evolucao (paciente_id, temas, risco, retifica_id) values
  ('9a000000-0000-4000-8000-000000000001', 'retificada', 0, 'e0000000-0000-4000-8000-000000000001')$$,
  'retifica evolução');
select throws_ok($$insert into public.evolucao (paciente_id, temas, risco, retifica_id) values
  ('9a000000-0000-4000-8000-000000000001', 'de novo', 0, 'e0000000-0000-4000-8000-000000000001')$$,
  '23505', null, 'segunda retificação da mesma evolução rejeitada');
select throws_ok($$insert into public.evolucao (paciente_id, temas, risco, retifica_id) values
  ('9a000000-0000-4000-8000-000000000001', 'cruzada', 0, 'e0000000-0000-4000-8000-000000000002')$$,
  '23503', null, 'retificação de evolução de outro paciente rejeitada');
select throws_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000002', p_instrumento_codigo => 'PHQ-A', p_data => '2030-01-07', p_pontuacao => 3::smallint, p_item9 => 0::smallint,
                     p_retifica_id => (select id from public.aplicacao where instrumento_codigo = 'SCARED'))$$,
  '23503', null, 'retificação de aplicação com outro instrumento rejeitada');
select lives_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000002', p_instrumento_codigo => 'SCARED', p_data => '2030-01-07', p_pontuacao => 12::smallint,
                     p_retifica_id => (select id from public.aplicacao where instrumento_codigo = 'SCARED' and retifica_id is null))$$,
  'retifica aplicação');
select throws_ok($$select public.registrar_aplicacao(p_paciente_id => '9a000000-0000-4000-8000-000000000002', p_instrumento_codigo => 'SCARED', p_data => '2030-01-07', p_pontuacao => 13::smallint,
                     p_retifica_id => (select id from public.aplicacao where instrumento_codigo = 'SCARED' and retifica_id is null))$$,
  '23505', null, 'segunda retificação da mesma aplicação rejeitada');

-- ------------------------------------------------------- vínculo de objetivo
select throws_ok($$insert into public.evolucao_objetivo (evolucao_id, objetivo_id) values ((select id from public.evolucao where temas = 'retificada'), '0b000000-0000-4000-8000-000000000002')$$,
  'P0001', 'O objetivo é de outro paciente.', 'objetivo de outro paciente rejeitado');
select throws_ok($$insert into public.evolucao_objetivo (evolucao_id, objetivo_id) values ('e0000000-0000-4000-8000-000000000001', '0b000000-0000-4000-8000-000000000001')$$,
  'P0001', null, 'vínculo em evolução com mais de 24 h rejeitado');
select lives_ok($$insert into public.evolucao_objetivo (evolucao_id, objetivo_id) values ((select id from public.evolucao where temas = 'retificada'), '0b000000-0000-4000-8000-000000000001')$$,
  'vínculo em evolução recente do mesmo paciente');

-- ----------------------------------------------------------- sessão
select throws_ok($$insert into public.sessao (paciente_id, data, inicio, duracao_min) values ('9a000000-0000-4000-8000-000000000001', '2030-01-08', '23:30', 30)$$,
  '23514', null, '23:30 + 30 min (volta da meia-noite) rejeitado');
select throws_ok($$insert into public.sessao (paciente_id, data, inicio, fuso) values ('9a000000-0000-4000-8000-000000000001', '2030-01-08', '10:00', 'Asia/Tokyo')$$,
  '42501', null, 'fuso não vem do cliente');
reset role;
select throws_ok($$insert into public.sessao (clinica_id, terapeuta_id, paciente_id, data, inicio, fuso) values
  ('c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000001', '2030-01-08', '10:00', 'Asia/Tokyo')$$,
  '23514', null, 'fuso fixo em São Paulo');
set local role authenticated;

-- --------------------------------------- caminhos de escrita do front (api.ts)
select lives_ok($$update public.paciente set nome = 'P1b', nascimento = '2015-01-01', escola = 'E', queixa = 'q2', situacao = 'pausa',
                  situacao_nota = 'férias', pausa_ate = '2030-02-01' where id = '9a000000-0000-4000-8000-000000000001'$$, 'atualizarPaciente');
select lives_ok($$update public.responsavel set nome = 'Pai B', parentesco = 'pai', telefone = '1' where id = '7e000000-0000-4000-8000-000000000001'$$, 'atualizarResponsavel');
select lives_ok($$insert into public.objetivo (paciente_id, texto) values ('9a000000-0000-4000-8000-000000000001', 'novo')$$, 'criarObjetivo');
select lives_ok($$update public.objetivo set status = 'alcancado' where id = '0b000000-0000-4000-8000-000000000001'$$, 'atualizarObjetivo');
select throws_ok($$update public.objetivo set alcancado_em = '2000-01-01' where id = '0b000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'alcancado_em não vem do cliente');
select throws_ok($$update public.paciente set criado_em = '2000-01-01' where id = '9a000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'criado_em não vem do cliente');
select lives_ok($$select public.agendar_sessoes(p_paciente_id => '9a000000-0000-4000-8000-000000000001', p_data => '2030-01-08', p_inicio => '10:00', p_quantidade => 2::smallint)$$,
  'agendarSessoes');
select lives_ok($$update public.sessao set status = 'falta' where data = '2030-01-08'$$, 'atualizarSessao');
select lives_ok($$insert into public.acompanhamento (paciente_id, tipo, instrumento_codigo, previsto_para, descricao)
                  values ('9a000000-0000-4000-8000-000000000001', 'reaplicacao', 'SCARED', '2030-03-01', null)$$, 'criarAcompanhamento');
select lives_ok($$update public.acompanhamento set concluido_em = now()$$, 'concluirAcompanhamento');

-- ------------------------------------------- equipe (atualizarMembro)
update public.membro set ativo = false where usuario_id = 'b1000000-0000-4000-8000-000000000001';
select is((select ativo from public.membro where usuario_id = 'b1000000-0000-4000-8000-000000000001'), true,
  'terapeuta não desativa membro (RLS não acha a linha)');
reset role;
select set_config('request.jwt.claims', '{"sub":"ad000000-0000-4000-8000-000000000001","role":"authenticated","clinica_id":"c1000000-0000-4000-8000-000000000001","papel":"admin"}', true);
set local role authenticated;
select lives_ok($$update public.membro set ativo = false, papel = 'admin' where usuario_id = 'b1000000-0000-4000-8000-000000000001'$$,
  'admin desativa e muda papel de outro membro');
select results_eq($$select ativo, papel from public.membro where usuario_id = 'b1000000-0000-4000-8000-000000000001'$$,
  $$values (false, 'admin'::text)$$, 'mudança gravada');
select throws_ok($$update public.membro set ativo = false where usuario_id = 'ad000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'admin não muda a própria linha');

select * from finish();
rollback;
