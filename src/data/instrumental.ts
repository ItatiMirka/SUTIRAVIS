import type { FichaInstrumento, ModeloInstrumento } from '../content/schema'

/** Qué hace el control de apertura en cada familia de instrumento (null: no se mueve). */
export const MOVIMIENTO: Record<ModeloInstrumento['tipo'], string | null> = {
  anillas: 'Abrir y cerrar',
  pinza: 'Apretar y soltar',
  resorte: 'Apretar y soltar',
  bisturi: 'Montar y retirar la hoja',
  separador: null,
  mango: null,
  forceps: 'Abrir y cerrar',
  jeringa: 'Empujar el émbolo',
  canula: null,
  bloque: null,
  especulo: 'Abrir y cerrar',
  cono: null,
  pistola: 'Abrir y cerrar',
  obstetrico: 'Abrir y cerrar',
  marco: 'Abrir y cerrar',
  muelle: 'Abrir y cerrar',
  martillo: null,
  sierra: null,
  laparoscopico: 'Abrir y cerrar',
  endoscopia: null,
  sonda: null,
  'via-aerea': null,
  aparato: null,
  tubo: null,
  pieza: null,
}

/** Apertura con la que se muestra cada familia al abrir la ficha (0 cerrado, 1 abierto). */
export const APERTURA_INICIAL: Record<ModeloInstrumento['tipo'], number> = {
  anillas: 0.45,
  pinza: 1,
  resorte: 1,
  bisturi: 0,
  separador: 0,
  mango: 0,
  forceps: 0.5,
  jeringa: 0,
  canula: 0,
  bloque: 0,
  especulo: 0.6,
  cono: 0,
  pistola: 1,
  obstetrico: 0.2,
  marco: 0.6,
  muelle: 0.6,
  martillo: 0,
  sierra: 0,
  laparoscopico: 0.5,
  endoscopia: 0,
  sonda: 0,
  'via-aerea': 0,
  aparato: 0,
  tubo: 0,
  pieza: 0,
}

/** Formas que se mueven de otra manera que el resto de su familia: qué hace el control y dónde arranca. */
const POR_FORMA: Record<string, [string | null, number]> = {
  'laparoscopico:gancho': [null, 0],
  'endoscopia:veress': ['Retraer el estilete', 0],
  'endoscopia:trocar': ['Retirar el obturador', 0],
  'endoscopia:cistoscopio': ['Retirar la óptica', 0],
  'sonda:foley': ['Inflar el globo', 1],
  'via-aerea:macintosh': ['Desplegar la hoja', 1],
  'via-aerea:traqueostomia': ['Retirar el obturador', 0.35],
  'aparato:grapadora': ['Apretar y soltar', 1],
  'aparato:anoscopio': ['Retirar el obturador', 0],
  'aparato:humby': ['Separar el rodillo de la hoja', 0.3],
  'marco:osullivan': [null, 0],
  'via-aerea:miller': ['Desplegar la hoja', 1],
  'tubo:jackson-pratt': ['Comprimir la pera', 0],
  'tubo:endotraqueal': ['Inflar el balón', 1],
  'tubo:mascarilla-laringea': ['Inflar el borde', 1],
  'tubo:fogarty': ['Inflar el globo', 1],
  'pieza:mathieu': ['Abrir y cerrar', 0.6],
  'pieza:clamp-umbilical': ['Abrir y cerrar', 0.7],
  'pieza:ameu': ['Tirar del émbolo', 0.45],
  'pieza:grapa-dique': ['Tensar la grapa', 0],
  'pieza:portagrapas': ['Apretar y soltar', 0.3],
  'pieza:perforador-dique': ['Abrir y cerrar', 0.8],
  'pieza:tofflemire': ['Ajustar la banda', 0],
  'aparato:calibre': ['Abrir y cerrar', 0.5],
}
const claveDe = (m: ModeloInstrumento) => `${m.tipo}:${'forma' in m ? m.forma : 'punta' in m ? m.punta : ''}`

/** Qué hace el control de apertura en un instrumento; null si no se mueve. */
export function movimientoDe(m: ModeloInstrumento): string | null {
  const propio = POR_FORMA[claveDe(m)]
  return propio ? propio[0] : MOVIMIENTO[m.tipo]
}

/** Apertura con la que se muestra un instrumento al abrir la ficha. */
export function aperturaInicialDe(m: ModeloInstrumento): number {
  return (POR_FORMA[claveDe(m)] ?? [null, APERTURA_INICIAL[m.tipo]])[1]
}

/** Partes que conviene ver de cerca, de la más a la menos característica. */
const PARTES_DE_CERCA = ['punta-trabajo', 'espejo', 'cuchara', 'cabeza', 'bola', 'filos', 'extremo-punta', 'oliva', 'hoja', 'puntas', 'punta', 'diente', 'extremo-romo', 'mandibulas', 'bocados', 'dientes', 'ventana']

/** Ancla de la punta de trabajo de un instrumento, para acercar la cámara; null si no tiene. */
export function anclaDeCerca(ficha: FichaInstrumento): string | null {
  return PARTES_DE_CERCA.find((id) => ficha.partes.some((p) => p.ancla === id)) ?? null
}
