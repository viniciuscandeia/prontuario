-- Grants, RLS ligada, prontuário sem delete, search_path fixo e views security_invoker.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- hooks: só supabase_auth_admin executa
select ok(has_function_privilege('supabase_auth_admin', 'private.custom_access_token_hook(jsonb)', 'execute'),
  'supabase_auth_admin executa custom_access_token_hook');
select ok(has_function_privilege('supabase_auth_admin', 'private.before_user_created_hook(jsonb)', 'execute'),
  'supabase_auth_admin executa before_user_created_hook');
select ok(has_schema_privilege('supabase_auth_admin', 'private', 'usage'), 'supabase_auth_admin usa schema private');
select ok(has_table_privilege('supabase_auth_admin', 'public.membro', 'select'), 'supabase_auth_admin lê membro');
select ok(has_table_privilege('supabase_auth_admin', 'public.convite', 'select'), 'supabase_auth_admin lê convite');
select ok(not has_function_privilege('authenticated', 'private.custom_access_token_hook(jsonb)', 'execute')
      and not has_function_privilege('anon', 'private.custom_access_token_hook(jsonb)', 'execute')
      and not has_function_privilege('authenticated', 'private.before_user_created_hook(jsonb)', 'execute')
      and not has_function_privilege('anon', 'private.before_user_created_hook(jsonb)', 'execute'),
  'cliente não executa hooks');
select ok(not has_schema_privilege('authenticated', 'private', 'usage') and not has_schema_privilege('anon', 'private', 'usage'),
  'cliente não usa schema private');

-- anon: nada em public
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'v')
             and has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger')),
  0, 'anon sem privilégio em tabela/view de public');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')),
  0, 'anon não executa função de public/private');

-- authenticated: sem truncate/references/trigger; nada na auditoria
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r'
             and has_table_privilege('authenticated', c.oid, 'truncate,references,trigger')),
  0, 'authenticated sem truncate/references/trigger');
select ok(not has_table_privilege('authenticated', 'private.auditoria', 'select,insert,update,delete'),
  'authenticated sem acesso à auditoria');
select is((select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege('authenticated', c.oid, 'delete')),
  array['convite', 'evolucao_objetivo', 'rascunho_evolucao'], 'delete só em convite, evolucao_objetivo e rascunho');
select ok(not has_table_privilege('authenticated', 'public.aplicacao', 'update')
      and not has_table_privilege('authenticated', 'public.aplicacao_dominio', 'update')
      and not has_column_privilege('authenticated', 'public.consentimento', 'finalidade', 'update')
      and has_column_privilege('authenticated', 'public.consentimento', 'revogado_em', 'update'),
  'aplicação imutável; consentimento só revoga');
select ok(not has_column_privilege('authenticated', 'public.evolucao', 'criado_em', 'insert')
      and not has_column_privilege('authenticated', 'public.evolucao', 'criado_em', 'update')
      and not has_column_privilege('authenticated', 'public.evolucao', 'retifica_id', 'update'),
  'evolução: cliente não mexe em criado_em (janela de 24 h) nem em retifica_id depois');
select ok(not has_column_privilege('authenticated', 'public.membro', 'clinica_id', 'update')
      and not has_column_privilege('authenticated', 'public.convite', 'usado_em', 'insert'),
  'grants de coluna em membro/convite');
select ok(has_function_privilege('authenticated', 'public.criar_paciente(text, date, text, text, text, text, text, text, text, boolean)', 'execute')
      and has_function_privilege('authenticated', 'public.agendar_sessoes(uuid, date, time, smallint, text, text, smallint, text)', 'execute')
      and has_function_privilege('authenticated', 'public.apagar_paciente(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.apagar_paciente(uuid)', 'execute')
      and has_function_privilege('authenticated', 'public.registrar_aplicacao(uuid, text, date, smallint, smallint, smallint[], text, uuid)', 'execute'),
  'authenticated executa RPCs');

-- RLS ligada em toda tabela de public
select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'RLS ligada em toda tabela de public');
select is((select count(*)::int from pg_policies where schemaname in ('public', 'storage') and 'public' = any(roles)),
  0, 'nenhuma política para PUBLIC');

-- funções com search_path fixo; views com security_invoker
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.proconfig is null),
  0, 'toda função de public/private fixa search_path');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'v'
             and not coalesce(c.reloptions @> '{security_invoker=true}', false)),
  0, 'views de public com security_invoker');

select * from finish();
rollback;
