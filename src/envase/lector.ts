import type { Foto, LineaLeida } from './ocr'

export interface Avance {
  fase: 'descarga' | 'lectura'
  /** De 0 a 1. */
  parte: number
}

export type Mensaje =
  | ({ tipo: 'avance' } & Avance)
  | { tipo: 'listo'; lineas: LineaLeida[] }
  | { tipo: 'error'; detalle: string }

/** Lee el texto de una foto sin que salga del dispositivo. El mismo lector sirve para varias fotos, de a una. */
export function crearLector() {
  let trabajador: Worker | null = null
  let rechazar: ((e: Error) => void) | null = null
  return {
    leer(foto: Foto, avance: (a: Avance) => void): Promise<LineaLeida[]> {
      trabajador ??= new Worker(new URL('./lector.worker.ts', import.meta.url), { type: 'module' })
      const w = trabajador
      return new Promise((resolver, rechazo) => {
        rechazar = rechazo
        w.onmessage = ({ data }: MessageEvent<Mensaje>) => {
          if (data.tipo === 'avance') avance(data)
          else if (data.tipo === 'listo') resolver(data.lineas)
          else rechazo(new Error(data.detalle))
        }
        w.onerror = (e) => {
          trabajador?.terminate()
          trabajador = null
          rechazo(new Error(e.message || 'No se pudo abrir el lector'))
        }
        const base = new URL(`${import.meta.env.BASE_URL}modelos/lectura/`, document.baseURI).href
        w.postMessage({ foto: { data: foto.data, width: foto.width, height: foto.height }, base })
      })
    },
    cerrar() {
      trabajador?.terminate()
      trabajador = null
      rechazar?.(new Error('cerrado'))
    },
  }
}
