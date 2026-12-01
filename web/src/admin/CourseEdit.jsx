import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { LEVELS, slugify } from '../lib/util'
import { useCart } from '../state/cart'
import { Loading } from '../components/Layout'
import { Modal } from './AdminLayout'

const toReais = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','))
const toCents = (s) => { const v = parseFloat(String(s).replace(/\./g, '').replace(',', '.')); return Number.isFinite(v) ? Math.round(v * 100) : null }

function LessonModal({ lesson, onClose, onSaved }) {
  const { notify } = useCart()
  const [l, setL] = useState({ ...lesson })
  const [qs, setQs] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!lesson.id) { setQs([]); return }
    supabase.from('quiz_questions').select('*').eq('lesson_id', lesson.id).order('position')
      .then(({ data }) => setQs((data || []).map((q) => ({ ...q, opts: (q.options || []).join('\n') }))))
  }, [lesson.id])
  const set = (k) => (e) => setL({ ...l, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const setQ = (i, k, v) => setQs(qs.map((q, j) => (j === i ? { ...q, [k]: v } : q)))

  const save = async () => {
    if (!l.title?.trim()) { notify('Dê um título à aula'); return }
    setBusy(true)
    const row = { course_id: l.course_id, module_id: l.module_id, title: l.title.trim(), description: l.description || null,
      video_url: l.video_url?.trim() || null, material_url: l.material_url?.trim() || null,
      duration_min: parseInt(l.duration_min, 10) || 0, is_preview: !!l.is_preview, position: l.position }
    const res = l.id ? await supabase.from('lessons').update(row).eq('id', l.id).select().single()
      : await supabase.from('lessons').insert(row).select().single()
    if (res.error) { setBusy(false); notify(res.error.message); return }
    const id = res.data.id
    await supabase.from('quiz_questions').delete().eq('lesson_id', id)
    const valid = qs.filter((q) => q.question.trim() && q.opts.split('\n').filter((o) => o.trim()).length >= 2)
    if (valid.length) {
      await supabase.from('quiz_questions').insert(valid.map((q, i) => {
        const options = q.opts.split('\n').map((o) => o.trim()).filter(Boolean)
        return { lesson_id: id, question: q.question.trim(), options, correct_index: Math.min(parseInt(q.correct_index, 10) || 0, options.length - 1), explanation: q.explanation || null, position: i + 1 }
      }))
    }
    setBusy(false); notify('Aula salva'); onSaved()
  }

  return (
    <Modal title={l.id ? 'Editar aula' : 'Nova aula'} onClose={onClose}>
      <div className="field"><label htmlFor="lt">Título</label><input id="lt" value={l.title || ''} onChange={set('title')} /></div>
      <div className="field"><label htmlFor="lv">Link do vídeo (YouTube não listado, Vimeo, Google Drive ou arquivo .mp4)</label><input id="lv" value={l.video_url || ''} onChange={set('video_url')} placeholder="https://" /></div>
      <div className="field"><label htmlFor="lm">Link do material (PDF)</label><input id="lm" value={l.material_url || ''} onChange={set('material_url')} placeholder="https://" /></div>
      <div className="field"><label htmlFor="ld">Descrição</label><textarea id="ld" value={l.description || ''} onChange={set('description')} /></div>
      <div className="row">
        <div className="field" style={{ width: 160 }}><label htmlFor="lmin">Duração (min)</label><input id="lmin" type="number" min="0" value={l.duration_min ?? 0} onChange={set('duration_min')} /></div>
        <label className="check"><input type="checkbox" checked={!!l.is_preview} onChange={set('is_preview')} /> Aula grátis (prévia)</label>
      </div>
      <h3 style={{ margin: '10px 0' }}>Quiz da aula</h3>
      {!qs ? <Loading /> : qs.map((q, i) => (
        <div key={i} className="panel" style={{ padding: 14, marginBottom: 10 }}>
          <div className="field"><label htmlFor={`q${i}`}>Pergunta {i + 1}</label><input id={`q${i}`} value={q.question} onChange={(e) => setQ(i, 'question', e.target.value)} /></div>
          <div className="field"><label htmlFor={`o${i}`}>Alternativas (uma por linha)</label><textarea id={`o${i}`} value={q.opts} onChange={(e) => setQ(i, 'opts', e.target.value)} /></div>
          <div className="row">
            <div className="field" style={{ width: 200 }}><label htmlFor={`c${i}`}>Resposta correta</label>
              <select id={`c${i}`} value={q.correct_index} onChange={(e) => setQ(i, 'correct_index', e.target.value)}>
                {q.opts.split('\n').filter((o) => o.trim()).map((o, k) => <option key={k} value={k}>{k + 1}. {o.slice(0, 30)}</option>)}
              </select></div>
            <div className="field" style={{ flex: 1 }}><label htmlFor={`e${i}`}>Explicação</label><input id={`e${i}`} value={q.explanation || ''} onChange={(e) => setQ(i, 'explanation', e.target.value)} /></div>
          </div>
          <button className="btn d sm" onClick={() => setQs(qs.filter((_, j) => j !== i))}>Remover pergunta</button>
        </div>
      ))}
      <button className="btn g" onClick={() => setQs([...(qs || []), { question: '', opts: '', correct_index: 0, explanation: '' }])}>Adicionar pergunta</button>
      <div className="row" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
        <button className="btn g" onClick={onClose}>Cancelar</button>
        <button className="btn p" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Salvar aula'}</button>
      </div>
    </Modal>
  )
}

export default function CourseEdit() {
  const { id } = useParams()
  const nav = useNavigate()
  const { notify } = useCart()
  const [c, setC] = useState(null)
  const [mods, setMods] = useState([])
  const [lessons, setLessons] = useState([])
  const [newMod, setNewMod] = useState('')
  const [edit, setEdit] = useState(null)

  const loadTree = async () => {
    const [{ data: m }, { data: l }] = await Promise.all([
      supabase.from('modules').select('*').eq('course_id', id).order('position'),
      supabase.from('lessons').select('*, quiz_questions(count)').eq('course_id', id).order('position'),
    ])
    setMods(m || []); setLessons(l || [])
  }
  useEffect(() => {
    supabase.from('courses').select('*').eq('id', id).single().then(({ data }) =>
      setC(data && { ...data, price: toReais(data.price_cents), compare: toReais(data.compare_cents) }))
    loadTree()
  }, [id]) // eslint-disable-line

  if (!c) return <Loading />
  const set = (k) => (e) => setC({ ...c, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const save = async () => {
    const price = toCents(c.price)
    if (price == null) { notify('Preço inválido'); return }
    const { error } = await supabase.from('courses').update({
      title: c.title.trim(), slug: slugify(c.slug || c.title), subtitle: c.subtitle, description: c.description, level: c.level,
      age_range: c.age_range, hours: parseInt(c.hours, 10) || 0, price_cents: price, compare_cents: toCents(c.compare),
      color: c.color, symbol: c.symbol, access_days: parseInt(c.access_days, 10) || 0, published: c.published,
    }).eq('id', id)
    notify(error ? (error.message.includes('slug') ? 'Esse endereço já está em uso' : error.message) : 'Curso salvo')
  }
  const remove = async () => {
    if (!window.confirm('Apagar este curso e todas as aulas? Esta ação não pode ser desfeita.')) return
    const { error } = await supabase.from('courses').delete().eq('id', id)
    if (error) notify('Este curso já tem vendas. Deixe-o como rascunho em vez de apagar.'); else nav('/admin/cursos')
  }
  const addMod = async () => {
    if (!newMod.trim()) return
    await supabase.from('modules').insert({ course_id: id, title: newMod.trim(), position: mods.length + 1 })
    setNewMod(''); loadTree()
  }
  const renameMod = async (m) => {
    const t = window.prompt('Novo nome do módulo', m.title)
    if (t && t.trim()) { await supabase.from('modules').update({ title: t.trim() }).eq('id', m.id); loadTree() }
  }
  const delMod = async (m) => {
    if (!window.confirm(`Apagar o módulo "${m.title}" e suas aulas?`)) return
    await supabase.from('modules').delete().eq('id', m.id); loadTree()
  }
  const swap = async (table, a, b) => {
    if (!b) return
    await Promise.all([supabase.from(table).update({ position: b.position }).eq('id', a.id), supabase.from(table).update({ position: a.position }).eq('id', b.id)])
    loadTree()
  }
  const delLesson = async (l) => { if (window.confirm(`Apagar a aula "${l.title}"?`)) { await supabase.from('lessons').delete().eq('id', l.id); loadTree() } }

  return (
    <div className="stack">
      <div className="row between">
        <div><Link to="/admin/cursos" className="small">← Cursos</Link><h1>{c.title}</h1></div>
        <div className="row"><Link className="btn g" to={`/curso/${c.slug}`} target="_blank">Ver página</Link><button className="btn p" onClick={save}>Salvar curso</button></div>
      </div>

      <div className="panel">
        <div className="grid2">
          <div className="field"><label htmlFor="t">Título</label><input id="t" value={c.title} onChange={set('title')} /></div>
          <div className="field"><label htmlFor="s">Endereço (slug)</label><input id="s" value={c.slug} onChange={set('slug')} /></div>
        </div>
        <div className="field"><label htmlFor="st">Subtítulo</label><input id="st" value={c.subtitle || ''} onChange={set('subtitle')} /></div>
        <div className="field"><label htmlFor="ds">Descrição completa</label><textarea id="ds" rows={5} value={c.description || ''} onChange={set('description')} /></div>
        <div className="grid2">
          <div className="field"><label htmlFor="lvl">Etapa</label><select id="lvl" value={c.level} onChange={set('level')}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor="age">Faixa etária</label><input id="age" value={c.age_range || ''} onChange={set('age_range')} /></div>
          <div className="field"><label htmlFor="pr">Preço (R$)</label><input id="pr" inputMode="decimal" value={c.price} onChange={set('price')} /></div>
          <div className="field"><label htmlFor="cp">Preço “de” riscado (R$, opcional)</label><input id="cp" inputMode="decimal" value={c.compare} onChange={set('compare')} /></div>
          <div className="field"><label htmlFor="hr">Carga horária (h, vai no certificado)</label><input id="hr" type="number" min="0" value={c.hours} onChange={set('hours')} /></div>
          <div className="field"><label htmlFor="ad">Dias de acesso (0 = vitalício)</label><input id="ad" type="number" min="0" value={c.access_days} onChange={set('access_days')} /></div>
          <div className="field"><label htmlFor="cl">Cor da capa</label><input id="cl" type="color" value={c.color} onChange={set('color')} style={{ height: 46, padding: 4 }} /></div>
          <div className="field"><label htmlFor="sy">Símbolo da capa</label><input id="sy" maxLength={6} value={c.symbol} onChange={set('symbol')} /></div>
        </div>
        <div className="row between">
          <label className="check"><input type="checkbox" checked={c.published} onChange={set('published')} /> Publicado (visível e à venda)</label>
          <button className="btn d" onClick={remove}>Apagar curso</button>
        </div>
      </div>

      <div className="row between"><h2>Módulos e aulas</h2></div>
      {mods.map((m, mi) => {
        const ls = lessons.filter((l) => l.module_id === m.id)
        return (
          <div className="mod" key={m.id}>
            <div className="mod-h">
              <b style={{ flex: 1 }}>{m.title}</b>
              <button className="btn g sm" disabled={mi === 0} onClick={() => swap('modules', m, mods[mi - 1])} aria-label="Subir módulo">↑</button>
              <button className="btn g sm" disabled={mi === mods.length - 1} onClick={() => swap('modules', m, mods[mi + 1])} aria-label="Descer módulo">↓</button>
              <button className="btn g sm" onClick={() => renameMod(m)}>Renomear</button>
              <button className="btn d sm" onClick={() => delMod(m)}>Apagar</button>
            </div>
            {ls.map((l, li) => (
              <div className="les" key={l.id}>
                <span style={{ flex: 1 }}>{l.title} {l.is_preview && <span className="badge blue">Grátis</span>} {!l.video_url && <span className="badge warn">Sem vídeo</span>} {l.quiz_questions?.[0]?.count > 0 && <span className="badge muted">Quiz {l.quiz_questions[0].count}</span>}</span>
                <span className="mut small num">{l.duration_min} min</span>
                <button className="btn g sm" disabled={li === 0} onClick={() => swap('lessons', l, ls[li - 1])} aria-label="Subir aula">↑</button>
                <button className="btn g sm" disabled={li === ls.length - 1} onClick={() => swap('lessons', l, ls[li + 1])} aria-label="Descer aula">↓</button>
                <button className="btn g sm" onClick={() => setEdit(l)}>Editar</button>
                <button className="btn d sm" onClick={() => delLesson(l)}>Apagar</button>
              </div>
            ))}
            <div className="les"><button className="btn g sm" onClick={() => setEdit({ course_id: id, module_id: m.id, title: '', duration_min: 10, position: ls.length + 1 })}>+ Adicionar aula</button></div>
          </div>
        )
      })}
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input placeholder="Nome do novo módulo" value={newMod} onChange={(e) => setNewMod(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addMod()} />
        <button className="btn p" onClick={addMod}>Adicionar módulo</button>
      </div>
      {edit && <LessonModal lesson={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); loadTree() }} />}
    </div>
  )
}
