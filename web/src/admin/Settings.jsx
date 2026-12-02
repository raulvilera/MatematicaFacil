import { useEffect, useState } from 'react'
import { supabase, SUPABASE_URL } from '../lib/supabase'
import { useCart } from '../state/cart'
import { Loading } from '../components/Layout'
import SplitPanel from './SplitPanel'

export default function Settings() {
  const { notify } = useCart()
  const [s, setS] = useState(null)
  const [admins, setAdmins] = useState([])
  const [newAdmin, setNewAdmin] = useState('')
  const loadAdmins = () => supabase.from('admin_emails').select('*').then(({ data }) => setAdmins(data || []))
  useEffect(() => { supabase.from('settings').select('*').eq('id', 1).single().then(({ data }) => setS(data)); loadAdmins() }, [])
  if (!s) return <Loading />
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value })

  const save = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('settings').update({
      site_title: s.site_title, site_subtitle: s.site_subtitle, contact_phone: s.contact_phone,
      contact_whatsapp: (s.contact_whatsapp || '').replace(/\D/g, ''), contact_email: s.contact_email,
      affiliate_default_percent: parseInt(s.affiliate_default_percent, 10) || 0, updated_at: new Date().toISOString(),
    }).eq('id', 1)
    notify(error ? error.message : 'Configurações salvas. Recarregue a página para ver no topo.')
  }
  const addAdmin = async () => {
    const em = newAdmin.trim().toLowerCase(); if (!em.includes('@')) return
    await supabase.from('admin_emails').insert({ email: em })
    await supabase.from('profiles').update({ role: 'admin' }).eq('email', em)
    setNewAdmin(''); loadAdmins(); notify('Administrador adicionado')
  }
  const delAdmin = async (em) => { if (window.confirm(`Remover ${em} da lista?`)) { await supabase.from('admin_emails').delete().eq('email', em); loadAdmins() } }

  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <h1>Configurações</h1>
      <form className="panel" onSubmit={save}>
        <h3 style={{ marginBottom: 12 }}>Site e contato</h3>
        <div className="field"><label htmlFor="st">Nome do site</label><input id="st" value={s.site_title} onChange={set('site_title')} /></div>
        <div className="field"><label htmlFor="ss">Subtítulo</label><input id="ss" value={s.site_subtitle} onChange={set('site_subtitle')} /></div>
        <div className="grid2">
          <div className="field"><label htmlFor="cp">Telefone exibido</label><input id="cp" value={s.contact_phone || ''} onChange={set('contact_phone')} /></div>
          <div className="field"><label htmlFor="cw">WhatsApp com DDI e DDD (só números)</label><input id="cw" value={s.contact_whatsapp || ''} onChange={set('contact_whatsapp')} placeholder="5511999999999" /></div>
          <div className="field"><label htmlFor="ce">E-mail de contato</label><input id="ce" type="email" value={s.contact_email || ''} onChange={set('contact_email')} /></div>
          <div className="field"><label htmlFor="ap">Comissão padrão de afiliados (%)</label><input id="ap" type="number" min="0" max="90" value={s.affiliate_default_percent} onChange={set('affiliate_default_percent')} /></div>
        </div>
        <button className="btn p">Salvar</button>
      </form>

      <div className="panel">
        <h3 style={{ marginBottom: 6 }}>Administradores</h3>
        <p className="mut small" style={{ marginBottom: 12 }}>Quem se cadastrar com estes e-mails entra como administrador.</p>
        {admins.map((a) => <div className="line" key={a.email}><span>{a.email}</span><button className="btn d sm" onClick={() => delAdmin(a.email)}>Remover</button></div>)}
        <div className="row" style={{ marginTop: 12, flexWrap: 'nowrap' }}>
          <input type="email" placeholder="email@exemplo.com" value={newAdmin} onChange={(e) => setNewAdmin(e.target.value)} />
          <button className="btn g" onClick={addAdmin}>Adicionar</button>
        </div>
      </div>

      <SplitPanel />

      <div className="panel">
        <h3 style={{ marginBottom: 6 }}>Pagamentos (Mercado Pago)</h3>
        <p className="mut small">As credenciais ficam guardadas como segredos no Supabase, fora do site. URL do webhook para cadastrar no Mercado Pago (Suas integrações → Webhooks → evento “Pagamentos”):</p>
        <div className="code" style={{ marginTop: 10 }}>{SUPABASE_URL}/functions/v1/mp-webhook</div>
      </div>
    </div>
  )
}
