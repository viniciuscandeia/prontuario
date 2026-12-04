-- Views derivadas da agenda. security_invoker: respeitam a RLS de quem consulta.

-- Sessões já terminadas, não canceladas/faltadas, ainda sem evolução.
create view public.sessao_pendente with (security_invoker = true) as
select
  s.id,
  s.paciente_id,
  p.nome as paciente_nome,
  s.data,
  s.inicio,
  s.inicio + make_interval(mins => s.duracao_min) as fim,
  s.tipo,
  s.nota
from public.sessao s
join public.paciente p on p.id = s.paciente_id
where upper(s.periodo) <= now()
  and s.status in ('agendada', 'realizada')
  and not exists (select 1 from public.evolucao e where e.sessao_id = s.id);

-- Presença por paciente e semana (segunda-feira), só sessões já terminadas e não canceladas.
-- previstas: presença informada (realizada, falta, falta_sem_aviso ou com evolução).
-- nao_informadas: ainda 'agendada' e sem evolução; ficam fora do denominador.
create view public.frequencia_semanal with (security_invoker = true) as
with base as (
  select
    s.paciente_id,
    s.data - (extract(isodow from s.data)::int - 1) as semana,
    s.status = 'realizada' or e.id is not null as presente,
    s.status in ('falta', 'falta_sem_aviso') as ausente
  from public.sessao s
  left join public.evolucao e on e.sessao_id = s.id
  where s.status <> 'cancelada'
    and upper(s.periodo) <= now()
)
select
  paciente_id,
  semana,
  count(*) filter (where presente or ausente)::int as previstas,
  count(*) filter (where presente)::int as presentes,
  count(*) filter (where not presente and not ausente)::int as nao_informadas,
  (round(100.0 * count(*) filter (where presente)
         / nullif(count(*) filter (where presente or ausente), 0)))::int as percentual
from base
group by paciente_id, semana;

revoke all on public.sessao_pendente, public.frequencia_semanal from anon, authenticated;
grant select on public.sessao_pendente, public.frequencia_semanal to authenticated;
