-- Apagar paciente cadastrado por engano: só a terapeuta dona, e só sem registro clínico.
-- security definer porque authenticated não tem DELETE nas tabelas clínicas (de propósito);
-- o escopo é conferido aqui com a mesma regra da RLS.
create function public.apagar_paciente(p_paciente_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clinica uuid := ((select auth.jwt()) ->> 'clinica_id')::uuid;
  v_terapeuta uuid := (select auth.uid());
begin
  perform 1 from public.paciente
  where id = p_paciente_id and clinica_id = v_clinica and terapeuta_id = v_terapeuta
  for update;
  if not found then
    raise exception 'Paciente não encontrado.' using errcode = '42501';
  end if;

  if exists (select 1 from public.evolucao where paciente_id = p_paciente_id)
     or exists (select 1 from public.aplicacao where paciente_id = p_paciente_id)
     or exists (select 1 from public.objetivo where paciente_id = p_paciente_id)
     or exists (select 1 from public.sessao where paciente_id = p_paciente_id
                and status in ('realizada', 'falta', 'falta_sem_aviso')) then
    raise exception 'Este paciente já tem registro clínico (sessão com presença, evolução, avaliação ou objetivo) e não pode ser apagado. Use a alta.'
      using errcode = 'P0001';
  end if;

  delete from public.acompanhamento where paciente_id = p_paciente_id;
  delete from public.sessao where paciente_id = p_paciente_id;
  delete from public.consentimento where paciente_id = p_paciente_id;
  delete from public.responsavel where paciente_id = p_paciente_id;
  delete from public.paciente where id = p_paciente_id; -- rascunho_evolucao cai em cascata
end;
$$;
comment on function public.apagar_paciente is
  'Apaga paciente da terapeuta que chama, com responsáveis, consentimentos, sessões agendadas/canceladas e acompanhamentos. Recusa (P0001) se houver evolução, aplicação, objetivo ou sessão com presença informada. Fora do escopo: 42501. A auditoria registra cada delete.';

revoke execute on function public.apagar_paciente(uuid) from public, anon;
grant execute on function public.apagar_paciente(uuid) to authenticated;
