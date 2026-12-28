import type { Rasgos } from './rasgos'

// Los momentos del nudo cuadrado a dos manos que la cámara puede reconocer. No ve
// el hilo: reconoce qué hacen las manos y dice qué cambiar. Los textos están
// escritos para quien lleva el cabo corto con la derecha.

/** Qué dibujar sobre el video para señalar la corrección. */
export type Senal =
  | { tipo: 'yemas'; mano: 'corto' | 'largo' }
  | { tipo: 'mover'; mano: 'corto' | 'largo'; hacia: 'otra' | 'afuera' | 'mi' | 'lejos' }

export interface Condicion {
  /** Lo que se busca, en pocas palabras. */
  busca: string
  /** true o false si se pudo medir; null si no. */
  cumple: (r: Rasgos) => boolean | null
  corrige: string
  /** Una corrección más precisa cuando se reconoce el error. */
  error?: { es: (r: Rasgos) => boolean; corrige: string }
  senal: Senal
}

export interface Hito {
  id: string
  /** A qué lazada pertenece; 0 es la posición inicial. */
  lazada: number
  /** Paso de la ficha y qué parte de su animación lo muestra (fracciones del paso). */
  paso: string
  tramo: [number, number]
  indicacion: string
  /** Lo que la cámara no puede comprobar y la persona tiene que mirar. */
  mira?: string
  condiciones: Condicion[]
  /** Cumplirlo demuestra que los anteriores de su lazada ya se hicieron, aunque la cámara no los haya visto. */
  prueba?: boolean
}

/** Yemas juntas o abiertas, en palmas. Entre los dos valores no se dice nada. */
export const CERRADA = 0.3
export const ABIERTA = 0.5

const si = (v: number | null, f: (v: number) => boolean) => (v === null ? null : f(v))

const pinzaCorto: Condicion = {
  busca: 'Yemas derechas juntas',
  cumple: (r) => si(r.pinzaCorto, (v) => v <= CERRADA),
  corrige: 'Junta las yemas del pulgar y el índice derechos sobre el cabo corto.',
  senal: { tipo: 'yemas', mano: 'corto' },
}
const pinzaLargo: Condicion = {
  busca: 'Yemas izquierdas juntas',
  cumple: (r) => si(r.pinzaLargo, (v) => v <= CERRADA),
  corrige: 'Junta las yemas del pulgar y el índice izquierdos sobre el cabo corto.',
  senal: { tipo: 'yemas', mano: 'largo' },
}
const abreLargo: Condicion = {
  busca: 'Yemas izquierdas abiertas',
  cumple: (r) => si(r.pinzaLargo, (v) => v >= ABIERTA),
  corrige: 'Abre más el pulgar y el índice izquierdos.',
  senal: { tipo: 'yemas', mano: 'largo' },
}
const sueltaCorto: Condicion = {
  busca: 'Yemas derechas abiertas',
  cumple: (r) => si(r.pinzaCorto, (v) => v >= ABIERTA),
  corrige: 'Abre el pulgar y el índice derechos para soltar el cabo.',
  senal: { tipo: 'yemas', mano: 'corto' },
}
const cerca = (max: number): Condicion => ({
  busca: 'Manos cerca',
  cumple: (r) => si(r.separacion, (v) => v <= max),
  corrige: 'Acerca más las manos.',
  senal: { tipo: 'mover', mano: 'corto', hacia: 'otra' },
})
const cadaUnaDeSuLado = (min: number): Condicion => ({
  busca: 'Cada mano de su lado',
  cumple: (r) => si(r.deSuLado, (v) => v >= min),
  corrige: 'Separa las manos: la derecha a la derecha y la izquierda a la izquierda.',
  senal: { tipo: 'mover', mano: 'corto', hacia: 'afuera' },
})

/** Dirección de la mano que lleva el corto: 1 hacia quien anuda, −1 alejándose. */
type Direccion = 1 | -1

const cruza = (d: Direccion): Condicion => ({
  busca: d === 1 ? 'Mano derecha hacia ti' : 'Mano derecha lejos de ti',
  cumple: (r) => si(r.haciaMi, (v) => v * d >= (d === 1 ? 0.35 : 0.15)),
  corrige: d === 1 ? 'Trae la mano derecha más hacia ti que la izquierda.' : 'Lleva la mano derecha más lejos de ti que la izquierda.',
  senal: { tipo: 'mover', mano: 'corto', hacia: d === 1 ? 'mi' : 'lejos' },
})

const tira = (d: Direccion, primera: boolean): Condicion => ({
  busca: d === 1 ? 'Derecha hacia ti, izquierda lejos' : 'Derecha lejos, izquierda hacia ti',
  cumple: (r) => si(r.haciaMi, (v) => v * d >= 0.9),
  corrige: d === 1 ? 'Separa más: la derecha hacia ti y la izquierda alejándose.' : 'Separa más: la derecha alejándose y la izquierda hacia ti.',
  error: {
    es: (r) => r.haciaMi !== null && r.haciaMi * d <= -0.5,
    corrige: primera
      ? 'Estás tirando al revés: la derecha viene hacia ti y la izquierda se aleja. Así la lazada queda plana.'
      : `Estás tirando para el mismo lado que en la lazada anterior y puede quedar un nudo de abuela. Ahora la derecha ${d === 1 ? 'viene hacia ti y la izquierda se aleja' : 'se aleja y la izquierda viene hacia ti'}.`,
  },
  senal: { tipo: 'mover', mano: 'corto', hacia: d === 1 ? 'mi' : 'lejos' },
})

/** Las tres partes de una lazada. En la tercera, las tres están en un solo paso de la ficha. */
function lazada(n: 1 | 2 | 3): Hito[] {
  const d: Direccion = n === 2 ? -1 : 1
  const dedo = n === 2 ? 'pulgar' : 'índice'
  const id = (s: string) => `l${n}-${s}`
  // Fracción de cada parte: en la tercera se cuentan desde el comienzo del paso entero.
  const en = (parte: 'asa' | 'pasar' | 'ajustar', a: number, b: number): Pick<Hito, 'lazada' | 'paso' | 'tramo'> => {
    if (n !== 3) return { lazada: n, paso: `lazada-${n}-${parte}`, tramo: [a, b] }
    const [x, y] = { asa: [0, 0.38], pasar: [0.38, 0.79], ajustar: [0.79, 1] }[parte]
    return { lazada: n, paso: 'lazada-3', tramo: [x + (y - x) * a, x + (y - x) * b] }
  }
  // Desde la segunda, el asa empieza por descruzar las manos.
  const [desc, entra] = n === 1 ? [0, 0.4] : [0.5, 0.75]
  return [
    ...(n === 1
      ? []
      : [{
          id: id('descruza'),
          ...en('asa', 0, desc),
          indicacion: `Descruza las manos y prepara el ${dedo} izquierdo.`,
          mira: n === 2 ? 'El cabo largo ahora pasa por fuera del pulgar izquierdo.' : 'El cabo largo vuelve a pasar sobre el índice izquierdo.',
          condiciones: [cadaUnaDeSuLado(1.1)],
        }]),
    {
      id: id('entra'),
      ...en('asa', desc, entra),
      indicacion: `Con el ${dedo} izquierdo, empuja el cabo largo hacia la derecha.`,
      mira: `El ${dedo} entra por debajo del cabo largo.`,
      condiciones: [cerca(1.3)],
    },
    {
      id: id('cruza'),
      ...en('asa', entra, 1),
      indicacion: d === 1 ? 'Con la derecha, trae el cabo corto hacia ti por encima del largo.' : 'Con la derecha, lleva el cabo corto lejos de ti por encima del largo.',
      mira: 'Donde se cruzan los cabos queda formada el asa.',
      condiciones: [cerca(1.3), cruza(d)],
      prueba: true,
    },
    {
      id: id('abre'),
      ...en('pasar', 0, 0.32),
      indicacion: `Saca el ${dedo} izquierdo del asa y abre las yemas para recibir el cabo corto.`,
      mira: 'El cabo largo sigue sujeto en el puño izquierdo.',
      condiciones: [abreLargo],
    },
    {
      id: id('recibe'),
      ...en('pasar', 0.25, 0.42),
      indicacion: 'Cierra las yemas izquierdas sobre el cabo corto.',
      condiciones: [cerca(1.05), pinzaLargo],
    },
    {
      id: id('suelta'),
      ...en('pasar', 0.4, 0.55),
      indicacion: 'Suelta el cabo corto con la derecha. La izquierda lo sostiene.',
      condiciones: [sueltaCorto],
      prueba: true,
    },
    {
      id: id('toma'),
      ...en('pasar', 0.5, 1),
      indicacion: 'Pasa la punta por dentro del asa y tómala del otro lado con la derecha.',
      mira: 'La punta sale por el otro lado del asa. Las manos se tapan un momento: es normal.',
      condiciones: [cerca(1.6), pinzaCorto],
    },
    {
      id: id('ajusta'),
      ...en('ajustar', 0, 1),
      indicacion: d === 1 ? 'Ajusta: la derecha hacia ti, la izquierda se aleja.' : 'Ajusta al revés que antes: la derecha se aleja, la izquierda hacia ti.',
      mira: 'Tensión pareja, en horizontal, hasta que la lazada se apoye plana.',
      condiciones: [tira(d, n === 1)],
      prueba: true,
    },
  ]
}

export const HITOS_DOS_MANOS: Hito[] = [
  {
    id: 'posicion',
    lazada: 0,
    paso: 'posicion',
    tramo: [0, 1],
    indicacion: 'Toma el cabo corto con la derecha y guarda el largo en el puño izquierdo.',
    mira: 'El medio, el anular y el meñique izquierdos sostienen el cabo largo; el pulgar y el índice quedan libres.',
    condiciones: [cadaUnaDeSuLado(1), pinzaCorto],
  },
  ...lazada(1),
  ...lazada(2),
  ...lazada(3),
]

/** Cambia derecha por izquierda en los textos, para quien sutura con la izquierda. */
const invertirLados = (s: string) =>
  s.replace(/derech|izquierd|Derech|Izquierd/g, (x) => ({ derech: 'izquierd', izquierd: 'derech', Derech: 'Izquierd', Izquierd: 'Derech' })[x]!)

const GUIAS: Record<string, Hito[]> = { 'mano-dos-manos': HITOS_DOS_MANOS }

/** Los momentos de una técnica, o null si todavía no tiene guía con cámara. */
export function guiaDe(tecnica: string, zurda: boolean): Hito[] | null {
  const g = GUIAS[tecnica] ?? null
  if (!g || !zurda) return g
  return g.map((h) => ({
    ...h,
    indicacion: invertirLados(h.indicacion),
    mira: h.mira && invertirLados(h.mira),
    condiciones: h.condiciones.map((c) => ({
      ...c,
      busca: invertirLados(c.busca),
      corrige: invertirLados(c.corrige),
      error: c.error && { ...c.error, corrige: invertirLados(c.error.corrige) },
    })),
  }))
}
