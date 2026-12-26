import { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function PatrociniosCard() {
  const [visible, setVisible] = useState(true)
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'guardando' | 'error'>('cargando')
  const [aviso, setAviso] = useState('')

  const consultar = async () => {
    try {
      const respuesta = await fetch('/api/hud')
      if (!respuesta.ok) throw new Error()
      const datos = await respuesta.json()
      setVisible(datos.patroVisible !== false)
      setEstado('listo')
    } catch {
      setEstado('error')
    }
  }

  useEffect(() => {
    void consultar()
    const t = window.setInterval(() => { void consultar() }, 4000)
    return () => window.clearInterval(t)
  }, [])

  const cambiar = async (nuevo: boolean) => {
    setEstado('guardando')
    setAviso('')
    try {
      const respuesta = await fetch('/api/hud/patrocinios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visible: nuevo }),
      })
      const datos = await respuesta.json()
      if (!datos.ok) throw new Error()
      setVisible(nuevo)
      setEstado('listo')
    } catch {
      setEstado('error')
      setAviso('No se pudo cambiar. Revisa la API local.')
    }
  }

  return (
    <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3.5">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]">
          {visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
        </div>
        <div className="flex-1">
          <h2 className="text-sm font-black tracking-wide text-[var(--ui-text)] uppercase">Patrocinadores</h2>
          <p className="font-mono text-[10px] tracking-wider text-[var(--ui-mute)] uppercase">
            {estado === 'cargando' ? 'consultando…' : visible ? 'visibles en el HUD' : 'ocultos · la lista se conserva'}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button
          disabled={estado === 'guardando' || visible}
          onClick={() => void cambiar(true)}
          className="h-11 rounded-md bg-[var(--ui-accent)] text-[11px] font-black tracking-widest text-[var(--ui-accent-ink)] uppercase hover:brightness-110"
        >
          Mostrar
        </Button>
        <Button
          variant="outline"
          disabled={estado === 'guardando' || !visible}
          onClick={() => void cambiar(false)}
          className="h-11 rounded-md border-[var(--ui-border-strong)] bg-[var(--ui-surface-2)] text-[11px] font-black tracking-widest text-[var(--ui-text)] uppercase hover:bg-[var(--ui-surface-3)]"
        >
          Ocultar
        </Button>
      </div>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-mute)] uppercase">
        Se aplica al HUD en unos segundos. En la sección Equipos se editan nombre, logo y rotación.
      </p>
      {aviso && <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--ui-dim)]">{aviso}</p>}
    </section>
  )
}

/* ──────────────────────────── Equipos y enfrentamiento ──────────────────────────── */

