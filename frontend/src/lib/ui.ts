/** Estilos y utilidades de interfaz compartidos. */

export const CAMPO =
  'h-10 w-full rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-input)] px-3 text-sm text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-mute)] focus:border-[var(--ui-accent)]'

export const esVideo = (url: string) => /\.(mp4|webm|ogv|ogg)(\?.*)?$/i.test(url)


export const shortName = (scene: string) => scene.replace(/^OBS FOX\s\|\s?/, '')
