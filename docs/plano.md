# Prontuário infantojuvenil: protótipo → React + Supabase

## Context
Protótipo HTML (bundle Claude Design, runtime `dc`, dados fictícios, login falso) vira app real:
front estático no GitHub Pages, backend Supabase Free (projeto `ftiwznblfmwmjdugvmea`, sa-east-1, MCP ligado).
Banco e front em paralelo, em sessões separadas, contra o contrato de schema escrito na fase 0.

Fontes:
- Inventário do protótipo: 11 telas e 5 formulários. Lacunas: frequência fictícia, "hoje" fixo, pendências escritas à mão.
- `atlas-de-engenharia/assuntos/{banco-de-dados,seguranca-por-design,multi-tenancy,identidade-e-acesso,ciclo-de-vida-dos-dados}`.
- `design/` (WCAG 2.2 AA, formulários, tokens, tabelas, `Intl` pt-BR).
- Docs Supabase (2026-12).

Decisões do usuário:
- Repo do app + banco público; backup em repo privado.
- Cadastro só por convite, com tela "Convidar".
- **Várias terapeutas, cada uma vê só os próprios pacientes.**
- Sessão em `sessionStorage` com logout por inatividade.
- Rascunho de evolução no banco.
- Nomes de tabela e coluna em português.
- Subdomínio informado depois.

## Peças do repositório
Repo `prontuario` (público; Pages):
```
/                       app Vite (raiz)
  index.html            CSP via <meta>, lang pt-BR
  src/
    lib/supabase.ts     createClient<Database>; storage: sessionStorage
    lib/database.types.ts  gerado (supabase gen types)
    lib/instrumentos.ts rótulos/faixas (espelho de `instrumento`)
    auth/               entrar, cadastro, confirmar-codigo, recuperar-senha, idle-logout
    telas/              painel, pacientes, paciente, evolucao, evolucoes, agenda, agendar,
                        avaliacoes, aplicar, plano, novo, convidar
    componentes/        Shell (sidebar/rail/tabbar), Toast+desfazer, Campo, Grafico, Viewer
    styles/app.css      CSS do protótipo (tokens oklch); seletores sc-* reescritos
  public/fontes/        woff2 locais (sem Google Fonts em runtime: CSP + privacidade)
  supabase/
    config.toml, migrations/, tests/database/ (pgTAP), seed.sql (fictício, só local)
  docs/contrato-schema.md
  prototipo/            HTML original (referência)
  .github/workflows/
    ci.yml              tsc, eslint, vitest, build; supabase start + db reset + test db
    deploy.yml          build → dist/404.html = index.html → deploy-pages
  .env.example          VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
  .gitignore            .env, node_modules, dist, supabase/.temp, backup/, *.backup.html
```
Repo `prontuario-backup` (privado): conteúdo de `backup/`, que já existe e sai do repo público.

### Stack front
- Vite, React, TypeScript strict.
- React Router `BrowserRouter` com `basename` do env, e `404.html` como fallback.
- TanStack Query.
- `@supabase/supabase-js` fixado em `~2.120.0`, com lockfile.
- Sem biblioteca de UI: CSS do protótipo, `<dialog>`, `<table>`.
- Vitest e Testing Library.
- Code split por rota.
- Datas com `Intl` pt-BR e fuso `America/Sao_Paulo`. "Hoje" passa a ser a data real.

**E-mails de auth com código de 6 dígitos (`{{ .Token }}` + `verifyOtp`), não link.**
O verificador PKCE e a sessão ficam no `sessionStorage`. Um link aberto em outra aba chega sem esse estado e falharia.
O código fica na mesma aba e funciona em qualquer aparelho.
Vale para recuperar a senha. O cadastro não confirma e-mail: o link do convite leva o id dele (ver contrato).
Primeira tarefa da sessão B: confirmar esse comportamento na fonte do auth-js.

## Contrato de schema
A fase 0 escreve `docs/contrato-schema.md` em nível de DDL: nome, tipo, nulidade e default de cada coluna, incluindo as colunas das views.

Convenções (atlas banco/04, 05):
- Tabelas no singular, snake_case.
- Chave `id uuid default gen_random_uuid()`.
- FK `<entidade>_id`, com índice.
- Constraints `pk_ fk_ uq_ ck_ ix_`.
- `criado_em`/`atualizado_em` em timestamptz.
- NOT NULL como padrão.
- `RESTRICT` em entidades independentes. `CASCADE` só em tabela de junção.
- CHECK para conjuntos fixos.
- Sem soft delete. A alta é estado do paciente. Exceção: `apagar_paciente` apaga cadastro feito por engano, só sem registro clínico.

Tenancy e acesso:
- Toda tabela clínica tem `clinica_id` **e `terapeuta_id`**, desnormalizados para que as políticas não usem subconsulta (atlas sec/12 r17).
- O Custom Access Token hook (Free) põe `clinica_id` e `papel` no JWT, lendo `membro`.
- Política padrão: `clinica_id = jwt.clinica_id AND terapeuta_id = (select auth.uid())`, com `USING` + `WITH CHECK`.
- Admin gerencia convites e membros. **Não vê pacientes de outras terapeutas** (LGPD, mínimo necessário).
- **Sem MFA** (decisão do usuário, 2026-12-04): login só com e-mail e senha; senha mínima de 8 caracteres (decisão do usuário; o atlas idn/03 r1 recomenda 15).
- Grants explícitos só para `authenticated`. Nada para `anon`.
- `alter default privileges ... revoke execute on functions from public`.
- Grant explícito de `execute` nos hooks para `supabase_auth_admin`.

| Tabela | Colunas principais |
|---|---|
| clinica | nome |
| membro | clinica_id, usuario_id, papel ck(admin,terapeuta), nome_exibicao, ativo; pk(clinica_id,usuario_id) |
| convite | clinica_id, email citext, papel, expira_em, usado_em, criado_por |
| paciente | terapeuta_id, nome, nascimento null, escola, queixa, inicio, situacao ck(ativo,pausa,alta), situacao_nota, pausa_ate |
| responsavel | paciente_id, nome, parentesco, telefone, principal (único parcial) |
| consentimento | paciente_id, responsavel_id, finalidade, versao_texto, canal, concedido_em, revogado_em |
| objetivo | paciente_id, texto, status ck(nao_iniciado,em_andamento,alcancado), desde, alcancado_em |
| sessao | paciente_id, data, inicio time, duracao_min ck(30,45,50,60), fuso, tipo ck(crianca,resp,familia,escola), nota, status ck(agendada,realizada,cancelada,falta,falta_sem_aviso), periodo tstzrange (trigger) |
| evolucao | paciente_id, sessao_id null único, data, duracao_min, tipo, temas, intervencoes, humor 1–5 null, risco 0–2, combinados; ck(risco<>2 or combinados<>'') |
| evolucao_objetivo | evolucao_id, objetivo_id; pk composta |
| rascunho_evolucao | usuario_id, paciente_id, conteudo jsonb; pk(usuario_id,paciente_id) |
| instrumento | codigo pk, nome, maximo, corte, idade_min/max, maior_melhor, faixas, dominios; só leitura |
| aplicacao | paciente_id, instrumento_codigo, data, pontuacao, item9 (obrigatório se PHQ-A), foto_path |
| aplicacao_dominio | aplicacao_id, dominio, contagem; máximo validado por trigger |
| acompanhamento | paciente_id, tipo ck(reaplicacao,devolutiva), instrumento_codigo, previsto_para, concluido_em |
| auditoria | id identity, clinica_id, tabela, registro_id, operacao, usuario_id, em, campos text[] |

(As linhas acima também levam `clinica_id` e `terapeuta_id` em toda tabela clínica.)

Regras de `sessao`:
- Proibido domingo.
- Horário entre 08:00 e 20:00.
- `EXCLUDE USING gist (terapeuta_id =, periodo &&) WHERE status <> 'cancelada'`.

`auditoria`:
- Registra o fato, não o conteúdo.
- Trigger security definer em `private`.
- Append-only.

Views `security_invoker`:
- `sessao_pendente`
- `frequencia_semanal`

Storage:
- Bucket privado `aplicacao-foto`, caminho `{clinica_id}/{terapeuta_id}/{uuid}.jpg`.
- Até 5 MB; jpeg, png e webp.
- Re-encode no canvas, o que remove o EXIF.
- URL assinada vale 60 s.

Convite sem servidor:
- Signups ficam ligados. O Before User Created hook (Free) rejeita e-mail sem convite válido.
- Trigger em `auth.users` cria o `membro` e marca o convite como usado.

Bootstrap:
- Uma migration de dados cria a primeira `clinica` e o convite da admin, com o e-mail fornecido pelo usuário.

## Fases e sessões
**0. Aqui:**
- `git init`.
- HTML para `prototipo/`.
- `.gitignore`.
- `docs/contrato-schema.md` em DDL.
- Commit `.mcp.json`.
- Commit inicial.
- Só então iniciar as sessões.

**A. Sessão banco** (worktree, só `supabase/`):
- Migrations na ordem: extensões e grants → tenancy, hooks, convite e bootstrap → tabelas clínicas e RLS → storage → auditoria → views.
- `seed.sql`.
- pgTAP:
  - isolamento entre terapeutas e entre clínicas;
  - anon bloqueado;
  - convite inválido;
  - sobreposição de sessão;
  - ck de risco;
  - grants dos hooks.
- Local com Docker: `db reset` + `test db`.
- Remoto:
  - `supabase link` + `db push` com a CLI v2 fixada. Não usar `apply_migration` do MCP, para não divergir o histórico.
  - A senha do `.env`, que não é versionado, é passada à sessão pelo caminho absoluto `/Users/viniciuscandeia/development/bia/.env`.
- `get_advisors` sem alertas.
- `gen types`.

**B. Sessão front** (worktree, tudo fora de `supabase/`), na ordem:
1. Confirmar o PKCE no `sessionStorage`.
2. Scaffold, CI/deploy, CSS, Shell e fontes.
3. Auth: entrar, cadastro (senha ≥ 8), código, recuperar senha, idle logout de 15 min, limpeza no logout.
4. Telas de dados contra o contrato, com tipos escritos à mão até a sessão A publicar os gerados.
5. Lacunas do protótipo:
   - editar e pausar paciente;
   - presença e falta;
   - criar reaplicação e devolutiva;
   - consentimento no Novo paciente;
   - "repetir semanal, quinzenal ou mensal por N sessões";
   - tela Convidar.

Cada tela cobre carregando, vazio, erro e parcial, em WCAG 2.2 AA.

**C. Aqui:**
- Merge.
- Tipos gerados.
- Teste ponta a ponta.

**Ações manuais do usuário:**
- SMTP próprio (Resend). Ele também libera a edição dos templates para código de 6 dígitos.
- Ativar os 2 hooks.
- Site URL e Redirect URLs.
- Desativar as chaves legacy.
- Repo e Pages.
- Secrets do backup.
- E-mail da admin para o bootstrap.

## Portão antes de dado real
- **MCP do Supabase removido do `.mcp.json`** (ou trocado por `read_only=true` num projeto de teste). Nenhuma IA consulta tabelas clínicas de produção. Desde 2026-12-04 está com `read_only=true`, o que ainda deixa ler: remover antes de dado real.
- Regra escrita de uso do painel Supabase: Owners com 2FA na conta Supabase; acesso ao SQL/Table Editor só em incidente, registrado.
- Procedimento de saída de terapeuta: quem assume os pacientes (transferência por SQL auditado) e guarda do prontuário.
- Procedimento de recuperação de senha validado (código por e-mail com SMTP próprio).
- Projeto transferido para a organização da psicóloga.
- Teste de restauração do backup feito.
- Backup do Storage (fotos).
- Termo de consentimento revisado.
- Prazo de guarda do prontuário confirmado com o CRP.

## Verificação
- `supabase test db` verde. Advisors de security limpos.
- `npm run typecheck && npm test && npm run build`.
- Preview: convite → cadastro → código → paciente com consentimento → agendar → evolução com risco 2 → PHQ-A com foto → ficha.
- Testes negativos:
  - a terapeuta B não vê os pacientes da A;
  - a admin não vê pacientes alheios;
- Recarregar a aba mantém a sessão. Fechar a aba pede login. 15 min parado desloga.

## Riscos aceitos
- **Sem segundo fator**: senha é a única barreira; senha vazada = acesso aos pacientes daquela terapeuta. TOTP seria grátis no Free; religar = 1 migration (política restritiva aal2) + telas de MFA.
- Operador do Supabase (Owners da organização) vê todos os dados pelo painel; RLS não protege contra ele.
- XSS: o token fica em `sessionStorage`. Mitigação: CSP por meta tag, nenhum script de terceiros, fontes locais.
- Timeout de sessão no servidor e checagem de senha vazada só existem no Pro. No Free, ficam no cliente.
- Free sem backup: Action a cada 3 dias (perda máxima de ~3 dias de dados). As fotos ficam pendentes.
- **O cadastro revela se um e-mail tem convite** (revisão de 2026-12-04, L7): o hook Before User Created só sabe recusar, então e-mail sem convite recebe erro e e-mail convidado recebe sucesso. Dá para descobrir quem foi convidado tentando cadastrar. Sem servidor próprio não há conserto; o rate limit do Auth limita a varredura.

## Ainda a investigar (não bloqueia o início)
- Prazo de guarda do prontuário psicológico (CFP) e regra de descarte. Afeta `situacao='alta'` e a retenção.
- Consentimento de menores e assentimento do adolescente (LGPD art. 14): texto e versão do termo.
- O DPA do Supabase não cita a LGPD. Pedir posição por escrito.
- Instrumentos que a psicóloga usa de fato (SCARED, PHQ-A e Socially Savvy estão assumidos). Eles ficam na tabela `instrumento`, então trocar é só dado.
- Transferência de paciente entre terapeutas: fora da v1.
