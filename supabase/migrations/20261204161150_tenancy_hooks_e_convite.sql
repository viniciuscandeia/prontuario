-- Tenancy (clinica, membro), convite, hooks de Auth e trigger de cadastro.

-- ---------------------------------------------------------------- clinica
create table public.clinica (
  id            uuid not null default gen_random_uuid(),
  nome          text not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint pk_clinica primary key (id),
  constraint ck_clinica_nome_preenchido check (btrim(nome) <> '')
);

-- ----------------------------------------------------------------- membro
create table public.membro (
  clinica_id    uuid not null,
  usuario_id    uuid not null,
  papel         text not null,
  nome_exibicao text not null,
  registro_crp  text,
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint pk_membro primary key (clinica_id, usuario_id),
  constraint uq_membro_usuario unique (usuario_id),
  constraint fk_membro_clinica foreign key (clinica_id) references public.clinica (id) on delete restrict,
  constraint fk_membro_usuario foreign key (usuario_id) references auth.users (id) on delete cascade,
  constraint ck_membro_papel check (papel in ('admin', 'terapeuta')),
  constraint ck_membro_nome_exibicao_preenchido check (btrim(nome_exibicao) <> '')
);

-- ---------------------------------------------------------------- convite
create table public.convite (
  id          uuid not null default gen_random_uuid(),
  clinica_id  uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  email       extensions.citext not null,
  papel       text not null default 'terapeuta',
  expira_em   timestamptz not null default now() + interval '7 days',
  usado_em    timestamptz,
  criado_por  uuid default auth.uid(),  -- null = bootstrap
  criado_em   timestamptz not null default now(),
  constraint pk_convite primary key (id),
  constraint fk_convite_clinica foreign key (clinica_id) references public.clinica (id) on delete restrict,
  constraint fk_convite_criado_por foreign key (criado_por) references auth.users (id) on delete set null,
  constraint ck_convite_papel check (papel in ('admin', 'terapeuta')),
  constraint ck_convite_email_preenchido check (btrim(email::text) <> '')
);
create unique index uq_convite_pendente on public.convite (clinica_id, email) where usado_em is null;
create index ix_convite_clinica on public.convite (clinica_id);
create index ix_convite_criado_por on public.convite (criado_por);

-- ------------------------------------------------------------- atualizado_em
create trigger tg_clinica_atualizado_em before update on public.clinica
  for each row execute function private.definir_atualizado_em();
create trigger tg_membro_atualizado_em before update on public.membro
  for each row execute function private.definir_atualizado_em();

-- RLS não restringe colunas: papel/ativo só a admin (e nunca na própria linha);
-- nome/CRP só na própria linha.
create function private.validar_update_membro()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if (new.papel, new.ativo) is distinct from (old.papel, old.ativo) then
    if coalesce((select auth.jwt()) ->> 'papel', '') <> 'admin' then
      raise exception 'Só a administradora altera papel ou situação de membros.';
    end if;
    if new.usuario_id = (select auth.uid()) then
      raise exception 'Você não pode alterar o próprio papel ou situação.';
    end if;
  end if;
  if (new.nome_exibicao, new.registro_crp) is distinct from (old.nome_exibicao, old.registro_crp)
     and new.usuario_id is distinct from (select auth.uid()) then
    raise exception 'Só o próprio membro altera nome e CRP.';
  end if;
  return new;
end;
$$;
create trigger tg_membro_validar_update before update on public.membro
  for each row execute function private.validar_update_membro();

-- -------------------------------------------------------------------- RLS
alter table public.clinica enable row level security;
alter table public.membro  enable row level security;
alter table public.convite enable row level security;

create policy clinica_select on public.clinica for select to authenticated
  using (id = ((select auth.jwt()) ->> 'clinica_id')::uuid);

create policy membro_select on public.membro for select to authenticated
  using (clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid);
create policy membro_update on public.membro for update to authenticated
  using (
    clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid
    and (((select auth.jwt()) ->> 'papel') = 'admin' or usuario_id = (select auth.uid()))
  )
  with check (
    clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid
    and (((select auth.jwt()) ->> 'papel') = 'admin' or usuario_id = (select auth.uid()))
  );

create policy convite_select on public.convite for select to authenticated
  using (
    clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid
    and ((select auth.jwt()) ->> 'papel') = 'admin'
  );
create policy convite_insert on public.convite for insert to authenticated
  with check (
    clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid
    and ((select auth.jwt()) ->> 'papel') = 'admin'
    and criado_por = (select auth.uid())
  );
create policy convite_delete on public.convite for delete to authenticated
  using (
    clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid
    and ((select auth.jwt()) ->> 'papel') = 'admin'
  );

-- MFA obrigatório.
create policy aal2 on public.clinica as restrictive for all to authenticated
  using (((select auth.jwt()) ->> 'aal') = 'aal2') with check (((select auth.jwt()) ->> 'aal') = 'aal2');
create policy aal2 on public.membro as restrictive for all to authenticated
  using (((select auth.jwt()) ->> 'aal') = 'aal2') with check (((select auth.jwt()) ->> 'aal') = 'aal2');
create policy aal2 on public.convite as restrictive for all to authenticated
  using (((select auth.jwt()) ->> 'aal') = 'aal2') with check (((select auth.jwt()) ->> 'aal') = 'aal2');

-- Auth lê membro e convite nos hooks.
create policy auth_admin_select on public.membro for select to supabase_auth_admin using (true);
create policy auth_admin_select on public.convite for select to supabase_auth_admin using (true);

-- ----------------------------------------------------------------- grants
revoke all on public.clinica, public.membro, public.convite from anon, authenticated;
grant select on public.clinica to authenticated;
grant select on public.membro to authenticated;
grant update (papel, ativo, nome_exibicao, registro_crp) on public.membro to authenticated;
grant select, delete on public.convite to authenticated;
grant insert (email, papel, expira_em) on public.convite to authenticated;

grant usage on schema public to supabase_auth_admin;
grant usage on schema private to supabase_auth_admin;
grant select on public.membro, public.convite to supabase_auth_admin;

-- ------------------------------------------------------------------ hooks
-- Custom Access Token: claims clinica_id e papel a partir de membro ativo.
-- Sem membro ativo, claims ausentes e toda política falha fechada.
create function private.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_claims jsonb := event -> 'claims';
  v_clinica_id uuid;
  v_papel text;
begin
  select m.clinica_id, m.papel into v_clinica_id, v_papel
  from public.membro m
  where m.usuario_id = (event ->> 'user_id')::uuid
    and m.ativo;

  if found then
    v_claims := v_claims || jsonb_build_object('clinica_id', v_clinica_id, 'papel', v_papel);
  else
    v_claims := v_claims - 'clinica_id' - 'papel';
  end if;

  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

-- Before User Created: só cadastra e-mail com convite pendente e não expirado.
-- Mensagem genérica: não revela se o e-mail existe ou tem convite.
create function private.before_user_created_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.convite c
    where lower(c.email::text) = lower(event -> 'user' ->> 'email')
      and c.usado_em is null
      and c.expira_em > now()
  ) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 400,
    'message', 'Não foi possível concluir o cadastro.'
  ));
end;
$$;

revoke execute on function private.custom_access_token_hook(jsonb) from public, anon, authenticated;
revoke execute on function private.before_user_created_hook(jsonb) from public, anon, authenticated;
grant execute on function private.custom_access_token_hook(jsonb) to supabase_auth_admin;
grant execute on function private.before_user_created_hook(jsonb) to supabase_auth_admin;

-- --------------------------------------------------------- trigger de cadastro
-- Cria membro com o papel do convite e marca o convite como usado.
-- Falha fechada: sem convite válido, o usuário não é criado (vale mesmo com o hook desligado).
create function private.ao_criar_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_convite_id uuid;
  v_clinica_id uuid;
  v_papel text;
begin
  select c.id, c.clinica_id, c.papel into v_convite_id, v_clinica_id, v_papel
  from public.convite c
  where lower(c.email::text) = lower(new.email)
    and c.usado_em is null
    and c.expira_em > now()
  order by c.criado_em desc
  limit 1
  for update;

  if not found then
    raise exception 'Não foi possível concluir o cadastro.' using errcode = '42501';
  end if;

  insert into public.membro (clinica_id, usuario_id, papel, nome_exibicao)
  values (
    v_clinica_id,
    new.id,
    v_papel,
    -- só exibição; nunca usado em autorização
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1))
  );

  update public.convite set usado_em = now() where id = v_convite_id;

  return new;
end;
$$;
revoke execute on function private.ao_criar_usuario() from public, anon, authenticated;

create trigger ao_criar_usuario after insert on auth.users
  for each row execute function private.ao_criar_usuario();
