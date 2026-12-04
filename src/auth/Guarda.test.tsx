import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Conta } from '../lib/api'
import { AuthProvider, Guarda } from './Auth'

const conta = vi.fn<() => Promise<Conta | null>>()
let avisarMudanca = () => {}
vi.mock('../lib/api', () => ({
  api: {
    storageKey: 'sb-prontuario-auth',
    auth: { conta: () => conta(), aoMudar: (cb: () => void) => ((avisarMudanca = cb), () => {}), sair: async () => {} },
  },
}))

const ANA: Conta = { usuarioId: 'u1', email: 'ana@exemplo.com', nome: 'Ana', papel: 'terapeuta', clinicaId: 'c1' }

function abrir(qc = new QueryClient()) {
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/pacientes']}>
        <AuthProvider>
          <Routes>
            <Route path="/entrar" element={<p>tela entrar</p>} />
            <Route element={<Guarda />}>
              <Route path="/pacientes" element={<p>dados clínicos</p>} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Guarda (sessão obrigatória)', () => {
  beforeEach(() => conta.mockReset())

  it('sem sessão manda para entrar', async () => {
    conta.mockResolvedValue(null)
    abrir()
    expect(await screen.findByText('tela entrar')).toBeInTheDocument()
    expect(screen.queryByText('dados clínicos')).toBeNull()
  })
  it('com sessão mostra a tela', async () => {
    conta.mockResolvedValue(ANA)
    abrir()
    expect(await screen.findByText('dados clínicos')).toBeInTheDocument()
  })
  it('sessão sem clinica_id no JWT não mostra dados', async () => {
    conta.mockResolvedValue({ ...ANA, clinicaId: null })
    abrir()
    expect(await screen.findByRole('button', { name: 'Sair' })).toBeInTheDocument()
    expect(screen.queryByText('dados clínicos')).toBeNull()
  })

  it('reload com sessão não apaga a sessão nem os dados', async () => {
    sessionStorage.setItem('sb-prontuario-auth', 'token')
    const qc = new QueryClient()
    qc.setQueryData(['paciente'], ['P1'])
    conta.mockResolvedValue(ANA)
    abrir(qc)
    expect(await screen.findByText('dados clínicos')).toBeInTheDocument()
    expect(sessionStorage.getItem('sb-prontuario-auth')).toBe('token')
    expect(qc.getQueryData(['paciente'])).toEqual(['P1'])
  })
  it('saída forçada (token revogado) limpa cache e storage do app', async () => {
    sessionStorage.setItem('sb-prontuario-auth', 'token')
    sessionStorage.setItem('prontuario:atividade', '1')
    sessionStorage.setItem('outro-app', 'x')
    const qc = new QueryClient()
    conta.mockResolvedValue(ANA)
    abrir(qc)
    await screen.findByText('dados clínicos')
    qc.setQueryData(['paciente'], ['P1'])
    conta.mockResolvedValue(null)
    act(() => avisarMudanca())
    expect(await screen.findByText('tela entrar')).toBeInTheDocument()
    await waitFor(() => expect(qc.getQueryData(['paciente'])).toBeUndefined())
    expect(sessionStorage.getItem('sb-prontuario-auth')).toBeNull()
    expect(sessionStorage.getItem('prontuario:atividade')).toBeNull()
    expect(sessionStorage.getItem('outro-app')).toBe('x')
  })
})
