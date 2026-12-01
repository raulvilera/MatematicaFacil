import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase, callFn } from '../lib/supabase'
import { brl, getRef } from '../lib/util'
import { useCart } from '../state/cart'
import { useAuth } from '../state/auth'
import { Loading } from '../components/Layout'
import { useOwned } from './Home'

export default function Cart() {
  const cart = useCart()
  const { user } = useAuth()
  const owned = useOwned()
  const nav = useNavigate()
  const [courses, setCourses] = useState(null)
  const [coupon, setCoupon] = useState('')
  const [applied, setApplied] = useState(null)
  const [cMsg, setCMsg] = useState('')
  const [method, setMethod] = useState('pix')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!cart.ids.length) { setCourses([]); return }
    supabase.from('courses').select('id,slug,title,price_cents,age_range,hours,color,symbol').in('id', cart.ids).eq('published', true)
      .then(({ data }) => setCourses(data || []))
  }, [cart.ids])

  const items = (courses || []).filter((c) => !owned.has(c.id))
  const subtotal = items.reduce((s, c) => s + c.price_cents, 0)
  const discount = applied ? Math.min(applied.discount_cents, subtotal) : 0
  const total = subtotal - discount

  useEffect(() => { setApplied(null); setCMsg('') }, [subtotal])

  const apply = async () => {
    if (!coupon.trim()) return
    const { data, error } = await supabase.rpc('check_coupon', { p_code: coupon, p_subtotal: subtotal })
    if (error || !data?.valid) { setApplied(null); setCMsg(data?.message || 'Cupom inválido'); return }
    setApplied(data); setCMsg(`Cupom ${data.code} aplicado`)
  }

  const pay = async () => {
    setErr(''); setBusy(true)
    const { data, error } = await callFn('create-checkout', {
      course_ids: items.map((c) => c.id), coupon: applied?.code || '', method, ref: getRef(),
    })
    setBusy(false)
    if (error) { setErr(error); return }
    cart.clear()
    if (data.checkout_url) { window.location.href = data.checkout_url; return }
    nav(`/pedido/${data.order_id}`)
  }

  if (!courses) return <Loading />
  return (
    <section className="band">
      <div className="wrap">
        <h1 style={{ marginBottom: 24 }}>Seu carrinho</h1>
        {items.length === 0 ? (
          <div className="panel empty">
            <p>{courses.length && owned.size ? 'Você já tem acesso aos cursos que estavam no carrinho.' : 'Seu carrinho está vazio.'}</p>
            <Link className="btn p" to="/" style={{ marginTop: 14 }}>Ver cursos</Link>
          </div>
        ) : (
          <div className="co">
            <div className="panel">
              {items.map((c) => (
                <div className="line" key={c.id}>
                  <div className="row" style={{ flexWrap: 'nowrap' }}>
                    <span className="cover" style={{ background: c.color, height: 48, width: 56, fontSize: 18, padding: 0, justifyContent: 'center', borderRadius: 10, flex: 'none' }}>{c.symbol}</span>
                    <div><Link to={`/curso/${c.slug}`} style={{ fontWeight: 600, color: 'var(--ink)' }}>{c.title}</Link>
                      <div className="mut small">{c.age_range} · {c.hours} h</div></div>
                  </div>
                  <div className="row" style={{ flexWrap: 'nowrap' }}>
                    <span className="v">{brl(c.price_cents)}</span>
                    <button className="btn g sm" onClick={() => cart.remove(c.id)} aria-label={`Remover ${c.title}`}>×</button>
                  </div>
                </div>
              ))}
              <div className="row" style={{ marginTop: 16, flexWrap: 'nowrap' }}>
                <input id="coupon" placeholder="Cupom de desconto" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
                <button className="btn g" onClick={apply}>Aplicar</button>
              </div>
              {cMsg && <p className={applied ? 'okmsg' : 'err'} style={{ marginTop: 6 }}>{cMsg}</p>}
              <div className="line"><span className="mut">Subtotal</span><span className="v">{brl(subtotal)}</span></div>
              {discount > 0 && <div className="line"><span className="mut">Desconto</span><span className="v" style={{ color: 'var(--ok)' }}>− {brl(discount)}</span></div>}
              <div className="total"><span>Total</span><span className="num">{brl(total)}</span></div>
            </div>

            <div className="panel">
              <h3 style={{ marginBottom: 14 }}>Pagamento</h3>
              {!user ? (
                <div className="stack">
                  <p className="mut">Entre ou crie sua conta para finalizar. Os cursos ficam guardados no carrinho.</p>
                  <Link className="btn p block" to="/entrar?voltar=/carrinho">Entrar ou criar conta</Link>
                </div>
              ) : (
                <div className="stack">
                  {total > 0 && (
                    <div className="methods">
                      <button aria-pressed={method === 'pix'} onClick={() => setMethod('pix')}><b>PIX</b><span className="mut small">Aprovação na hora</span></button>
                      <button aria-pressed={method === 'checkout'} onClick={() => setMethod('checkout')}><b>Cartão ou boleto</b><span className="mut small">Até 12x no cartão</span></button>
                    </div>
                  )}
                  <p className="small mut">Compra em nome de <b>{user.email}</b>. O acesso é liberado automaticamente após a aprovação.</p>
                  {err && <p className="err">{err}</p>}
                  <button className="btn p block" disabled={busy} onClick={pay}>
                    {busy ? 'Gerando pagamento…' : total === 0 ? 'Liberar acesso' : method === 'pix' ? `Gerar PIX de ${brl(total)}` : `Pagar ${brl(total)} no Mercado Pago`}
                  </button>
                  <p className="small mut">Pagamento seguro processado pelo Mercado Pago.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
