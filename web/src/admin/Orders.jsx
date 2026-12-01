import { useEffect, useState } from 'react'
import { supabase, callFn } from '../lib/supabase'
import { brl, fmtDate } from '../lib/util'
import { useCart } from '../state/cart'
import { Loading, Status } from '../components/Layout'

const FILTERS = [['', 'Todos'], ['paid', 'Pagos'], ['pending', 'Pendentes'], ['expired', 'Expirados'], ['refunded', 'Estornados'], ['cancelled', 'Cancelados']]

export default function Orders() {
  const { notify } = useCart()
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [list, setList] = useState(null)

  const load = async () => {
    let r = supabase.from('orders').select('*, order_items(title,course_id), profiles(full_name,phone)').order('created_at', { ascending: false }).limit(300)
    if (status) r = r.eq('status', status)
    if (q.trim()) r = r.ilike('email', `%${q.trim()}%`)
    const { data } = await r; setList(data || [])
  }
  useEffect(() => { load() }, [status]) // eslint-disable-line

  const check = async (o) => {
    const { data, error } = await callFn('check-payment', { order_id: o.id })
    notify(error || (data.status === 'paid' ? 'Pagamento confirmado e acesso liberado' : `Situação no Mercado Pago: ${data.status}`)); load()
  }
  const release = async (o) => {
    if (!window.confirm(`Liberar manualmente o acesso de ${o.email}? Use só se recebeu o pagamento por fora.`)) return
    await supabase.from('orders').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', o.id)
    await supabase.from('enrollments').upsert(o.order_items.map((i) => ({ user_id: o.user_id, course_id: i.course_id, order_id: o.id, source: 'manual' })), { onConflict: 'user_id,course_id' })
    notify('Acesso liberado'); load()
  }
  const recover = (o) => {
    const phone = (o.profiles?.phone || '').replace(/\D/g, '')
    const name = (o.profiles?.full_name || '').split(' ')[0]
    const msg = `Olá${name ? `, ${name}` : ''}! Vi que você começou a compra de ${o.order_items.map((i) => i.title).join(', ')} na Matemática Fácil. Posso ajudar a concluir? ${location.origin}/carrinho`
    return phone ? `https://wa.me/${phone.length <= 11 ? '55' + phone : phone}?text=${encodeURIComponent(msg)}` : `mailto:${o.email}?subject=${encodeURIComponent('Sua compra na Matemática Fácil')}&body=${encodeURIComponent(msg)}`
  }
  const total = (list || []).filter((o) => o.status === 'paid').reduce((s, o) => s + o.total_cents, 0)
  const csv = () => {
    const rows = [['data', 'email', 'cursos', 'total', 'status', 'metodo', 'cupom', 'id_mercado_pago']].concat((list || []).map((o) =>
      [o.created_at, o.email, o.order_items.map((i) => i.title).join(' | '), (o.total_cents / 100).toFixed(2), o.status, o.method, o.coupon_code || '', o.mp_payment_id || '']))
    const blob = new Blob(['﻿' + rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n')], { type: 'text/csv' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'vendas.csv'; a.click()
  }

  return (
    <div className="stack">
      <div className="row between"><h1>Vendas</h1><button className="btn g" onClick={csv}>Exportar CSV</button></div>
      <div className="row">
        <div className="chips">{FILTERS.map(([v, t]) => <button key={v} aria-pressed={status === v} onClick={() => setStatus(v)}>{t}</button>)}</div>
        <form className="row" style={{ flexWrap: 'nowrap', marginLeft: 'auto' }} onSubmit={(e) => { e.preventDefault(); load() }}>
          <input placeholder="Buscar por e-mail" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn g">Buscar</button>
        </form>
      </div>
      {!list ? <Loading /> : (
        <>
          <p className="mut small">{list.length} pedidos · {brl(total)} aprovados nesta lista</p>
          <div className="scroll"><table className="tbl">
            <thead><tr><th>Data</th><th>Cliente</th><th>Cursos</th><th className="r">Total</th><th>Forma</th><th>Situação</th><th>Ações</th></tr></thead>
            <tbody>{list.map((o) => (
              <tr key={o.id}>
                <td className="num small">{fmtDate(o.created_at, true)}</td>
                <td><div style={{ fontWeight: 600 }}>{o.profiles?.full_name || '—'}</div><div className="small mut">{o.email}</div></td>
                <td className="small">{o.order_items.map((i) => i.title).join(', ')}{o.coupon_code && <div className="mut">Cupom {o.coupon_code}</div>}</td>
                <td className="r num">{brl(o.total_cents)}</td>
                <td className="small">{o.method === 'pix' ? 'PIX' : o.method === 'free' ? 'Gratuito' : 'Cartão/boleto'}</td>
                <td><Status s={o.status} /></td>
                <td><div className="row" style={{ gap: 6 }}>
                  {o.status === 'pending' && <button className="btn g sm" onClick={() => check(o)}>Verificar</button>}
                  {['pending', 'expired', 'cancelled'].includes(o.status) && <a className="btn g sm" href={recover(o)} target="_blank" rel="noreferrer">Recuperar</a>}
                  {['pending', 'expired', 'cancelled'].includes(o.status) && <button className="btn g sm" onClick={() => release(o)}>Liberar</button>}
                </div></td>
              </tr>))}
            </tbody></table></div>
          {list.length === 0 && <div className="empty">Nenhum pedido encontrado.</div>}
        </>
      )}
    </div>
  )
}
