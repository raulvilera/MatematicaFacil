import { Routes, Route, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { configured } from './lib/supabase'
import { Nav, Footer, RequireAuth, RequireAdmin } from './components/Layout'
import Home from './pages/Home'
import Course from './pages/Course'
import Cart from './pages/Cart'
import Order from './pages/Order'
import Login from './pages/Login'
import NewPassword from './pages/NewPassword'
import MyCourses from './pages/MyCourses'
import Learn from './pages/Learn'
import Account from './pages/Account'
import Certificate from './pages/Certificate'
import AdminLayout from './admin/AdminLayout'
import Dashboard from './admin/Dashboard'
import AdminCourses from './admin/Courses'
import CourseEdit from './admin/CourseEdit'
import Orders from './admin/Orders'
import Students from './admin/Students'
import Coupons from './admin/Coupons'
import Affiliates from './admin/Affiliates'
import Settings from './admin/Settings'

function NotFound() {
  return <div className="wrap band"><h1>Página não encontrada</h1><p className="mut" style={{ marginTop: 10 }}>O endereço pode ter mudado. <a href="/">Voltar ao início</a>.</p></div>
}

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => { if (!pathname.startsWith('/aprender')) window.scrollTo(0, 0) }, [pathname])

  if (!configured) {
    return <div className="wrap band"><div className="panel"><h2>Configuração pendente</h2>
      <p className="mut" style={{ marginTop: 10 }}>Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nas variáveis de ambiente da hospedagem e publique de novo.</p></div></div>
  }

  const bare = pathname.startsWith('/aprender') || pathname.startsWith('/admin')
  return (
    <>
      <Nav />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/curso/:slug" element={<Course />} />
          <Route path="/carrinho" element={<Cart />} />
          <Route path="/entrar" element={<Login />} />
          <Route path="/nova-senha" element={<NewPassword />} />
          <Route path="/certificado/:code" element={<Certificate />} />
          <Route path="/pedido/:id" element={<RequireAuth><Order /></RequireAuth>} />
          <Route path="/meus-cursos" element={<RequireAuth><MyCourses /></RequireAuth>} />
          <Route path="/aprender/:slug/:lessonId?" element={<RequireAuth><Learn /></RequireAuth>} />
          <Route path="/conta" element={<RequireAuth><Account /></RequireAuth>} />
          <Route path="/admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
            <Route index element={<Dashboard />} />
            <Route path="cursos" element={<AdminCourses />} />
            <Route path="cursos/:id" element={<CourseEdit />} />
            <Route path="vendas" element={<Orders />} />
            <Route path="alunos" element={<Students />} />
            <Route path="cupons" element={<Coupons />} />
            <Route path="afiliados" element={<Affiliates />} />
            <Route path="configuracoes" element={<Settings />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!bare && <Footer />}
    </>
  )
}
