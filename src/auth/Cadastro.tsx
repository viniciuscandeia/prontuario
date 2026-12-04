import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Campo, ErroCampo, focar } from '../componentes/Campo'
import { api } from '../lib/api'
import { primeiroErro, SENHA_MIN, traduzirErroAuth, validarCadastro, type Erros } from '../lib/regras'
import { useAuth } from './Auth'
import { CampoSenha, LayoutEntrada } from './Entrar'

export function Cadastro() {
  const navigate = useNavigate()
  const { recarregar } = useAuth()
  // id do convite, vindo do link que a administradora enviou; o banco confere com o e-mail.
  const convite = useSearchParams()[0].get('convite') ?? ''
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
      await api.auth.cadastrar(f.nome, f.email, f.senha, convite)
      await recarregar()
      navigate('/', { replace: true })
    } catch (err) {
      setErros({ form: traduzirErroAuth(err) })
    } finally {
      setEnviando(false)
    }
  }

  if (!convite)
    return (
      <LayoutEntrada titulo="Criar conta" subtitulo="O cadastro é só por convite.">
        <div className="form">
          <p className="m0">Abra o link do e-mail de convite que você recebeu. Se não recebeu ou ele venceu, peça um novo à administradora.</p>
          <Link className="btn btn-ghost btn-block" to="/entrar">
            Voltar para entrar
          </Link>
        </div>
      </LayoutEntrada>
    )

  return (
    <LayoutEntrada titulo="Criar conta" subtitulo="Use o mesmo e-mail que recebeu o convite.">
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
