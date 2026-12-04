import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { EVENTO_SEM_ACESSO } from './componentes/Shell'
import './styles/app.css'

// 42501 numa leitura: o Shell avisa "Você não tem acesso a este registro." e volta ao Painel.
// Em mutação, a própria tela mostra a mensagem (traduzirErro).
const semAcesso = (e: unknown) => {
  if ((e as { code?: string })?.code === '42501') window.dispatchEvent(new Event(EVENTO_SEM_ACESSO))
}

const qc = new QueryClient({
  queryCache: new QueryCache({ onError: semAcesso }),
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
