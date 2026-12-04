import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Conta } from '../lib/api'
import { AuthProvider, Guarda } from './Auth'

const conta = vi.fn<() => Promise<Conta | null>>()
vi.mock('../lib/api', () => ({ api: { auth: { conta: () => conta(), aoMudar: () => () => {}, sair: async () => {} } } }))

const comGarantia = (aal: 'aal1' | 'aal2', temFator: boolean): Conta => ({
  usuarioId: 'u1',
  email: 'ana@exemplo.com',
  nome: 'Ana',
  papel: 'terapeuta',
  clinicaId: 'c1',
  garantia: { aal, temFator },
})

function abrir() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/pacientes']}>
        <AuthProvider>
          <Routes>
            <Route path="/entrar" element={<p>tela entrar</p>} />
            <Route path="/mfa" element={<p>tela mfa</p>} />
            <Route element={<Guarda />}>
              <Route path="/pacientes" element={<p>dados clínicos</p>} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Guarda (aal2 obrigatório)', () => {
  beforeEach(() => conta.mockReset())

  it('sem sessão manda para entrar', async () => {
    conta.mockResolvedValue(null)
    abrir()
    expect(await screen.findByText('tela entrar')).toBeInTheDocument()
    expect(screen.queryByText('dados clínicos')).toBeNull()
  })
  it('aal1 manda para o MFA', async () => {
    conta.mockResolvedValue(comGarantia('aal1', true))
    abrir()
    expect(await screen.findByText('tela mfa')).toBeInTheDocument()
    expect(screen.queryByText('dados clínicos')).toBeNull()
  })
  it('aal2 mostra a tela', async () => {
    conta.mockResolvedValue(comGarantia('aal2', true))
    abrir()
    expect(await screen.findByText('dados clínicos')).toBeInTheDocument()
  })
})
