-- RPCs transacionais (security invoker: passam pela RLS de quem chama).

create function public.criar_paciente(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_paciente_id uuid;
  v_responsavel_id uuid;
begin
  insert into public.paciente (nome, nascimento, escola, queixa, inicio)
  values (
    p ->> 'nome',
    (p ->> 'nascimento')::date,
    p ->> 'escola',
    p ->> 'queixa',
    coalesce((p ->> 'inicio')::date, (now() at time zone 'America/Sao_Paulo')::date)
  )
  returning id into v_paciente_id;

  insert into public.responsavel (paciente_id, nome, parentesco, telefone, principal)
  values (
    v_paciente_id,
    p -> 'responsavel' ->> 'nome',
    p -> 'responsavel' ->> 'parentesco',
    p -> 'responsavel' ->> 'telefone',
    true
  )
  returning id into v_responsavel_id;

  insert into public.consentimento (paciente_id, responsavel_id, finalidade, versao_texto, canal)
  values (
    v_paciente_id,
    v_responsavel_id,
    'tratamento',
    p -> 'consentimento' ->> 'versao_texto',
    p -> 'consentimento' ->> 'canal'
  );

  return v_paciente_id;
end;
$$;
comment on function public.criar_paciente(jsonb) is
$c$Cria paciente + responsável principal + consentimento 'tratamento' numa transação. Retorna o id do paciente.
p = {
  "nome": text, "queixa": text, "nascimento"?: "AAAA-MM-DD", "escola"?: text, "inicio"?: "AAAA-MM-DD" (padrão: hoje),
  "responsavel": { "nome": text, "parentesco": text, "telefone"?: text },
  "consentimento": { "versao_texto": text, "canal": "presencial_assinado" | "digital" }
}$c$;

create function public.agendar_sessoes(p jsonb, semanas int default 1)
returns setof uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if semanas is null or semanas not between 1 and 52 then
    raise exception 'Informe entre 1 e 52 semanas.';
  end if;

  return query
  with criadas as (
    insert into public.sessao (paciente_id, data, inicio, duracao_min, tipo, nota)
    select
      (p ->> 'paciente_id')::uuid,
      (p ->> 'data')::date + 7 * s,
      (p ->> 'inicio')::time,
      coalesce((p ->> 'duracao_min')::smallint, 50),
      coalesce(p ->> 'tipo', 'crianca'),
      p ->> 'nota'
    from generate_series(0, semanas - 1) s
    returning id
  )
  select id from criadas;
end;
$$;
comment on function public.agendar_sessoes(jsonb, int) is
$c$Cria 1..52 sessões semanais a partir de "data" (mesmo dia da semana e horário). Falha inteira se alguma
sobrepõe outra (23P01), cai em domingo ou fora de 08–20 h (23514). Retorna os ids na ordem das datas.
p = { "paciente_id": uuid, "data": "AAAA-MM-DD", "inicio": "HH:MM", "duracao_min"?: 30|45|50|60 (padrão 50),
      "tipo"?: "crianca"|"resp"|"familia"|"escola" (padrão "crianca"), "nota"?: text }$c$;

create function public.registrar_aplicacao(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_dominios_instrumento jsonb;
  v_contagens jsonb := coalesce(nullif(p -> 'dominios', 'null'::jsonb), '[]'::jsonb);
  v_pontuacao int;
  v_aplicacao_id uuid;
begin
  select i.dominios into v_dominios_instrumento
  from public.instrumento i
  where i.codigo = p ->> 'instrumento_codigo';

  if not found then
    raise exception 'Instrumento desconhecido.';
  end if;

  if jsonb_array_length(v_dominios_instrumento) > 0 then
    if jsonb_typeof(v_contagens) <> 'array'
       or jsonb_array_length(v_contagens) <> jsonb_array_length(v_dominios_instrumento) then
      raise exception 'Informe a contagem de todos os % domínios.', jsonb_array_length(v_dominios_instrumento);
    end if;
    select sum(c::int) into v_pontuacao from jsonb_array_elements_text(v_contagens) c;
  else
    if jsonb_array_length(v_contagens) > 0 then
      raise exception 'Este instrumento não tem domínios.';
    end if;
    v_pontuacao := (p ->> 'pontuacao')::int;
  end if;

  insert into public.aplicacao (paciente_id, instrumento_codigo, data, pontuacao, item9, foto_path)
  values (
    (p ->> 'paciente_id')::uuid,
    p ->> 'instrumento_codigo',
    coalesce((p ->> 'data')::date, (now() at time zone 'America/Sao_Paulo')::date),
    v_pontuacao,
    (p ->> 'item9')::smallint,
    p ->> 'foto_path'
  )
  returning id into v_aplicacao_id;

  insert into public.aplicacao_dominio (aplicacao_id, dominio, contagem)
  select v_aplicacao_id, (c.ordem - 1)::smallint, c.valor::smallint
  from jsonb_array_elements_text(v_contagens) with ordinality as c (valor, ordem);

  return v_aplicacao_id;
end;
$$;
comment on function public.registrar_aplicacao(jsonb) is
$c$Registra aplicação de instrumento. Com domínios (Socially Savvy), grava aplicacao_dominio e
pontuacao = soma das contagens (campo "pontuacao" ignorado). Retorna o id da aplicação.
p = { "paciente_id": uuid, "instrumento_codigo": text, "data"?: "AAAA-MM-DD" (padrão: hoje),
      "pontuacao"?: int (obrigatório sem domínios), "item9"?: 0..3 (obrigatório só no PHQ-A),
      "foto_path"?: "{clinica_id}/{terapeuta_id}/{uuid}.jpg",
      "dominios"?: [int, ...] (contagem por domínio, na ordem de instrumento.dominios) }$c$;

revoke execute on function public.criar_paciente(jsonb) from public, anon;
revoke execute on function public.agendar_sessoes(jsonb, int) from public, anon;
revoke execute on function public.registrar_aplicacao(jsonb) from public, anon;
grant execute on function public.criar_paciente(jsonb) to authenticated;
grant execute on function public.agendar_sessoes(jsonb, int) to authenticated;
grant execute on function public.registrar_aplicacao(jsonb) to authenticated;
