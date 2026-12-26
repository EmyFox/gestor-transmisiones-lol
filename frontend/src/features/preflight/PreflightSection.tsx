import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ClipboardCheck, Download, FlaskConical, RefreshCw, ShieldOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-context'
import { useObsStore } from '@/store/obs'
import { useEnsayo } from '@/store/ensayo'

type EstadoAuto = 'comprobando' | 'ok' | 'aviso' | 'error'

interface CheckAuto {
  id: string
  label: string
  estado: EstadoAuto
  detalle: string
}

type EstadoManual = 'pendiente' | 'revisado' | 'omitido'

interface CheckManual {
  id: string
  label: string
  estado: EstadoManual
  nota: string
}

const MANUALES: { id: string; label: string; ayuda: string }[] = [
  { id: 'audio', label: 'Audio en programa', ayuda: 'Escucha el programa en el destino real, no solo en OBS.' },
  { id: 'imagen', label: 'Imagen y overlays', ayuda: 'Verifica que el overlay y la captura de juego se ven completos.' },
  { id: 'retorno', label: 'Retorno al directo probado', ayuda: 'Lanza una repetición de prueba y comprueba que vuelve sola.' },
]

const CLAVE_MANUAL = 'fox-preflight-manual:v1'

const leerManual = (): CheckManual[] => {
  try {
    const crudo = localStorage.getItem(CLAVE_MANUAL)
    if (!crudo) throw new Error('sin datos')
    const datos = JSON.parse(crudo) as CheckManual[]
    if (!Array.isArray(datos)) throw new Error('forma')
    return MANUALES.map((base) => {
      const guardado = datos.find((d) => d.id === base.id)
      return {
        id: base.id,
        label: base.label,
        estado: guardado?.estado === 'revisado' || guardado?.estado === 'omitido' ? guardado.estado : 'pendiente',
        nota: typeof guardado?.nota === 'string' ? guardado.nota : '',
      }
    })
  } catch {
    return MANUALES.map((base) => ({ id: base.id, label: base.label, estado: 'pendiente', nota: '' }))
  }
}

const guardarManual = (checks: CheckManual[]) => {
  try { localStorage.setItem(CLAVE_MANUAL, JSON.stringify(checks)) } catch { /* memoria */ }
}

const conTiempo = async (url: string, ms = 4000) => {
  const control = new AbortController()
  const limite = window.setTimeout(() => control.abort(), ms)
  try {
    const r = await fetch(url, { cache: 'no-store', signal: control.signal })
    const datos = await r.json().catch(() => null)
    return { ok: r.ok, datos }
  } finally {
    window.clearTimeout(limite)
  }
}

/**
 * Comprobación previa al show (CP-12).
 *
 * Separa comprobaciones automáticas (lectura real) de revisión humana. Pasar
 * esta lista no demuestra que la emisión funcione: audio e imagen requieren
 * revisión humana y el ensayo en seco no sustituye un ensayo con OBS/LoL.
 */
export function PreflightSection() {
  const confirmar = useConfirm()
  const { incidentes, limpiarIncidentes } = useObsStore()
  const { activo: ensayo, activar, desactivar } = useEnsayo()
  const [auto, setAuto] = useState<CheckAuto[]>([
    { id: 'api', label: 'API local', estado: 'comprobando', detalle: '' },
    { id: 'obs', label: 'OBS conectado y en estudio', estado: 'comprobando', detalle: '' },
    { id: 'escenas', label: 'Set de escenas del show', estado: 'comprobando', detalle: '' },
    { id: 'lol', label: 'Partida en curso', estado: 'comprobando', detalle: '' },
    { id: 'replay', label: 'API de repetición', estado: 'comprobando', detalle: '' },
    { id: 'salud', label: 'Salidas y salud técnica', estado: 'comprobando', detalle: '' },
  ])
  const [manual, setManual] = useState<CheckManual[]>(() => leerManual())
  const [revisadoEn, setRevisadoEn] = useState<string | null>(null)
  const [salud, setSalud] = useState<Record<string, unknown> | null>(null)

  useEffect(() => { guardarManual(manual) }, [manual])

  const revisar = async () => {
    const [health, obs, lol, replay, saludRes] = await Promise.allSettled([
      conTiempo('/api/health'),
      conTiempo('/api/obs/state'),
      conTiempo('/api/lol/live'),
      conTiempo('/api/lol/repeticion'),
      conTiempo('/api/obs/salud'),
    ])

    const resultados: CheckAuto[] = []
    const valor = (r: PromiseSettledResult<{ ok: boolean; datos: any }>) => r.status === 'fulfilled' && r.value.ok ? r.value.datos : null

    const h = valor(health)
    resultados.push({ id: 'api', label: 'API local', estado: h ? 'ok' : 'error', detalle: h ? 'Responde.' : 'No responde.' })

    const o = valor(obs)
    resultados.push({
      id: 'obs',
      label: 'OBS conectado y en estudio',
      estado: !o ? 'error' : o.connected && o.studio_mode ? 'ok' : 'aviso',
      detalle: !o ? 'Sin lectura de OBS.' : !o.connected ? 'OBS desconectado.' : o.studio_mode ? `OBS ${o.version}.` : 'Modo estudio desactivado.',
    })

    const set = o?.base_scenes ?? []
    const faltan = set.filter((escena: string) => !(o?.scenes ?? []).includes(escena))
    resultados.push({
      id: 'escenas',
      label: 'Set de escenas del show',
      estado: !o ? 'error' : faltan.length === 0 ? 'ok' : 'aviso',
      detalle: !o ? 'Sin lectura de escenas.' : faltan.length === 0 ? `${set.length}/${set.length} presentes.` : `Faltan ${faltan.length}: ${faltan.slice(0, 3).join(', ')}.`,
    })

    const l = valor(lol)
    resultados.push({
      id: 'lol',
      label: 'Partida en curso',
      estado: l?.active ? 'ok' : 'aviso',
      detalle: l?.active ? `min ${Math.floor((Number(l.gameTime) || 0) / 60)} · ${l.gameMode || 'partida'}` : 'Sin partida o cliente cerrado.',
    })

    const r = valor(replay)
    resultados.push({
      id: 'replay',
      label: 'API de repetición',
      estado: r ? 'ok' : 'error',
      detalle: r ? (r.activa ? 'Repetición activa ahora.' : 'Responde sin repetición activa.') : 'No responde.',
    })

    const s = valor(saludRes)
    setSalud(s)
    const sinDatos = !s?.connected
    const stats = s?.stats
    const stream = s?.stream
    resultados.push({
      id: 'salud',
      label: 'Salidas y salud técnica',
      estado: sinDatos ? 'error' : stats ? 'ok' : 'aviso',
      detalle: sinDatos
        ? 'OBS no entrega salud técnica.'
        : !stats
          ? 'OBS no expone métricas de motor: No disponible.'
          : `${stats.fps ?? 'No disponible'} fps · CPU ${stats.cpu_pct ?? 'No disponible'}% · ${stream?.activo ? 'al aire' : 'sin salida'}`,
    })

    setAuto(resultados)
    setRevisadoEn(new Date().toISOString())
  }

  // Lectura externa: el estado se actualiza cuando resuelven las peticiones,
  // no durante el render.
  // eslint-disable-next-line react/set-state-in-effect
  useEffect(() => { void revisar() }, [])

  const cambiarManual = (id: string, cambios: Partial<CheckManual>) =>
    setManual((prev) => prev.map((c) => c.id === id ? { ...c, ...cambios } : c))

  const pendientes = manual.filter((c) => c.estado === 'pendiente').length
  const errores = auto.filter((c) => c.estado === 'error').length
  const avisos = auto.filter((c) => c.estado === 'aviso').length

  const alternarEnsayo = async () => {
    if (ensayo) { desactivar(); return }
    if (!(await confirmar({
      title: '¿Activar ensayo en seco?',
      description: 'Se bloquean todas las órdenes a la API, incluidas escenas, salida, repeticiones y cámara. Las lecturas siguen siendo reales: no es un transporte de prueba aislado.',
      confirmLabel: 'Activar ensayo',
      danger: true,
    }))) return
    activar()
  }

  const exportar = () => {
    const datos = {
      exportado: new Date().toISOString(),
      revisado: revisadoEn,
      automaticas: auto,
      manuales: manual,
      ensayo_en_seco: ensayo,
      incidentes: incidentes.map((i) => ({ at: new Date(i.at).toISOString(), origen: i.origen, detalle: i.detalle })),
    }
    const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' })
    const enlace = document.createElement('a')
    enlace.href = URL.createObjectURL(blob)
    enlace.download = `preflight-${new Date().toISOString().slice(0, 10)}.json`
    enlace.click()
    URL.revokeObjectURL(enlace.href)
  }

  const color = (estado: EstadoAuto | EstadoManual) =>
    estado === 'ok' || estado === 'revisado'
      ? 'border-[var(--ui-prev-bd)] bg-[var(--ui-prev-bg)] text-[var(--ui-prev-ink)]'
      : estado === 'error'
        ? 'border-[var(--ui-live-bd)] bg-[var(--ui-live-bg)] text-[var(--ui-live-ink)]'
        : estado === 'aviso' || estado === 'omitido'
          ? 'border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] text-[var(--ui-warn-ink)]'
          : 'border-[var(--ui-border)] bg-[var(--ui-surface-2)] text-[var(--ui-mute)]'

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6">
      <div className="font-mono text-[11px] font-black tracking-[0.2em] text-[var(--ui-accent)] uppercase">OBS FOX / Sistema</div>
      <h1 className="mt-1.5 text-3xl font-black text-[var(--ui-text)]">Comprobación previa</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--ui-dim)]">
        Comprobaciones automáticas separadas de la revisión humana. Pasar esta lista no demuestra que la emisión funcione.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button onClick={() => void revisar()} className="h-10 rounded-md bg-[var(--ui-accent)] px-3 font-mono text-[11px] font-black tracking-wider text-[var(--ui-accent-ink)] uppercase">
          <RefreshCw className="size-4" /> Revisar de nuevo
        </Button>
        <Button variant="outline" onClick={exportar} className="h-10 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] px-3 font-mono text-[11px] font-black tracking-wider uppercase">
          <Download className="size-4" /> Exportar checklist
        </Button>
        <Button
          variant="outline"
          onClick={() => void alternarEnsayo()}
          className={`h-10 rounded-md border px-3 font-mono text-[11px] font-black tracking-wider uppercase ${ensayo ? 'border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] text-[var(--ui-warn-ink)]' : 'border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)]'}`}
        >
          <FlaskConical className="size-4" /> {ensayo ? 'Salir de ensayo' : 'Activar ensayo en seco'}
        </Button>
        <span className="rounded border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 py-1 font-mono text-[10px] tracking-wider text-[var(--ui-dim)] uppercase">
          {errores} errores · {avisos} avisos · {pendientes} sin revisar
        </span>
      </div>

      {ensayo && (
        <p role="status" className="mt-3 flex items-center gap-2 rounded-md border border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] px-3 py-2 text-[12px] text-[var(--ui-warn-ink)]">
          <ShieldOff className="size-4" /> Ensayo en seco: todas las órdenes están bloqueadas; las lecturas son reales. No es una emisión ni una prueba con OBS/LoL reales.
        </p>
      )}

      <div className="mt-4 grid max-w-5xl gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
          <h2 className="flex items-center gap-2 text-sm font-black tracking-wide text-[var(--ui-text)] uppercase"><ClipboardCheck className="size-4 text-[var(--ui-accent)]" /> Automáticas</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {auto.map((check) => (
              <li key={check.id} className="flex items-start gap-2 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2.5 py-2">
                {check.estado === 'ok' ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[var(--ui-prev-ink)]" /> : <AlertTriangle className={`mt-0.5 size-4 shrink-0 ${check.estado === 'comprobando' ? 'text-[var(--ui-mute)]' : 'text-[var(--ui-warn-ink)]'}`} />}
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-bold text-[var(--ui-text)]">{check.label}</span>
                  <span className="block font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{check.detalle || 'Comprobando…'}</span>
                </span>
                <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-black uppercase ${color(check.estado)}`}>{check.estado}</span>
              </li>
            ))}
          </ul>
          {salud && (
            <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-mute)]">
              Datos que falten se muestran como «No disponible»; no se rellenan con cero.
            </p>
          )}
        </section>

        <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
          <h2 className="flex items-center gap-2 text-sm font-black tracking-wide text-[var(--ui-text)] uppercase"><AlertTriangle className="size-4 text-[var(--ui-warn-ink)]" /> Revisión humana</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {manual.map((check) => (
              <li key={check.id} className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2.5 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-bold text-[var(--ui-text)]">{check.label}</span>
                    <span className="block font-mono text-[10px] text-[var(--ui-dim)]">{MANUALES.find((m) => m.id === check.id)?.ayuda}</span>
                  </span>
                  <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-black uppercase ${color(check.estado)}`}>{check.estado}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  <button type="button" aria-pressed={check.estado === 'revisado'} onClick={() => cambiarManual(check.id, { estado: 'revisado' })} className={`rounded border px-2 py-1 font-mono text-[10px] font-black uppercase ${check.estado === 'revisado' ? color('revisado') : 'border-[var(--ui-border)] text-[var(--ui-mute)]'}`}>Revisado</button>
                  <button type="button" aria-pressed={check.estado === 'omitido'} onClick={() => cambiarManual(check.id, { estado: 'omitido' })} className={`rounded border px-2 py-1 font-mono text-[10px] font-black uppercase ${check.estado === 'omitido' ? color('omitido') : 'border-[var(--ui-border)] text-[var(--ui-mute)]'}`}>Omitir</button>
                  <input
                    aria-label={`Justificación de ${check.label}`}
                    value={check.nota}
                    placeholder="Justificación si se omite"
                    onChange={(e) => cambiarManual(check.id, { nota: e.target.value })}
                    className="h-8 min-w-[140px] flex-1 rounded border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-2 text-[11px] text-[var(--ui-text)]"
                  />
                </div>
              </li>
            ))}
          </ul>
          {manual.some((c) => c.estado === 'omitido' && !c.nota.trim()) && (
            <p role="alert" className="mt-2 rounded border border-[var(--ui-warn-bd)] bg-[var(--ui-warn-bg)] px-2 py-1 font-mono text-[10px] text-[var(--ui-warn-ink)]">
              Una revisión omitida necesita justificación escrita.
            </p>
          )}
        </section>

        <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex flex-1 items-center gap-2 text-sm font-black tracking-wide text-[var(--ui-text)] uppercase"><AlertTriangle className="size-4 text-[var(--ui-mute)]" /> Incidentes (persisten en este navegador)</h2>
            <span className="font-mono text-[10px] text-[var(--ui-mute)] uppercase">{incidentes.length}/50</span>
            <button type="button" disabled={incidentes.length === 0} onClick={async () => { if (await confirmar({ title: '¿Vaciar la bitácora?', description: 'Se borran los incidentes de esta sesión de navegador. No afecta a OBS.', confirmLabel: 'Vaciar', danger: true })) limpiarIncidentes() }} className="rounded border border-[var(--ui-border)] px-2 py-1 font-mono text-[10px] font-black uppercase text-[var(--ui-dim)] disabled:opacity-40">Vaciar</button>
          </div>
          {incidentes.length === 0 ? (
            <p className="mt-2 font-mono text-[10px] text-[var(--ui-mute)] uppercase">Sin incidentes registrados en este navegador.</p>
          ) : (
            <ul className="mt-2 flex max-h-48 flex-col gap-1 overflow-y-auto">
              {incidentes.map((incidente, indice) => (
                <li key={`${incidente.at}-${indice}`} className="rounded border border-[var(--ui-border)] bg-[var(--ui-surface-2)] px-2 py-1 font-mono text-[10px] text-[var(--ui-dim)]">
                  <span className="text-[var(--ui-mute)]">{new Date(incidente.at).toLocaleTimeString()}</span> · {incidente.origen} · {incidente.detalle}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
