-- Tabelas clínicas com escopo (clinica_id, terapeuta_id) preenchido pelo JWT e RLS sem subconsulta.
-- Filhas de paciente usam FK composta de escopo: impossível misturar clínica/terapeuta,
-- mesmo via FK (checagem de FK ignora RLS).

-- Liga RLS e cria políticas de escopo (uma por ação pedida) numa tabela com clinica_id/terapeuta_id.
-- Prontuário não se apaga: por padrão só select/insert/update. Grants ficam explícitos no fim de cada migration.
create function private.aplicar_rls_escopo(tabela text, acoes text[] default '{select,insert,update}')
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_escopo constant text :=
    $e$clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid and terapeuta_id = (select auth.uid())$e$;
begin
  execute format('alter table public.%I enable row level security', tabela);
  execute format('revoke all on public.%I from anon, authenticated', tabela);
  if 'select' = any(acoes) then
    execute format('create policy %I on public.%I for select to authenticated using (%s)', tabela || '_select', tabela, v_escopo);
  end if;
  if 'insert' = any(acoes) then
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', tabela || '_insert', tabela, v_escopo);
  end if;
  if 'update' = any(acoes) then
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', tabela || '_update', tabela, v_escopo, v_escopo);
  end if;
  if 'delete' = any(acoes) then
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', tabela || '_delete', tabela, v_escopo);
  end if;
end;
$$;
revoke execute on function private.aplicar_rls_escopo(text, text[]) from public, anon, authenticated;

-- --------------------------------------------------------------- paciente
create table public.paciente (
  id            uuid not null default gen_random_uuid(),
  clinica_id    uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  terapeuta_id  uuid not null default auth.uid(),
  nome          text not null,
  nascimento    date,
  escola        text,
  queixa        text not null,
  inicio        date not null default (now() at time zone 'America/Sao_Paulo')::date,
  situacao      text not null default 'ativo',
  situacao_nota text,
  pausa_ate     date,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint pk_paciente primary key (id),
  constraint uq_paciente_escopo unique (clinica_id, terapeuta_id, id),
  -- terapeuta precisa ser membro da clínica; apagar o usuário fica bloqueado enquanto houver pacientes
  constraint fk_paciente_membro foreign key (clinica_id, terapeuta_id)
    references public.membro (clinica_id, usuario_id) on delete restrict,
  constraint ck_paciente_nome_preenchido check (btrim(nome) <> ''),
  constraint ck_paciente_queixa_preenchido check (btrim(queixa) <> ''),
  constraint ck_paciente_situacao check (situacao in ('ativo', 'pausa', 'alta'))
);
create index ix_paciente_situacao on public.paciente (clinica_id, terapeuta_id, situacao);

-- ------------------------------------------------------------ responsavel
create table public.responsavel (
  id            uuid not null default gen_random_uuid(),
  clinica_id    uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  terapeuta_id  uuid not null default auth.uid(),
  paciente_id   uuid not null,
  nome          text not null,
  parentesco    text not null,
  telefone      text,
  principal     boolean not null default false,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint pk_responsavel primary key (id),
  constraint uq_responsavel_escopo unique (clinica_id, terapeuta_id, paciente_id, id),
  constraint fk_responsavel_paciente foreign key (clinica_id, terapeuta_id, paciente_id)
    references public.paciente (clinica_id, terapeuta_id, id) on delete restrict,
  constraint ck_responsavel_nome_preenchido check (btrim(nome) <> ''),
  constraint ck_responsavel_parentesco_preenchido check (btrim(parentesco) <> '')
);
-- escopo primeiro em todo índice único: a violação não revela linha de outra terapeuta
create unique index uq_responsavel_principal on public.responsavel (clinica_id, terapeuta_id, paciente_id) where principal;

-- ---------------------------------------------------------- consentimento
create table public.consentimento (
  id             uuid not null default gen_random_uuid(),
  clinica_id     uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  terapeuta_id   uuid not null default auth.uid(),
  paciente_id    uuid not null,
  responsavel_id uuid not null,
  finalidade     text not null,
  versao_texto   text not null,
  canal          text not null,
  concedido_em   timestamptz not null default now(),
  revogado_em    timestamptz,
  constraint pk_consentimento primary key (id),
  constraint fk_consentimento_paciente foreign key (clinica_id, terapeuta_id, paciente_id)
    references public.paciente (clinica_id, terapeuta_id, id) on delete restrict,
  -- responsável do mesmo paciente
  constraint fk_consentimento_responsavel foreign key (clinica_id, terapeuta_id, paciente_id, responsavel_id)
    references public.responsavel (clinica_id, terapeuta_id, paciente_id, id) on delete restrict,
  constraint ck_consentimento_finalidade check (finalidade in ('tratamento', 'registro_foto')),
  constraint ck_consentimento_canal check (canal in ('presencial_assinado', 'digital')),
  constraint ck_consentimento_versao_texto_preenchido check (btrim(versao_texto) <> '')
);
create index ix_consentimento_responsavel on public.consentimento (clinica_id, terapeuta_id, paciente_id, responsavel_id);

-- --------------------------------------------------------------- objetivo
create table public.objetivo (
  id            uuid not null default gen_random_uuid(),
  clinica_id    uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  terapeuta_id  uuid not null default auth.uid(),
  paciente_id   uuid not null,
  texto         text not null,
  status        text not null default 'nao_iniciado',
  desde         date not null default (now() at time zone 'America/Sao_Paulo')::date,
  alcancado_em  timestamptz,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint pk_objetivo primary key (id),
  constraint uq_objetivo_escopo unique (clinica_id, terapeuta_id, id),
  constraint fk_objetivo_paciente foreign key (clinica_id, terapeuta_id, paciente_id)
    references public.paciente (clinica_id, terapeuta_id, id) on delete restrict,
  constraint ck_objetivo_texto_preenchido check (btrim(texto) <> ''),
  constraint ck_objetivo_status check (status in ('nao_iniciado', 'em_andamento', 'alcancado'))
);
create index ix_objetivo_paciente on public.objetivo (clinica_id, terapeuta_id, paciente_id);

create function private.definir_alcancado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'alcancado' then
    new.alcancado_em := null;
  elsif tg_op = 'INSERT' or old.status <> 'alcancado' then
    new.alcancado_em := now();
  end if;
  return new;
end;
$$;
create trigger tg_objetivo_alcancado_em before insert or update of status on public.objetivo
  for each row execute function private.definir_alcancado_em();

-- ----------------------------------------------------------------- sessao
create table public.sessao (
  id            uuid not null default gen_random_uuid(),
  clinica_id    uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  terapeuta_id  uuid not null default auth.uid(),
  paciente_id   uuid not null,
  data          date not null,
  inicio        time not null,
  duracao_min   smallint not null default 50,
  fuso          text not null default 'America/Sao_Paulo',
  tipo          text not null default 'crianca',
  nota          text,
  status        text not null default 'agendada',
  -- preenchido por trigger; o default só existe para o cliente não precisar enviar
  periodo       tstzrange not null default 'empty',
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint pk_sessao primary key (id),
  constraint uq_sessao_escopo unique (clinica_id, terapeuta_id, paciente_id, id),
  constraint fk_sessao_paciente foreign key (clinica_id, terapeuta_id, paciente_id)
    references public.paciente (clinica_id, terapeuta_id, id) on delete restrict,
  constraint ck_sessao_duracao_min check (duracao_min in (30, 45, 50, 60)),
  constraint ck_sessao_tipo check (tipo in ('crianca', 'resp', 'familia', 'escola')),
  constraint ck_sessao_status check (status in ('agendada', 'realizada', 'cancelada', 'falta', 'falta_sem_aviso')),
  constraint ck_sessao_sem_domingo check (extract(isodow from data) <> 7),
  constraint ck_sessao_horario check (
    inicio >= time '08:00' and inicio + make_interval(mins => duracao_min) <= time '20:00'
  ),
  constraint ex_sessao_sobreposta exclude using gist (terapeuta_id with =, periodo with &&)
    where (status <> 'cancelada')
);
create index ix_sessao_terapeuta_data on public.sessao (terapeuta_id, data);

-- [data+inicio no fuso, +duracao). AT TIME ZONE não é imutável, por isso trigger e não coluna gerada.
create function private.definir_periodo_sessao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.periodo := tstzrange(
    (new.data + new.inicio) at time zone new.fuso,
    ((new.data + new.inicio) at time zone new.fuso) + make_interval(mins => new.duracao_min)
  );
  return new;
end;
$$;
create trigger tg_sessao_periodo before insert or update on public.sessao
  for each row execute function private.definir_periodo_sessao();

-- --------------------------------------------------------------- evolucao
create table public.evolucao (
  id            uuid not null default gen_random_uuid(),
  clinica_id    uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  terapeuta_id  uuid not null default auth.uid(),
  paciente_id   uuid not null,
  sessao_id     uuid,
  data          date not null default (now() at time zone 'America/Sao_Paulo')::date,
  duracao_min   smallint not null default 50,
  tipo          text not null default 'crianca',
  temas         text not null,
  intervencoes  text,
  humor         smallint,
  risco         smallint not null,
  combinados    text,
  retifica_id   uuid,  -- esta linha corrige outra (erro percebido depois de 24 h)
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint pk_evolucao primary key (id),
  constraint uq_evolucao_escopo unique (clinica_id, terapeuta_id, id),
  constraint fk_evolucao_paciente foreign key (clinica_id, terapeuta_id, paciente_id)
    references public.paciente (clinica_id, terapeuta_id, id) on delete restrict,
  -- sessão do mesmo paciente; apagar a sessão só desvincula
  constraint fk_evolucao_sessao foreign key (clinica_id, terapeuta_id, paciente_id, sessao_id)
    references public.sessao (clinica_id, terapeuta_id, paciente_id, id) on delete set null (sessao_id),
  constraint fk_evolucao_retifica foreign key (clinica_id, terapeuta_id, retifica_id)
    references public.evolucao (clinica_id, terapeuta_id, id) on delete restrict,
  constraint ck_evolucao_retifica_outra check (retifica_id <> id),
  constraint ck_evolucao_duracao_min check (duracao_min in (30, 45, 50, 60)),
  constraint ck_evolucao_tipo check (tipo in ('crianca', 'resp', 'familia', 'escola')),
  constraint ck_evolucao_temas_preenchido check (btrim(temas) <> ''),
  constraint ck_evolucao_humor check (humor between 1 and 5),
  constraint ck_evolucao_risco check (risco between 0 and 2),
  constraint ck_evolucao_risco_combinados check (risco <> 2 or btrim(coalesce(combinados, '')) <> '')
);
create unique index uq_evolucao_sessao on public.evolucao (clinica_id, terapeuta_id, sessao_id) where sessao_id is not null;
create index ix_evolucao_paciente_data on public.evolucao (paciente_id, data desc);
create index ix_evolucao_sessao on public.evolucao (clinica_id, terapeuta_id, paciente_id, sessao_id);
create index ix_evolucao_retifica on public.evolucao (clinica_id, terapeuta_id, retifica_id);

-- Evolução ligada a sessão agendada marca a sessão como realizada (security invoker: passa pela RLS).
create function private.marcar_sessao_realizada()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.sessao
  set status = 'realizada'
  where id = new.sessao_id
    and status = 'agendada';
  return new;
end;
$$;
create trigger tg_evolucao_marcar_sessao after insert on public.evolucao
  for each row when (new.sessao_id is not null)
  execute function private.marcar_sessao_realizada();

-- ------------------------------------------------------- evolucao_objetivo
create table public.evolucao_objetivo (
  clinica_id   uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  terapeuta_id uuid not null default auth.uid(),
  evolucao_id  uuid not null,
  objetivo_id  uuid not null,
  constraint pk_evolucao_objetivo primary key (clinica_id, terapeuta_id, evolucao_id, objetivo_id),
  constraint fk_evolucao_objetivo_evolucao foreign key (clinica_id, terapeuta_id, evolucao_id)
    references public.evolucao (clinica_id, terapeuta_id, id) on delete cascade,
  constraint fk_evolucao_objetivo_objetivo foreign key (clinica_id, terapeuta_id, objetivo_id)
    references public.objetivo (clinica_id, terapeuta_id, id) on delete restrict
);
create index ix_evolucao_objetivo_objetivo on public.evolucao_objetivo (clinica_id, terapeuta_id, objetivo_id);

-- Desvincular objetivo só nas 24 h da evolução (a política de delete não pode ter subconsulta).
create function private.validar_delete_evolucao_objetivo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and not exists (
    select 1 from public.evolucao e
    where e.id = old.evolucao_id
      and e.criado_em > now() - interval '24 hours'
  ) then
    raise exception 'O vínculo com objetivo só pode ser removido nas 24 h após a evolução.';
  end if;
  return old;
end;
$$;
create trigger tg_evolucao_objetivo_validar_delete before delete on public.evolucao_objetivo
  for each row execute function private.validar_delete_evolucao_objetivo();

-- ------------------------------------------------------- rascunho_evolucao
create table public.rascunho_evolucao (
  usuario_id    uuid not null default auth.uid(),
  paciente_id   uuid not null,
  clinica_id    uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  conteudo      jsonb not null,
  atualizado_em timestamptz not null default now(),
  constraint pk_rascunho_evolucao primary key (usuario_id, paciente_id),
  -- só rascunho de paciente próprio
  constraint fk_rascunho_evolucao_paciente foreign key (clinica_id, usuario_id, paciente_id)
    references public.paciente (clinica_id, terapeuta_id, id) on delete cascade
);
create index ix_rascunho_evolucao_paciente on public.rascunho_evolucao (clinica_id, usuario_id, paciente_id);

-- ------------------------------------------------------------ atualizado_em
create trigger tg_paciente_atualizado_em before update on public.paciente
  for each row execute function private.definir_atualizado_em();
create trigger tg_responsavel_atualizado_em before update on public.responsavel
  for each row execute function private.definir_atualizado_em();
create trigger tg_objetivo_atualizado_em before update on public.objetivo
  for each row execute function private.definir_atualizado_em();
create trigger tg_sessao_atualizado_em before update on public.sessao
  for each row execute function private.definir_atualizado_em();
create trigger tg_evolucao_atualizado_em before update on public.evolucao
  for each row execute function private.definir_atualizado_em();
create trigger tg_rascunho_evolucao_atualizado_em before update on public.rascunho_evolucao
  for each row execute function private.definir_atualizado_em();

-- -------------------------------------------------------------- RLS e grants
select private.aplicar_rls_escopo(t)
from unnest(array['paciente', 'responsavel', 'consentimento', 'objetivo', 'sessao']) t;
select private.aplicar_rls_escopo('evolucao', '{select,insert}');
select private.aplicar_rls_escopo('evolucao_objetivo', '{select,insert,delete}');

-- Evolução só é editável nas 24 h após criada; depois, corrige-se com nova linha (retifica_id).
-- criado_em fica fora dos grants de coluna, senão daria para renovar a janela.
create policy evolucao_update on public.evolucao for update to authenticated
  using (
    clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid and terapeuta_id = (select auth.uid())
    and criado_em > now() - interval '24 hours'
  )
  with check (
    clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid and terapeuta_id = (select auth.uid())
    and criado_em > now() - interval '24 hours'
  );

alter table public.rascunho_evolucao enable row level security;
create policy rascunho_evolucao_todos on public.rascunho_evolucao for all to authenticated
  using (usuario_id = (select auth.uid()) and clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid)
  with check (usuario_id = (select auth.uid()) and clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid);
revoke all on public.rascunho_evolucao from anon, authenticated;

-- Prontuário: sem delete (exceto rascunho e vínculo evolução–objetivo nas 24 h).
grant select, insert, update on public.paciente, public.responsavel, public.objetivo, public.sessao to authenticated;
grant select, insert, update, delete on public.rascunho_evolucao to authenticated;
grant select, insert, delete on public.evolucao_objetivo to authenticated;
grant select on public.evolucao to authenticated;
grant insert (paciente_id, sessao_id, data, duracao_min, tipo, temas, intervencoes, humor, risco, combinados, retifica_id)
  on public.evolucao to authenticated;
grant update (sessao_id, data, duracao_min, tipo, temas, intervencoes, humor, risco, combinados)
  on public.evolucao to authenticated;
-- consentimento: sem delete; revogação = update de revogado_em
grant select, insert on public.consentimento to authenticated;
grant update (revogado_em) on public.consentimento to authenticated;
