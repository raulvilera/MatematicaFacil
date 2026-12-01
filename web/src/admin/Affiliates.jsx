import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { brl } from '../lib/util'
import { useCart } from '../state/cart'
import { Loading } from '../components/Layout'

export default function Affiliates() {
  const { notify } = useCart()
  const [list, setList] = useState(null)
  const load = async () => {
    const [{ data: affs }, { data: orders }] = await Promise.all([
      supabase.from('affiliates').select('*, profiles(full_name,email)').order('created_at', { ascending: false }),
      supabase.from('orders').select('affiliate_id,total_cents,commission_cents,commission_paid').eq('status', 'paid').not('affiliate_id', 'is', null),
    ])
    setList((affs || []).map((a) => {
      const mine = (orders || []).filter((o) => o.affiliate_id === a.id)
      return { ...a, sales: mine.length, revenue: mine.reduce((s, o) => s + o.total_cents, 0),
        open: mine.filter((o) => !o.commission_paid).reduce((s, o) => s + o.commission_cents, 0) }
    }))
  }
  useEffect(() => { load() }, [])

  const setPct = async (a) => {
    const v = window.prompt(`Comissão de ${a.profiles?.full_name || a.code} (%)`, a.commission_percent)
    const n = parseInt(v, 10); if (!Number.isFinite(n) || n < 0 || n > 90) return
    await supabase.from('affiliates').update({ commission_percent: n }).eq('id', a.id); load()
  }
  const toggle = async (a) => { await supabase.from('affiliates').update({ active: !a.active }).eq('id', a.id); load() }
  const pay = async (a) => {
    if (!window.confirm(`Confirmar que você pagou ${brl(a.open)} por PIX para ${a.pix_key}?`)) return
    await supabase.from('orders').update({ commission_paid: true }).eq('affiliate_id', a.id).eq('status', 'paid').eq('commission_paid', false)
    notify('Comissões marcadas como pagas'); load()
  }

  return (
    <div className="stack">
      <h1>Afiliados</h1>
      <p className="mut">Alunos viram afiliados em Minha conta. Cada venda aprovada pelo link gera comissão sobre o valor pago.</p>
      {!list ? <Loading /> : list.length === 0 ? <div className="panel empty">Nenhum afiliado ainda.</div> : (
        <div className="scroll"><table className="tbl">
          <thead><tr><th>Afiliado</th><th>Código</th><th>Chave PIX</th><th className="r">Comissão</th><th className="r">Vendas</th><th className="r">Faturado</th><th className="r">A pagar</th><th></th></tr></thead>
          <tbody>{list.map((a) => (
            <tr key={a.id}>
              <td><b>{a.profiles?.full_name || '—'}</b><div className="small mut">{a.profiles?.email}</div></td>
              <td className="num">{a.code}</td><td className="small">{a.pix_key || '—'}</td>
              <td className="r num">{a.commission_percent}%</td><td className="r num">{a.sales}</td>
              <td className="r num">{brl(a.revenue)}</td><td className="r num"><b>{brl(a.open)}</b></td>
              <td><div className="row" style={{ gap: 6 }}>
                {a.open > 0 && <button className="btn p sm" onClick={() => pay(a)}>Marcar pago</button>}
                <button className="btn g sm" onClick={() => setPct(a)}>Comissão</button>
                <button className="btn g sm" onClick={() => toggle(a)}>{a.active ? 'Pausar' : 'Ativar'}</button>
              </div></td>
            </tr>))}
          </tbody></table></div>
      )}
    </div>
  )
}
