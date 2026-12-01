import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Loading, useSettings } from '../components/Layout'

export default function Certificate() {
  const { code } = useParams()
  const s = useSettings()
  const [c, setC] = useState(undefined)
  useEffect(() => { supabase.rpc('verify_certificate', { p_code: code }).then(({ data }) => setC(data?.[0] || null)) }, [code])
  if (c === undefined) return <Loading />
  if (!c) return <div className="wrap band"><h2>Certificado não encontrado</h2><p className="mut" style={{ marginTop: 8 }}>Confira o código {code}.</p></div>
  const date = new Date(c.issued_at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <section className="band">
      <div className="wrap">
        <div className="row between noprint" style={{ marginBottom: 18 }}>
          <span className="badge ok">Certificado válido · código {c.code}</span>
          <button className="btn p" onClick={() => window.print()}>Imprimir ou salvar em PDF</button>
        </div>
        <div className="cert paper">
          <p style={{ fontWeight: 700, color: 'var(--pri-d)' }}>{s.site_title}</p>
          <div className="t">Certificado de conclusão</div>
          <p>Certificamos que</p>
          <div className="n">{c.student_name}</div>
          <p>concluiu o curso <b>{c.course_title}</b>, com carga horária de <b>{c.hours} horas</b>, em {date}.</p>
          <p className="small mut" style={{ marginTop: '3%' }}>Verifique a autenticidade em {location.origin}/certificado/{c.code}</p>
        </div>
      </div>
    </section>
  )
}
