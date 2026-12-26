import { useState } from 'react'
import { Settings2 } from 'lucide-react'
import { useObsStore } from '@/store/obs'
import { useConfirm } from '@/components/ui/confirm-context'

export function ObsSetup() {
  const confirmar = useConfirm()
  const { obs, busy, command, refresh, error, clearError } = useObsStore()
  const [password, setPassword] = useState('')
  const [animated, setAnimated] = useState(() => { try { return localStorage.getItem('fox-transicion') !== '0' } catch { return true } })
  const [notice, setNotice] = useState('')
  const [forgetting, setForgetting] = useState(false)
  const connect = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setNotice('')
    if (await command('/api/obs/connection', { password }) === 'confirmed') { setPassword(''); setNotice('Conexión guardada.') }
  }
  const forget = async () => {
    if (forgetting) return
    const confirmado = await confirmar({
      title: '¿Borrar la contraseña guardada?',
      description: 'La conexión guardada se elimina de este equipo; podrás volver a escribirla.',
      confirmLabel: 'Borrar contraseña',
      danger: true,
    })
    if (!confirmado) return
    setForgetting(true)
    setNotice('')
    try {
      const control = new AbortController()
      const limite = window.setTimeout(() => control.abort(), 10_000)
      let respuesta: Response
      try {
        respuesta = await fetch('/api/obs/connection', { method: 'DELETE', signal: control.signal })
      } finally {
        window.clearTimeout(limite)
      }
      if (!respuesta.ok) throw new Error()
      await refresh()
      setNotice('Contraseña eliminada.')
    } catch (e) {
      setNotice(e instanceof DOMException && e.name === 'AbortError'
        ? 'La API no respondió en 10 s; verifica si la contraseña sigue guardada.'
        : 'No se pudo eliminar la contraseña.')
    } finally {
      setForgetting(false)
    }
  }
  return <section className="console-setup">
    <h2><Settings2 size={18} /> Motor OBS y realización</h2>
    <p className="console-help">{obs?.connected ? `OBS ${obs.version} conectado` : 'OBS sin conexión'} · {obs?.password_saved ? 'Contraseña guardada' : 'Sin contraseña guardada'}</p>
    {error && <div role="alert" className="console-alert"><span>{error}</span><button onClick={clearError}>Cerrar</button></div>}
    <form onSubmit={connect}><label htmlFor="obs-password">Contraseña de OBS WebSocket</label><input id="obs-password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /><p className="console-help">Déjala vacía si desactivaste la autenticación en OBS.</p><button className="console-button primary" disabled={busy || forgetting}>Conectar y guardar</button></form>
    {obs?.password_saved && <button className="console-button" disabled={busy || forgetting} onClick={() => void forget()}>{forgetting ? 'Olvidando…' : 'Olvidar contraseña'}</button>}
    <div className="console-setup-actions"><button className="console-button" aria-pressed={Boolean(obs?.studio_mode)} disabled={!obs?.connected || busy} onClick={() => void command('/api/obs/studio-mode', { enabled: !obs?.studio_mode })}>Modo estudio: {obs?.studio_mode ? 'activado' : 'desactivado'}</button><button className="console-button" aria-pressed={animated} disabled={!obs?.connected || busy} onClick={async () => { const next = !animated; if (await command('/api/obs/transicion-modo', { animada: next }) === 'confirmed') { setAnimated(next); try { localStorage.setItem('fox-transicion', next ? '1' : '0') } catch { /* persistence optional */ } } }}>Cortinilla: {animated ? 'activada' : 'desactivada'}</button></div>
    {/* Reencuadre explícito: consultar el estado de OBS ya no mueve fuentes. */}
    <button className="console-button" disabled={!obs?.connected || busy} onClick={async () => {
      setNotice('')
      try {
        const r = await fetch('/api/obs/camaras/revisar', { method: 'POST' })
        const data = await r.json()
        if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'No se pudo reencuadrar las cámaras.')
        setNotice(data.revision?.detail || 'Revisión de cámaras completada.')
        await refresh()
      } catch (e) {
        setNotice(e instanceof Error ? e.message : 'No se pudo contactar la API.')
      }
    }}>Reencuadrar cámaras de mesa y casters</button>
    <p className="console-help">Consultar el estado no mueve ni recoloca ninguna fuente. Último reencuadre manual: {obs?.camera_review?.detail || 'sin revisión explícita'}.</p>
    {notice && <p role="status" className="console-help">{notice}</p>}
  </section>
}

export function MesaOnAir({ casters = false }: { casters?: boolean }) {
  const { obs } = useObsStore()
  const [names, setNames] = useState<string[]>([])
  const [theme, setTheme] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const read = async () => {
    try { const r = await fetch('/api/mesa'); if (!r.ok) throw new Error(); const data = await r.json(); setNames((data.config?.analistas ?? []).map((a: { nombre: string }) => a.nombre).filter(Boolean)); setTheme(data.config?.tema || 'Sin tema definido'); setNotice('Configuración consultada.') } catch { setNotice('No se pudo consultar la mesa.') }
  }
  return <section className="console-setup"><h2>{casters ? 'Cámaras de casters' : 'Segmento de mesa'}</h2><p className="console-help">Analistas, fuentes de cámara, máscaras y estadísticas se preparan en Configuración → Mesa y casters.</p><button className="console-button" onClick={() => void read()}>Consultar segmento</button>{names.length > 0 && <p>{names.join(' · ')}</p>}{!casters && theme && <p>{theme}</p>}<button className="console-button primary" disabled={busy || !obs?.connected} onClick={async () => { setBusy(true); setNotice(''); try { const r = await fetch('/api/mesa/camaras', { method: 'POST' }); const data = await r.json(); if (!r.ok || data.ok === false) throw new Error(data.motivo || data.detail || 'No se pudieron aplicar las cámaras.'); setNotice('Cámaras aplicadas a mesa y casters.') } catch (e) { setNotice(e instanceof Error ? e.message : 'No se pudo contactar la API.') } finally { setBusy(false) } }}>{busy ? 'Aplicando…' : 'Aplicar cámaras preparadas'}</button>{notice && <p className="console-help" role="status">{notice}</p>}</section>
}
