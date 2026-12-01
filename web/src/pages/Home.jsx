import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { LEVELS } from '../lib/util'
import { useAuth } from '../state/auth'
import CourseCard from '../components/CourseCard'
import HeroArt from '../components/HeroArt'
import { Loading, useSettings } from '../components/Layout'

export function useOwned() {
  const { user } = useAuth()
  const [owned, setOwned] = useState(new Set())
  useEffect(() => {
    if (!user) { setOwned(new Set()); return }
    supabase.from('enrollments').select('course_id,expires_at').eq('user_id', user.id).then(({ data }) =>
      setOwned(new Set((data || []).filter((e) => !e.expires_at || new Date(e.expires_at) > new Date()).map((e) => e.course_id))))
  }, [user])
  return owned
}

const FEATS = [
  ['Videoaulas curtas', 'Aulas objetivas, para assistir no celular ou no computador, quantas vezes quiser.', 'M4 6h16v12H4zM10 9l5 3-5 3z'],
  ['Quiz em cada aula', 'Perguntas corrigidas na hora, com a explicação de cada resposta.', 'M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11'],
  ['Progresso salvo', 'O aluno continua exatamente de onde parou, com a barra de progresso do curso.', 'M4 19h16M6 15l4-4 3 3 5-6'],
  ['Material para imprimir', 'Listas de exercícios em PDF com gabarito comentado.', 'M7 3h7l5 5v13H7zM14 3v5h5'],
  ['Certificado automático', 'Ao concluir todas as aulas, o certificado é emitido com código de verificação.', 'M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM9 14l-2 7 5-3 5 3-2-7'],
  ['Dúvidas com o professor', 'Comentários em cada aula, respondidos pela equipe.', 'M4 5h16v11H9l-5 4z'],
]

export default function Home() {
  const s = useSettings()
  const [courses, setCourses] = useState(null)
  const [lv, setLv] = useState('Todos')
  const owned = useOwned()

  useEffect(() => {
    supabase.from('courses').select('*').eq('published', true).order('position').then(({ data }) => setCourses(data || []))
  }, [])

  const list = (courses || []).filter((c) => lv === 'Todos' || c.level === lv)
  return (
    <>
      <section className="hero band paper">
        <div className="wrap">
          <div>
            <h1>{s.site_title}</h1>
            <p className="lead">{s.site_subtitle}. Do primeiro contato com os números até a preparação para o ENEM, com aulas curtas, exercícios corrigidos e certificado.</p>
            <div className="row"><a className="btn p" href="#cursos">Ver cursos</a><a className="btn g" href="#como">Como funciona</a></div>
            <div className="facts">
              <div><b>{courses ? courses.length : '–'}</b><span>cursos</span></div>
              <div><b>1º ano</b><span>ao Ensino Médio</span></div>
              <div><b>PIX</b><span>acesso liberado na hora</span></div>
            </div>
          </div>
          <HeroArt />
        </div>
      </section>

      <section className="band" id="cursos">
        <div className="wrap">
          <div className="row between" style={{ alignItems: 'end', marginBottom: 24 }}>
            <div><h2>Escolha o curso certo para cada idade</h2>
              <p className="mut" style={{ marginTop: 8, maxWidth: '38em' }}>Todos os cursos incluem videoaulas, quizzes, material em PDF e certificado de conclusão.</p></div>
            <div className="chips">
              {['Todos', ...LEVELS].map((l) => <button key={l} aria-pressed={lv === l} onClick={() => setLv(l)}>{l}</button>)}
            </div>
          </div>
          {!courses ? <Loading /> : list.length === 0
            ? <div className="empty panel">Nenhum curso nesta etapa ainda.</div>
            : <div className="cards">{list.map((c) => <CourseCard key={c.id} c={c} owned={owned.has(c.id)} />)}</div>}
        </div>
      </section>

      <section className="band deep" id="como">
        <div className="wrap">
          <h2>Como funciona</h2>
          <p className="mut" style={{ marginTop: 8 }}>Da escolha do curso à primeira aula em poucos minutos.</p>
          <div className="steps">
            {[['1. Escolha', 'Adicione um ou mais cursos ao carrinho e crie sua conta.', 'M6 8h36v32H6zM6 18h36M16 28h16'],
              ['2. Pague', 'PIX com QR Code, cartão de crédito em até 12x ou boleto pelo Mercado Pago.', 'M24 6l18 18-18 18L6 24zM18 24h12'],
              ['3. Acesso automático', 'Assim que o pagamento é aprovado, o curso aparece em Meus cursos.', 'M10 25l9 9 19-20'],
              ['4. Estude e certifique', 'Assista, responda os quizzes e emita o certificado ao concluir.', 'M24 7a17 17 0 1 0 0 34 17 17 0 0 0 0-34zM20 17l11 7-11 7z']]
              .map(([t, d, p]) => (
                <div key={t}><svg viewBox="0 0 48 48" fill="none" stroke="#facc15" strokeWidth="3"><path d={p} /></svg><h3>{t}</h3><p>{d}</p></div>
              ))}
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2 style={{ marginBottom: 22 }}>Tudo o que o aluno precisa em um lugar</h2>
          <div className="feat">
            {FEATS.map(([t, d, p]) => (
              <div key={t}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={p} /></svg><h3>{t}</h3><p className="mut small" style={{ marginTop: 6 }}>{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="band paper" style={{ borderTop: '1px solid var(--line)' }}>
        <div className="wrap grid2">
          <div><h2>Dúvidas frequentes</h2><p className="mut" style={{ marginTop: 10 }}>Não achou sua resposta? Fale com a gente pelo WhatsApp ou e-mail no rodapé.</p></div>
          <div>
            {[['Como recebo o acesso?', 'O acesso é liberado automaticamente assim que o Mercado Pago aprova o pagamento. No PIX, isso leva poucos segundos.'],
              ['Por quanto tempo posso assistir?', 'Cada curso informa o período de acesso na página do curso (padrão de 12 meses).'],
              ['Posso pagar parcelado?', 'Sim. No cartão de crédito pelo Mercado Pago, em até 12 vezes.'],
              ['Tem certificado?', 'Sim. Ao concluir todas as aulas, o certificado é emitido na hora, com código de verificação.'],
              ['Posso comprar para meu filho?', 'Pode. Crie a conta com o e-mail que o aluno vai usar ou compartilhe o acesso com ele.']]
              .map(([q, a], i) => <details className="faq" key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}
            <p className="small" style={{ marginTop: 14 }}><Link to="/carrinho">Ir para o carrinho</Link></p>
          </div>
        </div>
      </section>
    </>
  )
}
