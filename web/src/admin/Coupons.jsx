import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { brl, fmtDate } from '../lib/util'
import { useCart } from '../state/cart'
import { Loading } from '../components/Layout'

const blank = { code: '', kind: 'percent', value: '10', max_uses: '', expires_at: '' }

export default function Coupons() {
  const { notify } = useCart()
  const [list, setList] = useState(null)
  const [f, setF] = useState(blank)
  const load = () => supabase.from('coupons').select('*').order('created_at', { ascending: false }).then(({ data }) => setList(data || []))
  useEffect(() => { load() }, [])

  const create = async (e) => {
    e.preventDefault()
    const code = f.code.trim().toUpperCase().replace(/\s+/g, '')
    const v = parseFloat(String(f.value).replace(',', '.'))
    if (!code || !(v > 0)) { notify('Preencha o código e o valor'); return }
    if (f.kind === 'percent' && v > 100) { notify('O percentual vai até 100'); return }
    const { error } = await supabase.from('coupons').insert({
      code, percent_off: f.kind === 'percent' ? Math.round(v) : null, amount_off_cents: f.kind === 'amount' ? Math.round(v * 100) : null,
      max_uses: f.max_uses ? parseInt(f.max_uses, 10) : null, expires_at: f.expires_at ? new Date(`${f.expires_at}T23:59:59`).toISOString() : null,
    })
    if (error) notify(error.code === '23505' ? 'Já existe um cupom com esse código' : error.message); else { setF(blank); load(); notify('Cupom criado') }
  }
  const toggle = async (c) => { await supabase.from('coupons').update({ active: !c.active }).eq('code', c.code); load() }
  const del = async (c) => {
    if (!window.confirm(`Apagar o cupom ${c.code}?`)) return
    const { error } = await supabase.from('coupons').delete().eq('code', c.code)
    if (error) notify('Este cupom já foi usado. Desative-o em vez de apagar.'); load()
  }

  return (
    <div className="stack">
      <h1>Cupons</h1>
      <form className="panel" onSubmit={create}>
        <h3 style={{ marginBottom: 12 }}>Novo cupom</h3>
        <div className="row" style={{ alignItems: 'end' }}>
          <div style={{ flex: '1 1 160px' }}><label htmlFor="cc">Código</label><input id="cc" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="VOLTAASAULAS" /></div>
          <div style={{ flex: '1 1 150px' }}><label htmlFor="ck">Tipo</label><select id="ck" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="percent">Percentual (%)</option><option value="amount">Valor fixo (R$)</option></select></div>
          <div style={{ flex: '1 1 100px' }}><label htmlFor="cv">Valor</label><input id="cv" inputMode="decimal" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></div>
          <div style={{ flex: '1 1 120px' }}><label htmlFor="cm">Limite de usos</label><input id="cm" type="number" min="1" placeholder="Sem limite" value={f.max_uses} onChange={(e) => setF({ ...f, max_uses: e.target.value })} /></div>
          <div style={{ flex: '1 1 160px' }}><label htmlFor="ce">Válido até</label><input id="ce" type="date" value={f.expires_at} onChange={(e) => setF({ ...f, expires_at: e.target.value })} /></div>
          <button className="btn p">Criar</button>
        </div>
      </form>
      {!list ? <Loading /> : (
        <div className="scroll"><table className="tbl">
          <thead><tr><th>Código</th><th>Desconto</th><th className="r">Usos</th><th>Validade</th><th>Situação</th><th></th></tr></thead>
          <tbody>{list.map((c) => (
            <tr key={c.code}>
              <td><b>{c.code}</b></td>
              <td>{c.percent_off ? `${c.percent_off}%` : ''}{c.amount_off_cents ? brl(c.amount_off_cents) : ''}</td>
              <td className="r num">{c.uses}{c.max_uses ? ` / ${c.max_uses}` : ''}</td>
              <td className="small">{c.expires_at ? fmtDate(c.expires_at) : 'Sem prazo'}</td>
              <td>{c.active ? <span className="badge ok">Ativo</span> : <span className="badge muted">Inativo</span>}</td>
              <td><div className="row" style={{ gap: 6 }}><button className="btn g sm" onClick={() => toggle(c)}>{c.active ? 'Desativar' : 'Ativar'}</button><button className="btn d sm" onClick={() => del(c)}>Apagar</button></div></td>
            </tr>))}
          </tbody></table></div>
      )}
    </div>
  )
}
