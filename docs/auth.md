# Auth no cliente: onde ficam sessão e verificador PKCE

Leitura do código-fonte de `@supabase/auth-js` **2.120.0** (instalado por `@supabase/supabase-js ~2.120.0`),
em `node_modules/@supabase/auth-js/src/`. Data: 2026-12-04.

## Conclusão

Com `createClient(url, key, { auth: { storage: window.sessionStorage, persistSession: true } })`,
a sessão **e** o verificador PKCE ficam no `sessionStorage` da aba. Nada vai para `localStorage`.

## Evidência

1. **Escolha do storage** — `GoTrueClient.ts`, construtor (≈ linha 517):
   ```ts
   if (this.persistSession) {
     if (settings.storage) {
       this.storage = settings.storage          // ← usa o que passamos
     } else if (supportsLocalStorage()) {
       this.storage = globalThis.localStorage   // só sem `storage`
     } ...
   ```
   Só cai em `localStorage` quando `storage` não é informado.

2. **Sessão** — `_saveSession` grava em `this.storage` sob `storageKey`
   (padrão do supabase-js: `sb-<ref>-auth-token`, `SupabaseClient.ts` ≈ linha 335).
   Sem `userStorage`, o usuário vai junto com a sessão no mesmo item.

3. **Verificador PKCE** — `_getCodeChallengeAndMethod` (≈ linha 5821) chama
   `getCodeChallengeAndMethod(this.storage, this.storageKey, ...)` em `lib/helpers.ts`, que grava via
   `storePKCEVerifier(storage, ...)`:
   - `${storageKey}-flow-<flowId>-code-verifier` (um slot por fluxo);
   - `${storageKey}-flows-code-verifier` (índice);
   - `${storageKey}-code-verifier` (chave legada, espelho do último fluxo).
   Todos no mesmo `this.storage`, ou seja, `sessionStorage`.
   Recuperação de senha acrescenta `/recovery` ao verificador guardado (`isPasswordRecovery`).

4. **Logout** — `signOut` remove a sessão e chama `removeAllPKCEVerifiers(this.storage, ...)`.

5. **`verifyOtp`** (≈ linha 2479) faz `POST /verify` com `{ email, token, type }` e grava a sessão
   devolvida com `_saveSession`. **Não lê verificador PKCE.** Por isso o código de 6 dígitos
   funciona em qualquer aba ou aparelho, enquanto um link PKCE aberto em outra aba falharia
   (o verificador só existe no `sessionStorage` da aba que pediu).

## Decisões no cliente (`src/lib/supabase.ts`)

| Opção | Valor | Por quê |
|---|---|---|
| `storage` | `window.sessionStorage` | Fechar a aba encerra a sessão; nada clínico persiste no disco além da aba. |
| `persistSession` | `true` | Recarregar a aba mantém a sessão (lê do `sessionStorage`). |
| `storageKey` | `sb-prontuario-auth` | Prefixo previsível para a limpeza no logout. |
| `flowType` | `'pkce'` | Se algum template voltar a usar link, o token não aparece no fragmento da URL; o link só funciona na própria aba. |
| `detectSessionInUrl` | `false` | Não usamos link de e-mail; evita processar parâmetros de URL. |
| `autoRefreshToken` | `true` | Padrão. |

Fluxos (todos por código de 6 dígitos, template com `{{ .Token }}`). Sem MFA (decisão de 2026-12-04, `docs/plano.md`):
- Cadastro: `signUp({ email, password, options: { data: { nome } } })` → `verifyOtp({ email, token, type: 'signup' })` →
  `updateUser({ password })` com a senha digitada (contrato: um segundo `signUp` no mesmo e-mail antes da confirmação
  mantém a senha do primeiro). A senha fica só em memória entre as duas telas; se a página recarregar, a tela de
  confirmação pede de novo. `same_password` nessa etapa conta como sucesso.
- Recuperar senha: `resetPasswordForEmail(email)` → `verifyOtp({ email, token, type: 'recovery' })` (abre sessão) →
  tela de nova senha → `updateUser({ password })`.
- Senha mínima: 8 caracteres (contrato, a pedido do usuário); colar é permitido.

## Cuidado: BroadcastChannel entre abas

O construtor abre `new BroadcastChannel(storageKey)` e, ao receber mensagem de outra aba, chama
`_notifyAllSubscribers(event, session)` **com a sessão da outra aba** (≈ linha 547). Não grava no
storage desta aba, mas o callback de `onAuthStateChange` recebe essa sessão.

Regra no app: o callback de `onAuthStateChange` **ignora o argumento `session`** e, num `setTimeout(0)`
(o callback roda dentro do lock do auth; chamar `getSession()` ali dentro pode travar, ≈ linha 4203), relê
`supabase.auth.getSession()` (que lê o `sessionStorage` desta aba). Assim um login na aba A não
"entra" na aba B, e um `SIGNED_OUT` vindo de outra aba só desloga se o storage desta aba também
estiver vazio.

## Logout (manual ou por 15 min parado)

1. `supabase.auth.signOut({ scope: 'local' })` — revoga o refresh token desta sessão no servidor.
2. `queryClient.clear()` — remove todo dado clínico em memória.
3. Remove do `sessionStorage` e do `localStorage` todas as chaves do app (prefixos `sb-` e `prontuario:`).
   Não usa `clear()`: no GitHub Pages a origem `usuario.github.io` é compartilhada com outros sites.
   Só a preferência de tema mora no `localStorage`; ela volta a seguir o sistema após sair.

Limite do plano Free: não há timeout de sessão no servidor (só no Pro). O limite de 15 min vale no
cliente; o access token emitido continua válido até expirar (padrão 1 h).
