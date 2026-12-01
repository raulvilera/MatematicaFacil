import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { brl, fmtDate } from '../lib/util'
import { Loading, Status } from '../components/Layout'

export default function Dashboard() {
  const [days, setDays] = useState(30)
  const [d, setD] = useState(null)
  const [recent, setRecent] = useState([])
  const [err, setErr] = useState('')

  useEffect(() => {
    setD(null)
    supabase.rpc('admin_dashboard', { p_days: days }).then(({ data, error }) => { if (error) setErr(error.message); else setD(data) })
    supabase.from('orders').select('id,email,total_cents,status,created_at,method').order('created_at', { ascending: false }).limit(8).then(({ data }) => setRecent(data || []))
  }, [days])

  if (err) return <p className="err">{err}</p>
  if (!d) return <Loading />
  const max = Math.max(1, ...d.daily.map((x) => x.cents))
  const topMax = Math.max(1, ...d.top_courses.map((x) => x.sales))
  const best = d.daily.reduce((a, b) => (b.cents > a.cents ? b : a), d.daily[0] || { cents: 0 })

  return (
    <div className="stack">
      <div className="row between">
        <h1>Visão geral</h1>
        <div className="chips">{[7, 30, 90].map((n) => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>{n} dias</button>)}</div>
      </div>
      <div className="kpis">
        <div className="kpi"><span>Faturamento em {days} dias</span><b>{brl(d.revenue_cents)}</b></div>
        <div className="kpi"><span>Vendas aprovadas</span><b>{d.paid_orders}</b></div>
        <div className="kpi"><span>Ticket médio</span><b>{brl(d.paid_orders ? Math.round(d.revenue_cents / d.paid_orders) : 0)}</b></div>
        <div className="kpi"><span>Pedidos pendentes</span><b>{d.pending_orders}</b></div>
        <div className="kpi"><span>Alunos com acesso</span><b>{d.students}</b></div>
        <div className="kpi"><span>Comissões a pagar</span><b>{brl(d.commission_open_cents)}</b></div>
      </div>
      <div className="panel">
        <div className="row between"><h3>Faturamento por dia</h3><span className="mut small">Total desde o início: {brl(d.revenue_all_cents)}</span></div>
        {best.cents > 0 && <p className="mut small" style={{ marginTop: 4 }}>Melhor dia: {fmtDate(best.day)} com {brl(best.cents)}</p>}
        <div className="chart" role="img" aria-label="Gráfico de faturamento diário">
          {d.daily.map((x) => <div key={x.day} style={{ height: `${(x.cents / max) * 100}%` }} title={`${fmtDate(x.day)}: ${brl(x.cents)}`} />)}
        </div>
        <div className="row between small mut" style={{ marginTop: 6 }}><span>{fmtDate(d.daily[0]?.day)}</span><span>{fmtDate(d.daily[d.daily.length - 1]?.day)}</span></div>
      </div>
      <div className="grid2">
        <div className="panel">
          <h3 style={{ marginBottom: 10 }}>Cursos mais vendidos</h3>
          {d.top_courses.length === 0 ? <p className="mut">Sem vendas ainda.</p> : d.top_courses.map((t) => (
            <div className="hbar" key={t.title}><span className="t">{t.title}</span>
              <div className="bar"><i style={{ width: `${(t.sales / topMax) * 100}%` }} /></div>
              <span className="num small">{t.sales} · {brl(t.cents)}</span></div>))}
        </div>
        <div className="panel">
          <div className="row between" style={{ marginBottom: 10 }}><h3>Últimos pedidos</h3><Link to="/admin/vendas" className="small">Ver todos</Link></div>
          {recent.length === 0 ? <p className="mut">Nenhum pedido.</p> : recent.map((o) => (
            <div className="line" key={o.id}><div><div className="small" style={{ fontWeight: 600 }}>{o.email}</div><div className="small mut">{fmtDate(o.created_at, true)}</div></div>
              <div className="row" style={{ flexWrap: 'nowrap' }}><span className="num">{brl(o.total_cents)}</span><Status s={o.status} /></div></div>))}
        </div>
      </div>
    </div>
  )
}
