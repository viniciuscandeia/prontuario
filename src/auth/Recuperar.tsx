import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Campo, ErroCampo, focar } from '../componentes/Campo'
import { useAviso } from '../componentes/Toast'
import { api } from '../lib/api'
import { SENHA_MIN, traduzirErroAuth, validarCodigo, validarEmail, validarSenha } from '../lib/regras'
import { useAuth } from './Auth'
import { CampoCodigo, CampoSenha, LayoutEntrada } from './Entrar'

/** Recuperar senha por código de 6 dígitos: e-mail → código (abre sessão) → nova senha. */
export function Recuperar() {
  const navigate = useNavigate()
  const { recarregar } = useAuth()
  const [email, setEmail] = useState(((useLocation().state ?? {}) as { email?: string }).email ?? '')
  const [enviado, setEnviado] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState<{ email?: string; codigo?: string; form?: string }>({})
  const [ocupado, setOcupado] = useState(false)
  // Depois do await o formulário troca; foca o código só quando ele já está na tela.
  useEffect(() => {
    if (enviado) document.getElementById('r-codigo')?.focus()
  }, [enviado])

  async function pedir(e: FormEvent) {
    e.preventDefault()
    const v = validarEmail(email)
    if (v) {
      setErro({ email: v })
      focar('r-email')
      return
    }
    setOcupado(true)
    try {
      await api.auth.pedirRecuperacao(email)
      setErro({})
      setEnviado(true)
    } catch (err) {
      setErro({ form: traduzirErroAuth(err) })
    } finally {
      setOcupado(false)
    }
  }

  async function confirmar(e: FormEvent) {
    e.preventDefault()
    const v = validarCodigo(codigo)
    if (v) {
      setErro({ codigo: v })
      focar('r-codigo')
      return
    }
    setOcupado(true)
    try {
      await api.auth.confirmarRecuperacao(email, codigo)
      await recarregar()
      navigate('/nova-senha', { replace: true })
    } catch (err) {
      setErro({ codigo: traduzirErroAuth(err) })
      focar('r-codigo')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <LayoutEntrada titulo="Recuperar senha" subtitulo="Enviamos um código de 6 dígitos para o seu e-mail. O código funciona neste aparelho ou em outro.">
      {!enviado ? (
        <form className="form" noValidate onSubmit={pedir}>
          <Campo id="r-email" rotulo="E-mail" erro={erro.email}>
            {(a) => <input {...a} className="input" type="email" name="username" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
          </Campo>
          <ErroCampo id="r-form" erro={erro.form} />
          <button type="submit" className="btn btn-primary btn-block" disabled={ocupado}>
            {ocupado ? 'Enviando…' : 'Enviar código'}
          </button>
        </form>
      ) : (
        <form className="form" noValidate onSubmit={confirmar}>
          <p className="hint m0" role="status">
            Se <strong>{email.trim()}</strong> estiver cadastrado, o código chega em instantes. Confira também a caixa de spam.
          </p>
          <Campo id="r-codigo" rotulo="Código" erro={erro.codigo}>
            {(a) => <CampoCodigo a={a} valor={codigo} mudar={setCodigo} />}
          </Campo>
          <button type="submit" className="btn btn-primary btn-block" disabled={ocupado}>
            {ocupado ? 'Conferindo…' : 'Continuar'}
          </button>
          <button type="button" className="btn btn-text self-start" onClick={() => setEnviado(false)}>
            Usar outro e-mail ou reenviar
          </button>
        </form>
      )}
      <Link className="btn btn-text self-start" to="/entrar">
        Voltar para Entrar
      </Link>
    </LayoutEntrada>
  )
}

export function NovaSenha() {
  const navigate = useNavigate()
  const avisar = useAviso()
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const v = validarSenha(senha)
    if (v) {
      setErro(v)
      focar('ns-senha')
      return
    }
    setOcupado(true)
    try {
      await api.auth.novaSenha(senha)
      avisar('Senha alterada.')
      navigate('/', { replace: true })
    } catch (err) {
      setErro(traduzirErroAuth(err))
      focar('ns-senha')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <LayoutEntrada titulo="Nova senha" subtitulo="Escolha a senha que vai usar a partir de agora.">
      <form className="form" noValidate onSubmit={salvar}>
        <Campo id="ns-senha" rotulo="Nova senha" dica={`Pelo menos ${SENHA_MIN} caracteres.`} erro={erro}>
          {(a) => <CampoSenha a={a} valor={senha} mudar={setSenha} nova />}
        </Campo>
        <button type="submit" className="btn btn-primary btn-block" disabled={ocupado}>
          {ocupado ? 'Salvando…' : 'Salvar senha'}
        </button>
        <Link className="btn btn-text self-start" to="/">
          Agora não
        </Link>
      </form>
    </LayoutEntrada>
  )
}
