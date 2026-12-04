-- Extensões, schema privado e privilégios padrão.
-- Nada criado daqui em diante fica acessível a anon/authenticated sem grant explícito.

create extension if not exists citext with schema extensions;
create extension if not exists btree_gist with schema extensions;

-- Funções novas não ficam executáveis por PUBLIC (vale para todos os schemas).
alter default privileges revoke execute on functions from public;

-- Supabase concede privilégios padrão a anon/authenticated em public; removemos e
-- cada objeto recebe grant explícito na própria migration.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- Schema não exposto pela Data API: hooks, triggers, auditoria.
create schema private;
revoke all on schema private from public;

-- Trigger genérico de atualizado_em.
create function private.definir_atualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;
