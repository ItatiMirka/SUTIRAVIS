import type { Dias, FichaHilo } from './schema'
import { NOMBRE_ESTRUCTURA, NOMBRE_NIVEL } from './schema'

export const diasTexto = (d: Dias | null) =>
  d === null ? '—' : d.min === d.max ? `${d.min} días` : `${d.min} a ${d.max} días`

const DEGRADACION: Record<FichaHilo['degradacion'], string> = {
  proteolisis: 'Proteólisis: lo digieren las enzimas del tejido',
  hidrolisis: 'Hidrólisis: el agua lo descompone',
  encapsulacion: 'No se absorbe: el tejido lo encapsula',
}

/** Filas de propiedades de un hilo, en el orden en que se muestran en la ficha y en el comparador. */
export const PROPIEDADES: { etiqueta: string; valor: (h: FichaHilo) => string }[] = [
  { etiqueta: 'Tipo', valor: (h) => (h.absorbible ? 'Absorbible' : 'No absorbible') },
  { etiqueta: 'Origen', valor: (h) => (h.origen === 'natural' ? 'Natural' : 'Sintético') },
  { etiqueta: 'Estructura', valor: (h) => NOMBRE_ESTRUCTURA[h.estructura] },
  { etiqueta: 'Composición', valor: (h) => h.composicion },
  { etiqueta: 'Color habitual', valor: (h) => h.color.nombre },
  { etiqueta: 'Cómo desaparece', valor: (h) => DEGRADACION[h.degradacion] },
  { etiqueta: 'Pierde la mitad de la fuerza', valor: (h) => h.resistenciaTexto ?? diasTexto(h.mitadFuerzaDias) },
  { etiqueta: 'Pierde toda la fuerza', valor: (h) => (h.absorbible ? diasTexto(h.sinFuerzaDias) : '—') },
  { etiqueta: 'Absorción completa', valor: (h) => (h.absorbible ? diasTexto(h.absorcionDias) : 'No se absorbe') },
  { etiqueta: 'Reacción en el tejido', valor: (h) => NOMBRE_NIVEL[h.reaccionTisular] },
  { etiqueta: 'Seguridad del nudo', valor: (h) => (h.seguridadNudo ? NOMBRE_NIVEL[h.seguridadNudo] : '—') },
  { etiqueta: 'Memoria', valor: (h) => (h.memoria ? NOMBRE_NIVEL[h.memoria] : '—') },
  { etiqueta: 'Manejo', valor: (h) => h.manejo },
]

/** Una medida en milímetros, con un decimal. */
export const formatoMm = (mm: number) => `${mm.toFixed(1).replace('.', ',')} mm`
