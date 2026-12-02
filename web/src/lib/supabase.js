import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || ''
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
// A chave precisa ser texto ASCII puro. Copiar a versão mascarada do painel
// do Supabase (eyJhbGci•••••) quebra todas as requisições.
const ascii = (v) => /^[\x21-\x7e]+$/.test(v)
export const configError = !SUPABASE_URL || !KEY
  ? 'Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nas variáveis de ambiente da Vercel e publique de novo.'
  : !ascii(SUPABASE_URL) || !ascii(KEY)
    ? 'A chave VITE_SUPABASE_ANON_KEY (ou a URL) na Vercel contém caracteres inválidos, como "•". Copie a chave completa com o botão Copy no painel do Supabase, cole de novo na Vercel e publique outra vez.'
    : ''
export const configured = !configError

export const supabase = createClient(configured ? SUPABASE_URL : 'https://exemplo.supabase.co', configured ? KEY : 'chave', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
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
