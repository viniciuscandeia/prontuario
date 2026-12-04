import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Campo, focar } from '../componentes/Campo'
import { api, type MfaNovo } from '../lib/api'
import { traduzirErroAuth, validarCodigo } from '../lib/regras'
import { useAuth } from './Auth'
import { CampoCodigo, LayoutEntrada } from './Entrar'

/** Verificação em duas etapas: cadastro do app autenticador (enroll) ou desafio (challenge). Obrigatória. */
export function Mfa() {
  const { conta, carregando, recarregar, sair } = useAuth()
  const navigate = useNavigate()
  const de = ((useLocation().state ?? {}) as { de?: string }).de
  const [novo, setNovo] = useState<MfaNovo | null>(null)
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  if (carregando) return null
  if (!conta) return <Navigate to="/entrar" replace />
  if (conta.garantia.aal === 'aal2') return <Navigate to={de ?? '/'} replace />
  const cadastrar = !conta.garantia.temFator

  // Iniciado por clique (não em efeito): o StrictMode chamaria o enroll duas vezes.
  async function iniciar() {
    setOcupado(true)
    setErro('')
    try {
      setNovo(await api.auth.iniciarMfa())
      focar('m-codigo')
    } catch (err) {
      setErro(traduzirErroAuth(err))
    } finally {
      setOcupado(false)
    }
  }

  async function confirmar(e: FormEvent) {
    e.preventDefault()
    const v = validarCodigo(codigo)
    if (v) {
      setErro(v)
      focar('m-codigo')
      return
    }
    setOcupado(true)
    try {
      if (novo) await api.auth.confirmarMfa(novo.factorId, codigo)
      else await api.auth.desafiarMfa(codigo)
      await recarregar()
      navigate(de ?? '/', { replace: true })
    } catch (err) {
      setErro(traduzirErroAuth(err))
      setCodigo('')
      focar('m-codigo')
    } finally {
      setOcupado(false)
    }
  }

  const formCodigo = (
    <form className="form" noValidate onSubmit={confirmar}>
      <Campo id="m-codigo" rotulo="Código do app autenticador" dica="6 dígitos. O código muda a cada 30 segundos." erro={erro}>
        {(a) => <CampoCodigo a={a} valor={codigo} mudar={setCodigo} />}
      </Campo>
      <button type="submit" className="btn btn-primary btn-block" disabled={ocupado}>
        {ocupado ? 'Conferindo…' : 'Confirmar'}
      </button>
    </form>
  )

  return (
    <LayoutEntrada
      titulo="Verificação em duas etapas"
      subtitulo={
        cadastrar
          ? 'Obrigatória para abrir prontuários. Use um app autenticador no celular (Google Authenticator, Microsoft Authenticator, 1Password ou similar).'
          : 'Digite o código que aparece no app autenticador.'
      }
    >
      {cadastrar && !novo && (
        <div className="form">
          <ol className="stack-s m0">
            <li>Instale um app autenticador no celular.</li>
            <li>Toque em Configurar e leia o QR code com o app.</li>
            <li>Digite o código de 6 dígitos que o app mostrar.</li>
          </ol>
          {erro && (
            <p className="field-error" role="alert">
              {erro}
            </p>
          )}
          <button type="button" className="btn btn-primary btn-block" disabled={ocupado} onClick={() => void iniciar()}>
            {ocupado ? 'Preparando…' : 'Configurar app autenticador'}
          </button>
        </div>
      )}
      {cadastrar && novo && (
        <>
          <div className="stack-s">
            <img className="qr" src={novo.qr} alt="QR code para cadastrar o consultório no app autenticador" />
            <p className="hint m0">Não dá para ler o QR? Digite esta chave no app:</p>
            <p className="secret m0">{novo.segredo}</p>
          </div>
          {formCodigo}
        </>
      )}
      {!cadastrar && formCodigo}
      <button type="button" className="btn btn-text self-start" onClick={() => void sair()}>
        Sair e entrar com outra conta
      </button>
    </LayoutEntrada>
  )
}
