import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Hito } from './guiaDosManos'
import { mirarManos } from './manos'
import { cuadrar, type ManoVista } from './rasgos'
import { Seguidor, type EstadoGuia } from './seguidor'

export type FaseGuia = 'cargando' | 'error' | 'lista'

/** La guía en marcha: une la cámara con el seguidor. Se actualiza varias veces por segundo, así que cada parte de la pantalla lee solo lo suyo. */
export class GuiaViva {
  readonly hitos: Hito[]
  fase: FaseGuia = 'cargando'
  /** Tamaño del video, para dibujar encima. */
  ancho = 16
  alto = 9
  private seguidor: Seguidor
  private zurda: boolean
  private oyentes = new Set<() => void>()

  constructor(hitos: Hito[], zurda: boolean) {
    this.hitos = hitos
    this.zurda = zurda
    this.seguidor = new Seguidor(hitos, zurda)
  }

  get estado(): EstadoGuia {
    return this.seguidor.estado
  }

  suscribir = (f: () => void) => {
    this.oyentes.add(f)
    return () => this.oyentes.delete(f)
  }
  private avisar() {
    this.oyentes.forEach((f) => f())
  }

  mirar(video: HTMLVideoElement): () => void {
    return mirarManos(
      video,
      90,
      (r, ahora) => {
        this.fase = 'lista'
        this.ancho = video.videoWidth
        this.alto = video.videoHeight
        const aspecto = this.ancho / this.alto
        const vistas = r.landmarks.map((p, k): ManoVista => ({
          puntos: cuadrar(p, aspecto),
          lado: r.handedness[k][0].categoryName === 'Right' ? 'der' : 'izq',
          seguridad: r.handedness[k][0].score,
        }))
        this.seguidor.ver(vistas, ahora)
        this.avisar()
      },
      () => {
        this.fase = 'error'
        this.avisar()
      },
    )
  }

  seguir = () => {
    this.seguidor.seguir(performance.now())
    this.avisar()
  }
  volver = () => {
    this.seguidor.ir(Math.max(0, this.estado.i - 1), performance.now())
    this.avisar()
  }
  repetir = () => {
    this.seguidor = new Seguidor(this.hitos, this.zurda)
    this.avisar()
  }
}

/** Lee una parte del estado; solo redibuja cuando esa parte cambia. */
export function useGuia<T>(g: GuiaViva, leer: (g: GuiaViva) => T): T {
  return useSyncExternalStore(g.suscribir, () => leer(g))
}

/** Crea la guía mientras `hitos` no sea null, y la conecta al video. */
export function useGuiaViva(video: HTMLVideoElement | null, hitos: Hito[] | null, zurda: boolean): GuiaViva | null {
  const [guia, setGuia] = useState<GuiaViva | null>(null)
  useEffect(() => {
    if (!video || !hitos) return
    const g = new GuiaViva(hitos, zurda)
    const parar = g.mirar(video)
    setGuia(g)
    return () => {
      parar()
      setGuia(null)
    }
  }, [video, hitos, zurda])
  return guia
}
