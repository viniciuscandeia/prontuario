# Decisões: design do sistema de acompanhamento de pacientes (psicologia infantojuvenil)

Data: 2026-12-02

## Decidido
- **Escopo**: só a parte clínica; sem Gestão (Financeiro, Documentos, Assistente de IA). Por quê: pedido explícito.
- **Público**: crianças e adolescentes, com responsável obrigatório no cadastro. Por quê: foco informado pelo usuário em 2026-12-02.
- **Telas do protótipo**: Login, Painel inicial, Pacientes, Novo paciente, Ficha do paciente, Nova evolução, Evoluções, Agenda, Avaliações, Plano terapêutico. Por quê: cobrem o fluxo clínico completo.
- **Login**: só visual no protótipo; "Entrar" entra com qualquer valor. Por quê: pedido do usuário.
- **Direção visual**: mesma base do sistema que ela gostou (sidebar, saudação, cards), com identidade própria. Por quê: reconhecível sem parecer cópia.
- **Dispositivos**: responsivo em celular, tablet e computador; tablet em paisagem é prioridade. Por quê: uso principal no iPad, mas precisa funcionar em todos.
- **Navegação**: sidebar fixa em paisagem/computador; trilho de ícones em tablet retrato; barra de abas inferior no celular (Plano terapêutico pelo botão em Pacientes). Por quê: navegação sempre visível.
- **Tema**: claro + escuro, segue o sistema, com botão manual. Por quê: conforto em atendimento à noite.
- **Cor**: teal profundo como acento (~10% da tela), neutros dominando; vermelho só para erro e risco "Ação necessária". Por quê: mantém o que ela gostou; cor de status separada da cor de marca.
- **Tipografia**: sans na interface, serifada só em títulos. Por quê: personalidade sem perder leitura.
- **Dados**: fictícios realistas (pacientes de 9 a 16 anos) + amostra de estado vazio. Por quê: mostra o uso e o primeiro acesso.
- **Formato**: protótipo navegável. Por quê: dá para testar no iPad.
- **Registro de evolução**: estruturado leve, com "Atendimento com" (criança/adolescente, responsáveis, família, escola). Por quê: na clínica infantojuvenil parte das sessões é com a família ou a escola.
- **Painel**: pendências primeiro, depois hoje. Por quê: orientado a ação, sem métrica de vaidade.
- **Nome**: fictício de exemplo. Por quê: nome real ainda não informado.
- **Foto na aplicação** (2026-12-04): campo opcional "Foto da folha" em Registrar aplicação; fotos aparecem lado a lado na ficha (toque amplia) e com ícone na tabela de Avaliações. Por quê: ela registra grades preenchidas à mão e quer comparar aplicações.
- **Bloco "Atenção" no Painel** (2026-12-04): frequência em queda (últimas 4 semanas contra as 4 anteriores, queda ≥15 pts) e sem evolução recente (≥7 dias, pacientes ativos). Sem vermelho; teal no minigráfico. Por quê: referência enviada por ela.

- **Socially Savvy** (2026-12-04): terceiro instrumento, a grade que ela fotografou. Registra itens marcados em 7 domínios (Joint Attending 9, Social Play 24, Self-regulation 18, Social/Emotional 6, Social Language 24, Classroom/Group Behavior 23, Non Verbal 6; total 110). Total somado sozinho; quanto maior, melhor; sem corte nem idade fixa. Ficha mostra tabela por domínio (última aplicação contra a anterior).
- **Backend** (2026-12-04): Supabase plano grátis, região São Paulo, conta em nome da terapeuta. Por quê: decisão do usuário; migrar para Pro quando volume ou risco justificar.
- **Backup** (2026-12-04): a cada 3 dias (decisão de 2026-12-05; era diário), criptografado com `age`, no Google Drive da terapeuta, via GitHub Action em repo privado (`backup/`). Retenção: 30 dias de recentes (~10) + 12 mensais. Por quê: plano grátis não tem backup; ela é dona dos dados.

## Assumido (2026-12-04)
- **Identidade da grade**: assumido Socially Savvy pelos domínios da foto; máximos lidos da folha. Confirmar com a psicóloga.
- **Frequência**: dados de presença fictícios; o protótipo não registra faltas.
- **Fotos**: ficam só na memória da página (somem ao recarregar), como as pontuações. Reduzidas a 1600 px. Por quê: protótipo; guardar foto de menor exige backend com consentimento (LGPD).

## Assumido
- **Instrumentos**: SCARED (ansiedade, 8 a 18 anos, 0 a 82, corte 25) e PHQ-A (depressão, 11 a 17 anos, 0 a 27). Por quê: escalas comuns e de uso livre na faixa etária; substituem GAD-7/PHQ-9 de adultos. Confirmar com a psicóloga quais ela usa.
- **Progresso**: pontuação dos instrumentos ao longo do tempo + objetivos do plano com status. Por quê: prática real em psicologia.
- **Registro de sessão**: temas, intervenções e observações, humor relatado (1–5), sinais de risco (nenhum / atenção / ação necessária), combinados. Por quê: estruturado leve.
- **Fontes**: Hanken Grotesk (interface) e Source Serif 4 (títulos). Por quê: fogem do reflexo Inter e do aglomerado "creme + serifa de alto contraste".

## Em aberto
- Nome real da terapeuta e do consultório.
- Quais instrumentos ela aplica de fato.
- LGPD (dados de menores exigem consentimento do responsável).
- Backup das fotos de avaliação (Storage não entra no `pg_dump`).

## Decidido (2026-12-04, autenticação)
- **Sem MFA**: login só com e-mail e senha (≥ 15 caracteres). Por quê: decisão do usuário. Risco aceito: senha é a única barreira. TOTP seria grátis no Free; religar é 1 migration + telas.
