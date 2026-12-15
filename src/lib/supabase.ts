import { createClient } from '@supabase/supabase-js'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config'

export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY || 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true },
})

const NOT_INSTALLED = ['PGRST202', 'PGRST205', '42P01', '42883', '3F000']

export function errorMessage(e: unknown): string {
  if (!e) return 'Erreur inconnue'
  if (typeof e === 'string') return e
  const code = typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : ''
  const msg =
    e instanceof Error
      ? e.message
      : typeof e === 'object' && 'message' in e
        ? String((e as { message: unknown }).message)
        : 'Erreur inconnue'
  if (NOT_INSTALLED.includes(code) || /schema cache|does not exist/i.test(msg)) {
    return "La base Supabase n'est pas encore installée : lance le script SQL dans Supabase > SQL Editor. (" + msg + ')'
  }
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Impossible de joindre Supabase. Vérifie ta connexion et réessaie.'
  }
  return msg
}
