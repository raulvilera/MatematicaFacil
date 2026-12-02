import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || ''
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
export const configured = Boolean(SUPABASE_URL && KEY)

// Override fetch to sanitize headers
const originalFetch = global.fetch || window.fetch
const sanitizeFetch = (resource, config) => {
  if (config?.headers) {
    const sanitize = (val) => typeof val === 'string' ? val.normalize('NFD').replace(/[̀-ͯ]/g, '') : val
    config.headers = Object.fromEntries(Object.entries(config.headers).map(([k, v]) => [k, sanitize(v)]))
  }
  return originalFetch(resource, config)
}

export const supabase = createClient(SUPABASE_URL || 'https://exemplo.supabase.co', KEY || 'chave', {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  fetch: sanitizeFetch,
})

// Chama uma Edge Function e devolve { data, error } com mensagem amigável
export async function callFn(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    let msg = error.message
    try { const j = await error.context.json(); if (j?.error) msg = j.error } catch { /* sem corpo */ }
    return { data: null, error: msg }
  }
  return { data, error: null }
}
