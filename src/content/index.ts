import { z } from 'zod'
import { Envase, FichaAguja, Fuente } from './schema'
import agujasJson from './agujas.json'
import envasesJson from './envases.json'
import fuentesJson from './fuentes.json'

// El contenido se valida al cargar: un dato mal escrito rompe la
// compilación y las pruebas, en vez de llegar a los estudiantes.
export const agujas = z.array(FichaAguja).parse(agujasJson)
export const envases = z.array(Envase).parse(envasesJson)
export const fuentes = z.array(Fuente).parse(fuentesJson)

const porId = new Map(fuentes.map((f) => [f.id, f]))

/** Fuentes citadas por una ficha, en el orden en que las cita. */
export function fuentesDe(ids: string[]): Fuente[] {
  return ids.map((id) => {
    const f = porId.get(id)
    if (!f) throw new Error(`Fuente desconocida: ${id}`)
    return f
  })
}

/** Dirección de una imagen de Wikimedia Commons, al ancho pedido. */
export function urlCommons(archivo: string, ancho: number): string {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(archivo)}?width=${ancho}`
}
