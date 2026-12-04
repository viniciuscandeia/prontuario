-- Correções da revisão de 2026-12-04 (M1, M2, L1–L5). Migrations anteriores já aplicadas não mudam.
set lock_timeout = '5s';

-- ------------------------------------------------------------ M1/M2 storage
-- Caminho passa a ser {clinica_id}/{terapeuta_id}/{paciente_id}/{uuid}.jpg (ids, nunca nome).
-- Upload exige consentimento 'registro_foto' ativo do paciente da pasta (a subconsulta passa pela RLS
-- de consentimento, então só acha paciente da própria terapeuta).
drop policy aplicacao_foto_insert on storage.objects;
create policy aplicacao_foto_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'aplicacao-foto'
    and (storage.foldername(name))[1] = (select auth.jwt()) ->> 'clinica_id'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and exists (
      select 1 from public.consentimento c
      where c.paciente_id::text = (storage.foldername(objects.name))[3]
        and c.finalidade = 'registro_foto'
        and c.revogado_em is null
    )
  );

-- Foto ligada a aplicação é prontuário: não se sobrescreve nem se apaga (Storage não tem auditoria).
-- Apagar só arquivo solto (upload cuja aplicação falhou).
drop policy aplicacao_foto_update on storage.objects;
drop policy aplicacao_foto_delete on storage.objects;
create policy aplicacao_foto_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'aplicacao-foto'
    and (storage.foldername(name))[1] = (select auth.jwt()) ->> 'clinica_id'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and not exists (select 1 from public.aplicacao a where a.foto_path = objects.name)
  );

-- A foto precisa estar na pasta do próprio paciente da aplicação.
alter table public.aplicacao drop constraint ck_aplicacao_foto_path;
alter table public.aplicacao add constraint ck_aplicacao_foto_path check (
  foto_path is null
  or foto_path like clinica_id::text || '/' || terapeuta_id::text || '/' || paciente_id::text || '/%'
);

-- ------------------------------------------------------- L1 consentimento
-- Revogar é definitivo e a data é a do servidor. Autorizar de novo = nova linha.
create function private.validar_revogacao_consentimento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.revogado_em is not null then
    if new.revogado_em is distinct from old.revogado_em then
      raise exception 'Consentimento já revogado. Para autorizar de novo, registre uma nova autorização.';
    end if;
  elsif new.revogado_em is not null then
    new.revogado_em := now();
  end if;
  return new;
end;
$$;
create trigger tg_consentimento_validar_revogacao before update of revogado_em on public.consentimento
  for each row execute function private.validar_revogacao_consentimento();

-- ------------------------------------------------------------ L2 retificação
-- Cada registro é retificado uma vez só, e a retificação é do mesmo paciente (e, na aplicação,
-- do mesmo instrumento).
alter table public.evolucao add constraint uq_evolucao_escopo_paciente unique (clinica_id, terapeuta_id, paciente_id, id);
alter table public.evolucao drop constraint fk_evolucao_retifica;
alter table public.evolucao add constraint fk_evolucao_retifica foreign key (clinica_id, terapeuta_id, paciente_id, retifica_id)
  references public.evolucao (clinica_id, terapeuta_id, paciente_id, id) on delete restrict;
drop index public.ix_evolucao_retifica;
create unique index uq_evolucao_retifica on public.evolucao (clinica_id, terapeuta_id, paciente_id, retifica_id)
  where retifica_id is not null;

alter table public.aplicacao add constraint uq_aplicacao_escopo_paciente
  unique (clinica_id, terapeuta_id, paciente_id, instrumento_codigo, id);
alter table public.aplicacao drop constraint fk_aplicacao_retifica;
alter table public.aplicacao add constraint fk_aplicacao_retifica
  foreign key (clinica_id, terapeuta_id, paciente_id, instrumento_codigo, retifica_id)
  references public.aplicacao (clinica_id, terapeuta_id, paciente_id, instrumento_codigo, id) on delete restrict;
drop index public.ix_aplicacao_retifica;
create unique index uq_aplicacao_retifica on public.aplicacao (clinica_id, terapeuta_id, paciente_id, instrumento_codigo, retifica_id)
  where retifica_id is not null;

-- -------------------------------------------------- L3 evolucao_objetivo
-- Vincular: objetivo do mesmo paciente e, pelo cliente, só nas 24 h da evolução (como desvincular).
create function private.validar_insert_evolucao_objetivo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.evolucao e
    join public.objetivo o on o.paciente_id = e.paciente_id
    where e.id = new.evolucao_id and o.id = new.objetivo_id
  ) then
    raise exception 'O objetivo é de outro paciente.';
  end if;
  if current_user = 'authenticated' and not exists (
    select 1 from public.evolucao e
    where e.id = new.evolucao_id
      and e.criado_em > now() - interval '24 hours'
  ) then
    raise exception 'O vínculo com objetivo só pode ser incluído nas 24 h após a evolução.';
  end if;
  return new;
end;
$$;
create trigger tg_evolucao_objetivo_validar_insert before insert on public.evolucao_objetivo
  for each row execute function private.validar_insert_evolucao_objetivo();

-- ------------------------------------------------------------- L4 horário
-- time + interval dá a volta na meia-noite (23:30 + 30 min = 00:00); subtrair do limite não.
alter table public.sessao drop constraint ck_sessao_horario;
alter table public.sessao add constraint ck_sessao_horario check (
  inicio >= time '08:00' and inicio <= time '20:00' - make_interval(mins => duracao_min)
);

-- -------------------------------------------------------- L5 grants de coluna
-- Colunas do sistema (escopo, criado_em, alcancado_em, periodo, fuso, concedido_em) ficam fora.
-- fuso: o período da sessão (e a trava de sobreposição) depende dele.
alter table public.sessao add constraint ck_sessao_fuso check (fuso = 'America/Sao_Paulo');

revoke insert, update on public.paciente, public.responsavel, public.objetivo, public.sessao,
  public.acompanhamento, public.consentimento from authenticated;

grant insert (id, nome, nascimento, escola, queixa, inicio, situacao, situacao_nota, pausa_ate),
  update (nome, nascimento, escola, queixa, inicio, situacao, situacao_nota, pausa_ate)
  on public.paciente to authenticated;
grant insert (id, paciente_id, nome, parentesco, telefone, principal),
  update (nome, parentesco, telefone, principal)
  on public.responsavel to authenticated;
grant insert (id, paciente_id, texto, status, desde),
  update (texto, status, desde)
  on public.objetivo to authenticated;
-- status: também o trigger marcar_sessao_realizada (security invoker) atualiza
grant insert (id, paciente_id, data, inicio, duracao_min, tipo, nota, status),
  update (data, inicio, duracao_min, tipo, nota, status)
  on public.sessao to authenticated;
grant insert (id, paciente_id, tipo, instrumento_codigo, previsto_para, descricao),
  update (previsto_para, descricao, concluido_em)
  on public.acompanhamento to authenticated;
grant insert (id, paciente_id, responsavel_id, finalidade, versao_texto, canal),
  update (revogado_em)
  on public.consentimento to authenticated;
