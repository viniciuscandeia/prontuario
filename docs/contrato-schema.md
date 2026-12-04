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

Sem membro ativo → claims ausentes → toda política falha fechada.

Colunas de escopo em **toda tabela clínica**:
```sql
clinica_id   uuid not null default ((select auth.jwt()) ->> 'clinica_id')::uuid
terapeuta_id uuid not null default (select auth.uid()) references auth.users(id) on delete restrict
```
O cliente **não envia** essas colunas; os defaults preenchem. Filhas de `paciente` têm FK composta
`(clinica_id, terapeuta_id, paciente_id) → paciente(clinica_id, terapeuta_id, id)`
(exige `uq_paciente_escopo unique (clinica_id, terapeuta_id, id)`), impedindo misturar escopos.

Políticas (todas `to authenticated`, nada para `anon`):
```sql
-- permissiva, por ação (select/insert/update/delete), USING + WITH CHECK:
clinica_id   = ((select auth.jwt()) ->> 'clinica_id')::uuid
and terapeuta_id = (select auth.uid())
```
Admin **não** enxerga pacientes de outras terapeutas. Admin só tem poder extra em `convite` e `membro`.

Grants: por tabela, só o que a seção da tabela permite (ver "Permissões por tabela" abaixo); `alter default privileges ... revoke execute on functions from public`;
`grant execute` dos hooks a `supabase_auth_admin`.

## Permissões por tabela (grants a `authenticated`)
Prontuário é registro clínico: **não se apaga e não se reescreve em silêncio.**

| tabela | select | insert | update | delete |
|---|---|---|---|---|
| paciente, responsavel, objetivo, sessao, acompanhamento | ✔ | ✔ | ✔ | — |
| evolucao | ✔ | ✔ | só nas 24 h após `criado_em` (política) | — |
| evolucao_objetivo | ✔ | ✔ | — | só nas 24 h da evolução |
| aplicacao, aplicacao_dominio | ✔ | via RPC | — | — |
| consentimento | ✔ | ✔ | só coluna `revogado_em` (grant por coluna) | — |
| rascunho_evolucao | ✔ | ✔ | ✔ | ✔ |
| convite (admin) | ✔ | ✔ | — | ✔ |
| membro | ✔ | — | ver seção | — |
| clinica, instrumento, views | ✔ | — | — | — |

Erro de evolução após 24 h ou de aplicação: **retificação** = nova linha com `retifica_id` apontando a original;
a UI mostra a mais recente e marca "retificada em dd/mm".

## Tabelas

### clinica
```sql
id      uuid pk
nome    text not null
criado_em, atualizado_em
```
Cliente: `select` da própria (`id = jwt.clinica_id`). Sem escrita (bootstrap por migration).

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
Cliente: `select` dos membros da própria clínica (para nome na UI); `update` de `ativo`/`papel` só se `jwt.papel = 'admin'`;
`update` de `nome_exibicao`/`registro_crp` só da própria linha. Criação só pelo trigger de cadastro.

### convite
```sql
id           uuid pk
clinica_id   uuid not null default jwt.clinica_id fk clinica
email        citext not null
papel        text not null ck in ('admin','terapeuta') default 'terapeuta'
expira_em    timestamptz not null default now() + interval '7 days'
usado_em     timestamptz null
criado_por   uuid not null default auth.uid() fk auth.users
criado_em
uq parcial (clinica_id, email) where usado_em is null
```
Cliente: `select/insert/delete` só `jwt.papel = 'admin'` da própria clínica. Sem `update` (uso é marcado pelo trigger).

Fluxo de cadastro:
1. `private.before_user_created_hook` (Before User Created): rejeita se não houver convite com `email` igual, `usado_em is null`, `expira_em > now()`.
   Mensagem genérica (não revela se o e-mail existe).
2. Trigger `after insert on auth.users` (`private.ao_criar_usuario`): cria `membro` com `papel` do convite,
   `nome_exibicao = raw_user_meta_data->>'nome'` (só exibição; nunca usado em autorização) e marca `usado_em`.
3. Front: `signUp({ email, password, options: { data: { nome } } })` → e-mail com código de 6 dígitos →
   `verifyOtp({ email, token, type: 'signup' })` → sessão ativa. **Sem MFA** (decisão do usuário em 2026-12-04; ver Riscos em `docs/plano.md`).

### paciente  *(escopo)*
```sql
id            uuid pk
clinica_id, terapeuta_id            -- escopo
nome          text not null
nascimento    date null
escola        text null
queixa        text not null
inicio        date not null default current_date
situacao      text not null default 'ativo' ck in ('ativo','pausa','alta')
situacao_nota text null              -- ex.: "Em pausa até 15/12 (viagem da família)"
pausa_ate     date null
criado_em, atualizado_em
uq_paciente_escopo (clinica_id, terapeuta_id, id)
ix (clinica_id, terapeuta_id, situacao)
```

### responsavel  *(escopo, filha de paciente)*
```sql
id, clinica_id, terapeuta_id, paciente_id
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
responsavel_id uuid not null fk responsavel
finalidade     text not null ck in ('tratamento','registro_foto')
versao_texto   text not null           -- ex.: 'termo-v1-2026-12'
canal          text not null ck in ('presencial_assinado','digital')
concedido_em   timestamptz not null default now()
revogado_em    timestamptz null
```
Sem `delete`; revogação = `update revogado_em`.

### objetivo  *(escopo, filha de paciente)*
```sql
id, clinica_id, terapeuta_id, paciente_id
texto         text not null
status        text not null default 'nao_iniciado' ck in ('nao_iniciado','em_andamento','alcancado')
desde         date not null default current_date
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
periodo       tstzrange not null     -- trigger: [data+inicio em fuso, +duracao)
criado_em, atualizado_em
ck extract(isodow from data) <> 7                       -- sem domingo
ck inicio >= '08:00' and inicio + duracao_min * interval '1 minute' <= '20:00'
ex_sessao_sobreposta exclude using gist (terapeuta_id with =, periodo with &&) where (status <> 'cancelada')
ix (terapeuta_id, data)
```
Front traduz erro `23P01` → "Já existe sessão nesse horário. Escolha outro horário."
Recorrência v1: front cria N linhas ("repetir semanalmente por N semanas") via RPC `agendar_sessoes`.

### evolucao  *(escopo, filha de paciente)*
```sql
id, clinica_id, terapeuta_id, paciente_id
sessao_id     uuid null fk sessao on delete set null; uq parcial (sessao_id) where sessao_id is not null
data          date not null default current_date
duracao_min   smallint not null default 50 ck in (30,45,50,60)
tipo          text not null default 'crianca' ck in ('crianca','resp','familia','escola')
temas         text not null          -- "Temas da sessão" (obrigatório)
intervencoes  text null              -- "Intervenções e observações clínicas"
humor         smallint null ck between 1 and 5
risco         smallint not null ck between 0 and 2   -- 0 nenhum, 1 atenção, 2 ação necessária
combinados    text null
retifica_id   uuid null fk evolucao on delete restrict   -- esta linha corrige outra
ck_evolucao_risco_combinados check (risco <> 2 or btrim(coalesce(combinados,'')) <> '')
criado_em, atualizado_em
ix (paciente_id, data desc)
```
Política de update: `criado_em > now() - interval '24 hours'` (além do escopo).
Ao inserir com `sessao_id`, trigger muda `sessao.status` de `agendada` → `realizada`.

### evolucao_objetivo  *(escopo)*
```sql
clinica_id, terapeuta_id
evolucao_id  uuid not null fk evolucao on delete cascade
objetivo_id  uuid not null fk objetivo on delete restrict
pk (evolucao_id, objetivo_id); ix (objetivo_id)
```

### rascunho_evolucao
```sql
usuario_id   uuid not null default auth.uid() fk auth.users on delete cascade
paciente_id  uuid not null fk paciente on delete cascade
clinica_id   uuid not null default jwt.clinica_id
conteudo     jsonb not null          -- forma do formulário de evolução (livre p/ o front)
atualizado_em timestamptz not null default now()
pk (usuario_id, paciente_id)
```
Política: `usuario_id = auth.uid()` Front faz `upsert` com debounce ~1 s; apaga ao salvar/descartar.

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
data         date not null default current_date
pontuacao    smallint not null ck >= 0          -- trigger valida <= instrumento.maximo
item9        smallint null ck between 0 and 3   -- trigger: obrigatório se PHQ-A, nulo caso contrário
foto_path    text null                          -- chave no bucket aplicacao-foto
retifica_id  uuid null fk aplicacao on delete restrict
criado_em
ix (paciente_id, instrumento_codigo, data)
```
Front: PHQ-A com `item9 > 0` abre "Registrar evolução" com aviso de risco (regra de UI, não de banco).

### aplicacao_dominio  *(escopo)*
```sql
clinica_id, terapeuta_id
aplicacao_id uuid not null fk aplicacao on delete cascade
dominio      smallint not null            -- índice em instrumento.dominios
contagem     smallint not null ck >= 0    -- trigger valida <= dominios[dominio].maximo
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

### auditoria  *(append-only, sem grant ao cliente)*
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
Trigger `private.auditar()` (security definer, `search_path = ''`) em todas as tabelas com escopo,
**exceto `rascunho_evolucao`** (rascunho é efêmero; auditar cada autosave seria ruído).
Leitura não é auditada (limitação aceita: PostgREST não dá gancho barato de select).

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
| previstas | int — sessões passadas com presença **informada**: status in (realizada, falta, falta_sem_aviso) ou com evolução |
| presentes | int — status = realizada ou com evolução |
| nao_informadas | int — passadas, status = agendada e sem evolução (fora do denominador) |
| percentual | int 0–100 null (null se previstas = 0) |

Front calcula "frequência em queda" (média 4 últimas − 4 anteriores ≤ −15) e "sem evolução ≥ 7 dias".

## RPCs (`security invoker`, em `public`, `grant execute to authenticated`)
| função | faz |
|---|---|
Parâmetros nomeados e tipados (sem `jsonb` de entrada), para o tipo gerado servir ao front.
Chamada: `supabase.rpc('<nome>', { p_...: ... })`.

```sql
criar_paciente(
  p_nome text, p_nascimento date, p_escola text, p_queixa text,
  p_resp_nome text, p_resp_parentesco text, p_resp_telefone text,
  p_consent_versao text, p_consent_canal text,           -- consentimento 'tratamento' do responsável
  p_consent_foto boolean default false                   -- true cria também 'registro_foto'
) returns uuid                                           -- id do paciente; tudo na mesma transação

agendar_sessoes(
  p_paciente_id uuid, p_data date, p_inicio time,
  p_duracao_min smallint default 50, p_tipo text default 'crianca',
  p_nota text default null, p_semanas smallint default 1  -- 1..26; mesma hora, +7 dias cada
) returns setof uuid                                     -- falha inteira (23P01) se alguma sobrepõe

registrar_aplicacao(
  p_paciente_id uuid, p_instrumento_codigo text, p_data date,
  p_pontuacao smallint default null,                     -- obrigatório se o instrumento não tem domínios
  p_item9 smallint default null,                         -- obrigatório se PHQ-A
  p_dominios smallint[] default null,                    -- contagens na ordem de instrumento.dominios
  p_foto_path text default null,
  p_retifica_id uuid default null
) returns uuid
-- Com domínios: pontuacao = soma(p_dominios); ignora p_pontuacao.
-- Com p_foto_path: exige consentimento 'registro_foto' ativo (revogado_em is null)
--   para o paciente; senão P0001 "Sem consentimento do responsável para registrar foto."
```

## Storage
- Bucket `aplicacao-foto`: privado, 5 MB, `image/jpeg, image/png, image/webp`.
- Caminho: `{clinica_id}/{terapeuta_id}/{uuid}.jpg` (sem nome de paciente).
- Políticas em `storage.objects`: `bucket_id = 'aplicacao-foto'` e
  `(storage.foldername(name))[1] = jwt.clinica_id` e `[2] = auth.uid()::text`.
- Front: re-encode no canvas (lado maior 1600 px, JPEG 0,8; remove EXIF) antes do upload; exibe via `createSignedUrl(path, 60)`.

## Códigos de erro que o front trata
| código | origem | mensagem na UI |
|---|---|---|
| `23P01` | sobreposição de sessão | "Já existe sessão nesse horário. Escolha outro horário." |
| `23514` | check (ex.: risco 2 sem combinados, domingo) | mensagem do campo correspondente |
| `42501` | sem permissão | "Você não tem acesso a este registro." (e volta ao Painel) |
| `P0001` | triggers de validação | texto da exceção (pt-BR, escrito pela sessão de banco) |
