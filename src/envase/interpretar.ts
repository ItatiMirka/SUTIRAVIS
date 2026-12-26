import { hilos, lexicoEnvases } from '../content'
import type { Forma, Punta } from '../content/schema'

/** Una línea de texto encontrada en la foto. La caja se mide con el envase derecho, en porcentaje del lado mayor de la foto. */
export interface Linea {
  texto: string
  confianza: number
  caja: { x: number; y: number; ancho: number; alto: number }
}

export const CAMPOS = [
  'marca', 'hilo', 'fabricante', 'usp', 'metrico', 'largoHilo',
  'codigoAguja', 'largoAguja', 'curvatura', 'punta',
  'referencia', 'lote', 'fabricacion', 'caducidad', 'esterilizacion',
] as const
export type Campo = (typeof CAMPOS)[number]

export interface Dato {
  /**
   * hilo: id de hilos.json o, si no hay ficha, el nombre del material.
   * curvatura y punta: los valores de Forma y Punta. Fechas: AAAA-MM o AAAA-MM-DD.
   * Largos: el número, en cm (hilo) o en mm (aguja).
   */
  valor: string
  /** leido: está escrito en el envase. deducido: sale de otro dato, y hay que comprobarlo. */
  origen: 'leido' | 'deducido'
  /** De qué líneas salió, para señalarlas en la foto. */
  lineas: number[]
  nota?: string
}

export interface Lectura {
  datos: Partial<Record<Campo, Dato>>
  /** Contradicciones y advertencias que la persona debe mirar en el envase. */
  avisos: string[]
}

/** Calibre USP y su equivalente métrico (décimas de mm). El catgut usa otra columna. */
const METRICO_SINTETICO: Record<string, number> = {
  '11-0': 0.1, '10-0': 0.2, '9-0': 0.3, '8-0': 0.4, '7-0': 0.5, '6-0': 0.7, '5-0': 1, '4-0': 1.5,
  '3-0': 2, '2-0': 3, '0': 3.5, '1': 4, '2': 5, '3': 6, '4': 6, '5': 7,
}
const METRICO_COLAGENO: Record<string, number> = {
  '9-0': 0.4, '8-0': 0.5, '7-0': 0.7, '6-0': 1, '5-0': 1.5, '4-0': 2, '3-0': 3, '2-0': 3.5, '0': 4, '1': 5, '2': 6, '3': 7, '4': 8,
}
const VALORES_METRICOS = [...new Set(Object.values({ ...METRICO_SINTETICO }))]
export const CALIBRES_USP = Object.keys(METRICO_SINTETICO).sort((a, b) => METRICO_SINTETICO[a] - METRICO_SINTETICO[b] || Number(a) - Number(b))

const esCatgut = (hilo?: string) => hilo?.startsWith('catgut') ?? false

/** El calibre métrico que corresponde a uno USP, según el hilo sea catgut o no. */
export function metricoDe(usp: string, hilo?: string): number | undefined {
  return (esCatgut(hilo) ? METRICO_COLAGENO : METRICO_SINTETICO)[usp]
}

/** Mayúsculas, sin tildes ni signos raros, con punto decimal. */
export function normalizar(t: string): string {
  return t
    .replace(/½/g, ' 1/2 ').replace(/¼/g, ' 1/4 ').replace(/⅜/g, ' 3/8 ').replace(/⅝/g, ' 5/8 ')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[‐-―−]/g, '-')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s+/g, ' ')
    .trim()
}

function distancia(a: string, b: string): number {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i]
    for (let j = 1; j <= b.length; j++) {
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    fila = nueva
  }
  return fila[b.length]
}

/** Palabras que el léxico ya conoce: bien escritas, no son una versión mal leída de otra (ETHICON no es ETHILON). */
const CONOCIDAS = new Set(
  [...lexicoEnvases.marcas, ...lexicoEnvases.materiales, ...lexicoEnvases.fabricantes].flatMap((e) => e.textos).flatMap((x) => x.split(' ')),
)

/** ¿Aparece `buscado` como palabra? En palabras largas se tolera una letra mal leída. */
function contiene(texto: string, buscado: string): 'exacto' | 'parecido' | null {
  const limpio = buscado.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (new RegExp(`(?<![A-Z])${limpio}(?![A-Z])`).test(texto)) return 'exacto'
  // El lector a veces pega palabras: «COATEDVICRYL». Solo se acepta en palabras largas.
  if (buscado.length >= 6 && texto.includes(buscado)) return 'exacto'
  if (buscado.length < 6 || buscado.includes(' ')) return null
  return texto.split(/[^A-Z0-9-]+/).some((p) => !CONOCIDAS.has(p) && Math.abs(p.length - buscado.length) <= 1 && distancia(p, buscado) === 1) ? 'parecido' : null
}

/** Busca en todas las líneas la primera entrada de la lista; las lecturas exactas van antes que las parecidas. */
function buscarLexico<T extends { textos: string[] }>(lineas: string[], lista: T[]): { entrada: T; lineas: number[]; exacto: boolean } | null {
  for (const tipo of ['exacto', 'parecido'] as const) {
    for (const entrada of lista) {
      const halladas = lineas.flatMap((l, i) => (entrada.textos.some((t) => contiene(l, t) === tipo) ? [i] : []))
      if (halladas.length > 0) return { entrada, lineas: halladas, exacto: tipo === 'exacto' }
    }
  }
  return null
}

/** Líneas cercanas a `i`: primero las de su derecha en el mismo renglón, después las de abajo. */
function vecinas(lineas: Linea[], i: number): number[] {
  const c = lineas[i].caja
  const cx = c.x + c.ancho / 2
  return lineas
    .flatMap((l, j) => {
      if (j === i) return []
      const d = l.caja
      const solapeY = Math.min(c.y + c.alto, d.y + d.alto) - Math.max(c.y, d.y)
      const mismoRenglon = solapeY > 0.4 * Math.min(c.alto, d.alto)
      const hueco = d.x - (c.x + c.ancho)
      if (mismoRenglon && hueco > -c.ancho * 0.3 && hueco < 12) return [{ j, costo: Math.max(0, hueco) }]
      const bajo = d.y - (c.y + c.alto)
      const alineada = cx > d.x - 3 && cx < d.x + d.ancho + 3
      if (alineada && bajo > -c.alto * 0.4 && bajo < c.alto * 1.8) return [{ j, costo: 20 + bajo }]
      return []
    })
    .sort((a, b) => a.costo - b.costo)
    .map((v) => v.j)
}

/** Valor que sigue a una etiqueta («LOT», «REF»), en la misma línea o en la vecina. */
function trasEtiqueta(lineas: Linea[], t: string[], etiqueta: RegExp, valor: RegExp): { valor: string; lineas: number[] } | null {
  for (let i = 0; i < t.length; i++) {
    const m = etiqueta.exec(t[i])
    if (!m) continue
    const resto = t[i].slice(m.index + m[0].length).replace(/^[\s.:#\]|)]+/, '')
    const aqui = valor.exec(resto)
    if (aqui) return { valor: aqui[0], lineas: [i] }
    if (resto.length > 3) continue
    for (const j of vecinas(lineas, i)) {
      const v = valor.exec(t[j])
      if (v) return { valor: v[0], lineas: [i, j] }
    }
  }
  return null
}

interface Fecha { valor: string; linea: number; tipo: 'fabricacion' | 'caducidad' | null }

const ETIQUETA_CADUCIDAD = /EXP|CAD(?:UCIDAD|\b)|VENC|VTO|USE BY|VERW/
const ETIQUETA_FABRICACION = /MFG|MFD|MANUF|\bFAB\b|FABRICACION|ELAB|^\W?M[FG]?\W*$/

function buscarFechas(lineas: Linea[], t: string[]): Fecha[] {
  const fechas: Fecha[] = []
  const agregar = (linea: number, inicio: number, a: string, m: string, d?: string) => {
    if (Number(m) < 1 || Number(m) > 12 || (d && (Number(d) < 1 || Number(d) > 31))) return
    const valor = [a, m.padStart(2, '0'), ...(d ? [d.padStart(2, '0')] : [])].join('-')
    // La etiqueta puede estar antes en la línea, o en una línea cuya vecina es esta.
    const antes = t[linea].slice(0, inicio)
    const contexto = ETIQUETA_CADUCIDAD.test(antes) || ETIQUETA_FABRICACION.test(antes) ? antes : t.filter((x, i) => i !== linea && x.length < 24 && vecinas(lineas, i)[0] === linea).join(' ')
    const cad = contexto.search(ETIQUETA_CADUCIDAD)
    const fab = contexto.search(ETIQUETA_FABRICACION)
    // Con las dos etiquetas en la misma línea vale la última antes de la fecha.
    fechas.push({ valor, linea, tipo: cad < 0 && fab < 0 ? null : cad > fab ? 'caducidad' : 'fabricacion' })
  }
  t.forEach((x, i) => {
    let usado = x
    const cada = (re: RegExp, f: (m: RegExpExecArray) => void) => {
      for (const m of usado.matchAll(re)) f(m as RegExpExecArray)
      usado = usado.replace(re, (s) => '#'.repeat(s.length))
    }
    // El lector a veces convierte el reloj de arena en un número pegado a la fecha («82013-12»)
    // o pierde un guion: por eso no se exige que la fecha empiece separada.
    cada(/(20\d\d)\s?[-/. ]\s?(\d\d)\s?[-/. ]?\s?(\d\d)(?!\d)/g, (m) => agregar(i, m.index, m[1], m[2], m[3]))
    cada(/(?<!\d)(\d\d)\s?[-/. ]\s?(\d\d)\s?[-/. ]\s?(20\d\d)(?!\d)/g, (m) => agregar(i, m.index, m[3], m[2], m[1]))
    cada(/(20\d\d)\s?[-/.]\s?(\d\d)(?!\d)/g, (m) => agregar(i, m.index, m[1], m[2]))
    cada(/(?<!\d)(\d\d)\s?[-/. ]\s?(20\d\d)(?!\d)/g, (m) => agregar(i, m.index, m[2], m[1]))
    // «EXP:072028»: todo pegado solo vale con su etiqueta delante, porque también puede ser un lote.
    cada(/(?<=EXP\W{0,2}|MFG\W{0,2}|CAD\W{0,2}|^M)(\d\d)(20\d\d)(?!\d)/g, (m) => agregar(i, m.index, m[2], m[1]))
  })
  return fechas
}

/** Palabras de cada punta, de la más específica a la más general. */
const PUNTAS_TEXTO: [Punta, RegExp][] = [
  ['conica_cortante', /TAPER\s?-?CUT|CONICA CORTANTE/],
  ['cortante_reversa', /REVERSE\s?-?CUT|REV(?:ERSE)?\.? CUT|CORTANTE REVERS|REVERSO CORTANTE|CORTE REVERS|REVERSA CORTANTE/],
  ['cortante_convencional', /CONVENTIONAL CUT|CORTANTE CONVENCIONAL|CORTE CONVENCIONAL/],
  ['espatulada', /SPATULA|ESPATULA/],
  ['diamante', /DIAMOND POINT|PUNTA DIAMANTE|PUNTA DE DIAMANTE/],
  ['roma', /\bBLUNT|PUNTA ROMA|\bROMA\b/],
  ['conica', /TAPER\s?-?POINT|\bTAPER\b|ROUND\s?-?BOD|\bROUND\b|CONICA|\bREDONDA|CILINDRICA|AHUSADA/],
]

/** Códigos de aguja frecuentes: letras, a veces guion, y un número. */
const CODIGO_AGUJA = /^(?:CTX?B?|SH|MH|RB|UR|PS|PC|FSL?X?|FS|CP|KS|SC|ST|BV|BB|TF|KN|[CJMPVX]|HRT?|HS|DS|DSM[PS]|DR|DRT|GS|GR|CV|HRN|HRC|FR|SKS|TG|TE)(?:-?\d{1,2}[A-Z]?)?$|^[A-Z]{1,4}-\d{1,2}[A-Z]?$/

export function interpretar(lineas: Linea[]): Lectura {
  // «1/2 ⊙ 26 mm»: el símbolo de la punta queda como un 0 o una V, a veces pegado a los números.
  const t = lineas.map((l) => normalizar(l.texto).replace(/(1\/4|3\/8|1\/2|5\/8)\s?[0OQV]?\s?(\d{2}(?:\.\d)?)\s?MM(?![A-Z])/, '$1 $2 MM'))
  /** Alto de las letras: en un renglón atravesado, el lado corto. */
  const letra = (i: number) => Math.min(lineas[i].caja.alto, lineas[i].caja.ancho)
  const centro = (i: number) => ({ x: lineas[i].caja.x + lineas[i].caja.ancho / 2, y: lineas[i].caja.y + lineas[i].caja.alto / 2 })
  const separacion = (i: number, j: number) => Math.hypot(centro(i).x - centro(j).x, centro(i).y - centro(j).y)
  const datos: Lectura['datos'] = {}
  const avisos: string[] = []
  const leido = (valor: string, ls: number[], nota?: string): Dato => ({ valor, origen: 'leido', lineas: ls, nota })

  // Hilo: el material escrito manda; la marca lo confirma o lo deduce.
  const material = buscarLexico(t, lexicoEnvases.materiales)
  let marca = buscarLexico(t, lexicoEnvases.marcas)
  // Una marca leída a medias no pesa más que un material bien escrito que la contradice.
  if (marca && !marca.exacto && material?.exacto && marca.entrada.hilo !== material.entrada.hilo) marca = null
  if (marca) {
    datos.marca = leido(marca.entrada.nombre, marca.lineas)
    const conf = material !== null && (material.entrada.hilo === marca.entrada.hilo || `${material.entrada.hilo}-rapida` === marca.entrada.hilo)
    datos.hilo = {
      valor: marca.entrada.hilo ?? marca.entrada.material!,
      origen: conf ? 'leido' : 'deducido',
      lineas: conf ? material.lineas : marca.lineas,
      nota: conf ? undefined : `Por la marca ${marca.entrada.nombre}.`,
    }
    if (material && !conf && marca.entrada.hilo) {
      avisos.push('La marca y el material que leí no coinciden. Comprueba en el envase qué hilo es.')
    }
  } else if (material) {
    datos.hilo = leido(material.entrada.hilo, material.lineas)
  }
  const fabricante = buscarLexico(t, lexicoEnvases.fabricantes)
  if (fabricante) datos.fabricante = leido(fabricante.entrada.nombre, fabricante.lineas)
  const hilo = datos.hilo?.valor

  // Calibre métrico: va antes que el USP porque ayuda a elegirlo.
  const valorMetrico = (s: string): number | null => {
    const n = Number(s)
    if (VALORES_METRICOS.includes(n) && !/^0\d/.test(s)) return n
    // El punto decimal es pequeño y se pierde: «15» es 1.5 y «07» es 0.7.
    return /^\d\d$/.test(s) && VALORES_METRICOS.includes(n / 10) ? n / 10 : null
  }
  const UNIDAD_METRICA = /P[HN]?\.?\s?EUR|\bE\.?P\.?(?![A-Z])|(?<![A-Z])METRI[CEO]|DEC\s?\/?\s?MET/
  for (let i = 0; i < t.length && !datos.metrico; i++) {
    const u = UNIDAD_METRICA.exec(t[i])
    if (!u) continue
    const antes = /(\d{1,2}(?:\.\d)?)\s*\(?$/.exec(t[i].slice(0, u.index).trimEnd())
    const despues = /^\s*[:.]?\s*(\d(?:\.\d)?)(?![\d/-])/.exec(t[i].slice(u.index + u[0].length))
    let v = antes ? valorMetrico(antes[1]) : null
    if (v === null && despues) v = valorMetrico(despues[1])
    if (v !== null) datos.metrico = leido(String(v), [i])
    else {
      const j = lineas.findIndex((_, k) => /^\d{1,2}(\.\d)?$/.test(t[k]) && vecinas(lineas, k)[0] === i && valorMetrico(t[k]) !== null)
      if (j >= 0) datos.metrico = leido(String(valorMetrico(t[j])), [j, i])
    }
  }

  // Calibre USP. Entre varios candidatos gana el que concuerda con el métrico y, después, el más grande en la foto.
  const metrico = datos.metrico ? Number(datos.metrico.valor) : null
  const candidatos: { valor: string; linea: number; peso: number }[] = []
  t.forEach((x, i) => {
    const s = x.replace(/(\d)\s?([-/])\s?[OQD](?![A-Z])/g, '$1$20')
    for (const m of s.matchAll(/(?<![\d.\-/])(1[01]|[1-9])\s?[-/]\s?0(?![\d.\-/])/g)) candidatos.push({ valor: m[1] === '1' ? '0' : `${m[1]}-0`, linea: i, peso: 0 })
    const entero = /\bUSP\s*:?\s*([0-5])(?![\d.\-/])/.exec(s) ?? /(?<![\d.\-/])([0-5])\s*\(?USP\b/.exec(s)
    if (entero) candidatos.push({ valor: entero[1], linea: i, peso: 0 })
    // Un 0 o un 1 solo puede ser cualquier cosa: vale si el métrico lo confirma.
    else if (metrico !== null && /^[0-5O]$/.test(s) && metricoDe(s.replace('O', '0'), hilo) === metrico) candidatos.push({ valor: s.replace('O', '0'), linea: i, peso: 0 })
  })
  for (const c of candidatos) c.peso = letra(c.linea) + (metrico !== null && metricoDe(c.valor, hilo) === metrico ? 100 : 0)
  candidatos.sort((a, b) => b.peso - a.peso)
  if (candidatos.length > 0) {
    const { valor } = candidatos[0]
    datos.usp = leido(valor, [...new Set(candidatos.filter((c) => c.valor === valor).map((c) => c.linea))])
    const esperado = metricoDe(valor, hilo)
    if (metrico !== null && esperado !== undefined && esperado !== metrico) {
      avisos.push(`El calibre ${valor} suele ser ${coma(esperado)} en métrico, y leí ${coma(metrico)}. Uno de los dos puede estar mal leído.`)
    }
  } else if (metrico !== null) {
    const posibles = CALIBRES_USP.filter((u) => metricoDe(u, hilo) === metrico)
    if (posibles.length === 1) datos.usp = { valor: posibles[0], origen: 'deducido', lineas: datos.metrico!.lineas, nota: `Es el que corresponde al métrico ${coma(metrico)}.` }
  }
  if (datos.usp && !datos.metrico) {
    const m = metricoDe(datos.usp.valor, hilo)
    if (m !== undefined) datos.metrico = { valor: String(m), origen: 'deducido', lineas: datos.usp.lineas, nota: `Es el que corresponde a ${datos.usp.valor}.` }
  }

  // Largo del hilo, en cm.
  for (let i = 0; i < t.length && !datos.largoHilo; i++) {
    const m = /(?<![\d.])(\d{2,3})\s?C[MN]\b/.exec(t[i])
    if (m && Number(m[1]) >= 10 && Number(m[1]) <= 500) {
      const hebras = /(\d{1,2})\s?X\s?$/.exec(t[i].slice(0, m.index))
      datos.largoHilo = leido(m[1], [i], hebras ? `Trae ${hebras[1]} hebras de este largo.` : undefined)
    }
  }

  // Aguja: largo en mm, curvatura y punta.
  const FRACCION = /(?<![\d/.])(1\/4|3\/8|1\/2|5\/8)(?![\d/])/
  const conMm = t.flatMap((x, i) => {
    const m = /(?<![\d.])(\d{1,2}(?:\.\d{1,2})?)\s?MM(?![A-Z])/.exec(x)
    if (m && Number(m[1]) >= 3 && Number(m[1]) <= 90) return [{ i, v: Number(m[1]), fraccion: FRACCION.test(x), dudoso: false }]
    // «155 mm» es 15.5: no hay agujas tan largas, se perdió el punto.
    const largo = /(?<![\d.])(\d{2}5)\s?MM(?![A-Z])/.exec(x)
    return largo ? [{ i, v: Number(largo[1]) / 10, fraccion: FRACCION.test(x), dudoso: true }] : []
  })
  const aguja = conMm.find((c) => c.fraccion) ?? conMm[0]
  if (aguja) {
    datos.largoAguja = leido(String(aguja.v), [aguja.i])
    if (aguja.dudoso) Object.assign(datos.largoAguja, { origen: 'deducido', nota: 'No se ve bien el punto decimal.' })
  }
  const orden = aguja ? [aguja.i, ...vecinas(lineas, aguja.i), ...t.keys()] : [...t.keys()]
  for (const i of orden) {
    const m = FRACCION.exec(t[i])
    if (m) { datos.curvatura = leido(m[1] satisfies string as Forma, [i]); break }
  }
  if (!datos.curvatura) {
    const i = t.findIndex((x) => /\bSTRAIGHT\b|AGUJA RECTA|\bRECTA\b/.test(x))
    if (i >= 0) datos.curvatura = leido('recta', [i])
  }
  for (const [punta, re] of PUNTAS_TEXTO) {
    const i = t.findIndex((x) => re.test(x))
    if (i >= 0) { datos.punta = leido(punta, [i]); break }
  }
  if (!datos.punta) {
    const i = t.findIndex((x) => /\bCUTTING\b|\bCORTANTE\b/.test(x))
    if (i >= 0) avisos.push('El envase dice que la punta es cortante, pero no leí si es convencional o reversa. Mira el triángulo y elígela en la lista.')
  }
  // El código está cerca del largo de la aguja. Sin ese largo, solo se acepta uno con guion («X-20»), que no se confunde.
  const codigoAguja = t
    .flatMap((x, i) => {
      const palabra = x.split(' ').find((p) => CODIGO_AGUJA.test(p))
      const d = aguja ? separacion(i, aguja.i) : 0
      return palabra && x.length <= 14 && d < 15 && (aguja || /^[A-Z]{1,4}-\d{1,2}$/.test(x)) ? [{ palabra, i, d }] : []
    })
    .sort((p, q) => p.d - q.d)[0]
  if (codigoAguja) datos.codigoAguja = leido(codigoAguja.palabra, [codigoAguja.i])

  // Producto.
  // El lector suele pegar la etiqueta al valor («LOTAG8H») o perder su primera letra («[OT»).
  const ref =
    trasEtiqueta(lineas, t, /\bREF\b|^\W?RE[FRE]\W?$|\bCODE\b|\bCODIGO\b/, /^(?=[A-Z-]*\d)[A-Z0-9-]{3,14}/) ??
    trasEtiqueta(lineas, t, /REF(?=[A-Z]{0,4}\d{3})/, /^[A-Z0-9-]{3,14}/)
  if (ref) datos.referencia = leido(ref.valor, ref.lineas)
  // Sin las fechas, que a veces quedan pegadas al lote.
  const sinFechas = t.map((x) => x.replace(/20\d\d[-/.]\d\d([-/.]\d\d)?/g, ' '))
  const lote =
    trasEtiqueta(lineas, sinFechas, /\bL?LOT(?:E\b)?|\bBATCH\b/, /^(?!REF|EXP|STERILE)[A-Z0-9-]{4,14}(?![A-Z0-9])/) ??
    trasEtiqueta(lineas, sinFechas, /^\W?[LC1I]?OT(?=[A-Z]{0,3}\d)/, /^[A-Z0-9-]{4,14}(?![A-Z0-9])/)
  if (lote) datos.lote = leido(lote.valor, lote.lineas, /[O0]/.test(lote.valor) ? 'La letra O y el número 0 se confunden: compruébalo.' : undefined)
  const fechas = buscarFechas(lineas, t)
  const poner = (campo: 'fabricacion' | 'caducidad', f: Fecha, nota?: string) => {
    datos[campo] = { valor: f.valor, origen: nota ? 'deducido' : 'leido', lineas: [f.linea], nota }
  }
  for (const f of fechas) if (f.tipo && !datos[f.tipo]) poner(f.tipo, f)
  const sueltas = fechas.filter((f) => f.tipo === null).sort((a, b) => a.valor.localeCompare(b.valor))
  if (!datos.caducidad && sueltas.length > 0) {
    const ultima = sueltas.at(-1)!
    const primera = sueltas[0]
    if (primera.valor !== ultima.valor) {
      poner('caducidad', ultima, 'Es la fecha más lejana del envase.')
      if (!datos.fabricacion) poner('fabricacion', primera, 'Es la fecha más antigua del envase.')
    } else {
      poner('caducidad', ultima, 'Es la única fecha que leí. Comprueba que esté junto al reloj de arena.')
    }
  }
  if (datos.fabricacion && datos.caducidad && datos.fabricacion.valor >= datos.caducidad.valor) {
    avisos.push('La fecha de fabricación que leí no es anterior a la de caducidad. Comprueba las dos.')
  }

  if (!datos.lote) {
    // El recuadro LOT es pequeño y a veces no se lee: el lote suele estar pegado a la fecha.
    const cerca = t
      .flatMap((x, i) => {
        const d = Math.min(...fechas.map((f) => (f.linea === i ? Infinity : separacion(i, f.linea))))
        return /^(?=[A-Z]*\d)(?=\d*[A-Z])[A-Z0-9]{6,10}$/.test(x) && d < 8 && !datos.referencia?.lineas.includes(i) ? [{ x, i, d }] : []
      })
      .sort((p, q) => p.d - q.d)[0]
    if (cerca) datos.lote = { valor: cerca.x, origen: 'deducido', lineas: [cerca.i], nota: 'No leí la palabra LOT: lo supongo porque está junto a la fecha.' }
  }
  if (!datos.referencia) {
    // Algunos envases traen la referencia sola, sin la palabra REF. Se propone el código suelto de letra más grande.
    const codigo = t
      .flatMap((x, i) => {
        const m = /(?:^|[\s.])([A-Z]{2,4}\d{3,5}[A-Z]{0,2}|[A-Z]{1,3}\s?\d{2,4}\s?[A-Z]?|[A-Z]{2}-[A-Z]?\d{3,4}|[1-9]\d{3,4}[A-Z]{0,2})$/.exec(x)
        if (!m || x.length - m[1].length > 10 || /^(20\d\d|C?E\s?\d)/.test(m[1]) || /\bCE\b|GTIN|LOT|PDS/.test(x)) return []
        if (datos.lote?.lineas.includes(i) || datos.codigoAguja?.lineas.includes(i)) return []
        return [{ valor: m[1], i, alto: letra(i) }]
      })
      .sort((p, q) => q.alto - p.alto)[0]
    if (codigo) datos.referencia = { valor: codigo.valor, origen: 'deducido', lineas: [codigo.i], nota: 'Está sin la palabra REF: por su forma parece la referencia.' }
  }

  for (let i = 0; i < t.length && !datos.esterilizacion; i++) {
    if (/ETHYLENE OXIDE|OXIDO DE ETILENO/.test(t[i])) datos.esterilizacion = leido('EO', [i])
    else if (/GAMMA|IRRADIA|RADIACION/.test(t[i])) datos.esterilizacion = leido('R', [i])
    else if (/STERILE|ESTERIL/.test(t[i])) {
      const aqui = /STERILE\W{0,3}(EO|E0|R)(?![A-Z])/.exec(t[i])
      const j = aqui ? -1 : (vecinas(lineas, i).find((k) => /^\W*(EO|E0|R)\W*$/.test(t[k])) ?? -1)
      const v = aqui?.[1] ?? (j >= 0 ? t[j].replace(/\W/g, '') : null)
      if (v) datos.esterilizacion = leido(v === 'R' ? 'R' : 'EO', j >= 0 ? [i, j] : [i])
    }
  }

  if (t.some((x) => /TRAINING ONLY|FOR TRAINING|NOT FOR HUMAN|ENTRENAMIENTO|DEMO ONLY/.test(x))) {
    avisos.push('El envase dice que es material de entrenamiento: no se usa en pacientes.')
  }
  if (hilo) contradiceFicha(hilo, t, avisos)
  return { datos, avisos }
}

/** Compara lo que dice el envase (absorbible, trenzado) con la ficha del hilo reconocido. */
function contradiceFicha(id: string, t: string[], avisos: string[]) {
  const ficha = hilos.find((h) => h.id === id)
  if (!ficha) return
  const todo = t.join(' | ')
  const no = /NON[- ]?ABSORBABLE|NO ABSORBIBLE|NICHT RESORBIERBAR|NON[- ]RESORBABLE/.test(todo)
  const si = /(?<!NON[- ]?)(?<!NON)\bABSORBABLE|(?<!NO )\bABSORBIBLE/.test(todo)
  if ((no && !si && ficha.absorbible) || (si && !no && !ficha.absorbible)) {
    avisos.push(`El envase dice que el hilo ${no ? 'no es absorbible' : 'es absorbible'}, y eso no concuerda con ${ficha.nombre.toLowerCase()}. Comprueba qué hilo es.`)
  }
}

const coma = (n: number) => String(n).replace('.', ',')

/** Estado de la fecha de caducidad. Si el envase solo dice el mes, vale hasta su último día. */
export function vencido(caducidad: string, hoy: Date): boolean | null {
  const m = /^(\d{4})-(\d\d)(?:-(\d\d))?$/.exec(caducidad)
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return null
  const fin = m[3] ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1) : new Date(Number(m[1]), Number(m[2]), 1)
  return hoy >= fin
}
