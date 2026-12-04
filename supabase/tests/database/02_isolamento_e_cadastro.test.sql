-- Isolamento terapeuta A×B e clínica X×Y, admin, aal1, anon, regras de membro/convite e hooks.
-- Clínica X: terapeutas A e B, admin ADM. Clínica Y: terapeuta C.
begin;
create extension if not exists pgtap with schema extensions;
grant execute on all functions in schema extensions to authenticated, anon;
select plan(44);

insert into public.clinica (id, nome) values
  ('c1000000-0000-4000-8000-000000000001', 'Clínica X'),
  ('c2000000-0000-4000-8000-000000000002', 'Clínica Y');
insert into public.convite (clinica_id, email, papel, criado_por) values
  ('c1000000-0000-4000-8000-000000000001', 'a@x.test', 'terapeuta', null),
  ('c1000000-0000-4000-8000-000000000001', 'b@x.test', 'terapeuta', null),
  ('c1000000-0000-4000-8000-000000000001', 'adm@x.test', 'admin', null),
  ('c2000000-0000-4000-8000-000000000002', 'c@y.test', 'terapeuta', null);
insert into auth.users (id, email, raw_user_meta_data) values
  ('a1000000-0000-4000-8000-000000000001', 'a@x.test', '{"nome":"Terapeuta A"}'),
  ('b1000000-0000-4000-8000-000000000001', 'b@x.test', '{"nome":"Terapeuta B"}'),
  ('ad000000-0000-4000-8000-000000000001', 'adm@x.test', '{"nome":"Admin"}'),
  ('cc000000-0000-4000-8000-000000000001', 'c@y.test', '{"nome":"Terapeuta C"}');
insert into public.paciente (id, clinica_id, terapeuta_id, nome, queixa) values
  ('9a000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Paciente de A', 'q'),
  ('9b000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'Paciente de B', 'q'),
  ('9c000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000002', 'cc000000-0000-4000-8000-000000000001', 'Paciente de C', 'q');

-- ------------------------------------------------------- trigger de cadastro
select is((select count(*)::int from public.membro where clinica_id = 'c1000000-0000-4000-8000-000000000001'), 3,
  'cadastro com convite cria membro');
select is((select papel from public.membro where usuario_id = 'ad000000-0000-4000-8000-000000000001'), 'admin',
  'membro herda papel do convite');
select is((select nome_exibicao from public.membro where usuario_id = 'a1000000-0000-4000-8000-000000000001'), 'Terapeuta A',
  'nome_exibicao vem de user_metadata.nome');
select is((select count(*)::int from public.convite where usado_em is null), 0, 'convites marcados como usados');
select throws_ok($$insert into auth.users (id, email) values (gen_random_uuid(), 'sem-convite@x.test')$$,
  '42501', null, 'cadastro sem convite falha no trigger');

-- ---------------------------------------------------------------- hooks
-- (postgres não pode assumir supabase_auth_admin; os grants dele estão em 01_privilegios)
insert into public.convite (clinica_id, email, papel, criado_por, expira_em) values
  ('c1000000-0000-4000-8000-000000000001', 'valido@x.test', 'terapeuta', null, now() + interval '1 day'),
  ('c1000000-0000-4000-8000-000000000001', 'expirado@x.test', 'terapeuta', null, now() - interval '1 second');
select is(private.before_user_created_hook('{"user":{"email":"Valido@X.test"}}'), '{}'::jsonb,
  'hook aceita convite válido (sem diferenciar maiúsculas)');
select ok(private.before_user_created_hook('{"user":{"email":"ninguem@x.test"}}') ? 'error', 'hook rejeita e-mail sem convite');
select ok(private.before_user_created_hook('{"user":{"email":"expirado@x.test"}}') ? 'error', 'hook rejeita convite expirado');
select ok(private.before_user_created_hook('{"user":{"email":"a@x.test"}}') ? 'error', 'hook rejeita convite usado');
select is(private.before_user_created_hook('{"user":{"email":"ninguem@x.test"}}') -> 'error' ->> 'message',
          private.before_user_created_hook('{"user":{"email":"a@x.test"}}') -> 'error' ->> 'message',
  'mensagem de rejeição é a mesma em todos os casos');
select is(
  private.custom_access_token_hook('{"user_id":"a1000000-0000-4000-8000-000000000001","claims":{"aal":"aal2","sub":"a1000000-0000-4000-8000-000000000001"}}') -> 'claims',
  '{"aal":"aal2","sub":"a1000000-0000-4000-8000-000000000001","clinica_id":"c1000000-0000-4000-8000-000000000001","papel":"terapeuta"}'::jsonb,
  'token hook acrescenta clinica_id e papel e preserva as demais claims');
update public.membro set ativo = false where usuario_id = 'b1000000-0000-4000-8000-000000000001';
select ok(not (private.custom_access_token_hook('{"user_id":"b1000000-0000-4000-8000-000000000001","claims":{"clinica_id":"forjado","papel":"admin"}}') -> 'claims' ?| array['clinica_id', 'papel']),
  'membro inativo fica sem clinica_id/papel');
update public.membro set ativo = true where usuario_id = 'b1000000-0000-4000-8000-000000000001';

-- --------------------------------------------------------- terapeuta A (aal2)
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","clinica_id":"c1000000-0000-4000-8000-000000000001","papel":"terapeuta"}', true);
set local role authenticated;
select results_eq('select id from public.paciente', $$values ('9a000000-0000-4000-8000-000000000001'::uuid)$$,
  'A vê só o próprio paciente');
with u as (update public.paciente set nome = 'x' where id = '9b000000-0000-4000-8000-000000000001' returning 1) select is(count(*)::int, 0, 'A não altera paciente de B') from u;
with d as (delete from public.paciente where id = '9b000000-0000-4000-8000-000000000001' returning 1) select is(count(*)::int, 0, 'A não apaga paciente de B') from d;
select throws_ok($$insert into public.paciente (terapeuta_id, nome, queixa) values ('b1000000-0000-4000-8000-000000000001', 'n', 'q')$$,
  '42501', null, 'A não cria paciente em nome de B');
select throws_ok($$insert into public.paciente (clinica_id, nome, queixa) values ('c2000000-0000-4000-8000-000000000002', 'n', 'q')$$,
  '42501', null, 'A não cria paciente em outra clínica');
select throws_ok($$update public.paciente set terapeuta_id = 'b1000000-0000-4000-8000-000000000001' where id = '9a000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'A não transfere paciente para B');
select throws_ok($$insert into public.responsavel (paciente_id, nome, parentesco) values ('9b000000-0000-4000-8000-000000000001', 'n', 'mãe')$$,
  '23503', null, 'FK de escopo impede filha apontando para paciente de B');
select lives_ok($$insert into public.paciente (nome, queixa) values ('Novo de A', 'q')$$, 'A cria paciente sem enviar escopo');
select is((select terapeuta_id from public.paciente where nome = 'Novo de A'), 'a1000000-0000-4000-8000-000000000001'::uuid,
  'escopo preenchido pelo JWT');
select results_eq('select id from public.clinica', $$values ('c1000000-0000-4000-8000-000000000001'::uuid)$$, 'A vê só a própria clínica');
select is((select count(*)::int from public.membro), 3, 'A vê membros da própria clínica');
select is((select count(*)::int from public.convite), 0, 'terapeuta não vê convites');
select throws_ok($$insert into public.convite (email) values ('z@x.test')$$, '42501', null, 'terapeuta não convida');
select lives_ok($$update public.membro set nome_exibicao = 'A Renomeada' where usuario_id = 'a1000000-0000-4000-8000-000000000001'$$,
  'membro altera o próprio nome');
select throws_ok($$update public.membro set papel = 'admin' where usuario_id = 'a1000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'terapeuta não se promove a admin');
with u as (update public.membro set nome_exibicao = 'x' where usuario_id = 'b1000000-0000-4000-8000-000000000001' returning 1) select is(count(*)::int, 0, 'terapeuta não altera outro membro') from u;
select throws_ok($$update public.membro set clinica_id = 'c2000000-0000-4000-8000-000000000002' where usuario_id = 'a1000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'ninguém troca clinica_id de membro');
reset role;

-- --------------------------------------------------------- admin de X (aal2)
select set_config('request.jwt.claims', '{"sub":"ad000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","clinica_id":"c1000000-0000-4000-8000-000000000001","papel":"admin"}', true);
set local role authenticated;
select is((select count(*)::int from public.paciente), 0, 'admin não vê pacientes das terapeutas');
select is((select count(*)::int from public.convite), 5, 'admin vê convites da própria clínica');
select lives_ok($$insert into public.convite (email) values ('nova@x.test')$$, 'admin convida');
select is((select criado_por from public.convite where email = 'nova@x.test'), 'ad000000-0000-4000-8000-000000000001'::uuid,
  'convite registra quem criou');
select lives_ok($$update public.membro set ativo = false where usuario_id = 'b1000000-0000-4000-8000-000000000001'$$, 'admin desativa membro');
select throws_ok($$update public.membro set papel = 'terapeuta' where usuario_id = 'ad000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'admin não altera o próprio papel');
select throws_ok($$update public.membro set nome_exibicao = 'x' where usuario_id = 'a1000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'admin não altera nome de outro membro');
reset role;

-- --------------------------------------------------------- terapeuta C, clínica Y
select set_config('request.jwt.claims', '{"sub":"cc000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","clinica_id":"c2000000-0000-4000-8000-000000000002","papel":"admin"}', true);
set local role authenticated;
select results_eq('select id from public.paciente', $$values ('9c000000-0000-4000-8000-000000000001'::uuid)$$, 'C vê só o próprio paciente');
select is((select count(*)::int from public.membro where clinica_id = 'c1000000-0000-4000-8000-000000000001'), 0, 'C não vê membros de X');
select is((select count(*)::int from public.convite where clinica_id = 'c1000000-0000-4000-8000-000000000001'), 0, 'admin de Y não vê convites de X');
reset role;

-- --------------------------------------------------------- aal1, sem membro, anon
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","clinica_id":"c1000000-0000-4000-8000-000000000001","papel":"terapeuta"}', true);
set local role authenticated;
select is((select count(*)::int from public.paciente) + (select count(*)::int from public.membro) + (select count(*)::int from public.clinica)
          + (select count(*)::int from public.instrumento), 0, 'aal1 recebe 0 linhas');
select throws_ok($$insert into public.paciente (nome, queixa) values ('n', 'q')$$, '42501', null, 'aal1 não grava');
reset role;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.paciente), 0, 'sem claims de membro: 0 linhas');
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok('select 1 from public.paciente', '42501', null, 'anon bloqueado em paciente');
select throws_ok($$select public.criar_paciente('{}')$$, '42501', null, 'anon não executa RPC');
reset role;

select * from finish();
rollback;
