import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase, callFn } from '../lib/supabase'
import { brl, fmtDate } from '../lib/util'
import { useCart } from '../state/cart'
import { Loading, Status } from '../components/Layout'

export default function Order() {
  const { id } = useParams()
  const { notify } = useCart()
  const [o, setO] = useState(undefined)
  const [items, setItems] = useState([])
  const [checking, setChecking] = useState(false)
  const ticks = useRef(0)

  const load = useCallback(async () => {
    const { data } = await supabase.from('orders').select('*').eq('id', id).maybeSingle()
    setO(data)
    return data
  }, [id])

  useEffect(() => {
    load()
    supabase.from('order_items').select('*').eq('order_id', id).then(({ data }) => setItems(data || []))
  }, [id, load])

  // Enquanto aguarda: relê o pedido a cada 5 s e consulta o Mercado Pago a cada 20 s
  useEffect(() => {
    if (!o || o.status !== 'pending') return
    const t = setInterval(async () => {
      ticks.current += 1
      if (ticks.current % 4 === 0) await callFn('check-payment', { order_id: id })
      const n = await load()
      if (n?.status === 'paid') notify('Pagamento aprovado! Acesso liberado.')
    }, 5000)
    return () => clearInterval(t)
  }, [o, id, load, notify])

  const check = async () => {
    setChecking(true)
    await callFn('check-payment', { order_id: id })
    const n = await load()
    setChecking(false)
    if (n?.status === 'pending') notify('Ainda não recebemos a confirmação. Tente novamente em instantes.')
  }

  const copy = async () => {
    try { await navigator.clipboard.writeText(o.pix_qr); notify('Código PIX copiado') } catch { notify('Selecione o código e copie manualmente') }
  }

  if (o === undefined) return <Loading />
  if (!o) return <div className="wrap band"><h2>Pedido não encontrado</h2></div>

  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 900 }}>
        <div className="row between" style={{ marginBottom: 20 }}>
          <div><h1>Pedido</h1><p className="mut small">Nº {o.id.slice(0, 8).toUpperCase()} · {fmtDate(o.created_at, true)}</p></div>
          <Status s={o.status} />
        </div>

        {o.status === 'paid' && (
          <div className="panel stack" style={{ borderColor: '#86efac', background: '#f0fdf4' }}>
            <h2>Pagamento aprovado</h2>
            <p>Seu acesso já está liberado. Bons estudos!</p>
            <Link className="btn p" to="/meus-cursos">Ir para Meus cursos</Link>
          </div>
        )}

        {o.status === 'pending' && o.method === 'pix' && o.pix_qr && (
          <div className="panel">
            <div className="qr">
              {o.pix_qr_base64 && <img src={`data:image/png;base64,${o.pix_qr_base64}`} alt="QR Code PIX" />}
              <div className="stack">
                <h2>Pague {brl(o.total_cents)} com PIX</h2>
                <p className="mut">Abra o app do seu banco, escolha PIX e leia o QR Code ou use o código copia e cola. A tela atualiza sozinha quando o pagamento for aprovado.</p>
                <div className="code">{o.pix_qr}</div>
                <div className="row">
                  <button className="btn p" onClick={copy}>Copiar código PIX</button>
                  <button className="btn g" onClick={check} disabled={checking}>{checking ? 'Verificando…' : 'Já paguei'}</button>
                </div>
                {o.pix_expires_at && <p className="small mut">O código vale até {fmtDate(o.pix_expires_at, true)}.</p>}
              </div>
            </div>
          </div>
        )}

        {o.status === 'pending' && o.method === 'checkout' && (
          <div className="panel stack">
            <h2>Aguardando confirmação do Mercado Pago</h2>
            <p className="mut">Boletos podem levar até 2 dias úteis para compensar. O acesso é liberado automaticamente assim que o pagamento for aprovado.</p>
            <div className="row">
              {o.checkout_url && <a className="btn p" href={o.checkout_url}>Continuar pagamento</a>}
              <button className="btn g" onClick={check} disabled={checking}>{checking ? 'Verificando…' : 'Verificar pagamento'}</button>
            </div>
          </div>
        )}

        {['expired', 'cancelled'].includes(o.status) && (
          <div className="panel stack">
            <h2>Este pagamento não foi concluído</h2>
            <p className="mut">O código PIX expirou ou o pagamento foi cancelado. Você pode fazer um novo pedido quando quiser.</p>
            <Link className="btn p" to="/">Ver cursos</Link>
          </div>
        )}

        <div className="panel" style={{ marginTop: 18 }}>
          <h3 style={{ marginBottom: 6 }}>Resumo</h3>
          {items.map((i) => <div className="line" key={i.id}><span>{i.title}</span><span className="v">{brl(i.price_cents)}</span></div>)}
          {o.discount_cents > 0 && <div className="line"><span className="mut">Desconto {o.coupon_code ? `(${o.coupon_code})` : ''}</span><span className="v">− {brl(o.discount_cents)}</span></div>}
          <div className="total"><span>Total</span><span className="num">{brl(o.total_cents)}</span></div>
        </div>
      </div>
    </section>
  )
}
