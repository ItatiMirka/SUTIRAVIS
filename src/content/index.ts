import { z } from 'zod'
import { CasoPrueba, Envase, Evaluador, FichaAguja, FichaHilo, FichaInstrumento, FichaTecnica, Fuente, LexicoEnvases, Rubrica } from './schema'
import agujasJson from './agujas.json'
import envasesJson from './envases.json'
import fuentesJson from './fuentes.json'
import hilosJson from './hilos.json'
import evaluadorJson from './evaluador.json'
import casosJson from './evaluador-casos.json'
import instrumentosJson from './instrumentos.json'
import tecnicasJson from './tecnicas.json'
import rubricaJson from './rubrica.json'
import lexicoJson from './lexico-envases.json'

// El contenido se valida al cargar: un dato mal escrito rompe la
// compilación y las pruebas, en vez de llegar a los estudiantes.
export const agujas = z.array(FichaAguja).parse(agujasJson)
export const envases = z.array(Envase).parse(envasesJson)
export const fuentes = z.array(Fuente).parse(fuentesJson)
export const hilos = z.array(FichaHilo).parse(hilosJson)
export const evaluador = Evaluador.parse(evaluadorJson)
/** Casos de prueba del evaluador: también se muestran en la web para revisarlos. */
export const casosEvaluador = z.array(CasoPrueba).parse(casosJson)
export const instrumentos = z.array(FichaInstrumento).parse(instrumentosJson)
export const tecnicas = z.array(FichaTecnica).parse(tecnicasJson)
/** Las que se practican: sin los errores que solo se muestran para reconocerlos. */
export const practicables = tecnicas.filter((t) => !t.esError)
/** Las técnicas de una lista, agrupadas por tipo y en el orden en que se muestran. */
export const porTipo = (lista: FichaTecnica[]) => FichaTecnica.shape.tipo.options.map((tipo) => ({ tipo, items: lista.filter((t) => t.tipo === tipo) }))
/** Criterios de autoevaluación de la práctica con cámara. */
export const rubrica = Rubrica.parse(rubricaJson)
/** Marcas y materiales que la web sabe reconocer en la foto de un envase. */
export const lexicoEnvases = LexicoEnvases.parse(lexicoJson)

const porId = new Map(fuentes.map((f) => [f.id, f]))

/** Fuentes citadas por una ficha, en el orden en que las cita. */
export function fuentesDe(ids: string[]): Fuente[] {
  return ids.map((id) => {
    const f = porId.get(id)
    if (!f) throw new Error(`Fuente desconocida: ${id}`)
    return f
  })
}

/**
 * Dirección de una imagen de Wikimedia Commons, al ancho pedido.
 * En la vista previa dentro de Claude no se pueden cargar imágenes de otros
 * sitios: con VITE_FOTOS_LOCALES=1 se usan copias que viajan con la página.
 */
export function urlCommons(archivo: string, ancho: number): string {
  if (import.meta.env.VITE_FOTOS_LOCALES === '1') return `${import.meta.env.BASE_URL}fotos/${nombreLocal(archivo)}.jpg`
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(archivo)}?width=${ancho}`
}

/** Nombre de archivo seguro para la copia local de una foto. */
export function nombreLocal(archivo: string): string {
  return archivo.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
}
