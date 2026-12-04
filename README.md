<div align="center">

<h1>🧸 Prontuário infantojuvenil</h1>

**Prontuário para psicologia infantojuvenil: pacientes, agenda, evoluções, avaliações e plano terapêutico, cada terapeuta vendo só os próprios pacientes.**

<a href="https://prontuario.viniciuscandeia.com.br/"><img src="docs/readme/painel.png" alt="Painel no tema escuro com dados fictícios: saudação, uma evolução de dia anterior a registrar, as quatro sessões de hoje com horário e paciente, e à direita a coluna Atenção com frequência em queda, pacientes sem evolução recente e reaplicações dos próximos 15 dias" width="800"></a>

**[Abrir o app →](https://prontuario.viniciuscandeia.com.br/)**

</div>

## 👋 O que é

Um app web para o consultório de psicologia de crianças e adolescentes. Nasceu de um protótipo em HTML (em [`prototipo/`](prototipo/)) e virou um app real:

- **Front** estático (React) publicado no GitHub Pages, em domínio próprio;
- **Back** no Supabase (Postgres, Auth e Storage), sem servidor próprio: as regras de acesso e do prontuário ficam no banco.

O cadastro é **só por convite**. A administradora convida terapeutas; cada terapeuta vê apenas os próprios pacientes, e nem a administradora vê os pacientes das outras.

## 🗂️ As telas

| Tela | O que faz |
|------|-----------|
| **Painel** | sessões de hoje, evoluções pendentes, frequência em queda, pacientes sem evolução recente, reaplicações próximas |
| **Pacientes** | lista com situação (ativo, pausa, alta) e busca; cadastro com responsável e consentimento |
| **Ficha** | dados, responsáveis, consentimentos, histórico de evoluções e avaliações com gráfico |
| **Agenda** | semana com sessões, presença e falta; agendamento semanal repetido por até 26 semanas |
| **Evoluções** | registro da sessão com humor, risco, plano de segurança e objetivos trabalhados; rascunho salvo no banco |
| **Avaliações** | aplicação de SCARED, PHQ-A e Socially Savvy, com faixas, item 9 do PHQ-A e foto da folha |
| **Plano terapêutico** | objetivos por paciente, com andamento |
| **Convidar e equipe** | convites por e-mail e, para a administradora, ativar ou desativar membros |

Toda tela tem os estados de carregando, vazio, erro e dado parcial.

## 🔒 Segurança e prontuário

- **Isolamento no banco**: toda tabela clínica tem `clinica_id` e `terapeuta_id`, e a RLS do Postgres filtra por eles. As claims vêm de um hook do Auth, nunca de dado editável pelo usuário.
- **Prontuário não se apaga**: evolução só é editável nas 24 h após o registro; depois, corrige-se com uma retificação, que fica ligada à original. Aplicação de instrumento é imutável e só entra por uma função do banco.
- **Consentimento**: foto da folha só com autorização do responsável, conferida no upload e no registro. Revogar é definitivo; autorizar de novo gera um registro novo.
- **Auditoria**: quem alterou, quando e quais colunas, **nunca os valores**.
- **Sessão**: fica só na aba (`sessionStorage`), cai após 15 minutos sem uso e some ao fechar a aba.
- **Página**: CSP por meta tag, fontes locais, nenhum script de terceiros.
- **Backup**: a cada 3 dias, `pg_dump` cifrado com `age`, por um workflow num repositório privado separado (fonte em `backup/`).

Os riscos aceitos e o que falta antes de dados reais estão em [`docs/plano.md`](docs/plano.md).

## 🧱 Stack

| Camada | Escolha |
|--------|---------|
| Front | Vite, React 19, TypeScript estrito, React Router, TanStack Query |
| Back | Supabase: Postgres com RLS, Auth com cadastro por link de convite e código de 6 dígitos para recuperar a senha, Storage privado |
| Testes | Vitest e Testing Library no front; pgTAP no banco |
| Publicação | GitHub Actions: CI (tipos, lint, testes do front e do banco, build) antes do deploy no Pages |

## 🚀 Rodar localmente

Você precisa de **Node 22 ou mais novo**. Para o banco local, também de **Docker**.

**Só o front, com dados fictícios em memória:**

```sh
npm install
VITE_MOCK=1 npm run dev     # http://localhost:5173/
```

Qualquer e-mail entra; a senha `errada` simula erro de login.

**Front com o banco local:**

```sh
npx supabase@2.122.1 start          # sobe Postgres, Auth e Storage em Docker
npx supabase@2.122.1 db reset       # aplica as migrations e o seed fictício
npx supabase@2.122.1 test db        # roda os testes pgTAP
cp .env.example .env.local          # e preencha com a URL e a chave do `supabase status`
npm run dev
```

A CLI fica fixada na 2.x: a 3.x mudou padrões para projetos hospedados.

## ✅ Checagens

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx supabase@2.122.1 test db
```

## 🛠️ Estrutura

```
src/
  auth/            entrar, cadastro por link de convite, recuperar senha com código, logout por inatividade
  telas/           uma tela por rota (code split)
  componentes/     Shell, campos, gráfico, toast, estados
  lib/             api.ts (única porta de dados), regras, datas, instrumentos, tipos gerados
supabase/
  migrations/      schema, RLS, hooks, RPCs, storage, auditoria e views
  tests/database/  pgTAP: isolamento, privilégios e regras do prontuário
  seed.sql         dados fictícios, só para o banco local
docs/              plano, contrato de schema, decisões de design
prototipo/         HTML original, como referência
```

O contrato entre banco e front está em [`docs/contrato-schema.md`](docs/contrato-schema.md). Migration já aplicada não se edita: toda mudança é uma migration nova.

A imagem deste README é uma captura do front com dados fictícios (`VITE_MOCK=1`), em 1440 × 900.

## 📜 Licença

Ainda sem licença definida: todos os direitos reservados.
