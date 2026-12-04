-- Catálogo de instrumentos (só leitura) e o que depende dele: aplicacao, aplicacao_dominio, acompanhamento.

-- ------------------------------------------------------------ instrumento
create table public.instrumento (
  codigo       text not null,
  nome         text not null,
  maximo       smallint not null,
  corte        smallint,
  idade_min    smallint,
  idade_max    smallint,
  maior_melhor boolean not null default false,
  faixas       jsonb not null default '[]',
  dominios     jsonb not null default '[]',
  ticks        jsonb not null,
  constraint pk_instrumento primary key (codigo),
  constraint ck_instrumento_nome_preenchido check (btrim(nome) <> ''),
  constraint ck_instrumento_maximo check (maximo > 0),
  constraint ck_instrumento_faixas check (jsonb_typeof(faixas) = 'array'),
  constraint ck_instrumento_dominios check (jsonb_typeof(dominios) = 'array'),
  constraint ck_instrumento_ticks check (jsonb_typeof(ticks) = 'array')
);

insert into public.instrumento (codigo, nome, maximo, corte, idade_min, idade_max, maior_melhor, faixas, dominios, ticks) values
  ('SCARED', 'SCARED', 82, 25, 8, 18, false,
   '[{"ate":24,"rotulo":"abaixo do corte"},{"ate":25,"rotulo":"no corte"},{"ate":82,"rotulo":"acima do corte"}]',
   '[]', '[0,40,80]'),
  ('PHQ-A', 'PHQ-A', 27, null, 11, 17, false,
   '[{"ate":4,"rotulo":"mínima"},{"ate":9,"rotulo":"leve"},{"ate":14,"rotulo":"moderada"},{"ate":19,"rotulo":"moderadamente grave"},{"ate":27,"rotulo":"grave"}]',
   '[]', '[0,10,20]'),
  ('SOCIALLY_SAVVY', 'Socially Savvy', 110, null, null, null, true,
   '[]',
   '[{"nome":"Joint Attending","maximo":9},{"nome":"Social Play","maximo":24},{"nome":"Self-regulation","maximo":18},{"nome":"Social / Emotional","maximo":6},{"nome":"Social Language","maximo":24},{"nome":"Classroom / Group Behavior","maximo":23},{"nome":"Non Verbal","maximo":6}]',
   '[0,50,100]');

alter table public.instrumento enable row level security;
create policy instrumento_select on public.instrumento for select to authenticated using (true);
revoke all on public.instrumento from anon, authenticated;
grant select on public.instrumento to authenticated;

-- -------------------------------------------------------------- aplicacao
create table public.aplicacao (
  id                 uuid not null default gen_random_uuid(),
  clinica_id         uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  terapeuta_id       uuid not null default auth.uid(),
  paciente_id        uuid not null,
  instrumento_codigo text not null,
  data               date not null default (now() at time zone 'America/Sao_Paulo')::date,
  pontuacao          smallint not null,
  item9              smallint,
  foto_path          text,
  retifica_id        uuid,  -- esta linha corrige outra
  criado_em          timestamptz not null default now(),
  constraint pk_aplicacao primary key (id),
  constraint uq_aplicacao_escopo unique (clinica_id, terapeuta_id, id),
  constraint fk_aplicacao_paciente foreign key (clinica_id, terapeuta_id, paciente_id)
    references public.paciente (clinica_id, terapeuta_id, id) on delete restrict,
  constraint fk_aplicacao_instrumento foreign key (instrumento_codigo)
    references public.instrumento (codigo) on delete restrict,
  constraint fk_aplicacao_retifica foreign key (clinica_id, terapeuta_id, retifica_id)
    references public.aplicacao (clinica_id, terapeuta_id, id) on delete restrict,
  constraint ck_aplicacao_retifica_outra check (retifica_id <> id),
  constraint ck_aplicacao_pontuacao check (pontuacao >= 0),
  constraint ck_aplicacao_item9 check (item9 between 0 and 3),
  -- item 9 (ideação) é obrigatório no PHQ-A e só existe nele
  constraint ck_aplicacao_item9_phq_a check ((instrumento_codigo = 'PHQ-A') = (item9 is not null)),
  -- foto só na pasta do próprio escopo no bucket aplicacao-foto
  constraint ck_aplicacao_foto_path check (
    foto_path is null or foto_path like clinica_id::text || '/' || terapeuta_id::text || '/%'
  )
);
create index ix_aplicacao_paciente_instrumento_data on public.aplicacao (paciente_id, instrumento_codigo, data);
create index ix_aplicacao_paciente on public.aplicacao (clinica_id, terapeuta_id, paciente_id);
create index ix_aplicacao_instrumento on public.aplicacao (instrumento_codigo);
create index ix_aplicacao_retifica on public.aplicacao (clinica_id, terapeuta_id, retifica_id);

create function private.validar_pontuacao_aplicacao()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_maximo smallint;
begin
  select i.maximo into v_maximo from public.instrumento i where i.codigo = new.instrumento_codigo;
  if new.pontuacao > v_maximo then
    raise exception 'Pontuação acima do máximo do instrumento (%).', v_maximo;
  end if;
  return new;
end;
$$;
create trigger tg_aplicacao_validar_pontuacao before insert or update on public.aplicacao
  for each row execute function private.validar_pontuacao_aplicacao();

-- ------------------------------------------------------- aplicacao_dominio
create table public.aplicacao_dominio (
  clinica_id   uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  terapeuta_id uuid not null default auth.uid(),
  aplicacao_id uuid not null,
  dominio      smallint not null,
  contagem     smallint not null,
  constraint pk_aplicacao_dominio primary key (clinica_id, terapeuta_id, aplicacao_id, dominio),
  constraint fk_aplicacao_dominio_aplicacao foreign key (clinica_id, terapeuta_id, aplicacao_id)
    references public.aplicacao (clinica_id, terapeuta_id, id) on delete cascade,
  constraint ck_aplicacao_dominio_dominio check (dominio >= 0),
  constraint ck_aplicacao_dominio_contagem check (contagem >= 0)
);

create function private.validar_contagem_dominio()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_maximo smallint;
begin
  select (i.dominios -> new.dominio ->> 'maximo')::smallint into v_maximo
  from public.aplicacao a
  join public.instrumento i on i.codigo = a.instrumento_codigo
  where a.id = new.aplicacao_id;

  if v_maximo is null then
    raise exception 'Domínio % não existe neste instrumento.', new.dominio;
  end if;
  if new.contagem > v_maximo then
    raise exception 'Contagem acima do máximo do domínio (%).', v_maximo;
  end if;
  return new;
end;
$$;
create trigger tg_aplicacao_dominio_validar_contagem before insert or update on public.aplicacao_dominio
  for each row execute function private.validar_contagem_dominio();

-- --------------------------------------------------------- acompanhamento
create table public.acompanhamento (
  id                 uuid not null default gen_random_uuid(),
  clinica_id         uuid not null default (auth.jwt() ->> 'clinica_id')::uuid,
  terapeuta_id       uuid not null default auth.uid(),
  paciente_id        uuid not null,
  tipo               text not null,
  instrumento_codigo text,
  previsto_para      date not null,
  descricao          text,
  concluido_em       timestamptz,
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now(),
  constraint pk_acompanhamento primary key (id),
  constraint fk_acompanhamento_paciente foreign key (clinica_id, terapeuta_id, paciente_id)
    references public.paciente (clinica_id, terapeuta_id, id) on delete restrict,
  constraint fk_acompanhamento_instrumento foreign key (instrumento_codigo)
    references public.instrumento (codigo) on delete restrict,
  constraint ck_acompanhamento_tipo check (tipo in ('reaplicacao', 'devolutiva')),
  constraint ck_acompanhamento_reaplicacao_instrumento check (tipo <> 'reaplicacao' or instrumento_codigo is not null)
);
create index ix_acompanhamento_pendente on public.acompanhamento (terapeuta_id, previsto_para) where concluido_em is null;
create index ix_acompanhamento_paciente on public.acompanhamento (clinica_id, terapeuta_id, paciente_id);
create index ix_acompanhamento_instrumento on public.acompanhamento (instrumento_codigo);

create trigger tg_acompanhamento_atualizado_em before update on public.acompanhamento
  for each row execute function private.definir_atualizado_em();

-- -------------------------------------------------------------- RLS e grants
select private.aplicar_rls_escopo('aplicacao', '{select}');
select private.aplicar_rls_escopo('aplicacao_dominio', '{select}');
select private.aplicar_rls_escopo('acompanhamento');

-- aplicacao/aplicacao_dominio: insert só pela RPC registrar_aplicacao, que marca a transação com
-- set_config('app.rpc', 'registrar_aplicacao', true). Pela Data API não há como definir esse GUC
-- (set_config está em pg_catalog, fora do schema exposto). Sem update nem delete: corrigir = retifica_id.
create policy aplicacao_insert on public.aplicacao for insert to authenticated
  with check (
    clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid and terapeuta_id = (select auth.uid())
    and (select current_setting('app.rpc', true)) = 'registrar_aplicacao'
  );
create policy aplicacao_dominio_insert on public.aplicacao_dominio for insert to authenticated
  with check (
    clinica_id = ((select auth.jwt()) ->> 'clinica_id')::uuid and terapeuta_id = (select auth.uid())
    and (select current_setting('app.rpc', true)) = 'registrar_aplicacao'
  );

grant select, insert on public.aplicacao, public.aplicacao_dominio to authenticated;
grant select, insert, update on public.acompanhamento to authenticated;
