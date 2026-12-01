import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { brl } from '../lib/util'
import { useCart } from '../state/cart'
import { Loading } from '../components/Layout'
import { useOwned } from './Home'

export default function Course() {
  const { slug } = useParams()
  const [c, setC] = useState(undefined)
  const [outline, setOutline] = useState([])
  const cart = useCart()
  const nav = useNavigate()
  const owned = useOwned()

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('courses').select('*').eq('slug', slug).maybeSingle()
      setC(data)
      if (data) {
        const { data: o } = await supabase.rpc('course_outline', { p_course: data.id })
        setOutline(o || [])
      }
    })()
  }, [slug])

  if (c === undefined) return <Loading />
  if (!c) return <div className="wrap band"><h2>Curso não encontrado</h2><p style={{ marginTop: 10 }}><Link to="/">Ver todos os cursos</Link></p></div>

  const modules = []
  outline.forEach((l) => {
    let m = modules.find((x) => x.id === l.module_id)
    if (!m) { m = { id: l.module_id, title: l.module_title, lessons: [] }; modules.push(m) }
    m.lessons.push(l)
  })
  const minutes = outline.reduce((s, l) => s + l.duration_min, 0)
  const isOwned = owned.has(c.id)
  const buy = () => { cart.add(c.id); nav('/carrinho') }

  return (
    <>
      <section className="course-head band" style={{ background: c.color }}>
        <div className="wrap">
          <div className="stack">
            <span className="badge" style={{ background: 'rgba(255,255,255,.2)', color: '#fff' }}>{c.level}{c.age_range ? ` · ${c.age_range}` : ''}</span>
            <h1>{c.title}</h1>
            <p className="mut" style={{ fontSize: 18 }}>{c.subtitle}</p>
            <div className="row" style={{ gap: 20 }}>
              <span>{c.hours} h de carga horária</span><span>{outline.length} aulas</span><span>{modules.length} módulos</span>
            </div>
          </div>
          <aside className="buybox">
            <div style={{ fontSize: 15 }} className="mut">{c.compare_cents > c.price_cents && <s>{brl(c.compare_cents)}</s>}</div>
            <div style={{ fontSize: 34, fontWeight: 800 }}>{brl(c.price_cents)}</div>
            <p className="mut small">no PIX ou em até 12x no cartão</p>
            <div className="stack" style={{ marginTop: 16 }}>
              {isOwned
                ? <Link className="btn p block" to={`/aprender/${c.slug}`}>Ir para o curso</Link>
                : <>
                    <button className="btn p block" onClick={buy}>Comprar agora</button>
                    {!cart.has(c.id) && <button className="btn g block" onClick={() => cart.add(c.id)}>Adicionar ao carrinho</button>}
                  </>}
            </div>
            <ul className="small mut" style={{ paddingLeft: 18, marginTop: 16, marginBottom: 0 }}>
              <li>Acesso por {c.access_days > 0 ? `${c.access_days} dias` : 'tempo ilimitado'}</li>
              <li>Liberação automática após o pagamento</li>
              <li>Certificado de conclusão</li>
            </ul>
          </aside>
        </div>
      </section>
      <section className="band">
        <div className="wrap grid2" style={{ alignItems: 'start' }}>
          <div className="stack">
            <h2>Sobre o curso</h2>
            {(c.description || '').split('\n').filter(Boolean).map((p, i) => <p key={i} className="mut">{p}</p>)}
          </div>
          <div>
            <div className="row between" style={{ marginBottom: 12 }}><h2>Conteúdo</h2><span className="mut small">{Math.round(minutes / 60 * 10) / 10} h em vídeo</span></div>
            {modules.length === 0 ? <div className="empty panel">O conteúdo será publicado em breve.</div> : modules.map((m) => (
              <div className="outline" key={m.id} style={{ marginBottom: 12 }}>
                <h4>{m.title}</h4>
                <ul>{m.lessons.map((l) => (
                  <li key={l.id}>
                    <span>{l.title} {l.is_preview && <span className="badge blue">Grátis</span>} {l.has_quiz && <span className="badge muted">Quiz</span>}</span>
                    <span className="mut small num">{l.duration_min} min</span>
                  </li>))}
                </ul>
              </div>
            ))}
            {outline.some((l) => l.is_preview) && !isOwned && (
              <p className="small mut">As aulas marcadas como grátis podem ser assistidas após criar uma conta, em <Link to={`/aprender/${c.slug}`}>prévia do curso</Link>.</p>)}
          </div>
        </div>
      </section>
    </>
  )
}
