import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fmtDate, videoSource } from '../lib/util'
import { useAuth } from '../state/auth'
import { useCart } from '../state/cart'
import { Loading } from '../components/Layout'

function Quiz({ lessonId, onPassed }) {
  const [qs, setQs] = useState(null)
  const [ans, setAns] = useState({})
  const [res, setRes] = useState(null)
  useEffect(() => {
    setAns({}); setRes(null)
    supabase.rpc('get_quiz', { p_lesson: lessonId }).then(({ data }) => setQs(data || []))
  }, [lessonId])
  if (!qs || !qs.length) return null
  const byId = Object.fromEntries((res?.results || []).map((r) => [r.id, r]))
  const send = async () => {
    const { data, error } = await supabase.rpc('submit_quiz', { p_lesson: lessonId, p_answers: ans })
    if (!error) { setRes(data); if (data.score === data.total) onPassed() }
  }
  return (
    <div className="panel" style={{ marginTop: 20 }}>
      <div className="row between"><h3>Quiz da aula</h3>{res && <span className={`badge ${res.score === res.total ? 'ok' : 'warn'}`}>{res.score} de {res.total} acertos</span>}</div>
      {qs.map((q, i) => {
        const r = byId[q.id]
        return (
          <div key={q.id} style={{ marginTop: 18 }}>
            <p style={{ fontWeight: 600 }}>{i + 1}. {q.question}</p>
            {(q.options || []).map((o, k) => {
              const cls = r ? (k === r.correct ? 'right' : k === r.chosen ? 'wrong' : '') : ''
              return (
                <label key={k} className={`opt ${cls}`}>
                  <input type="radio" name={q.id} disabled={!!res} checked={ans[q.id] === k} onChange={() => setAns({ ...ans, [q.id]: k })} />
                  <span>{o}</span>
                </label>
              )
            })}
            {r?.explanation && <p className="small mut" style={{ marginTop: 6 }}>{r.explanation}</p>}
          </div>
        )
      })}
      <div className="row" style={{ marginTop: 18 }}>
        {res ? <button className="btn g" onClick={() => { setRes(null); setAns({}) }}>Tentar de novo</button>
          : <button className="btn p" disabled={Object.keys(ans).length < qs.length} onClick={send}>Corrigir respostas</button>}
      </div>
    </div>
  )
}

function Comments({ lessonId }) {
  const { user, isAdmin } = useAuth()
  const [list, setList] = useState([])
  const [body, setBody] = useState('')
  const load = () => supabase.from('comments').select('*').eq('lesson_id', lessonId).order('created_at').then(({ data }) => setList(data || []))
  useEffect(() => { load() }, [lessonId]) // eslint-disable-line
  const post = async (e) => {
    e.preventDefault(); if (!body.trim()) return
    const { error } = await supabase.from('comments').insert({ lesson_id: lessonId, body: body.trim() })
    if (!error) { setBody(''); load() }
  }
  const del = async (id) => { await supabase.from('comments').delete().eq('id', id); load() }
  return (
    <div className="panel" style={{ marginTop: 20 }}>
      <h3>Dúvidas e comentários</h3>
      {list.length === 0 && <p className="mut small" style={{ marginTop: 8 }}>Nenhuma dúvida ainda. Pergunte o que não ficou claro.</p>}
      {list.map((c) => (
        <div className="comment" key={c.id}>
          <div className="row between">
            <div><b>{c.author_name}</b>{c.is_staff && <span className="badge blue">Professor</span>} <span className="mut small">{fmtDate(c.created_at, true)}</span></div>
            {(c.user_id === user?.id || isAdmin) && <button className="btn g sm" onClick={() => del(c.id)}>Apagar</button>}
          </div>
          <p style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{c.body}</p>
        </div>
      ))}
      <form onSubmit={post} style={{ marginTop: 14 }}>
        <label htmlFor="cm">Escreva sua dúvida</label>
        <textarea id="cm" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
        <button className="btn p" style={{ marginTop: 10 }}>Enviar</button>
      </form>
    </div>
  )
}

export default function Learn() {
  const { slug, lessonId } = useParams()
  const { user, isAdmin } = useAuth()
  const cart = useCart()
  const nav = useNavigate()
  const [course, setCourse] = useState(undefined)
  const [outline, setOutline] = useState([])
  const [full, setFull] = useState({})
  const [enrolled, setEnrolled] = useState(false)
  const [prog, setProg] = useState({})
  const [certErr, setCertErr] = useState('')

  useEffect(() => {
    (async () => {
      const { data: c } = await supabase.from('courses').select('*').eq('slug', slug).maybeSingle()
      setCourse(c); if (!c) return
      const [{ data: o }, { data: ls }, { data: e }, { data: p }] = await Promise.all([
        supabase.rpc('course_outline', { p_course: c.id }),
        supabase.from('lessons').select('*').eq('course_id', c.id),
        supabase.from('enrollments').select('expires_at').eq('user_id', user.id).eq('course_id', c.id).maybeSingle(),
        supabase.from('lesson_progress').select('*').eq('user_id', user.id).eq('course_id', c.id),
      ])
      setOutline(o || [])
      setFull(Object.fromEntries((ls || []).map((l) => [l.id, l])))
      setEnrolled(isAdmin || (!!e && (!e.expires_at || new Date(e.expires_at) > new Date())))
      setProg(Object.fromEntries((p || []).map((x) => [x.lesson_id, x])))
    })()
  }, [slug, user, isAdmin])

  const last = useMemo(() => Object.values(prog).sort((a, b) => new Date(b.last_seen_at) - new Date(a.last_seen_at))[0], [prog])
  const currentId = lessonId || last?.lesson_id || outline.find((l) => full[l.id])?.id || outline[0]?.id
  const idx = outline.findIndex((l) => l.id === currentId)
  const cur = outline[idx]
  const lesson = full[currentId]

  useEffect(() => {
    if (!enrolled || !course || !currentId) return
    const row = { user_id: user.id, lesson_id: currentId, course_id: course.id, last_seen_at: new Date().toISOString() }
    supabase.from('lesson_progress').upsert(row, { onConflict: 'user_id,lesson_id' }).then(() => {})
  }, [currentId, enrolled, course, user])

  if (course === undefined) return <Loading />
  if (!course) return <div className="wrap band"><h2>Curso não encontrado</h2></div>

  const done = outline.filter((l) => prog[l.id]?.completed_at).length
  const pct = outline.length ? Math.round((done / outline.length) * 100) : 0
  const go = (l) => l && nav(`/aprender/${slug}/${l.id}`)

  const toggle = async (force) => {
    const now = prog[currentId]?.completed_at
    const val = force === true ? new Date().toISOString() : now ? null : new Date().toISOString()
    if (force === true && now) return
    const row = { user_id: user.id, lesson_id: currentId, course_id: course.id, completed_at: val, last_seen_at: new Date().toISOString() }
    const { error } = await supabase.from('lesson_progress').upsert(row, { onConflict: 'user_id,lesson_id' })
    if (!error) setProg({ ...prog, [currentId]: row })
  }

  const cert = async () => {
    setCertErr('')
    const { data, error } = await supabase.rpc('issue_certificate', { p_course: course.id })
    if (error) setCertErr(error.message); else nav(`/certificado/${data.code}`)
  }

  const mods = []
  outline.forEach((l) => {
    let m = mods.find((x) => x.id === l.module_id)
    if (!m) { m = { id: l.module_id, title: l.module_title, lessons: [] }; mods.push(m) }
    m.lessons.push(l)
  })
  const src = videoSource(lesson?.video_url)

  return (
    <div className="learn">
      <aside className="side">
        <div style={{ padding: 18 }}>
          <Link to="/meus-cursos" className="small">← Meus cursos</Link>
          <h3 style={{ marginTop: 8 }}>{course.title}</h3>
          {enrolled && <><div className="bar" style={{ marginTop: 12 }}><i style={{ width: `${pct}%` }} /></div>
            <p className="small mut" style={{ marginTop: 6 }}>{done} de {outline.length} aulas concluídas</p></>}
        </div>
        {mods.map((m) => (
          <div key={m.id}>
            <h4>{m.title}</h4>
            {m.lessons.map((l) => {
              const ok = !!full[l.id]
              return (
                <Link key={l.id} to={`/aprender/${slug}/${l.id}`} className={l.id === currentId ? 'on' : ''}>
                  <span className={`tick ${prog[l.id]?.completed_at ? 'done' : ''}`}>{prog[l.id]?.completed_at ? '✓' : ''}</span>
                  <span style={{ flex: 1 }}>{l.title}<br /><span className="small mut">{l.duration_min} min{!ok ? ' · bloqueada' : ''}</span></span>
                </Link>
              )
            })}
          </div>
        ))}
      </aside>

      <div className="main">
        {!cur ? <div className="panel empty">Este curso ainda não tem aulas publicadas.</div> : !lesson ? (
          <div className="panel stack">
            <h2>{cur.title}</h2>
            <p className="mut">Esta aula faz parte do curso completo. Garanta seu acesso para assistir a todas as aulas, responder os quizzes e emitir o certificado.</p>
            <div className="row"><button className="btn p" onClick={() => { cart.add(course.id); nav('/carrinho') }}>Comprar o curso</button>
              <Link className="btn g" to={`/curso/${slug}`}>Ver detalhes</Link></div>
          </div>
        ) : (
          <>
            <div className="player">
              {src?.type === 'iframe' && <iframe src={src.src} title={lesson.title} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />}
              {src?.type === 'video' && <video src={src.src} controls controlsList="nodownload" />}
              {!src && <p style={{ padding: 20, textAlign: 'center' }}>O vídeo desta aula ainda não foi cadastrado.</p>}
            </div>
            <div className="row between" style={{ marginTop: 18 }}>
              <div><p className="mut small">{cur.module_title}</p><h2>{lesson.title}</h2></div>
              {enrolled && <button className={`btn ${prog[currentId]?.completed_at ? 'g' : 'p'}`} onClick={() => toggle()}>
                {prog[currentId]?.completed_at ? 'Concluída ✓' : 'Marcar como concluída'}</button>}
            </div>
            {lesson.description && <p className="mut" style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>{lesson.description}</p>}
            {lesson.material_url && <a className="btn g" style={{ marginTop: 14 }} href={lesson.material_url} target="_blank" rel="noreferrer">Baixar material da aula</a>}
            <div className="row between" style={{ marginTop: 20 }}>
              <button className="btn g" disabled={idx <= 0} onClick={() => go(outline[idx - 1])}>← Anterior</button>
              <button className="btn g" disabled={idx >= outline.length - 1} onClick={() => go(outline[idx + 1])}>Próxima →</button>
            </div>
            {enrolled && pct === 100 && (
              <div className="panel row between" style={{ marginTop: 20, background: '#fefce8', borderColor: '#fde047' }}>
                <div><h3>Parabéns, você concluiu o curso!</h3><p className="mut small">Emita seu certificado com código de verificação.</p></div>
                <button className="btn p" onClick={cert}>Emitir certificado</button>
                {certErr && <p className="err">{certErr}</p>}
              </div>
            )}
            {enrolled && <Quiz lessonId={currentId} onPassed={() => toggle(true)} />}
            {enrolled && <Comments lessonId={currentId} />}
            {!enrolled && <div className="notice" style={{ marginTop: 20 }}>Você está vendo uma aula gratuita. <a href="#comprar" onClick={(e) => { e.preventDefault(); cart.add(course.id); nav('/carrinho') }}>Compre o curso</a> para liberar tudo.</div>}
          </>
        )}
      </div>
    </div>
  )
}
