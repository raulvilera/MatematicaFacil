import { NavLink, Outlet } from 'react-router-dom'

export default function AdminLayout() {
  return (
    <div className="admin">
      <nav className="anav" aria-label="Administração">
        <NavLink to="/admin" end>Visão geral</NavLink>
        <NavLink to="/admin/cursos">Cursos</NavLink>
        <NavLink to="/admin/vendas">Vendas</NavLink>
        <NavLink to="/admin/alunos">Alunos</NavLink>
        <NavLink to="/admin/cupons">Cupons</NavLink>
        <NavLink to="/admin/afiliados">Afiliados</NavLink>
        <NavLink to="/admin/configuracoes">Configurações</NavLink>
      </nav>
      <div className="main"><Outlet /></div>
    </div>
  )
}

export function Modal({ title, onClose, children }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between" style={{ marginBottom: 16 }}><h2>{title}</h2><button className="btn g sm" onClick={onClose} aria-label="Fechar">×</button></div>
        {children}
      </div>
    </div>
  )
}
