import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../state/auth'

const MSG = {
  'Invalid login credentials': 'E-mail ou senha incorretos.',
  'Email not confirmed': 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
  'User already registered': 'Este e-mail já tem cadastro. Use a aba Entrar.',
}

// Remove acentos de texto para evitar erro de headers HTTP
const removeAccents = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '')

export default function Login() {
  const [params] = useSearchParams()
  const back = params.get('voltar') || '/meus-cursos'
  const nav = useNavigate()
  const { user } = useAuth()
  const [tab, setTab] = useState('entrar')
  const [f, setF] = useState({ name: '', phone: '', email: '', pass: '' })
  const [msg, setMsg] = useState(['', ''])
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (user) nav(back, { replace: true }) }, [user, back, nav])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const fail = (e) => setMsg(['err', MSG[e.message] || e.message])

  const submit = async (e) => {
    e.preventDefault(); setMsg(['', '']); setBusy(true)
    try {
      if (tab === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.pass })
        if (error) fail(error)
      } else if (tab === 'criar') {
        if (f.pass.length < 8) { setMsg(['err', 'A senha precisa ter pelo menos 8 caracteres.']); return }
        const { data, error } = await supabase.auth.signUp({
          email: f.email.trim(), password: f.pass,
          options: { data: { full_name: removeAccents(f.name.trim()), phone: removeAccents(f.phone.trim()) }, emailRedirectTo: `${location.origin}/entrar?voltar=${encodeURIComponent(back)}` },
        })
        if (error) fail(error)
        else if (!data.session) setMsg(['ok', 'Conta criada! Enviamos um link de confirmação para o seu e-mail.'])
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(f.email.trim(), { redirectTo: `${location.origin}/nova-senha` })
        if (error) fail(error); else setMsg(['ok', 'Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha.'])
      }
    } finally { setBusy(false) }
  }

  return (
    <section className="band paper" style={{ minHeight: '70vh' }}>
      <div className="wrap" style={{ maxWidth: 460 }}>
        <form className="panel" onSubmit={submit} noValidate>
          <div className="chips" style={{ marginBottom: 20 }}>
            <button type="button" aria-pressed={tab === 'entrar'} onClick={() => setTab('entrar')}>Entrar</button>
            <button type="button" aria-pressed={tab === 'criar'} onClick={() => setTab('criar')}>Criar conta</button>
          </div>
          <h2 style={{ marginBottom: 18 }}>{tab === 'entrar' ? 'Acesse sua conta' : tab === 'criar' ? 'Crie sua conta' : 'Recuperar senha'}</h2>
          {tab === 'criar' && <>
            <div className="field"><label htmlFor="name">Nome completo</label><input id="name" autoComplete="name" required value={f.name} onChange={set('name')} /></div>
            <div className="field"><label htmlFor="phone">WhatsApp</label><input id="phone" type="tel" autoComplete="tel" placeholder="(11) 90000-0000" value={f.phone} onChange={set('phone')} /></div>
          </>}
          <div className="field"><label htmlFor="email">E-mail</label><input id="email" type="email" autoComplete="email" required value={f.email} onChange={set('email')} /></div>
          {tab !== 'recuperar' && <div className="field"><label htmlFor="pass">Senha</label>
            <input id="pass" type="password" autoComplete={tab === 'criar' ? 'new-password' : 'current-password'} required value={f.pass} onChange={set('pass')} /></div>}
          {msg[1] && <p className={msg[0] === 'ok' ? 'okmsg' : 'err'} style={{ marginBottom: 12 }}>{msg[1]}</p>}
          <button className="btn p block" disabled={busy}>{busy ? 'Aguarde…' : tab === 'entrar' ? 'Entrar' : tab === 'criar' ? 'Criar conta' : 'Enviar link'}</button>
          <p className="small" style={{ marginTop: 14, textAlign: 'center' }}>
            {tab === 'recuperar'
              ? <a href="#entrar" onClick={(e) => { e.preventDefault(); setTab('entrar') }}>Voltar para o login</a>
              : <a href="#recuperar" onClick={(e) => { e.preventDefault(); setTab('recuperar') }}>Esqueci minha senha</a>}
          </p>
        </form>
      </div>
    </section>
  )
}
