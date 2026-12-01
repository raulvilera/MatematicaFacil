import { Link, useNavigate } from 'react-router-dom'
import { brl } from '../lib/util'
import { useCart } from '../state/cart'

export default function CourseCard({ c, owned }) {
  const cart = useCart()
  const nav = useNavigate()
  const inCart = cart.has(c.id)
  return (
    <article className="card">
      <Link className="cover" to={`/curso/${c.slug}`} style={{ background: c.color }} aria-label={c.title}>
        <span>{c.symbol}</span><small>{c.level}</small>
      </Link>
      <div className="bd">
        <h3><Link to={`/curso/${c.slug}`}>{c.title}</Link></h3>
        <p className="mut small">{c.subtitle}</p>
        <div className="meta">{c.age_range && <span>{c.age_range}</span>}<span>{c.hours} h de aula</span></div>
        <div className="price">
          <div>{c.compare_cents > c.price_cents && <s>{brl(c.compare_cents)}</s>}<b>{brl(c.price_cents)}</b></div>
          {owned
            ? <Link className="btn g" to={`/aprender/${c.slug}`}>Acessar</Link>
            : inCart
              ? <button className="btn g" onClick={() => nav('/carrinho')}>No carrinho ✓</button>
              : <button className="btn p" onClick={() => cart.add(c.id)}>Adicionar</button>}
        </div>
      </div>
    </article>
  )
}
