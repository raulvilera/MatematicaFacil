import { createContext, useContext, useEffect, useState } from 'react'

const Ctx = createContext(null)
const KEY = 'mf-cart-v2'

export function CartProvider({ children }) {
  const [ids, setIds] = useState(() => {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] }
  })
  const [toast, setToast] = useState('')

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(ids)) } catch { /* nada */ } }, [ids])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2400); return () => clearTimeout(t) }, [toast])

  const value = {
    ids,
    has: (id) => ids.includes(id),
    add: (id) => { setIds((v) => (v.includes(id) ? v : [...v, id])); setToast('Curso adicionado ao carrinho') },
    remove: (id) => setIds((v) => v.filter((x) => x !== id)),
    clear: () => setIds([]),
    toast, notify: setToast,
  }
  return <Ctx.Provider value={value}>{children}<div className={`toast ${toast ? 'on' : ''}`} role="status" aria-live="polite">{toast}</div></Ctx.Provider>
}

export const useCart = () => useContext(Ctx)
