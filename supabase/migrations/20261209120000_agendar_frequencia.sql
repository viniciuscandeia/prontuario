-- Recorrência com frequência: semanal, quinzenal ou mensal (mesmo dia da semana no mês).
drop function public.agendar_sessoes(uuid, date, time, smallint, text, text, smallint);

create function public.agendar_sessoes(
  p_paciente_id uuid,
  p_data date,
  p_inicio time,
  p_duracao_min smallint default 50,
  p_tipo text default 'crianca',
  p_nota text default null,
  p_quantidade smallint default 1,
  p_frequencia text default 'semanal'
)
returns setof uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_max smallint;
begin
  if p_frequencia is null or p_frequencia not in ('semanal', 'quinzenal', 'mensal') then
    raise exception 'Frequência inválida.';
  end if;
  v_max := case when p_frequencia = 'mensal' then 12 else 26 end;
  if p_quantidade is null or p_quantidade not between 1 and v_max then
    raise exception 'Informe entre 1 e % sessões.', v_max;
  end if;

  return query
  with datas as (
    select s,
      case p_frequencia
        when 'semanal' then p_data + 7 * s
        when 'quinzenal' then p_data + 14 * s
        else (
          -- n-ésima ocorrência do mesmo dia da semana no mês s; se não existir (5ª), a última
          select case when c >= (m + interval '1 month')::date then c - 7 else c end
          from (select (date_trunc('month', p_data) + (s * interval '1 month'))::date as m) a,
               lateral (select (a.m + ((extract(isodow from p_data)::int - extract(isodow from a.m)::int + 7) % 7)
                                 + 7 * ((extract(day from p_data)::int - 1) / 7))::date as c) b
        )
      end as data
    from generate_series(0, p_quantidade - 1) s
  ),
  criadas as (
    insert into public.sessao (paciente_id, data, inicio, duracao_min, tipo, nota)
    select p_paciente_id, d.data, p_inicio, p_duracao_min, p_tipo, p_nota from datas d
    returning id, data
  )
  select id from criadas order by data;
end;
$$;
comment on function public.agendar_sessoes is
  'Cria 1..26 sessões (1..12 se mensal) a partir de p_data, no mesmo horário. p_frequencia: semanal (+7 d), quinzenal (+14 d) ou mensal (mesmo dia da semana, mesma posição no mês; 5ª ocorrência inexistente vira a última). Falha inteira se alguma sobrepõe (23P01), cai em domingo ou fora de 08–20 h (23514). Retorna os ids na ordem das datas.';

revoke execute on function public.agendar_sessoes(uuid, date, time, smallint, text, text, smallint, text) from public, anon;
grant execute on function public.agendar_sessoes(uuid, date, time, smallint, text, text, smallint, text) to authenticated;
