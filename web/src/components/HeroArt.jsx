// Caderno quadriculado com fração, triângulo, contas, régua e lápis
export default function HeroArt() {
  const F = { fontFamily: 'Inter, sans-serif', fontWeight: 700 }
  return (
    <svg className="pic" viewBox="0 0 560 500" role="img" aria-label="Caderno quadriculado com gráfico de frações, triângulo, régua e lápis">
      <defs>
        <pattern id="sq" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#c7dbf6" /></pattern>
        <linearGradient id="pg" x1="0" x2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#f3f8ff" /></linearGradient>
      </defs>
      <ellipse cx="290" cy="470" rx="230" ry="18" fill="#1e3a8a" opacity=".12" />
      <rect x="62" y="40" width="440" height="420" rx="14" fill="#1d4ed8" />
      <rect x="70" y="30" width="430" height="420" rx="10" fill="url(#pg)" />
      <rect x="70" y="30" width="430" height="420" rx="10" fill="url(#sq)" />
      <line x1="120" y1="30" x2="120" y2="450" stroke="#f87171" strokeWidth="2" />
      <g fill="#94a3b8">{[80, 160, 240, 320, 400].map((y) => <circle key={y} cx="92" cy={y} r="7" />)}</g>
      <g transform="translate(230 150)">
        <circle r="78" fill="#dbeafe" />
        <path d="M0 0V-78A78 78 0 1 1 -78 0Z" fill="#3b82f6" />
        <path d="M0 0H-78A78 78 0 0 1 0 -78Z" fill="#facc15" transform="translate(-10 -10)" />
        <path d="M0 -78V78M-78 0H78" stroke="#fff" strokeWidth="3" />
        <circle r="78" fill="none" stroke="#1e3a8a" strokeWidth="3" />
      </g>
      <text x="330" y="130" style={F} fontSize="40" fill="#1e3a8a">¾</text>
      <g transform="translate(330 220)">
        <path d="M0 140L120 140L0 0Z" fill="#bfdbfe" stroke="#1e3a8a" strokeWidth="3" strokeLinejoin="round" />
        <path d="M0 122H18V140" fill="none" stroke="#1e3a8a" strokeWidth="2" />
        <text x="-26" y="76" style={F} fontSize="20" fill="#1e3a8a">a</text>
        <text x="52" y="166" style={F} fontSize="20" fill="#1e3a8a">b</text>
        <text x="66" y="62" style={F} fontSize="20" fill="#1e3a8a">c</text>
      </g>
      <g style={F} fill="#1e40af" fontSize="22">
        <text x="140" y="300">2 + 3 = 5</text>
        <text x="140" y="340">7 × 8 = 56</text>
        <text x="140" y="380">a² + b² = c²</text>
      </g>
      <g transform="translate(130 410) rotate(-4)">
        <rect width="300" height="34" rx="4" fill="#facc15" stroke="#a16207" strokeWidth="2" />
        <path d={Array.from({ length: 19 }, (_, i) => `M${15 + i * 15} 0v${i % 2 ? 7 : 12}`).join('')} stroke="#713f12" strokeWidth="2" />
        <rect y="24" width="300" height="10" rx="3" fill="#eab308" />
      </g>
      <g className="pencil">
        <g transform="translate(470 70) rotate(40)">
          <rect x="-11" width="22" height="200" fill="#3b82f6" />
          <rect width="11" height="200" fill="#1d4ed8" />
          <rect x="-11" y="-22" width="22" height="22" rx="4" fill="#f9a8d4" />
          <rect x="-11" y="-4" width="22" height="8" fill="#cbd5e1" />
          <path d="M-11 200L0 236L11 200Z" fill="#fde68a" />
          <path d="M-4 223L0 236L4 223Z" fill="#1a202c" />
        </g>
      </g>
    </svg>
  )
}
