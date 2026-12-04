import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Conta } from '../lib/api'
import { AuthProvider, Guarda } from './Auth'

const conta = vi.fn<() => Promise<Conta | null>>()
vi.mock('../lib/api', () => ({ api: { auth: { conta: () => conta(), aoMudar: () => () => {}, sair: async () => {} } } }))

const ANA: Conta = { usuarioId: 'u1', email: 'ana@exemplo.com', nome: 'Ana', papel: 'terapeuta', clinicaId: 'c1' }

function abrir() {
  render(
    <QueryClientProvider client={new QueryClient()}>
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
})
