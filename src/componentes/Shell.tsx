import { Suspense, useEffect, useLayoutEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/Auth'
import { precarregarTelas } from '../telas/carregar'
import { Carregando } from './Estados'
import { Icone, type NomeIcone } from './Icone'
import { BotaoTema } from './Tema'
import { useAviso } from './Toast'

/** Disparado pelo QueryCache quando uma leitura volta 42501. */
export const EVENTO_SEM_ACESSO = 'prontuario:sem-acesso'

// Sidebar ≥ 1024 px, trilho 600–1023 px, barra de abas < 600 px (CSS do protótipo).
type Item = { para: string; rotulo: string; curto?: string; icone: NomeIcone }
const PRINCIPAL: Item = { para: '/', rotulo: 'Painel', icone: 'painel' }
const CLINICA: Item[] = [
  { para: '/pacientes', rotulo: 'Pacientes', icone: 'pacientes' },
  { para: '/agenda', rotulo: 'Agenda', icone: 'agenda' },
  { para: '/evolucoes', rotulo: 'Evoluções', icone: 'evolucoes' },
  { para: '/avaliacoes', rotulo: 'Avaliações', icone: 'avaliacoes' },
  { para: '/plano', rotulo: 'Plano terapêutico', curto: 'Plano', icone: 'plano' },
]
const CONVIDAR: Item = { para: '/convidar', rotulo: 'Convidar', icone: 'convidar' }

/** Seção ativa da navegação para a rota atual. */
export function secao(path: string): string {
  if (path === '/') return '/'
  const s = '/' + (path.split('/')[1] ?? '')
  return s
}

export const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')

export function Shell() {
  const { conta, sair } = useAuth()
  const loc = useLocation()
  const navigate = useNavigate()
  const ativa = secao(loc.pathname)
  const admin = conta?.papel === 'admin'
  const nome = conta?.nome ?? ''

  // Antes de pintar: a tela nova não aparece por um quadro na rolagem da anterior.
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [loc.pathname])

  useEffect(() => {
    const t = setTimeout(precarregarTelas, 1500)
    return () => clearTimeout(t)
  }, [])

  const avisar = useAviso()
  useEffect(() => {
    const voltar = () => {
      avisar('Você não tem acesso a este registro.')
      navigate('/', { replace: true })
    }
    window.addEventListener(EVENTO_SEM_ACESSO, voltar)
    return () => window.removeEventListener(EVENTO_SEM_ACESSO, voltar)
  }, [avisar, navigate])

  const item = (i: Item) => (
    <button
      key={i.para}
      type="button"
      className={`nav-item ${ativa === i.para ? 'is-active' : ''}`}
      aria-current={ativa === i.para ? 'page' : undefined}
      onClick={() => navigate(i.para)}
    >
      <Icone nome={i.icone} />
      <span className="lbl-short">{i.curto ?? i.rotulo}</span>
      <span className="lbl-long">{i.rotulo}</span>
    </button>
  )
  const aba = (i: Item, ativo: boolean, atual: boolean) => (
    <button key={i.para} type="button" className={`tab ${ativo ? 'is-active' : ''}`} aria-current={atual ? 'page' : undefined} onClick={() => navigate(i.para)}>
      <Icone nome={i.icone} />
      {i.curto ?? i.rotulo}
    </button>
  )

  return (
    <>
      <a className="skip" href="#conteudo">
        Pular para o conteúdo
      </a>
      <div className="shell">
        <aside className="sidebar" aria-label="Navegação principal">
          <div className="brand">
            <span className="avatar" aria-hidden="true">
              {iniciais(nome)}
            </span>
            <div className="brand-text">
              <p className="brand-name">{nome}</p>
              <p className="brand-role">Psicologia infantojuvenil</p>
            </div>
          </div>
          <nav className="nav-groups">
            <div className="nav-group">
              <div className="nav">{item(PRINCIPAL)}</div>
            </div>
            <div className="nav-group">
              <p className="nav-group-title">Prática clínica</p>
              <div className="nav">{CLINICA.map(item)}</div>
            </div>
            {admin && (
              <div className="nav-group">
                <p className="nav-group-title">Consultório</p>
                <div className="nav">{item(CONVIDAR)}</div>
              </div>
            )}
          </nav>
          <div className="side-foot">
            <BotaoTema />
            <button type="button" className="theme-btn" onClick={() => void sair()} aria-label="Sair">
              <Icone nome="sair" />
              <span className="profile-text">Sair</span>
            </button>
          </div>
        </aside>
        <main className="main" id="conteudo" tabIndex={-1}>
          <Suspense fallback={<Carregando />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <nav className="tabbar" aria-label="Navegação principal">
        {aba(PRINCIPAL, ativa === '/', ativa === '/')}
        {aba(CLINICA[0]!, ativa === '/pacientes' || ativa === '/plano', ativa === '/pacientes')}
        {CLINICA.slice(1, 4).map((i) => aba(i, ativa === i.para, ativa === i.para))}
      </nav>
    </>
  )
}
