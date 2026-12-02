import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase, callFn, SUPABASE_URL } from '../lib/supabase'
import { brl, fmtDate } from '../lib/util'
import { useCart } from '../state/cart'
import { Loading } from '../components/Layout'

const MSG = {
  conectado: ['ok', 'Conta do sócio conectada com sucesso.'],
  cancelado: ['err', 'A conexão foi cancelada no Mercado Pago.'],
  expirado: ['err', 'O link de conexão expirou. Clique em "Conectar" de novo.'],
}

// Divisão automática 50/50 pelo Split oficial do Mercado Pago
export default function SplitPanel() {
  const { notify } = useCart()
  const [params, setParams] = useSearchParams()
  const [s, setS] = useState(null)
  const [f, setF] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const load = async () => {
    const { data, error } = await supabase.rpc('mp_split_status')
    if (error) { setErr(error.message); return }
    setS(data)
    setF({ split_enabled: data.split_enabled, split_platform_percent: data.split_platform_percent, mp_fee_pix_percent: data.mp_fee_pix_percent, mp_fee_card_percent: data.mp_fee_card_percent })
  }
  useEffect(() => { load() }, [])

  const mp = params.get('mp')
  const banner = mp ? (MSG[mp] || ['err', `Não foi possível conectar: ${mp.replace(/^erro:/, '')}`]) : null

  const connect = async () => {
    setBusy(true)
    const { data, error } = await callFn('mp-oauth', { action: 'start' })
    setBusy(false)
    if (error) { notify(error); return }
    window.location.href = data.url
  }
  const disconnect = async () => {
    if (!window.confirm('Desconectar a conta do sócio? A divisão automática será desligada e as próximas vendas cairão 100% na conta da plataforma.')) return
    const { error } = await callFn('mp-oauth', { action: 'disconnect' })
    notify(error || 'Conta desconectada'); load()
  }
  const save = async (e) => {
    e.preventDefault()
    const pct = Number(String(f.split_platform_percent).replace(',', '.'))
    if (!(pct > 0 && pct < 100)) { notify('A porcentagem da plataforma deve ficar entre 1 e 99'); return }
    const { error } = await supabase.from('settings').update({
      split_enabled: !!f.split_enabled && !!s.connected, split_platform_percent: pct,
      mp_fee_pix_percent: Number(String(f.mp_fee_pix_percent).replace(',', '.')) || 0,
      mp_fee_card_percent: Number(String(f.mp_fee_card_percent).replace(',', '.')) || 0,
    }).eq('id', 1)
    notify(error ? error.message : 'Divisão salva'); load()
  }

  if (err) return <div className="panel"><h3>Divisão de pagamentos</h3><p className="err" style={{ marginTop: 8 }}>{err}</p></div>
  if (!s || !f) return <div className="panel"><Loading /></div>
  const t = s.totals || {}
  const sellerPct = 100 - Number(f.split_platform_percent || 0)

  return (
    <div className="panel stack" id="divisao">
      <div className="row between">
        <h3>Divisão de pagamentos entre os sócios</h3>
        {s.split_enabled ? <span className="badge ok">Ativa</span> : <span className="badge muted">Desligada</span>}
      </div>
      {banner && <p className={banner[0] === 'ok' ? 'okmsg' : 'err'}>{banner[1]} <a href="#ok" onClick={(e) => { e.preventDefault(); params.delete('mp'); setParams(params) }}>ok</a></p>}
      <p className="mut small">
        Cada venda é dividida automaticamente pelo próprio Mercado Pago, no momento do pagamento.
        A <b>conta da plataforma</b> é a dona da aplicação no Mercado Pago (credenciais nos segredos do Supabase).
        A <b>conta do sócio</b> se conecta abaixo, pelo login do Mercado Pago.
      </p>

      <div className="notice">
        {s.connected ? (
          <div className="row between">
            <div><b>Conta do sócio conectada</b>
              <div className="small mut">{s.mp_email || s.mp_nickname || `ID ${s.mp_user_id}`} · desde {fmtDate(s.connected_at)}{s.expires_at ? ` · renova até ${fmtDate(s.expires_at)}` : ''}</div></div>
            <button className="btn d sm" onClick={disconnect}>Desconectar</button>
          </div>
        ) : (
          <div className="row between">
            <div><b>Conta do sócio não conectada</b>
              <div className="small mut">Abra este painel logado como administrador no computador do sócio, ou envie o link, e entre com a conta Mercado Pago dele.</div></div>
            <button className="btn p" disabled={busy} onClick={connect}>{busy ? 'Abrindo…' : 'Conectar conta do sócio'}</button>
          </div>
        )}
      </div>

      <form onSubmit={save} className="stack">
        <label className="check"><input type="checkbox" disabled={!s.connected} checked={!!f.split_enabled} onChange={(e) => setF({ ...f, split_enabled: e.target.checked })} /> Dividir automaticamente todas as vendas</label>
        <div className="grid2">
          <div className="field"><label htmlFor="sp">Parte da conta da plataforma (%)</label>
            <input id="sp" inputMode="decimal" value={f.split_platform_percent} onChange={(e) => setF({ ...f, split_platform_percent: e.target.value })} />
            <p className="small mut" style={{ marginTop: 4 }}>A conta do sócio fica com {Number.isFinite(sellerPct) ? sellerPct : '–'}%.</p></div>
          <div className="field"><label>Como as taxas são tratadas</label>
            <p className="small mut">O Mercado Pago desconta a taxa dele da conta do sócio. Para a divisão ficar justa, a comissão da plataforma é calculada sobre o valor já sem a taxa estimada abaixo.</p></div>
          <div className="field"><label htmlFor="fp">Taxa estimada do PIX (%)</label><input id="fp" inputMode="decimal" value={f.mp_fee_pix_percent} onChange={(e) => setF({ ...f, mp_fee_pix_percent: e.target.value })} /></div>
          <div className="field"><label htmlFor="fc">Taxa estimada do cartão/boleto (%)</label><input id="fc" inputMode="decimal" value={f.mp_fee_card_percent} onChange={(e) => setF({ ...f, mp_fee_card_percent: e.target.value })} /></div>
        </div>
        <div><button className="btn p">Salvar divisão</button></div>
      </form>

      <div>
        <h4 style={{ marginBottom: 8 }}>Vendas divididas até agora</h4>
        <div className="kpis">
          <div className="kpi"><span>Vendas</span><b>{t.orders ?? 0}</b></div>
          <div className="kpi"><span>Total pago pelos alunos</span><b>{brl(t.gross_cents)}</b></div>
          <div className="kpi"><span>Conta da plataforma</span><b>{brl(t.platform_cents)}</b></div>
          <div className="kpi"><span>Conta do sócio (líquido)</span><b>{brl(t.seller_cents)}</b></div>
          <div className="kpi"><span>Taxas do Mercado Pago</span><b>{brl(t.mp_fee_cents)}</b></div>
        </div>
      </div>

      <details>
        <summary className="small" style={{ cursor: 'pointer' }}>Endereço de retorno para cadastrar na aplicação do Mercado Pago</summary>
        <p className="small mut" style={{ margin: '8px 0' }}>Em Suas integrações → sua aplicação → Editar → URLs de redirecionamento:</p>
        <div className="code">{SUPABASE_URL}/functions/v1/mp-oauth</div>
      </details>
    </div>
  )
}
