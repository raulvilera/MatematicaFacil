import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { brl, slugify } from '../lib/util'
import { Loading } from '../components/Layout'

export default function Courses() {
  const [list, setList] = useState(null)
  const nav = useNavigate()
  const load = () => supabase.from('courses').select('*, lessons(count), enrollments(count)').order('position').then(({ data }) => setList(data || []))
  useEffect(() => { load() }, [])

  const create = async () => {
    const title = 'Novo curso'
    const { data, error } = await supabase.from('courses').insert({
      title, slug: `${slugify(title)}-${Date.now().toString(36)}`, position: (list?.length || 0) + 1, price_cents: 9700,
    }).select().single()
    if (!error) nav(`/admin/cursos/${data.id}`)
  }
  const move = async (i, dir) => {
    const a = list[i], b = list[i + dir]; if (!b) return
    await Promise.all([
      supabase.from('courses').update({ position: b.position }).eq('id', a.id),
      supabase.from('courses').update({ position: a.position }).eq('id', b.id),
    ]); load()
  }

  if (!list) return <Loading />
  return (
    <div className="stack">
      <div className="row between"><h1>Cursos</h1><button className="btn p" onClick={create}>Novo curso</button></div>
      <div className="scroll"><table className="tbl">
        <thead><tr><th>Ordem</th><th>Curso</th><th>Etapa</th><th className="r">Preço</th><th className="r">Aulas</th><th className="r">Alunos</th><th>Situação</th><th></th></tr></thead>
        <tbody>{list.map((c, i) => (
          <tr key={c.id}>
            <td><div className="row" style={{ flexWrap: 'nowrap', gap: 4 }}>
              <button className="btn g sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir">↑</button>
              <button className="btn g sm" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label="Descer">↓</button></div></td>
            <td><div className="row" style={{ flexWrap: 'nowrap' }}><span className="badge" style={{ background: c.color, color: '#fff' }}>{c.symbol}</span><b>{c.title}</b></div></td>
            <td>{c.level}</td>
            <td className="r num">{brl(c.price_cents)}</td>
            <td className="r num">{c.lessons?.[0]?.count ?? 0}</td>
            <td className="r num">{c.enrollments?.[0]?.count ?? 0}</td>
            <td>{c.published ? <span className="badge ok">Publicado</span> : <span className="badge muted">Rascunho</span>}</td>
            <td><Link className="btn g sm" to={`/admin/cursos/${c.id}`}>Editar</Link></td>
          </tr>))}
        </tbody></table></div>
    </div>
  )
}
