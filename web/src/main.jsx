import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './state/auth'
import { CartProvider } from './state/cart'
import { captureRef } from './lib/util'
import './styles.css'

// Polyfill: Remove caracteres especiais dos headers antes de enviar
const originalFetch = window.fetch
window.fetch = function(...args) {
  const [resource, config] = args
  if (config && config.headers) {
    const normalizeHeader = (val) => typeof val === 'string' ? val.normalize('NFD').replace(/[̀-ͯ]/g, '') : val
    config.headers = Object.fromEntries(
      Object.entries(config.headers).map(([k, v]) => [k, normalizeHeader(v)])
    )
  }
  return originalFetch.call(this, resource, config)
}

captureRef()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <App />
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
