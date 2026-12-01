import { Link, NavLink, Navigate, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../state/auth'
import { useCart } from '../state/cart'
import { supabase } from '../lib/supabase'

let settingsCache = null
export function useSettings() {
  const [s, setS] = useState(settingsCache)
  useEffect(() => {
    if (settingsCache) return
    supabase.from('settings').select('*').eq('id', 1).maybeSingle().then(({ data }) => { settingsCache = data; setS(data) })
  }, [])
  return s || { site_title: 'Matemática Fácil', site_subtitle: 'Cursos completos de educação básica para todas as idades' }
}

export function Nav() {
  const { user, isAdmin, signOut } = useAuth()
  const { ids } = useCart()
  const s = useSettings()
  return (
    <header className="nav">
      <div className="wrap">
        <Link className="logo" to="/"><i>π</i>{s.site_title}</Link>
        <nav className="links" aria-label="Principal">
          <NavLink to="/" end>Cursos</NavLink>
          {user && <NavLink to="/meus-cursos">Meus cursos</NavLink>}
          {user && <NavLink to="/conta">Minha conta</NavLink>}
          {isAdmin && <NavLink to="/admin">Painel</NavLink>}
          {user
            ? <a href="#sair" onClick={(e) => { e.preventDefault(); signOut() }}>Sair</a>
            : <NavLink to="/entrar">Entrar</NavLink>}
        </nav>
        <Link className="btn p cartb" to="/carrinho">Carrinho<b>{ids.length}</b></Link>
      </div>
    </header>
  )
}

export function Footer() {
  const s = useSettings()
  return (
    <footer>
      <div className="wrap">
        <div>
          <b style={{ color: '#fff' }}>{s.site_title}</b>
          <p>{s.site_subtitle}</p>
        </div>
        <div className="stack">
          {s.contact_whatsapp && <div>WhatsApp: <a href={`https://wa.me/${s.contact_whatsapp}`}>{s.contact_phone}</a></div>}
          {s.contact_email && <div>E-mail: <a href={`mailto:${s.contact_email}`}>{s.contact_email}</a></div>}
        </div>
        <div>© {new Date().getFullYear()} {s.site_title}. Pagamentos processados pelo Mercado Pago.</div>
      </div>
    </footer>
  )
}

export function Loading({ text = 'Carregando…' }) { return <div className="loading">{text}</div> }

export function RequireAuth({ children }) {
  const { user, ready } = useAuth()
  const loc = useLocation()
  if (!ready) return <Loading />
  if (!user) return <Navigate to={`/entrar?voltar=${encodeURIComponent(loc.pathname)}`} replace />
  return children
}

export function RequireAdmin({ children }) {
  const { user, ready, profile, isAdmin } = useAuth()
  if (!ready || (user && !profile)) return <Loading />
  if (!user) return <Navigate to="/entrar?voltar=/admin" replace />
  if (!isAdmin) return <div className="wrap band"><h2>Acesso restrito</h2><p className="mut" style={{ marginTop: 8 }}>Esta área é só para administradores.</p></div>
  return children
}

export function Status({ s }) {
  const map = { pending: ['Aguardando pagamento', 'warn'], paid: ['Pago', 'ok'], cancelled: ['Cancelado', 'muted'], expired: ['Expirado', 'muted'], refunded: ['Estornado', 'bad'] }
  const [t, c] = map[s] || [s, 'muted']
  return <span className={`badge ${c}`}>{t}</span>
}
