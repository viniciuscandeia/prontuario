import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Campo, ErroCampo, focar } from '../componentes/Campo'
import { api } from '../lib/api'
import { primeiroErro, SENHA_MIN, traduzirErroAuth, validarCadastro, validarCodigo, validarEmail, validarSenha, type Erros } from '../lib/regras'
import { useAuth } from './Auth'
import { CampoCodigo, CampoSenha, LayoutEntrada } from './Entrar'

// Senha do cadastro só em memória, para regravá-la logo após o verifyOtp (contrato: um segundo signUp no
// mesmo e-mail antes da confirmação mantém a senha do primeiro). Nunca em storage nem no history.state.
let senhaDoCadastro = ''

export function Cadastro() {
  const navigate = useNavigate()
  const [f, setF] = useState({ nome: '', email: '', senha: '' })
  const [erros, setErros] = useState<Erros<'nome' | 'email' | 'senha' | 'form'>>({})
  const [enviando, setEnviando] = useState(false)
  const mudar = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const ee = validarCadastro(f)
    const p = primeiroErro(ee, ['nome', 'email', 'senha'] as const)
    if (p) {
      setErros(ee)
      focar('c-' + p)
      return
    }
    setEnviando(true)
    try {
      await api.auth.cadastrar(f.nome, f.email, f.senha)
      senhaDoCadastro = f.senha
      navigate('/confirmar', { state: { email: f.email.trim() } })
    } catch (err) {
      setErros({ form: traduzirErroAuth(err) })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <LayoutEntrada titulo="Criar conta" subtitulo="Use o e-mail que recebeu o convite. Depois você confirma o e-mail com um código de 6 dígitos.">
      <form className="form" noValidate onSubmit={enviar}>
        <Campo id="c-nome" rotulo="Seu nome" dica="Como aparece no app. Ex.: Ana Moreira" erro={erros.nome}>
          {(a) => <input {...a} className="input" type="text" name="name" autoComplete="name" value={f.nome} onChange={(e) => mudar('nome')(e.target.value)} />}
        </Campo>
        <Campo id="c-email" rotulo="E-mail" erro={erros.email}>
          {(a) => (
            <input {...a} className="input" type="email" name="email" autoComplete="email" inputMode="email" value={f.email} onChange={(e) => mudar('email')(e.target.value)} />
          )}
        </Campo>
        <Campo id="c-senha" rotulo="Senha" dica={`Pelo menos ${SENHA_MIN} caracteres. Uma frase longa é mais fácil de lembrar e mais segura.`} erro={erros.senha}>
          {(a) => <CampoSenha a={a} valor={f.senha} mudar={mudar('senha')} nova />}
        </Campo>
        <ErroCampo id="c-form" erro={erros.form} />
        <button type="submit" className="btn btn-primary btn-block" disabled={enviando}>
          {enviando ? 'Enviando…' : 'Criar conta'}
        </button>
        <p className="hint">
          Já tem conta?{' '}
          <Link className="btn btn-text" to="/entrar">
            Entrar
          </Link>
        </p>
      </form>
    </LayoutEntrada>
  )
}

export function ConfirmarCadastro() {
  const navigate = useNavigate()
  const loc = useLocation()
  const { recarregar } = useAuth()
  const inicial = ((loc.state ?? {}) as { email?: string }).email ?? ''
  const [email, setEmail] = useState(inicial)
  const [codigo, setCodigo] = useState('')
  // Recarregou a página no meio do caminho: a senha saiu da memória e é pedida de novo.
  const [pedirSenha] = useState(() => !senhaDoCadastro)
  const [senha, setSenha] = useState('')
  const [confirmado, setConfirmado] = useState(false)
  const [erros, setErros] = useState<Erros<'email' | 'codigo' | 'senha' | 'form'>>({})
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const ee = { email: validarEmail(email), codigo: confirmado ? undefined : validarCodigo(codigo), senha: pedirSenha ? validarSenha(senha) : undefined }
    const p = primeiroErro(ee, ['email', 'codigo', 'senha'] as const)
    if (p) {
      setErros(ee)
      focar('cc-' + p)
      return
    }
    setEnviando(true)
    let etapa: 'codigo' | 'senha' = 'codigo'
    try {
      if (!confirmado) {
        await api.auth.confirmarCadastro(email, codigo)
        setConfirmado(true)
      }
      etapa = 'senha'
      // same_password: a senha gravada já é a digitada agora, que é o que se queria garantir.
      await api.auth.novaSenha(pedirSenha ? senha : senhaDoCadastro).catch((e: { code?: string }) => {
        if (e?.code !== 'same_password') throw e
      })
      senhaDoCadastro = ''
      await recarregar()
      navigate('/', { replace: true })
    } catch (err) {
      if (etapa === 'codigo') {
        setErros({ codigo: traduzirErroAuth(err) })
        focar('cc-codigo')
      } else setErros({ form: `E-mail confirmado, mas a senha não foi gravada. ${traduzirErroAuth(err)} Tente de novo.` })
    } finally {
      setEnviando(false)
    }
  }

  async function reenviar() {
    const ee = validarEmail(email)
    if (ee) {
      setErros({ email: ee })
      focar('cc-email')
      return
    }
    try {
      await api.auth.reenviarCadastro(email)
      setErros({})
      setAviso('Enviamos um novo código. Confira também a caixa de spam.')
    } catch (err) {
      setErros({ form: traduzirErroAuth(err) })
    }
  }

  return (
    <LayoutEntrada titulo="Confirme seu e-mail" subtitulo={inicial ? <>Enviamos um código de 6 dígitos para <strong>{inicial}</strong>.</> : 'Digite o código de 6 dígitos que enviamos por e-mail.'}>
      <form className="form" noValidate onSubmit={enviar}>
        {!inicial && (
          <Campo id="cc-email" rotulo="E-mail" erro={erros.email}>
            {(a) => <input {...a} className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
          </Campo>
        )}
        {!confirmado && (
          <Campo id="cc-codigo" rotulo="Código de confirmação" dica="Use o código do e-mail mais recente. Pode colar." erro={erros.codigo}>
            {(a) => <CampoCodigo a={a} valor={codigo} mudar={setCodigo} />}
          </Campo>
        )}
        {pedirSenha && (
          <Campo id="cc-senha" rotulo="Senha" dica={`A senha que você criou no cadastro (pelo menos ${SENHA_MIN} caracteres).`} erro={erros.senha}>
            {(a) => <CampoSenha a={a} valor={senha} mudar={setSenha} nova />}
          </Campo>
        )}
        <ErroCampo id="cc-form" erro={erros.form} />
        <p className="hint m0" role="status">
          {aviso}
        </p>
        <button type="submit" className="btn btn-primary btn-block" disabled={enviando}>
          {enviando ? 'Confirmando…' : 'Confirmar'}
        </button>
        <button type="button" className="btn btn-text self-start" onClick={() => void reenviar()}>
          Reenviar código
        </button>
      </form>
    </LayoutEntrada>
  )
}
