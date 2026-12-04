import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { AuthProvider, Guarda, SoDeslogado } from './auth/Auth'
import { Cadastro, ConfirmarCadastro } from './auth/Cadastro'
import { Entrar } from './auth/Entrar'
import { NovaSenha, Recuperar } from './auth/Recuperar'
import { Shell } from './componentes/Shell'
import { TemaProvider } from './componentes/Tema'
import { ToastProvider } from './componentes/Toast'

// Code split por rota.
const Painel = lazy(() => import('./telas/Painel'))
const Pacientes = lazy(() => import('./telas/Pacientes'))
const Ficha = lazy(() => import('./telas/Ficha'))
const FormPaciente = lazy(() => import('./telas/FormPaciente'))
const Evolucoes = lazy(() => import('./telas/Evolucoes'))
const RegistrarEvolucao = lazy(() => import('./telas/RegistrarEvolucao'))
const Agenda = lazy(() => import('./telas/Agenda'))
const Agendar = lazy(() => import('./telas/Agendar'))
const Avaliacoes = lazy(() => import('./telas/Avaliacoes'))
const Aplicar = lazy(() => import('./telas/Aplicar'))
const Plano = lazy(() => import('./telas/Plano'))
const Convidar = lazy(() => import('./telas/Convidar'))

export function App() {
  return (
    <TemaProvider>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route element={<SoDeslogado />}>
              <Route path="/entrar" element={<Entrar />} />
              <Route path="/cadastro" element={<Cadastro />} />
            </Route>
            {/* Fora do SoDeslogado: o código abre sessão e o SoDeslogado mandaria ao Painel antes de gravar a senha. */}
            <Route path="/confirmar" element={<ConfirmarCadastro />} />
            <Route path="/recuperar" element={<Recuperar />} />
            <Route element={<Guarda />}>
              <Route path="/nova-senha" element={<NovaSenha />} />
              <Route element={<Shell />}>
                <Route index element={<Painel />} />
                <Route path="pacientes" element={<Pacientes />} />
                <Route path="pacientes/novo" element={<FormPaciente />} />
                <Route path="pacientes/:id" element={<Ficha />} />
                <Route path="pacientes/:id/editar" element={<FormPaciente />} />
                <Route path="evolucoes" element={<Evolucoes />} />
                <Route path="evolucoes/nova" element={<RegistrarEvolucao />} />
                <Route path="agenda" element={<Agenda />} />
                <Route path="agenda/nova" element={<Agendar />} />
                <Route path="avaliacoes" element={<Avaliacoes />} />
                <Route path="avaliacoes/nova" element={<Aplicar />} />
                <Route path="plano" element={<Plano />} />
                <Route path="convidar" element={<Convidar />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </TemaProvider>
  )
}
