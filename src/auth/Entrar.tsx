import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Campo, ErroCampo, focar, type AriaCampo } from "../componentes/Campo";
import { Titulo } from "../componentes/Estados";
import { BotaoTema } from "../componentes/Tema";
import { api } from "../lib/api";
import {
  SENHA_MIN,
  traduzirErroAuth,
  validarEmail,
  type Erros,
} from "../lib/regras";
import { useAuth } from "./Auth";

/** Moldura das telas de entrada (cartão do login do protótipo). */
export function LayoutEntrada({
  titulo,
  subtitulo,
  children,
}: {
  titulo: string;
  subtitulo?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="login" id="conteudo">
      <div className="login-card">
        <div className="login-brand">
          <span className="avatar" aria-hidden="true">
            C
          </span>
          <div className="min0">
            <p className="brand-name">Consultório</p>
            <p className="brand-role">Psicologia infantojuvenil</p>
          </div>
          <div className="ml-auto">
            <BotaoTema />
          </div>
        </div>
        <div>
          <Titulo>{titulo}</Titulo>
          {subtitulo && <p className="subtitle">{subtitulo}</p>}
        </div>
        {children}
      </div>
    </main>
  );
}

/**
 * Senha com Mostrar/Ocultar. Colar é permitido (gerenciador de senhas).
 * Senha nova mostra a contagem; o leitor de tela só ouve quando o mínimo é atingido, não a cada tecla.
 */
export function CampoSenha(props: {
  a: AriaCampo;
  valor: string;
  mudar: (v: string) => void;
  nova?: boolean;
}) {
  const [ver, setVer] = useState(false);
  const n = [...props.valor].length;
  return (
    <>
      <div className="pw">
        <input
          {...props.a}
          className="input"
          type={ver ? "text" : "password"}
          name="password"
          autoComplete={props.nova ? "new-password" : "current-password"}
          minLength={props.nova ? SENHA_MIN : undefined}
          value={props.valor}
          onChange={(e) => props.mudar(e.target.value)}
        />
        <button
          type="button"
          className="pw-toggle"
          aria-controls={props.a.id}
          aria-pressed={ver}
          onClick={() => setVer(!ver)}
        >
          {ver ? "Ocultar" : "Mostrar"}
          <span className="sr-only"> senha</span>
        </button>
      </div>
      {props.nova && (
        <p className={`hint num ${n >= SENHA_MIN ? "hint-ok" : ""}`}>
          <span aria-hidden="true">
            {n >= SENHA_MIN
              ? `${n} caracteres: mínimo atingido`
              : `${n} de ${SENHA_MIN} caracteres`}
          </span>
          <span className="sr-only" aria-live="polite">
            {n >= SENHA_MIN
              ? `Mínimo de ${SENHA_MIN} caracteres atingido.`
              : ""}
          </span>
        </p>
      )}
    </>
  );
}

/** Campo de código de 6 dígitos (e-mail ou app autenticador). */
export function CampoCodigo({
  a,
  valor,
  mudar,
}: {
  a: AriaCampo;
  valor: string;
  mudar: (v: string) => void;
}) {
  return (
    <input
      {...a}
      className="input num code-input"
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      maxLength={7}
      value={valor}
      onChange={(e) => mudar(e.target.value.replace(/[^\d ]/g, ""))}
    />
  );
}

export function Entrar() {
  const navigate = useNavigate();
  const loc = useLocation();
  const st = (loc.state ?? {}) as {
    motivo?: string;
    de?: string;
    aviso?: string;
  };
  const { recarregar } = useAuth();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erros, setErros] = useState<Erros<"email" | "senha" | "form">>({});
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const ee: typeof erros = {};
    ee.email = validarEmail(email);
    if (!senha) ee.senha = "Informe a senha.";
    if (ee.email || ee.senha) {
      setErros(ee);
      focar(ee.email ? "l-email" : "l-senha");
      return;
    }
    setEnviando(true);
    try {
      await api.auth.entrar(email, senha);
      await recarregar();
      navigate(st.de ?? "/", { replace: true });
    } catch (err) {
      if ((err as { code?: string }).code === "email_not_confirmed") {
        navigate("/confirmar", { state: { email } });
        return;
      }
      setErros({ form: traduzirErroAuth(err) });
      focar("l-email");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <LayoutEntrada
      titulo="Entrar"
      subtitulo="Acesse a agenda e os prontuários do consultório."
    >
      {st.motivo === "inatividade" && (
        <p className="note m0" role="status">
          Sua sessão foi encerrada depois de 15 minutos sem uso. Entre de novo
          para continuar.
        </p>
      )}
      {st.aviso && (
        <p className="note m0" role="status">
          {st.aviso}
        </p>
      )}
      <form className="form" noValidate onSubmit={enviar}>
        <Campo id="l-email" rotulo="E-mail" erro={erros.email}>
          {(a) => (
            <input
              {...a}
              className="input"
              type="email"
              name="username"
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Campo>
        <Campo id="l-senha" rotulo="Senha" erro={erros.senha}>
          {(a) => <CampoSenha a={a} valor={senha} mudar={setSenha} />}
        </Campo>
        <button
          type="button"
          className="btn btn-text label-link"
          onClick={() => navigate("/recuperar", { state: { email } })}
        >
          Esqueci minha senha
        </button>
        <ErroCampo id="l-form" erro={erros.form} />
        <button
          type="submit"
          className="btn btn-primary btn-block"
          disabled={enviando}
        >
          {enviando ? "Entrando…" : "Entrar"}
        </button>
        <p className="hint">
          Recebeu um convite?{" "}
          <Link className="btn btn-text" to="/cadastro">
            Criar conta
          </Link>
        </p>
      </form>
    </LayoutEntrada>
  );
}
