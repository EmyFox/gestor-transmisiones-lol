import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

if (window.location.pathname === '/overlay') {
  document.documentElement.classList.add('overlay-page')
}

if (window.location.pathname.startsWith('/paneles')) {
  document.documentElement.classList.add('panel-page')
  if (new URLSearchParams(window.location.search).get('fondo') === 'transparente') {
    document.documentElement.classList.add('panel-transparent')
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
