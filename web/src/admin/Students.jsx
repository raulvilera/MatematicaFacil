import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fmtDate } from '../lib/util'
import { useAuth } from '../state/auth'
import { useCart } from '../state/cart'
import { Loading } from '../components/Layout'
import { Modal } from './AdminLayout'

function StudentModal({ s, courses, onClose, onChanged }) {
  const { notify } = useCart()
  const { user } = useAuth()
  const [enr, setEnr] = useState([])
  const [prog, setProg] = useState([])
  const [pick, setPick] = useState('')
  const load = async () => {
    const [{ data: e }, { data: p }] = await Promise.all([
      supabase.from('enrollments').select('*, courses(title)').eq('user_id', s.id),
      supabase.from('lesson_progress').select('course_id,completed_at').eq('user_id', s.id),
    ])
    setEnr(e || []); setProg(p || [])
  }
  useEffect(() => { load() }, [s.id]) // eslint-disable-line

  const grant = async () => {
    if (!pick) return
    const c = courses.find((x) => x.id === pick)
    const exp = c.access_days > 0 ? new Date(Date.now() + c.access_days * 864e5).toISOString() : null
    const { error } = await supabase.from('enrollments').upsert({ user_id: s.id, course_id: pick, source: 'manual', expires_at: exp }, { onConflict: 'user_id,course_id' })
    notify(error ? error.message : 'Acesso liberado'); setPick(''); load(); onChanged()
  }
  const revoke = async (e) => {
    if (!window.confirm(`Remover o acesso a ${e.courses.title}?`)) return
    await supabase.from('enrollments').delete().eq('user_id', s.id).eq('course_id', e.course_id); load(); onChanged()
  }
  const role = async () => {
    const r = s.role === 'admin' ? 'student' : 'admin'
    if (!window.confirm(r === 'admin' ? 'Tornar este usuário administrador?' : 'Remover o acesso de administrador?')) return
    const { error } = await supabase.from('profiles').update({ role: r }).eq('id', s.id)
    notify(error ? error.message : 'Papel atualizado'); onChanged(); onClose()
  }

  return (
    <Modal title={s.full_name || s.email} onClose={onClose}>
      <p className="mut">{s.email}{s.phone ? ` · ${s.phone}` : ''} · cadastro em {fmtDate(s.created_at)}</p>
      <h3 style={{ margin: '18px 0 8px' }}>Cursos</h3>
      {enr.length === 0 && <p className="mut">Sem cursos.</p>}
      {enr.map((e) => {
        const done = prog.filter((p) => p.course_id === e.course_id && p.completed_at).length
        return (
          <div className="line" key={e.course_id}>
            <div><b>{e.courses?.title}</b><div className="small mut">{e.source === 'manual' ? 'Liberado manualmente' : 'Compra'} · {done} aulas concluídas · {e.expires_at ? `até ${fmtDate(e.expires_at)}` : 'vitalício'}</div></div>
            <button className="btn d sm" onClick={() => revoke(e)}>Remover</button>
          </div>
        )
      })}
      <div className="row" style={{ marginTop: 14, flexWrap: 'nowrap' }}>
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Curso para liberar">
          <option value="">Liberar acesso a um curso…</option>
          {courses.filter((c) => !enr.some((e) => e.course_id === c.id)).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <button className="btn p" onClick={grant} disabled={!pick}>Liberar</button>
      </div>
      {s.id !== user.id && <div style={{ marginTop: 22 }}><button className="btn g" onClick={role}>{s.role === 'admin' ? 'Remover administrador' : 'Tornar administrador'}</button></div>}
    </Modal>
  )
}

export default function Students() {
  const [list, setList] = useState(null)
  const [courses, setCourses] = useState([])
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)

  const load = async () => {
    let r = supabase.from('profiles').select('*, enrollments(count)').order('created_at', { ascending: false }).limit(500)
    if (q.trim()) r = r.or(`email.ilike.%${q.trim()}%,full_name.ilike.%${q.trim()}%`)
    const { data } = await r; setList(data || [])
  }
  useEffect(() => { load(); supabase.from('courses').select('id,title,access_days').order('position').then(({ data }) => setCourses(data || [])) }, []) // eslint-disable-line

  return (
    <div className="stack">
      <h1>Alunos</h1>
      <form className="row" style={{ flexWrap: 'nowrap', maxWidth: 520 }} onSubmit={(e) => { e.preventDefault(); load() }}>
        <input placeholder="Buscar por nome ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn g">Buscar</button>
      </form>
      {!list ? <Loading /> : (
        <div className="scroll"><table className="tbl">
          <thead><tr><th>Nome</th><th>E-mail</th><th>WhatsApp</th><th className="r">Cursos</th><th>Cadastro</th><th></th></tr></thead>
          <tbody>{list.map((s) => (
            <tr key={s.id}>
              <td><b>{s.full_name || '—'}</b> {s.role === 'admin' && <span className="badge blue">Admin</span>}</td>
              <td className="small">{s.email}</td><td className="small">{s.phone || '—'}</td>
              <td className="r num">{s.enrollments?.[0]?.count ?? 0}</td><td className="small num">{fmtDate(s.created_at)}</td>
              <td><button className="btn g sm" onClick={() => setOpen(s)}>Abrir</button></td>
            </tr>))}
          </tbody></table></div>
      )}
      {open && <StudentModal s={open} courses={courses} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  )
}
