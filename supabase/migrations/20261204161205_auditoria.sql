-- Auditoria append-only: registra o fato (quem, quando, o quê, quais colunas), nunca valores.
-- Fica em private: sem acesso pela Data API e sem grant ao cliente.

create table private.auditoria (
  id          bigint generated always as identity,
  clinica_id  uuid not null,
  tabela      text not null,
  registro_id text not null,
  operacao    text not null,
  usuario_id  uuid,         -- null quando a escrita não vem de usuário (Auth, painel, service_role)
  papel_bd    text not null,  -- papel do banco que escreveu (authenticated, supabase_auth_admin, postgres...)
  em          timestamptz not null default now(),
  campos      text[] not null default '{}',  -- nomes das colunas; NUNCA valores
  constraint pk_auditoria primary key (id),
  constraint ck_auditoria_operacao check (operacao in ('INSERT', 'UPDATE', 'DELETE'))
);
create index ix_auditoria_registro on private.auditoria (tabela, registro_id);
alter table private.auditoria enable row level security;
revoke all on private.auditoria from public, anon, authenticated;

create function private.impedir_alteracao_auditoria()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Auditoria é somente inclusão.';
end;
$$;
create trigger tg_auditoria_somente_inclusao before update or delete on private.auditoria
  for each row execute function private.impedir_alteracao_auditoria();
create trigger tg_auditoria_sem_truncate before truncate on private.auditoria
  for each statement execute function private.impedir_alteracao_auditoria();

-- Argumentos do trigger: colunas da chave (padrão: id).
create function private.auditar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_novo jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_velho jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_linha jsonb := coalesce(v_novo, v_velho);
  v_registro_id text;
  v_campos text[] := '{}';
begin
  if tg_nargs = 0 then
    v_registro_id := v_linha ->> 'id';
  else
    select string_agg(v_linha ->> k.coluna, ':' order by k.ordem) into v_registro_id
    from unnest(tg_argv) with ordinality as k (coluna, ordem);
  end if;

  if tg_op = 'INSERT' then
    select coalesce(array_agg(n.key order by n.key), '{}') into v_campos
    from jsonb_each(v_novo) n
    where n.value <> 'null'::jsonb;
  elsif tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key order by n.key), '{}') into v_campos
    from jsonb_each(v_novo) n
    where n.value is distinct from v_velho -> n.key;
  end if;

  insert into private.auditoria (clinica_id, tabela, registro_id, operacao, usuario_id, papel_bd, campos)
  values (
    (v_linha ->> 'clinica_id')::uuid, tg_table_name, v_registro_id, tg_op, auth.uid(),
    -- security definer: current_user é o dono; o papel de quem chamou fica em 'role' (ou session_user)
    coalesce(nullif(current_setting('role', true), 'none'), session_user),
    v_campos
  );

  return null;
end;
$$;
revoke execute on function private.auditar() from public, anon, authenticated;

create trigger tg_membro_auditar after insert or update or delete on public.membro
  for each row execute function private.auditar('usuario_id');
create trigger tg_convite_auditar after insert or update or delete on public.convite
  for each row execute function private.auditar();
create trigger tg_paciente_auditar after insert or update or delete on public.paciente
  for each row execute function private.auditar();
create trigger tg_responsavel_auditar after insert or update or delete on public.responsavel
  for each row execute function private.auditar();
create trigger tg_consentimento_auditar after insert or update or delete on public.consentimento
  for each row execute function private.auditar();
create trigger tg_objetivo_auditar after insert or update or delete on public.objetivo
  for each row execute function private.auditar();
create trigger tg_sessao_auditar after insert or update or delete on public.sessao
  for each row execute function private.auditar();
create trigger tg_evolucao_auditar after insert or update or delete on public.evolucao
  for each row execute function private.auditar();
create trigger tg_evolucao_objetivo_auditar after insert or update or delete on public.evolucao_objetivo
  for each row execute function private.auditar('evolucao_id', 'objetivo_id');
create trigger tg_aplicacao_auditar after insert or update or delete on public.aplicacao
  for each row execute function private.auditar();
create trigger tg_aplicacao_dominio_auditar after insert or update or delete on public.aplicacao_dominio
  for each row execute function private.auditar('aplicacao_id', 'dominio');
create trigger tg_acompanhamento_auditar after insert or update or delete on public.acompanhamento
  for each row execute function private.auditar();
