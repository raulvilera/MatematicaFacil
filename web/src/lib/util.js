export const brl = (cents) =>
  ((cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const fmtDate = (d, withTime = false) =>
  d ? new Date(d).toLocaleString('pt-BR', withTime
    ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'

export const slugify = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

export const LEVELS = ['Fundamental I', 'Fundamental II', 'Ensino Médio', 'Adultos']

export const STATUS = {
  pending: ['Aguardando pagamento', 'warn'],
  paid: ['Pago', 'ok'],
  cancelled: ['Cancelado', 'muted'],
  expired: ['Expirado', 'muted'],
  refunded: ['Estornado', 'bad'],
}

// Converte links de YouTube, Vimeo, Google Drive ou arquivo de vídeo em player
export function videoSource(url) {
  if (!url) return null
  try {
    const u = new URL(url)
    const h = u.hostname.replace('www.', '')
    if (h === 'youtu.be') return { type: 'iframe', src: `https://www.youtube.com/embed/${u.pathname.slice(1)}?rel=0` }
    if (h.endsWith('youtube.com')) {
      const id = u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).pop()
      return { type: 'iframe', src: `https://www.youtube.com/embed/${id}?rel=0` }
    }
    if (h.endsWith('vimeo.com')) {
      const id = u.pathname.split('/').filter(Boolean).find((p) => /^\d+$/.test(p))
      return { type: 'iframe', src: `https://player.vimeo.com/video/${id}` }
    }
    if (h === 'drive.google.com') {
      const m = u.pathname.match(/\/d\/([^/]+)/)
      if (m) return { type: 'iframe', src: `https://drive.google.com/file/d/${m[1]}/preview` }
    }
    if (/\.(mp4|webm|ogg|m3u8)$/i.test(u.pathname)) return { type: 'video', src: url }
    return { type: 'iframe', src: url }
  } catch { return null }
}

// Guarda o código de afiliado vindo de ?ref= por 30 dias
export function captureRef() {
  try {
    const ref = new URLSearchParams(location.search).get('ref')
    if (ref) localStorage.setItem('mf-ref', JSON.stringify({ ref, at: Date.now() }))
  } catch { /* armazenamento indisponível */ }
}
export function getRef() {
  try {
    const v = JSON.parse(localStorage.getItem('mf-ref') || 'null')
    if (v && Date.now() - v.at < 30 * 864e5) return v.ref
  } catch { /* nada */ }
  return null
}
