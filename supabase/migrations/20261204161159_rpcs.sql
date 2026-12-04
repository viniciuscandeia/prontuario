-- RPCs transacionais (security invoker: passam pela RLS de quem chama).
-- Parâmetros nomeados e tipados: supabase.rpc('<nome>', { p_...: ... }).

create function public.criar_paciente(
  p_nome text,
  p_nascimento date,
  p_escola text,
  p_queixa text,
  p_resp_nome text,
  p_resp_parentesco text,
  p_resp_telefone text,
  p_consent_versao text,
  p_consent_canal text,
  p_consent_foto boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_paciente_id uuid;
  v_responsavel_id uuid;
begin
  insert into public.paciente (nome, nascimento, escola, queixa)
  values (p_nome, p_nascimento, p_escola, p_queixa)
  returning id into v_paciente_id;

  insert into public.responsavel (paciente_id, nome, parentesco, telefone, principal)
  values (v_paciente_id, p_resp_nome, p_resp_parentesco, p_resp_telefone, true)
  returning id into v_responsavel_id;

  insert into public.consentimento (paciente_id, responsavel_id, finalidade, versao_texto, canal)
  select v_paciente_id, v_responsavel_id, f, p_consent_versao, p_consent_canal
  from unnest(case when p_consent_foto then array['tratamento', 'registro_foto'] else array['tratamento'] end) f;

  return v_paciente_id;
end;
$$;
comment on function public.criar_paciente is
  'Cria paciente + responsável principal + consentimento ''tratamento'' (e ''registro_foto'' se p_consent_foto) numa transação. Retorna o id do paciente.';

create function public.agendar_sessoes(
  p_paciente_id uuid,
  p_data date,
  p_inicio time,
  p_duracao_min smallint default 50,
  p_tipo text default 'crianca',
  p_nota text default null,
  p_semanas smallint default 1
)
returns setof uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_semanas is null or p_semanas not between 1 and 26 then
    raise exception 'Informe entre 1 e 26 semanas.';
  end if;

  return query
  with criadas as (
    insert into public.sessao (paciente_id, data, inicio, duracao_min, tipo, nota)
    select p_paciente_id, p_data + 7 * s, p_inicio, p_duracao_min, p_tipo, p_nota
    from generate_series(0, p_semanas - 1) s
    returning id, data
  )
  select id from criadas order by data;
end;
$$;
comment on function public.agendar_sessoes is
  'Cria 1..26 sessões semanais a partir de p_data (mesmo dia e horário). Falha inteira se alguma sobrepõe (23P01), cai em domingo ou fora de 08–20 h (23514). Retorna os ids na ordem das datas.';

create function public.registrar_aplicacao(
  p_paciente_id uuid,
  p_instrumento_codigo text,
  p_data date,
  p_pontuacao smallint default null,
  p_item9 smallint default null,
  p_dominios smallint[] default null,
  p_foto_path text default null,
  p_retifica_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_total_dominios int;
  v_pontuacao int := p_pontuacao;
  v_aplicacao_id uuid;
begin
  select jsonb_array_length(i.dominios) into v_total_dominios
  from public.instrumento i
  where i.codigo = p_instrumento_codigo;

  if not found then
    raise exception 'Instrumento desconhecido.';
  end if;

  if v_total_dominios > 0 then
    if coalesce(cardinality(p_dominios), 0) <> v_total_dominios then
      raise exception 'Informe a contagem de todos os % domínios.', v_total_dominios;
    end if;
    select sum(c) into v_pontuacao from unnest(p_dominios) c;
  elsif coalesce(cardinality(p_dominios), 0) > 0 then
    raise exception 'Este instrumento não tem domínios.';
  end if;

  if p_foto_path is not null and not exists (
    select 1 from public.consentimento c
    where c.paciente_id = p_paciente_id
      and c.finalidade = 'registro_foto'
      and c.revogado_em is null
  ) then
    raise exception 'Sem consentimento do responsável para registrar foto.';
  end if;

  -- libera o insert em aplicacao/aplicacao_dominio (ver políticas *_insert)
  perform set_config('app.rpc', 'registrar_aplicacao', true);

  insert into public.aplicacao (paciente_id, instrumento_codigo, data, pontuacao, item9, foto_path, retifica_id)
  values (p_paciente_id, p_instrumento_codigo, p_data, v_pontuacao, p_item9, p_foto_path, p_retifica_id)
  returning id into v_aplicacao_id;

  insert into public.aplicacao_dominio (aplicacao_id, dominio, contagem)
  select v_aplicacao_id, (d.ordem - 1)::smallint, d.contagem
  from unnest(p_dominios) with ordinality as d (contagem, ordem);

  perform set_config('app.rpc', '', true);

  return v_aplicacao_id;
end;
$$;
comment on function public.registrar_aplicacao is
  'Registra aplicação de instrumento (único caminho de escrita em aplicacao/aplicacao_dominio). Com domínios, p_dominios traz as contagens na ordem de instrumento.dominios e pontuacao = soma (p_pontuacao ignorado). p_item9 obrigatório só no PHQ-A. p_foto_path exige consentimento registro_foto ativo. p_retifica_id aponta a aplicação corrigida. Retorna o id.';

revoke execute on function public.criar_paciente(text, date, text, text, text, text, text, text, text, boolean) from public, anon;
revoke execute on function public.agendar_sessoes(uuid, date, time, smallint, text, text, smallint) from public, anon;
revoke execute on function public.registrar_aplicacao(uuid, text, date, smallint, smallint, smallint[], text, uuid) from public, anon;
grant execute on function public.criar_paciente(text, date, text, text, text, text, text, text, text, boolean) to authenticated;
grant execute on function public.agendar_sessoes(uuid, date, time, smallint, text, text, smallint) to authenticated;
grant execute on function public.registrar_aplicacao(uuid, text, date, smallint, smallint, smallint[], text, uuid) to authenticated;
