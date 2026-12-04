import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

// Ver docs/auth.md: sessão e verificador PKCE no sessionStorage da aba.
export const STORAGE_KEY = 'sb-prontuario-auth'

export const supabase = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      storage: window.sessionStorage,
      storageKey: STORAGE_KEY,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  },
)
