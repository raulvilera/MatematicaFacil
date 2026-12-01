import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fmtDate } from '../lib/util'
import { useAuth } from '../state/auth'
import { Loading } from '../components/Layout'

export default function MyCourses() {
  const { user, profile } = useAuth()
  const [rows, setRows] = useState(null)

  useEffect(() => {
    (async () => {
      const { data: enr } = await supabase.from('enrollments').select('course_id,expires_at,created_at,courses(*)').eq('user_id', user.id)
      const ids = (enr || []).map((e) => e.course_id)
      if (!ids.length) { setRows([]); return }
      const [{ data: lessons }, { data: prog }, { data: certs }] = await Promise.all([
        supabase.from('lessons').select('id,course_id,title').in('course_id', ids),
        supabase.from('lesson_progress').select('*').eq('user_id', user.id).in('course_id', ids),
        supabase.from('certificates').select('code,course_id').eq('user_id', user.id),
      ])
      setRows(enr.filter((e) => e.courses).map((e) => {
        const total = (lessons || []).filter((l) => l.course_id === e.course_id).length
        const mine = (prog || []).filter((p) => p.course_id === e.course_id)
        const done = mine.filter((p) => p.completed_at).length
        const last = mine.sort((a, b) => new Date(b.last_seen_at) - new Date(a.last_seen_at))[0]
        const active = !e.expires_at || new Date(e.expires_at) > new Date()
        return { ...e, total, done, last, active, cert: (certs || []).find((c) => c.course_id === e.course_id) }
      }))
    })()
  }, [user])

  if (!rows) return <Loading />
  const first = (profile?.full_name || '').split(' ')[0]
  return (
    <section className="band">
      <div className="wrap">
        <h1>{first ? `Olá, ${first}!` : 'Meus cursos'}</h1>
        <p className="mut" style={{ margin: '8px 0 24px' }}>Continue de onde parou ou comece um novo curso.</p>
        {rows.length === 0 ? (
          <div className="panel empty"><p>Você ainda não tem cursos.</p><Link className="btn p" to="/" style={{ marginTop: 14 }}>Ver cursos</Link></div>
        ) : (
          <div className="cards">
            {rows.map((r) => {
              const pct = r.total ? Math.round((r.done / r.total) * 100) : 0
              const c = r.courses
              return (
                <article className="card" key={r.course_id}>
                  <div className="cover" style={{ background: c.color }}><span>{c.symbol}</span><small>{pct}% concluído</small></div>
                  <div className="bd">
                    <h3>{c.title}</h3>
                    <div className="bar" aria-label={`${pct}% concluído`}><i style={{ width: `${pct}%` }} /></div>
                    <p className="small mut">{r.done} de {r.total} aulas · {r.active ? (r.expires_at ? `acesso até ${fmtDate(r.expires_at)}` : 'acesso vitalício') : 'acesso expirado'}</p>
                    <div className="row" style={{ marginTop: 'auto' }}>
                      {r.active
                        ? <Link className="btn p" to={`/aprender/${c.slug}${r.last ? `/${r.last.lesson_id}` : ''}`}>{r.done ? 'Continuar' : 'Começar'}</Link>
                        : <Link className="btn g" to={`/curso/${c.slug}`}>Renovar acesso</Link>}
                      {r.cert && <Link className="btn g" to={`/certificado/${r.cert.code}`}>Certificado</Link>}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
