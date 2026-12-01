import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function NewPassword() {
  const [pass, setPass] = useState('')
  const [msg, setMsg] = useState('')
  const nav = useNavigate()
  const save = async (e) => {
    e.preventDefault()
    if (pass.length < 8) { setMsg('A senha precisa ter pelo menos 8 caracteres.'); return }
    const { error } = await supabase.auth.updateUser({ password: pass })
    if (error) setMsg('O link expirou. Peça um novo em "Esqueci minha senha".')
    else nav('/meus-cursos')
  }
  return (
    <section className="band paper" style={{ minHeight: '60vh' }}>
      <div className="wrap" style={{ maxWidth: 460 }}>
        <form className="panel" onSubmit={save}>
          <h2 style={{ marginBottom: 18 }}>Criar nova senha</h2>
          <div className="field"><label htmlFor="np">Nova senha</label><input id="np" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} /></div>
          {msg && <p className="err" style={{ marginBottom: 12 }}>{msg}</p>}
          <button className="btn p block">Salvar senha</button>
        </form>
      </div>
    </section>
  )
}
