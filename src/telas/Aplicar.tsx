import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/Auth'
import { Campo, ErroCampo, focar } from '../componentes/Campo'
import { Carregando, Erro, Estado, Titulo } from '../componentes/Estados'
import { Icone } from '../componentes/Icone'
import { useAviso } from '../componentes/Toast'
import { api } from '../lib/api'
import type { Aplicacao, CodigoInstrumento } from '../lib/contrato'
import { ddmm, hoje } from '../lib/datas'
import { idadeDe, primeiroNome, temFotoAutorizada, useAplicacaoDominios, useAplicacoes, useAplicacoesTodas, useConsentimentos, usePacientes } from '../lib/dados'
import { CODIGOS, faixa, INSTRUMENTOS, rotuloOpcao } from '../lib/instrumentos'
import { ORDEM_APLICACAO, primeiroErro, somaDominios, traduzirErro, validarAplicacao, type CampoAplicacao, type Erros } from '../lib/regras'
import { estadoEvolucao, rotuloVoltar, Voltar } from './comum'

const LADO_MAX = 1600

/** Re-encoda a foto num canvas: tira EXIF (GPS, aparelho), corrige a orientação e limita o tamanho. */
async function reencodar(arquivo: File): Promise<Blob> {
  const bmp = await createImageBitmap(arquivo, {
    imageOrientation: 'from-image',
  })
  const k = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.8))
  if (!blob) throw new Error('canvas')
  return blob
}

const ITEM9 = ['Nenhuma vez', 'Vários dias', 'Mais da metade dos dias', 'Quase todos os dias']

type EstadoAplicar = {
  pacienteId?: string
  voltar?: string
  retificar?: string
}
type Base = { a: Aplicacao; dominios: string[] }

export default function Aplicar() {
  const st = (useLocation().state ?? {}) as EstadoAplicar
  return st.retificar ? <CarregarRetificacao st={st} id={st.retificar} /> : <Tela st={st} />
}

/** Aplicação não se edita: corrige-se com outra linha (retifica_id). Abre o formulário preenchido com a atual. */
function CarregarRetificacao({ st, id }: { st: EstadoAplicar; id: string }) {
  const ap = useAplicacoesTodas()
  const dom = useAplicacaoDominios()
  const falha = ap.error ?? dom.error
  const a = ap.data?.find((x) => x.id === id)
  // Já retificada (ex.: Voltar depois de salvar): outra retificação deixaria duas versões vigentes, para sempre.
  const jaRetificada = ap.data?.some((x) => x.retifica_id === id)
  if (falha || ap.isPending || dom.isPending || !a || jaRetificada)
    return (
      <div className="screen narrow">
        <Titulo>Retificar aplicação</Titulo>
        {falha ? (
          <Erro erro={falha} oque="a aplicação" tentar={() => void Promise.all([ap.refetch(), dom.refetch()])} />
        ) : ap.isPending || dom.isPending ? (
          <Carregando linhas={5} />
        ) : (
          <p className="lead">{a ? 'Essa aplicação já foi retificada. Para corrigir de novo, use a versão mais recente na ficha.' : 'Essa aplicação não foi encontrada.'}</p>
        )}
      </div>
    )
  const dominios = INSTRUMENTOS[a.instrumento_codigo].dominios.map((_, i) => String(dom.data?.find((d) => d.aplicacao_id === a.id && d.dominio === i)?.contagem ?? ''))
  return <Tela st={st} base={{ a, dominios }} />
}

function Tela({ st, base }: { st: EstadoAplicar; base?: Base }) {
  const navigate = useNavigate()
  const avisar = useAviso()
  const qc = useQueryClient()
  const { conta } = useAuth()
  const voltar = st.voltar ?? '/avaliacoes'
  const pac = usePacientes()
  const apl = useAplicacoes()
  const cons = useConsentimentos()
  const hj = hoje()
  const [f, setF] = useState(() =>
    base
      ? {
          paciente: base.a.paciente_id,
          codigo: base.a.instrumento_codigo as CodigoInstrumento | '',
          data: base.a.data,
          pontuacao: String(base.a.pontuacao),
          item9: base.a.item9 === null ? '' : String(base.a.item9),
          dominios: base.dominios,
        }
      : {
          paciente: st.pacienteId ?? '',
          codigo: '' as CodigoInstrumento | '',
          data: hj,
          pontuacao: '',
          item9: '',
          dominios: [] as string[],
        },
  )
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null)
  const [fotoErro, setFotoErro] = useState('')
  const [erros, setErros] = useState<Erros<CampoAplicacao | 'form'>>({})
  const [salvando, setSalvando] = useState(false)

  useEffect(() => () => void (foto && URL.revokeObjectURL(foto.url)), [foto])

  // Instrumento padrão: o último aplicado ao paciente; senão SCARED.
  const ultimoCodigo = (pid: string): CodigoInstrumento => apl.data?.filter((a) => a.paciente_id === pid).at(-1)?.instrumento_codigo ?? 'SCARED'
  const codigo: CodigoInstrumento = f.codigo || ultimoCodigo(f.paciente)
  const I = INSTRUMENTOS[codigo]
  const p = pac.data?.find((x) => x.id === f.paciente)
  const primeiro = p ? primeiroNome(p.nome) : ''
  // Sem leitura dos consentimentos, deixa enviar: o Storage recusa o upload sem autorização.
  const fotoBloqueada = !!f.paciente && cons.isSuccess && !temFotoAutorizada(cons.data, f.paciente)

  const mudar = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((x) => ({ ...x, [k]: v }))
    setErros((x) => ({
      ...x,
      [k]: undefined,
      ...(k === 'paciente' || k === 'codigo' ? { instrumento: undefined } : {}),
    }))
  }

  async function escolherFoto(e: ChangeEvent<HTMLInputElement>) {
    const arq = e.target.files?.[0]
    setFotoErro('')
    if (!arq) return
    try {
      const blob = await reencodar(arq)
      setFoto({ blob, url: URL.createObjectURL(blob) })
    } catch {
      e.target.value = ''
      setFotoErro('Não foi possível ler essa imagem. Tente outra foto, em JPEG ou PNG.')
    }
  }
  const tirarFoto = () => {
    setFoto(null)
    const el = document.getElementById('a-foto') as HTMLInputElement | null
    if (el) {
      el.value = ''
      el.focus()
    }
  }

  const temDominios = I.dominios.length > 0
  const total = temDominios ? somaDominios(codigo, f.dominios) : /^\d+$/.test(f.pontuacao) && Number(f.pontuacao) <= I.maximo ? Number(f.pontuacao) : null

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const ee = validarAplicacao(
      {
        paciente: f.paciente,
        codigo,
        data: f.data,
        pontuacao: f.pontuacao,
        item9: f.item9,
        dominios: f.dominios,
      },
      {
        idade: p ? idadeDe(p, f.data || hj) : null,
        primeiroNome: primeiro,
        hoje: hj,
      },
    )
    const pe = primeiroErro(ee, ORDEM_APLICACAO)
    if (pe) {
      setErros(ee)
      focar(pe === 'dominios' ? 'a-dom-0' : 'a-' + pe)
      return
    }
    if (!conta?.clinicaId)
      return setErros({
        form: 'Sua conta ainda não está ligada a uma clínica. Fale com a administração.',
      })
    setSalvando(true)
    let path: string | null = null
    try {
      if (foto && !fotoBloqueada)
        path = await api.enviarFoto(foto.blob, conta.clinicaId, conta.usuarioId, f.paciente).catch((e: unknown) => {
          // Recusa do Storage (RLS) não traz código do Postgres: quase sempre é falta de autorização de foto.
          throw /row-level security|403/i.test(String((e as { message?: string; statusCode?: string })?.message) + (e as { statusCode?: string })?.statusCode)
            ? { code: 'P0001', message: 'Sem autorização do responsável para foto. Registre a autorização na ficha ou salve sem foto.' }
            : e
        })
      const pontuacao = total ?? 0
      await api.registrarAplicacao({
        paciente_id: f.paciente,
        instrumento_codigo: codigo,
        data: f.data,
        pontuacao,
        item9: codigo === 'PHQ-A' ? Number(f.item9) : null,
        // Retificação sem foto nova mantém a da original (se a autorização ainda vale).
        foto_path: path ?? (fotoBloqueada ? null : (base?.a.foto_path ?? null)),
        dominios: temDominios ? I.dominios.map((_, i) => Number(f.dominios[i])) : null,
        retifica_id: base?.a.id ?? null,
      })
      await qc.invalidateQueries({
        predicate: (q) => ['aplicacao', 'aplicacao_dominio', 'acompanhamento'].includes(q.queryKey[0] as string),
      })
      if (codigo === 'PHQ-A' && Number(f.item9) > 0 && !((base?.a.item9 ?? 0) > 0)) {
        navigate('/evolucoes/nova', {
          state: estadoEvolucao(f.paciente, voltar, undefined, 'item9'),
          replace: !!base,
        })
        return
      }
      navigate(voltar, { replace: !!base })
      avisar(`${I.nome} de ${primeiro} ${base ? 'retificado' : 'registrado'}: ${pontuacao} (${faixa(codigo, pontuacao)}).`)
    } catch (err) {
      // A foto subiu mas a aplicação não: apaga para não deixar arquivo solto no bucket.
      if (path) api.apagarFoto(path).catch(() => {})
      const t = traduzirErro(err)
      const campo = t.campo as CampoAplicacao | undefined
      if (campo && ORDEM_APLICACAO.includes(campo)) {
        setErros({ [campo]: t.mensagem })
        focar('a-' + campo)
      } else {
        setErros({ form: t.mensagem })
        focar('a-form')
      }
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="screen narrow">
      <Voltar para={voltar} rotulo={rotuloVoltar(voltar, primeiro)} />
      <header>
        <Titulo>{base ? 'Retificar aplicação' : 'Registrar aplicação'}</Titulo>
        <p className="subtitle">
          {base ? `A aplicação de ${ddmm(base.a.data)} continua guardada na ficha, marcada como retificada.` : 'Pontuação de um instrumento aplicado ao paciente.'}
        </p>
      </header>
      <Estado q={[pac, apl]} oque="os pacientes" linhas={5}>
        {() => (
          <form className="form form-largo" noValidate onSubmit={salvar}>
            <div className="field-row">
              <Campo id="a-paciente" rotulo="Paciente" erro={erros.paciente}>
                {(a) => (
                  <select
                    {...a}
                    aria-required="true"
                    className="input"
                    disabled={!!base}
                    value={f.paciente}
                    onChange={(e) => (mudar('paciente', e.target.value), mudar('codigo', ''))}
                  >
                    <option value="">Escolha o paciente</option>
                    {pac
                      .data!.filter((x) => x.situacao !== 'alta' || x.id === f.paciente)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.nome}
                        </option>
                      ))}
                  </select>
                )}
              </Campo>
              <Campo id="a-instrumento" rotulo="Instrumento" erro={erros.instrumento}>
                {(a) => (
                  <select
                    {...a}
                    className="input"
                    disabled={!!base}
                    value={codigo}
                    onChange={(e) => (mudar('codigo', e.target.value as CodigoInstrumento), mudar('dominios', []), mudar('pontuacao', ''))}
                  >
                    {CODIGOS.map((c) => (
                      <option key={c} value={c}>
                        {rotuloOpcao(INSTRUMENTOS[c])}
                      </option>
                    ))}
                  </select>
                )}
              </Campo>
            </div>
            <div className="field-row">
              <Campo id="a-data" rotulo="Data" erro={erros.data}>
                {(a) => <input {...a} className="input num" type="date" max={hj} value={f.data} onChange={(e) => mudar('data', e.target.value)} />}
              </Campo>
              {!temDominios && (
                <Campo id="a-pontuacao" rotulo="Pontuação" dica={`De 0 a ${I.maximo}${I.corte !== null ? `. Corte: ${I.corte}` : ''}.`} erro={erros.pontuacao}>
                  {(a) => (
                    <>
                      <input
                        {...a}
                        aria-required="true"
                        className="input num"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={f.pontuacao}
                        onChange={(e) => mudar('pontuacao', e.target.value.replace(/\D/g, ''))}
                      />
                      <p className="hint num hint-forte" aria-live="polite">
                        {total !== null && f.pontuacao !== '' ? `Resultado: ${faixa(codigo, total)} (${total} de ${I.maximo})` : ''}
                      </p>
                    </>
                  )}
                </Campo>
              )}
            </div>
            {temDominios && (
              <fieldset className="field dom-set" aria-describedby="a-dom-h a-dominios-e">
                <legend className="label">Itens marcados por domínio</legend>
                <p className="hint" id="a-dom-h">
                  Conte os itens marcados em cada coluna da folha. O total é somado sozinho.
                </p>
                <div className="dom-grid">
                  {I.dominios.map((d, i) => (
                    <div className="dom-cell" key={d.nome}>
                      <label className="label" htmlFor={`a-dom-${i}`}>
                        {d.nome} <span className="meta num">(0 a {d.maximo})</span>
                      </label>
                      <input
                        id={`a-dom-${i}`}
                        className="input num"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        aria-invalid={erros.dominios ? true : undefined}
                        value={f.dominios[i] ?? ''}
                        onChange={(e) => {
                          const n = [...f.dominios]
                          n[i] = e.target.value.replace(/\D/g, '')
                          mudar('dominios', n)
                        }}
                      />
                    </div>
                  ))}
                </div>
                <p className="hint num hint-forte" aria-live="polite">
                  Total: {total} de {I.maximo} ({faixa(codigo, total ?? 0)})
                </p>
                <ErroCampo id="a-dominios-e" erro={erros.dominios} />
              </fieldset>
            )}
            <Campo
              id="a-foto"
              rotulo="Foto da folha"
              opcional
              dica={
                fotoBloqueada
                  ? `Indisponível: o responsável por ${primeiro} não autorizou foto das folhas. Para anexar, registre a autorização na ficha do paciente.`
                  : base?.a.foto_path
                    ? 'A foto da aplicação original continua ligada. Escolha outra só se quiser trocar.'
                    : 'Fotografe a folha preenchida ou escolha da galeria. Fica na ficha para comparar com as outras aplicações.'
              }
              erro={fotoErro}
            >
              {(a) => (
                <>
                  <input {...a} className="input photo-file" type="file" accept="image/*" disabled={fotoBloqueada} onChange={escolherFoto} />
                  {foto && !fotoBloqueada && (
                    <div className="photo-prev">
                      <img src={foto.url} alt="Prévia da foto anexada" />
                      <button type="button" className="btn btn-ghost" onClick={tirarFoto}>
                        Remover foto
                      </button>
                    </div>
                  )}
                </>
              )}
            </Campo>
            {codigo === 'PHQ-A' && (
              <Campo id="a-item9" rotulo="Item 9: pensamentos de que seria melhor estar morto ou de se machucar" erro={erros.item9}>
                {(a) => (
                  <select {...a} aria-required="true" className="input" value={f.item9} onChange={(e) => mudar('item9', e.target.value)}>
                    <option value="">Escolha a resposta</option>
                    {ITEM9.map((r, i) => (
                      <option key={i} value={i}>
                        {i} · {r}
                      </option>
                    ))}
                  </select>
                )}
              </Campo>
            )}
            <div tabIndex={-1} id="a-form">
              <ErroCampo id="a-form-e" erro={erros.form} />
            </div>
            <div className="form-foot">
              <button type="button" className="btn btn-ghost" onClick={() => navigate(voltar)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={salvando}>
                <Icone nome="check" p />
                {salvando ? 'Salvando…' : base ? 'Salvar retificação' : 'Salvar aplicação'}
              </button>
            </div>
          </form>
        )}
      </Estado>
    </div>
  )
}
