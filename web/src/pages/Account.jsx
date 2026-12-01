import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { brl, fmtDate } from '../lib/util'
import { useAuth } from '../state/auth'
import { useCart } from '../state/cart'
import { Status } from '../components/Layout'

export default function Account() {
  const { user, profile, reloadProfile } = useAuth()
  const { notify } = useCart()
  const [f, setF] = useState({ full_name: '', phone: '' })
  const [pass, setPass] = useState('')
  const [orders, setOrders] = useState([])
  const [aff, setAff] = useState(undefined)
  const [pix, setPix] = useState('')

  useEffect(() => { if (profile) setF({ full_name: profile.full_name || '', phone: profile.phone || '' }) }, [profile])
  useEffect(() => {
    supabase.from('orders').select('*, order_items(title)').eq('user_id', user.id).order('created_at', { ascending: false }).then(({ data }) => setOrders(data || []))
    supabase.rpc('affiliate_stats').then(({ data }) => { setAff(data); setPix(data?.pix_key || '') })
  }, [user])

  const saveProfile = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('profiles').update({ full_name: f.full_name.trim(), phone: f.phone.trim() }).eq('id', user.id)
    if (!error) { reloadProfile(); notify('Dados salvos') }
  }
  const savePass = async (e) => {
    e.preventDefault()
    if (pass.length < 8) { notify('A senha precisa ter pelo menos 8 caracteres'); return }
    const { error } = await supabase.auth.updateUser({ password: pass })
    notify(error ? 'Não foi possível trocar a senha' : 'Senha alterada'); if (!error) setPass('')
  }
  const joinAff = async () => {
    const { error } = await supabase.rpc('become_affiliate', { p_pix: pix.trim() })
    if (error) { notify(error.message); return }
    const { data } = await supabase.rpc('affiliate_stats'); setAff(data); notify('Dados de afiliado salvos')
  }
  const link = aff ? `${location.origin}/?ref=${aff.code}` : ''
  const copy = async () => { try { await navigator.clipboard.writeText(link); notify('Link copiado') } catch { notify('Copie o link manualmente') } }

  return (
    <section className="band">
      <div className="wrap stack" style={{ maxWidth: 1000 }}>
        <h1>Minha conta</h1>
        <div className="grid2">
          <form className="panel" onSubmit={saveProfile}>
            <h3 style={{ marginBottom: 14 }}>Dados pessoais</h3>
            <div className="field"><label htmlFor="fn">Nome completo (vai no certificado)</label><input id="fn" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
            <div className="field"><label htmlFor="ph">WhatsApp</label><input id="ph" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
            <p className="small mut" style={{ marginBottom: 12 }}>E-mail: {user.email}</p>
            <button className="btn p">Salvar</button>
          </form>
          <form className="panel" onSubmit={savePass}>
            <h3 style={{ marginBottom: 14 }}>Trocar senha</h3>
            <div className="field"><label htmlFor="pw">Nova senha</label><input id="pw" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} /></div>
            <button className="btn g">Alterar senha</button>
          </form>
        </div>

        <div className="panel">
          <h3 style={{ marginBottom: 10 }}>Meus pedidos</h3>
          {orders.length === 0 ? <p className="mut">Nenhum pedido ainda.</p> : (
            <div className="scroll"><table className="tbl">
              <thead><tr><th>Data</th><th>Cursos</th><th className="r">Total</th><th>Situação</th><th></th></tr></thead>
              <tbody>{orders.map((o) => (
                <tr key={o.id}><td className="num">{fmtDate(o.created_at)}</td><td>{o.order_items.map((i) => i.title).join(', ')}</td>
                  <td className="r num">{brl(o.total_cents)}</td><td><Status s={o.status} /></td><td><Link to={`/pedido/${o.id}`}>Ver</Link></td></tr>))}
              </tbody></table></div>)}
        </div>

        <div className="panel">
          <h3>Programa de afiliados</h3>
          <p className="mut" style={{ margin: '6px 0 14px' }}>Indique os cursos com seu link e ganhe {aff?.commission_percent ?? 20}% de comissão em cada venda aprovada. As comissões são pagas por PIX.</p>
          <div className="row" style={{ alignItems: 'end' }}>
            <div style={{ flex: 1, minWidth: 220 }}><label htmlFor="pk">Sua chave PIX para receber</label><input id="pk" value={pix} onChange={(e) => setPix(e.target.value)} /></div>
            <button className="btn p" onClick={joinAff} disabled={!pix.trim()}>{aff ? 'Atualizar chave' : 'Quero ser afiliado'}</button>
          </div>
          {aff && (
            <div className="stack" style={{ marginTop: 18 }}>
              <div><label>Seu link de indicação</label><div className="row" style={{ flexWrap: 'nowrap' }}><div className="code" style={{ flex: 1 }}>{link}</div><button className="btn g" onClick={copy}>Copiar</button></div></div>
              <div className="kpis">
                <div className="kpi"><span>Vendas</span><b>{aff.sales}</b></div>
                <div className="kpi"><span>A receber</span><b>{brl(aff.pending_cents)}</b></div>
                <div className="kpi"><span>Já recebido</span><b>{brl(aff.paid_cents)}</b></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
