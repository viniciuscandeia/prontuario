# Contrato de schema — prontuário infantojuvenil

Fonte única entre a sessão de banco (`supabase/`) e a de front (`src/`).
Mudou algo aqui? Avise a outra sessão. Os tipos gerados (`src/lib/database.types.ts`)
substituem este documento como fonte de verdade quando existirem.

## Convenções
- Schema `public` exposto via Data API; `private` não exposto (funções security definer, hooks, triggers).
- Tabela no singular, snake_case, sem acento. FK `<entidade>_id`. Constraints `pk_ fk_ uq_ ck_ ix_`.
- `id uuid primary key default gen_random_uuid()` (exceto onde indicado).
- `criado_em timestamptz not null default now()`, `atualizado_em timestamptz not null default now()` (trigger) em toda tabela mutável.
- NOT NULL por padrão; `null` só onde escrito.
- Texto obrigatório: `ck_<tabela>_<col>_preenchido check (btrim(col) <> '')`.
- Datas civis (`date`, `time`) para agenda e nascimento; instantes em `timestamptz`.

## Identidade, tenancy e acesso

Claims no JWT (Custom Access Token hook `private.custom_access_token_hook`, lê `membro` ativo):

| Claim | Tipo | Origem |
|---|---|---|
| `clinica_id` | uuid (texto) | `membro.clinica_id` |
| `papel` | `'admin' \| 'terapeuta'` | `membro.papel` |
| `aal` | `'aal1' \| 'aal2'` | Supabase Auth |

Sem membro ativo → claims ausentes → toda política falha fechada.

Colunas de escopo em **toda tabela clínica**:
```sql
clinica_id   uuid not null default (auth.jwt() ->> 'clinica_id')::uuid   -- DEFAULT não aceita subconsulta
terapeuta_id uuid not null default auth.uid()
```
O cliente **não envia** essas colunas; os defaults preenchem. `paciente` tem
`fk_paciente_membro (clinica_id, terapeuta_id) → membro(clinica_id, usuario_id) on delete restrict`
(terapeuta precisa ser membro da clínica; apagar o usuário fica bloqueado enquanto houver pacientes).
Filhas de `paciente` têm FK composta `(clinica_id, terapeuta_id, paciente_id) → paciente(clinica_id, terapeuta_id, id)`
(exige `uq_paciente_escopo unique (clinica_id, terapeuta_id, id)`), impedindo misturar escopos; elas não têm FK
própria para `auth.users` (o escopo vem transitivamente do paciente). Toda referência entre tabelas clínicas
também é composta pelo escopo (FK ignora RLS; sem isso dava para apontar para linha alheia pelo uuid).

Políticas (todas `to authenticated`, nada para `anon`):
```sql
-- permissiva, por ação (select/insert/update/delete), USING + WITH CHECK:
clinica_id   = ((select auth.jwt()) ->> 'clinica_id')::uuid
and terapeuta_id = (select auth.uid())

-- restritiva, em toda tabela e em storage.objects:
((select auth.jwt()) ->> 'aal') = 'aal2'
```
Admin **não** enxerga pacientes de outras terapeutas. Admin só tem poder extra em `convite` e `membro`.

Grants: `grant select, insert, update, delete on <tabela> to authenticated` só nas tabelas listadas
como graváveis; `alter default privileges ... revoke execute on functions from public`;
`grant execute` dos hooks a `supabase_auth_admin`.

## Tabelas

### clinica
```sql
id      uuid pk
nome    text not null
criado_em, atualizado_em
```
Cliente: `select` da própria (`id = jwt.clinica_id`). Sem escrita (bootstrap por `supabase/bootstrap.sql`).

### membro
```sql
clinica_id     uuid not null fk clinica
usuario_id     uuid not null fk auth.users on delete cascade
papel          text not null ck in ('admin','terapeuta')
nome_exibicao  text not null           -- ex.: "Ana Moreira"
registro_crp   text null
ativo          boolean not null default true
criado_em, atualizado_em
pk (clinica_id, usuario_id); uq (usuario_id)  -- v1: um usuário, uma clínica
```
Cliente: `select` dos membros da própria clínica (para nome na UI); `update` de `ativo`/`papel` só se `jwt.papel = 'admin'`
e nunca na própria linha (evita a clínica ficar sem admin); `update` de `nome_exibicao`/`registro_crp` só da própria linha.
Grant de update só nessas 4 colunas; regras de coluna no trigger `private.validar_update_membro` (P0001).
Criação só pelo trigger de cadastro.

### convite
```sql
id           uuid pk
clinica_id   uuid not null default jwt.clinica_id fk clinica
email        citext not null
papel        text not null ck in ('admin','terapeuta') default 'terapeuta'
expira_em    timestamptz not null default now() + interval '7 days'
usado_em     timestamptz null
criado_por   uuid null default auth.uid() fk auth.users on delete set null   -- null = bootstrap
criado_em
uq parcial (clinica_id, email) where usado_em is null
```
Cliente: `select/insert/delete` só `jwt.papel = 'admin'` da própria clínica. Insert só das colunas `email`, `papel`,
`expira_em` (o resto vem de default). Sem `update` (uso é marcado pelo trigger). Comparação de e-mail sem diferenciar maiúsculas.

Fluxo de cadastro:
1. `private.before_user_created_hook` (Before User Created): rejeita se não houver convite com `email` igual, `usado_em is null`, `expira_em > now()`.
   Resposta ao cliente: HTTP 400, `msg: "Não foi possível concluir o cadastro."` (genérica; não revela se o e-mail existe).
2. Trigger `after insert on auth.users` (`private.ao_criar_usuario`, security definer): cria `membro` com `papel` do convite,
   `nome_exibicao = raw_user_meta_data->>'nome'` (só exibição; nunca usado em autorização; se vazio, parte local do e-mail)
   e marca `usado_em`. Sem convite válido, aborta (42501): continua fechado mesmo com o hook desligado.
3. Front: `signUp({ email, password, options: { data: { nome } } })` → e-mail com código de 6 dígitos →
   `verifyOtp({ email, token, type: 'signup' })` → `updateUser({ password })` → enroll MFA TOTP → `aal2`.
   O `updateUser` é obrigatório: um segundo `signUp` no mesmo e-mail antes da confirmação mantém a senha do
   primeiro, então quem soubesse o e-mail convidado poderia se cadastrar antes e entrar depois da confirmação.

Hooks rodam como `supabase_auth_admin` (security invoker, como a doc recomenda): ele tem `usage` em `private`,
`select` em `membro`/`convite` e política `using (true)` só para esse papel.

### paciente  *(escopo)*
```sql
id            uuid pk
clinica_id, terapeuta_id            -- escopo
nome          text not null
nascimento    date null
escola        text null
queixa        text not null
inicio        date not null default hoje_sp       -- hoje_sp = (now() at time zone 'America/Sao_Paulo')::date
situacao      text not null default 'ativo' ck in ('ativo','pausa','alta')
situacao_nota text null              -- ex.: "Em pausa até 15/12 (viagem da família)"
pausa_ate     date null
criado_em, atualizado_em
uq_paciente_escopo (clinica_id, terapeuta_id, id)
ix (clinica_id, terapeuta_id, situacao)
```
Sem exclusão na prática: filhas usam FK restrict e `consentimento` não tem delete. Encerrar = `situacao = 'alta'`.

### responsavel  *(escopo, filha de paciente)*
```sql
id, clinica_id, terapeuta_id, paciente_id
uq_responsavel_escopo (clinica_id, terapeuta_id, paciente_id, id)
nome        text not null
parentesco  text not null            -- "mãe", "pai", "avó"...
telefone    text null                -- livre na UI, normalizado E.164 pelo front quando possível
principal   boolean not null default false
uq parcial (paciente_id) where principal
criado_em, atualizado_em
```
Regra de UI: paciente nasce com 1 responsável principal (mesma transação via RPC abaixo).

### consentimento  *(escopo, filha de paciente)*
```sql
id, clinica_id, terapeuta_id, paciente_id
responsavel_id uuid not null    -- fk composta: responsável do MESMO paciente, on delete restrict
finalidade     text not null ck in ('tratamento','registro_foto')
versao_texto   text not null           -- ex.: 'termo-v1-2026-12'
canal          text not null ck in ('presencial_assinado','digital')
concedido_em   timestamptz not null default now()
revogado_em    timestamptz null
```
Sem `delete`; revogação = `update revogado_em` (grant de update só nessa coluna). Sem `criado_em`/`atualizado_em` (`concedido_em` faz o papel).

### objetivo  *(escopo, filha de paciente)*
```sql
id, clinica_id, terapeuta_id, paciente_id
texto         text not null
status        text not null default 'nao_iniciado' ck in ('nao_iniciado','em_andamento','alcancado')
desde         date not null default hoje_sp
alcancado_em  timestamptz null       -- preenchido/limpo por trigger ao mudar status
criado_em, atualizado_em
```

### sessao  *(escopo, filha de paciente; agenda)*
```sql
id, clinica_id, terapeuta_id, paciente_id
data          date not null
inicio        time not null
duracao_min   smallint not null default 50 ck in (30,45,50,60)
fuso          text not null default 'America/Sao_Paulo'
tipo          text not null default 'crianca' ck in ('crianca','resp','familia','escola')
nota          text null              -- "Sessão lúdica", objetivo do encontro
status        text not null default 'agendada'
              ck in ('agendada','realizada','cancelada','falta','falta_sem_aviso')
periodo       tstzrange not null default 'empty'  -- trigger sobrescreve: [data+inicio em fuso, +duracao).
                                     -- O default só existe para o cliente não precisar enviar.
                                     -- (coluna gerada não dá: AT TIME ZONE não é imutável)
criado_em, atualizado_em
ck extract(isodow from data) <> 7                       -- sem domingo
ck inicio >= '08:00' and inicio + duracao_min * interval '1 minute' <= '20:00'
ex_sessao_sobreposta exclude using gist (terapeuta_id with =, periodo with &&) where (status <> 'cancelada')
ix (terapeuta_id, data)
uq_sessao_escopo (clinica_id, terapeuta_id, paciente_id, id)
```
Front traduz erro `23P01` → "Já existe sessão nesse horário. Escolha outro horário."
Recorrência v1: front cria N linhas ("repetir semanalmente por N semanas") via RPC `agendar_sessoes`.

### evolucao  *(escopo, filha de paciente)*
```sql
id, clinica_id, terapeuta_id, paciente_id
sessao_id     uuid null; fk composta (clinica_id, terapeuta_id, paciente_id, sessao_id) → sessao
              on delete set null (sessao_id)   -- sessão do MESMO paciente
              uq parcial (sessao_id) where sessao_id is not null
data          date not null default hoje_sp
duracao_min   smallint not null default 50 ck in (30,45,50,60)
tipo          text not null default 'crianca' ck in ('crianca','resp','familia','escola')
temas         text not null          -- "Temas da sessão" (obrigatório)
intervencoes  text null              -- "Intervenções e observações clínicas"
humor         smallint null ck between 1 and 5
risco         smallint not null ck between 0 and 2   -- 0 nenhum, 1 atenção, 2 ação necessária
combinados    text null
ck_evolucao_risco_combinados check (risco <> 2 or btrim(coalesce(combinados,'')) <> '')
criado_em, atualizado_em
ix (paciente_id, data desc)
```
Ao inserir com `sessao_id`, trigger muda `sessao.status` de `agendada` → `realizada`.

### evolucao_objetivo  *(escopo)*
```sql
clinica_id, terapeuta_id
evolucao_id  uuid not null fk composta de escopo → evolucao on delete cascade
objetivo_id  uuid not null fk composta de escopo → objetivo on delete restrict
pk (evolucao_id, objetivo_id); ix (clinica_id, terapeuta_id, objetivo_id)
```
Grants: `select, insert, delete` (sem update).
```sql
```

### rascunho_evolucao
```sql
usuario_id   uuid not null default auth.uid()
paciente_id  uuid not null
-- fk (clinica_id, usuario_id, paciente_id) → paciente(clinica_id, terapeuta_id, id) on delete cascade: só paciente próprio
clinica_id   uuid not null default jwt.clinica_id
conteudo     jsonb not null          -- forma do formulário de evolução (livre p/ o front)
atualizado_em timestamptz not null default now()
pk (usuario_id, paciente_id)
```
Política: `usuario_id = auth.uid()` e `clinica_id = jwt.clinica_id` (+ aal2). Front faz `upsert` com debounce ~1 s; apaga ao salvar/descartar.
Não é auditado (rascunho, não prontuário).

### instrumento  *(catálogo, só leitura)*
```sql
codigo        text pk               -- 'SCARED' | 'PHQ-A' | 'SOCIALLY_SAVVY'
nome          text not null
maximo        smallint not null
corte         smallint null
idade_min     smallint null
idade_max     smallint null
maior_melhor  boolean not null default false
faixas        jsonb not null default '[]'   -- [{"ate":24,"rotulo":"abaixo do corte"}, ...] em ordem
dominios      jsonb not null default '[]'   -- [{"nome":"Joint Attending","maximo":9}, ...] em ordem
ticks         jsonb not null                -- [0,40,80]
```
Seed (migration):
- SCARED: max 82, corte 25, idade 8–18, faixas ≤24 abaixo do corte / ≤25 no corte / ≤82 acima do corte, ticks [0,40,80].
- PHQ-A: max 27, idade 11–17, faixas ≤4 mínima / ≤9 leve / ≤14 moderada / ≤19 moderadamente grave / ≤27 grave, ticks [0,10,20].
- SOCIALLY_SAVVY (nome "Socially Savvy"): max 110, maior_melhor, ticks [0,50,100], domínios Joint Attending 9,
  Social Play 24, Self-regulation 18, Social / Emotional 6, Social Language 24, Classroom / Group Behavior 23, Non Verbal 6.

### aplicacao  *(escopo, filha de paciente)*
```sql
id, clinica_id, terapeuta_id, paciente_id
instrumento_codigo text not null fk instrumento
data         date not null default hoje_sp
pontuacao    smallint not null ck >= 0          -- trigger valida <= instrumento.maximo (P0001)
item9        smallint null ck between 0 and 3   -- ck: obrigatório se PHQ-A, nulo caso contrário (23514)
foto_path    text null                          -- chave no bucket aplicacao-foto; ck: começa com '{clinica_id}/{terapeuta_id}/'
criado_em
ix (paciente_id, instrumento_codigo, data)
```
Imutável: grants `select, insert, delete` (corrigir = apagar e registrar de novo). Idem `aplicacao_dominio`.
Front: PHQ-A com `item9 > 0` abre "Registrar evolução" com aviso de risco (regra de UI, não de banco).

### aplicacao_dominio  *(escopo)*
```sql
clinica_id, terapeuta_id
aplicacao_id uuid not null fk composta de escopo → aplicacao on delete cascade
dominio      smallint not null            -- índice em instrumento.dominios
contagem     smallint not null ck >= 0    -- trigger valida <= dominios[dominio].maximo (P0001)
pk (aplicacao_id, dominio)
```
Socially Savvy: `aplicacao.pontuacao` = soma dos domínios (RPC `registrar_aplicacao` grava ambos atomicamente).

### acompanhamento  *(escopo, filha de paciente)*
```sql
id, clinica_id, terapeuta_id, paciente_id
tipo                text not null ck in ('reaplicacao','devolutiva')
instrumento_codigo  text null fk instrumento   -- obrigatório se reaplicacao (ck)
previsto_para       date not null
descricao           text null                  -- "Devolutiva aos responsáveis"
concluido_em        timestamptz null
criado_em, atualizado_em
ix (terapeuta_id, previsto_para) where concluido_em is null
```

### private.auditoria  *(append-only, schema não exposto, sem grant ao cliente)*
```sql
id           bigint generated always as identity pk
clinica_id   uuid not null
tabela       text not null
registro_id  text not null
operacao     text not null ck in ('INSERT','UPDATE','DELETE')
usuario_id   uuid null
em           timestamptz not null default now()
campos       text[] not null default '{}'   -- nomes das colunas alteradas; NUNCA valores
```
Trigger `private.auditar()` (security definer, `search_path = ''`) em `membro`, `convite` e todas as tabelas clínicas
(exceto `rascunho_evolucao`). `registro_id` = id, ou chave composta unida por `:`. INSERT lista colunas não nulas;
UPDATE lista colunas alteradas; DELETE lista vazia. Trigger bloqueia update/delete/truncate.

## Views (`with (security_invoker = true)`, select para authenticated)

### sessao_pendente — sessões passadas sem evolução
| coluna | tipo |
|---|---|
| id | uuid (sessao) |
| paciente_id | uuid |
| paciente_nome | text |
| data | date |
| inicio | time |
| fim | time |
| tipo | text |
| nota | text null |

Regra: `upper(periodo) <= now()` e `status in ('agendada','realizada')` e sem `evolucao.sessao_id`.

### frequencia_semanal — presença por paciente e semana (segunda-feira)
| coluna | tipo |
|---|---|
| paciente_id | uuid |
| semana | date (segunda) |
| previstas | int (status ≠ cancelada, já passadas) |
| presentes | int (status = realizada ou com evolução) |
| percentual | int 0–100 null (null se previstas = 0) |

Front calcula "frequência em queda" (média 4 últimas − 4 anteriores ≤ −15) e "sem evolução ≥ 7 dias".

## RPCs (`security invoker`, em `public`, `grant execute to authenticated`)
| função | faz |
|---|---|
| `criar_paciente(p jsonb) returns uuid` | paciente + responsável principal + consentimento 'tratamento' na mesma transação |
| `agendar_sessoes(p jsonb, semanas int default 1) returns setof uuid` | cria 1..N sessões semanais; falha inteira se alguma sobrepõe |
| `registrar_aplicacao(p jsonb) returns uuid` | aplicacao + aplicacao_dominio (soma para Socially Savvy) |

Formato dos `jsonb` (também no `comment on function`):
```jsonc
// criar_paciente
{ "nome": "...", "queixa": "...", "nascimento"?: "AAAA-MM-DD", "escola"?: "...", "inicio"?: "AAAA-MM-DD",
  "responsavel": { "nome": "...", "parentesco": "mãe", "telefone"?: "+55..." },
  "consentimento": { "versao_texto": "termo-v1-2026-12", "canal": "presencial_assinado" | "digital" } }
// agendar_sessoes(p, semanas 1..52): ids na ordem das datas
{ "paciente_id": "uuid", "data": "AAAA-MM-DD", "inicio": "HH:MM", "duracao_min"?: 50, "tipo"?: "crianca", "nota"?: "..." }
// registrar_aplicacao
{ "paciente_id": "uuid", "instrumento_codigo": "PHQ-A", "data"?: "AAAA-MM-DD", "pontuacao"?: 10, "item9"?: 0,
  "foto_path"?: "{clinica_id}/{terapeuta_id}/{uuid}.jpg",
  "dominios"?: [9, 20, 15, 6, 22, 20, 5] }   // contagens na ordem de instrumento.dominios; pontuacao = soma
```

## Storage
- Bucket `aplicacao-foto`: privado, 5 MB, `image/jpeg, image/png, image/webp`.
- Caminho: `{clinica_id}/{terapeuta_id}/{uuid}.jpg` (sem nome de paciente).
- Políticas em `storage.objects`: `bucket_id = 'aplicacao-foto'` e
  `(storage.foldername(name))[1] = jwt.clinica_id` e `[2] = auth.uid()::text`; restritiva aal2.
- Front: re-encode no canvas (lado maior 1600 px, JPEG 0,8; remove EXIF) antes do upload; exibe via `createSignedUrl(path, 60)`.

## Códigos de erro que o front trata
| código | origem | mensagem na UI |
|---|---|---|
| `23P01` | sobreposição de sessão | "Já existe sessão nesse horário. Escolha outro horário." |
| `23514` | check (ex.: risco 2 sem combinados, domingo) | mensagem do campo correspondente |
| `42501` | sem permissão / aal1 | redireciona para MFA |
| `P0001` | triggers de validação e RPCs | texto da exceção (pt-BR, escrito pela sessão de banco) |
| `23503` | FK de escopo (ex.: sessão de outro paciente) | erro genérico |

## Bootstrap e dados locais
- Remoto: `supabase/bootstrap.sql`, rodado à mão uma vez (primeira clínica + convite da admin). Não é migration
  (o e-mail da admin não fica versionado).
- Local: `supabase/seed.sql` (dados fictícios do protótipo, datas deslocadas para a semana atual).
  Logins `ana@exemplo.test` (admin + 5 pacientes) e `bruno@exemplo.test` (terapeuta sem pacientes), senha `Senha-local-123`.
  E-mails locais em http://127.0.0.1:54324 (templates com `{{ .Token }}` em `supabase/templates/`).
