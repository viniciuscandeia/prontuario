import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/Auth'
import { Campo, ErroCampo, focar } from '../componentes/Campo'
import { Estado, Titulo } from '../componentes/Estados'
import { Icone } from '../componentes/Icone'
import { useAviso } from '../componentes/Toast'
import { api } from '../lib/api'
import type { Papel } from '../lib/contrato'
import { ddmm, dataDeInstante } from '../lib/datas'
import { useAcao, useConvites } from '../lib/dados'
import { traduzirErro, validarEmail } from '../lib/regras'

const PAPEL: Record<Papel, string> = { terapeuta: 'Terapeuta', admin: 'Administração' }

export default function Convidar() {
  const { conta } = useAuth()
  if (conta?.papel !== 'admin')
    return (
      <div className="screen narrow">
        <header>
          <Titulo>Convidar</Titulo>
        </header>
        <p className="note">Só a administração da clínica pode convidar pessoas. Fale com quem administra a clínica.</p>
      </div>
    )
  return <ConvidarAdmin />
}

function ConvidarAdmin() {
  const avisar = useAviso()
  const conv = useConvites()
  const criar = useAcao(api.criarConvite, ['convite'])
  const apagar = useAcao(api.apagarConvite, ['convite'])
  const [email, setEmail] = useState('')
  const [papel, setPapel] = useState<Papel>('terapeuta')
  const [erro, setErro] = useState<{ email?: string; form?: string }>({})

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const ee = validarEmail(email)
    if (ee) {
      setErro({ email: ee })
      focar('c-email')
      return
    }
    const mail = email.trim().toLowerCase()
    // Contrato: reconvidar com convite pendente (mesmo vencido) dá 23505. Apaga o antigo antes.
    const antigo = conv.data?.find((c) => c.email.toLowerCase() === mail)
    try {
      if (antigo) await apagar.mutateAsync([antigo.id])
      await criar.mutateAsync([mail, papel])
      avisar(antigo ? `Convite renovado para ${mail}; o anterior foi cancelado. Vale por 7 dias.` : `Convite criado para ${mail}. Vale por 7 dias.`)
      setEmail('')
      setErro({})
      focar('c-email')
    } catch (err) {
      const t = traduzirErro(err)
      if ((err as { code?: string }).code === '23505') {
        setErro({ email: 'Já existe convite para esse e-mail, pendente ou vencido. Cancele o antigo na lista abaixo e convide de novo.' })
        focar('c-email')
      } else setErro({ form: t.mensagem })
    }
  }

  const cancelar = (id: string, mail: string) =>
    apagar.mutate([id], {
      onSuccess: () => avisar(`Convite de ${mail} cancelado.`),
      onError: (e) => avisar(traduzirErro(e).mensagem),
    })

  return (
    <div className="screen narrow">
      <header>
        <Titulo>Convidar</Titulo>
        <p className="subtitle">Só quem tem convite consegue criar conta na clínica.</p>
      </header>
      <section className="panel p-list-pad">
        <form className="form" noValidate onSubmit={enviar}>
          <div className="field-row">
            <Campo id="c-email" rotulo="E-mail da pessoa" erro={erro.email}>
              {(a) => (
                <input
                  {...a}
                  aria-required="true"
                  className="input"
                  type="email"
                  autoComplete="off"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => (setEmail(e.target.value), setErro({}))}
                />
              )}
            </Campo>
            <Campo id="c-papel" rotulo="Papel">
              {(a) => (
                <select {...a} className="input" value={papel} onChange={(e) => setPapel(e.target.value as Papel)}>
                  <option value="terapeuta">Terapeuta</option>
                  <option value="admin">Administração</option>
                </select>
              )}
            </Campo>
          </div>
          <p className="hint m0">A pessoa se cadastra com este e-mail em até 7 dias. Administração convida e cancela convites; não vê pacientes de outras terapeutas.</p>
          <ErroCampo id="c-form" erro={erro.form} />
          <div className="form-foot">
            <button type="submit" className="btn btn-primary" disabled={criar.isPending}>
              <Icone nome="convidar" p />
              {criar.isPending ? 'Criando…' : 'Criar convite'}
            </button>
          </div>
        </form>
      </section>
      <section className="section" aria-labelledby="cv-t">
        <h2 className="h2" id="cv-t">
          Convites pendentes
        </h2>
        <Estado q={[conv]} oque="os convites" linhas={2}>
          {() =>
            conv.data!.length === 0 ? (
              <p className="empty-line panel">Nenhum convite pendente.</p>
            ) : (
              <ul className="list panel p-list-pad">
                {conv.data!.map((c) => {
                  const vencido = c.expira_em < new Date().toISOString()
                  return (
                    <li className="list-row" key={c.id}>
                      <div className="min0">
                        <p className="row-title m0">{c.email}</p>
                        <p className={`row-sub ${vencido ? 'status-warn' : ''}`}>
                          {PAPEL[c.papel]} · {vencido ? 'Vencido em' : 'Vale até'} {ddmm(dataDeInstante(c.expira_em))}
                        </p>
                      </div>
                      <button type="button" className="btn btn-ghost" aria-label={`Cancelar convite de ${c.email}`} disabled={apagar.isPending} onClick={() => cancelar(c.id, c.email)}>
                        Cancelar
                      </button>
                    </li>
                  )
                })}
              </ul>
            )
          }
        </Estado>
      </section>
    </div>
  )
}
