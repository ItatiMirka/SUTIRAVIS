import type { Condicion, Hito, Senal } from './guiaDosManos'
import { asignarLados, medirManos, ROLES, ROLES_ZURDA, sentidoInicial, type Manos, type ManoVista, type Rasgos, type Sentido } from './rasgos'

/** Cuánto hay que sostener la postura para darla por buena (ms). La primera, más: de ella sale dónde está la cámara. */
const SOSTENER = 280
const SOSTENER_INICIO = 900
/** Se corrige cuando las manos llevan este tiempo quietas, para no interrumpir un movimiento en curso… */
const PACIENCIA = 2500
/** …o, aunque se muevan, cuando ya pasó este otro. */
const PACIENCIA_MAXIMA = 8000
/** Un error reconocido se dice antes. */
const PACIENCIA_ERROR = 1200
/** Cambio en cualquiera de las medidas (en palmas) que cuenta como movimiento. */
const SE_MUEVE = 0.15
/** Sin avanzar por este tiempo, se ofrece seguir a mano. */
const TRABADA = 15000
/** Cuánto se recuerda dónde estaba una mano que dejó de verse, y cuánto tarda en avisarse. */
const MEMORIA = 1200
const AVISO_SIN_MANO = 1800

/** bien: se reconoció; corregido: se reconoció después de una corrección; sin-ver: se pasó sin que la cámara lo viera. */
export type Resultado = 'bien' | 'corregido' | 'sin-ver'

export interface EstadoGuia {
  i: number
  /** Una por condición del momento actual. */
  cumple: (boolean | null)[]
  /** Qué corregir ahora, o qué mano no se ve. */
  aviso: { tipo: 'corrige' | 'no-se-ve'; texto: string; senal: Senal | null } | null
  trabada: boolean
  terminada: boolean
  resultados: (Resultado | null)[]
  /** Correcciones que se dieron en cada momento. */
  correcciones: string[][]
  manos: Manos
  sentido: Sentido
  rasgos: Rasgos | null
}

/** Con la cámara enfrente, que es como se recomienda ponerla. */
const DE_FRENTE: Sentido = -1
const PON_ENFRENTE = 'Pon la cámara frente a ti, un poco más alta que las manos y apuntando hacia ellas. Desde tu lado, el pulgar tapa al índice.'

const seMovio = (a: Rasgos | null, b: Rasgos) =>
  !a || (Object.keys(b) as (keyof Rasgos)[]).some((k) => a[k] !== null && b[k] !== null && Math.abs(a[k] - b[k]) > SE_MUEVE)

/**
 * Sigue a quien anuda, momento por momento. No sabe nada del navegador: recibe lo
 * que vio el detector y la hora, y devuelve qué mostrar.
 */
export class Seguidor {
  estado: EstadoGuia
  private hitos: Hito[]
  private zurda: boolean
  private desde: number | null = null
  private quietaDesde: number | null = null
  private postura: Rasgos | null = null
  private bienDesde: number | null = null
  private proximoDesde: number | null = null
  private vistaEn: { izq: number; der: number } = { izq: -Infinity, der: -Infinity }
  private ultimas: Manos = {}

  constructor(hitos: Hito[], zurda = false) {
    this.hitos = hitos
    this.zurda = zurda
    this.estado = {
      i: 0, cumple: hitos[0].condiciones.map(() => null), aviso: null, trabada: false, terminada: false,
      resultados: hitos.map(() => null), correcciones: hitos.map(() => []), manos: {}, sentido: DE_FRENTE, rasgos: null,
    }
  }

  /** `vistas`: puntos con la misma escala a lo ancho y a lo alto. `ahora`: milisegundos. */
  ver(vistas: ManoVista[], ahora: number): EstadoGuia {
    const e = this.estado
    if (e.terminada) return e
    this.desde ??= ahora
    for (const l of ['izq', 'der'] as const) if (ahora - this.vistaEn[l] > MEMORIA) delete this.ultimas[l]
    const manos = asignarLados(vistas, this.ultimas)
    for (const l of ['izq', 'der'] as const) {
      if (!manos[l]) continue
      this.ultimas[l] = manos[l]
      this.vistaEn[l] = ahora
    }
    const roles = this.zurda ? ROLES_ZURDA : ROLES
    const sentido = e.i === 0 ? (sentidoInicial(manos, roles) ?? e.sentido) : e.sentido
    const r = medirManos(manos, roles, sentido)
    const hito = this.hitos[e.i]
    const cumple = hito.condiciones.map((c) => c.cumple(r))
    if (this.quietaDesde === null || seMovio(this.postura, r)) {
      this.quietaDesde = ahora
      this.postura = r
    }
    this.estado = { ...e, cumple, manos, sentido, rasgos: r }

    if (e.i === 0 && sentido !== DE_FRENTE) {
      this.bienDesde = null
      if (ahora - this.desde >= PACIENCIA) this.estado = { ...this.estado, aviso: { tipo: 'no-se-ve', texto: PON_ENFRENTE, senal: null } }
      return this.estado
    }

    // Una mano que se deja de ver no borra lo que se venía sosteniendo; verla mal puesta, sí.
    if (cumple.every((c) => c === true)) this.bienDesde ??= ahora
    else if (cumple.includes(false)) this.bienDesde = null
    if (this.bienDesde !== null && cumple.every((c) => c === true) && ahora - this.bienDesde >= (e.i === 0 ? SOSTENER_INICIO : SOSTENER)) {
      this.avanzar(e.correcciones[e.i].length ? 'corregido' : 'bien', ahora)
      return this.estado
    }

    // Si ya está más adelante, no se la retiene: en un equipo lento la cámara puede perderse un momento corto.
    const k = this.proximaPrueba(e.i)
    const proximo = this.hitos[k]
    if (proximo) {
      const p = proximo.condiciones.map((c) => c.cumple(r))
      if (p.every((c) => c === true)) this.proximoDesde ??= ahora
      else if (p.includes(false)) this.proximoDesde = null
      if (this.proximoDesde !== null && p.every((c) => c === true) && ahora - this.proximoDesde >= SOSTENER) {
        while (this.estado.i < k) this.avanzar('sin-ver', ahora)
        return this.estado
      }
    }

    this.avisar(hito, cumple, r, ahora)
    return this.estado
  }

  /** La persona pasa al momento que sigue sin que la cámara lo haya reconocido. */
  seguir(ahora: number) {
    if (!this.estado.terminada) this.avanzar('sin-ver', ahora)
  }

  ir(i: number, ahora: number) {
    const { resultados, correcciones } = this.estado
    this.estado = {
      ...this.estado, i, terminada: false,
      resultados: resultados.map((r, k) => (k < i ? r ?? 'sin-ver' : null)),
      correcciones: correcciones.map((c, k) => (k < i ? c : [])),
    }
    this.reiniciarMomento(ahora)
  }

  /** El siguiente momento de la misma lazada que demuestra que los anteriores ya se hicieron, o −1. */
  private proximaPrueba(i: number): number {
    return this.hitos.findIndex((h, k) => k > i && h.prueba && h.lazada === this.hitos[i].lazada)
  }

  private avanzar(r: Resultado, ahora: number) {
    const e = this.estado
    const resultados = e.resultados.map((x, k) => (k === e.i ? r : x))
    if (e.i === this.hitos.length - 1) {
      this.estado = { ...e, resultados, terminada: true, aviso: null, trabada: false }
      return
    }
    this.estado = { ...e, i: e.i + 1, resultados }
    this.reiniciarMomento(ahora)
  }

  private reiniciarMomento(ahora: number) {
    this.desde = ahora
    this.quietaDesde = null
    this.bienDesde = null
    this.proximoDesde = null
    this.estado = { ...this.estado, cumple: this.hitos[this.estado.i].condiciones.map(() => null), aviso: null, trabada: false }
  }

  private avisar(hito: Hito, cumple: (boolean | null)[], r: Rasgos, ahora: number) {
    const e = this.estado
    const lleva = ahora - (this.desde ?? ahora)
    const trabada = lleva >= TRABADA
    const faltan = (['izq', 'der'] as const).filter((l) => ahora - Math.max(this.vistaEn[l], this.desde ?? ahora) > AVISO_SIN_MANO)
    if (faltan.length) {
      const texto = faltan.length === 2 ? 'No veo tus manos. Acomoda la cámara o busca más luz.' : `No veo tu mano ${faltan[0] === 'izq' ? 'izquierda' : 'derecha'}. Acomódala dentro de la imagen, sin que la otra la tape.`
      this.estado = { ...e, trabada, aviso: { tipo: 'no-se-ve', texto, senal: null } }
      return
    }
    // Un error reconocido se dice enseguida; lo que solo falta, después de esperar un poco.
    const conError = hito.condiciones.find((c, k) => cumple[k] === false && c.error?.es(r))
    const k = cumple.indexOf(false)
    const c: Condicion | undefined = conError ?? (k >= 0 ? hito.condiciones[k] : undefined)
    if (!c) {
      // Lo que no se pudo medir en este cuadro deja el aviso anterior como estaba.
      this.estado = { ...e, trabada, aviso: cumple.includes(null) ? e.aviso : null }
      return
    }
    const toca = conError ? lleva >= PACIENCIA_ERROR : lleva >= PACIENCIA_MAXIMA || ahora - (this.quietaDesde ?? ahora) >= PACIENCIA
    if (!toca) {
      this.estado = { ...e, trabada, aviso: null }
      return
    }
    const texto = conError ? c.error!.corrige : c.corrige
    const dadas = e.correcciones[e.i]
    this.estado = {
      ...e, trabada,
      aviso: { tipo: 'corrige', texto, senal: c.senal },
      correcciones: dadas.includes(texto) ? e.correcciones : e.correcciones.map((x, j) => (j === e.i ? [...x, texto] : x)),
    }
  }
}
