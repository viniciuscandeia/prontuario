-- Bootstrap do REMOTO: primeira clínica + convite da admin. Rodar UMA vez, à mão, no SQL Editor
-- (ou psql) do projeto, depois do db push e com os 2 hooks ativos. Não é migration: o e-mail da
-- admin não fica versionado e não roda no db reset local (lá vale o seed.sql).
--
-- 1. Troque os dois valores abaixo.
-- 2. Rode. O convite vale 7 dias.
-- 3. A admin se cadastra pelo app com esse e-mail (código de 6 dígitos + MFA TOTP).

begin;

with nova as (
  insert into public.clinica (nome)
  values ('NOME DA CLÍNICA')                 -- <<< trocar
  returning id
)
insert into public.convite (clinica_id, email, papel, criado_por)
select id, 'EMAIL-DA-ADMIN@exemplo.com', 'admin', null   -- <<< trocar
from nova;

-- confere antes do commit
select c.nome, v.email, v.papel, v.expira_em
from public.convite v
join public.clinica c on c.id = v.clinica_id;

commit;
