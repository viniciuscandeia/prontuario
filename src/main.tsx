import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { EVENTO_RECONFERIR } from './auth/Auth'
import './styles/app.css'

// 42501 (sem permissão / aal1): o AuthProvider reconfere a sessão e a guarda leva ao MFA.
const reconferir = (e: unknown) => {
  if ((e as { code?: string })?.code === '42501') window.dispatchEvent(new Event(EVENTO_RECONFERIR))
}

const qc = new QueryClient({
  queryCache: new QueryCache({ onError: reconferir }),
  mutationCache: new MutationCache({ onError: reconferir }),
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
