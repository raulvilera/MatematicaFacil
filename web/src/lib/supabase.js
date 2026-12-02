import { createClient } from '@supabase/supabase-js'

// Configuração: primeiro o arquivo /config.js (hospedagens comuns, como a
// HostGator, onde basta editar esse arquivo), depois as variáveis da Vercel.
const runtime = (typeof window !== 'undefined' && window.__MF_CONFIG__) || {}
const clean = (v) => String(v || '').trim()
const placeholder = (v) => /COLE_AQUI/i.test(v)
const pick = (a, b) => (clean(a) && !placeholder(a) ? clean(a) : clean(b))
export const SUPABASE_URL = pick(runtime.supabaseUrl, import.meta.env.VITE_SUPABASE_URL)
const KEY = pick(runtime.supabaseAnonKey, import.meta.env.VITE_SUPABASE_ANON_KEY)
// A chave precisa ser texto ASCII puro. Copiar a versão mascarada do painel
// do Supabase (eyJhbGci•••••) quebra todas as requisições.
const ascii = (v) => /^[\x21-\x7e]+$/.test(v)
export const configError = !SUPABASE_URL || !KEY
  ? 'Falta a chave do Supabase. Na HostGator, edite o arquivo config.js e cole a chave anon no lugar de COLE_AQUI. Na Vercel, defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.'
  : !ascii(SUPABASE_URL) || !ascii(KEY)
    ? 'A chave do Supabase contém caracteres inválidos, como "•". Copie a chave completa com o botão Copy no painel do Supabase e cole de novo (no config.js da HostGator ou na Vercel).'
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
