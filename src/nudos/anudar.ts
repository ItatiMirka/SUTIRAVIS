import { Quaternion, Vector3 } from 'three'
import { ARRIBA, hiloLibre, largo as largoPoli, lerp, lerpV, recortar, tramo, trenza, V, type AgujaUbicada, type Transformacion } from './geometria'
import {
  apagar, fmt, mezclaPorta, orientacion, portaLibre, trasladar, trozosSueltos,
  type Cierre, type Contexto, type Corte, type Escena, type Marca, type Porta, type TrozoHilo,
} from './motor'

// Nudos con el portaagujas. Cada lazada se dibuja con su forma real: las dos
// hebras se retuercen una sobre la otra (una vuelta y media la simple, dos y
// media la doble) y cada una termina del lado contrario. Dos lazadas de
// quiralidad opuesta forman el nudo cuadrado; dos iguales, el «de abuela».

export interface Lazada {
  /** 1 = lazada simple; 2 = doble (lazada de cirujano). */
  vueltas: 1 | 2
  /** Sentido del enrollado alrededor del portaagujas: +1 o −1. */
  sentido: 1 | -1
  paso: string
  /** La lazada repite a propósito el sentido de la anterior (nudo de abuela, nudo corredizo). */
  repite?: boolean
}

export interface OpcionesNudo {
  /** Dónde queda el nudo (sobre la piel, a un lado de la herida). */
  en: Vector3
  /** Lado (signo sobre `ejeLados`) donde está el cabo corto al empezar. */
  ladoCorto: 1 | -1
  lazadas: Lazada[]
  /** El cabo corto: un extremo libre que sale de la entrada, o un asa del hilo anterior. */
  corto: { tipo: 'cabo'; entrada: Vector3 } | { tipo: 'asa'; desde: Vector3; entrada: Vector3 }
  /** Hilo fijo antes del cabo corto (en las continuas). */
  previo?: Vector3[]
  /** Recorrido del hilo dentro del tejido entre el cabo corto y el largo. */
  tejido: Vector3[]
  salida: Vector3
  /** La aguja que cuelga del cabo largo (la sostiene la otra mano). */
  aguja: AgujaUbicada
  /** Cierre de la herida después de cada lazada. */
  cierre: number[]
  cortar?: { paso: string; corto: boolean; largo: boolean; largoCabo: number }
  /** Duración de las lazadas después de la primera (más rápidas). */
  ritmoLazadas?: number
  /** Eje sobre el que están los dos cabos, uno a cada lado (por defecto Z: un borde y el otro). */
  ejeLados?: Vector3
  /** Altura a la que se apoyan los cabos (mm); más alta si el nudo va dentro de la herida. */
  alturaCabos?: number
  /** Nudo corredizo: las dos primeras lazadas se hacen a esta altura y después se bajan juntas. */
  bajar?: { paso: string; altura: number; cierre: number }
  /** Muestra cómo el nudo mal hecho se corre y la herida se vuelve a abrir. */
  correr?: { paso: string; cierre: number }
}

export interface ResultadoNudo {
  aguja: AgujaUbicada
  mano: Vector3
}

/** Radio al que queda cada hebra de una lazada ajustada: apenas más que el del hilo, para que se toquen sin cruzarse. */
const R_JUNTO = 0.18
/** Altura de una lazada ajustada. */
const SEP = 0.66
/** Radio de las vueltas alrededor de las mandíbulas del portaagujas. */
const R_PORTA = 2.3
/** Distancia entre la punta del portaagujas y las vueltas de hilo. */
const DETRAS = 3.6

const medioAncho = (vueltas: number) => 0.42 + 0.42 * vueltas

interface EnCurso {
  centro: Vector3
  /** Hacia dónde atraviesa la lazada el cabo corto. */
  eje: Vector3
  radio: number
  vueltas: number
  w: number
  sentido: 1 | -1
  /** El cabo corto ya pasa por la lazada. */
  conCorto: boolean
  /** Radio del cabo corto (0 = recto por el centro). */
  radioCorto: number
}

interface Estado {
  hechas: number
  enCurso: EnCurso | null
  extremoCorto: Vector3
  mano: Vector3
  /** Altura extra de las lazadas ya hechas (nudo corredizo). */
  alza?: number
  /** 1 = el cabo corto está tenso y las lazadas son medios nudos que corren por él. */
  tenso?: number
  /** 1 = lazadas flojas (nudo que se corre). */
  flojo?: number
  cortarCorto?: number
  cortarLargo?: number
}

/**
 * Nudo instrumental: el cabo largo se enrolla alrededor del portaagujas, el
 * portaagujas toma el cabo corto y, al retirarse, lo pasa por las vueltas; las
 * manos se cruzan y la lazada se ajusta plana. La siguiente se enrolla en
 * sentido contrario.
 */
export function anudar(cx: Contexto, o: OpcionesNudo): ResultadoNudo {
  const { g } = cx
  const cierreMundo = cx.mundo.cierre.map((c) => ({ ...c }))
  const K = o.en
  const Z = (o.ejeLados ?? V(0, 0, 1)).clone().normalize()
  const P = ARRIBA.clone().cross(Z).normalize()
  // El portaagujas baja hacia la piel, perpendicular a los cabos.
  const X = P.clone().addScaledVector(ARRIBA, -0.34).normalize()
  const qPorta = orientacion(X, ARRIBA)
  const asa = o.corto.tipo === 'asa'
  const ySuelo = o.alturaCabos ?? 0.24
  const altoCorte = Math.max(0, K.y)
  const tiempos = { enrollar: 2.6, tomar: 1.8, pasar: 3, ajustar: 1.7 }
  const T = (k: keyof typeof tiempos, i: number) =>
    tiempos[k] * cx.ritmo * (k === 'enrollar' ? 0.75 + 0.25 * o.lazadas[i].vueltas : 1) * (i > 0 ? (o.ritmoLazadas ?? 1) : 1)
  const corte0 = cx.mundo.corte
  let corte: Corte = corte0
  const sueltos = trozosSueltos(cx.mundo)

  /** Hacia dónde atraviesa el cabo corto la lazada i (cada una lo lleva al otro lado). */
  const dir = (i: number) => Z.clone().multiplyScalar(-o.ladoCorto * (i % 2 === 0 ? 1 : -1))
  const centro = (i: number, alza = 0) => K.clone().addScaledVector(ARRIBA, i * SEP + alza)

  /** La lazada i ya hecha, según cuán tensa o floja esté. */
  const hecha = (i: number, s: Estado): EnCurso & { arriba: Vector3 } => {
    const lz = o.lazadas[i]
    const m = s.tenso ?? 0
    const f = s.flojo ?? 0
    const a = (m * Math.PI) / 2
    const d = dir(i)
    const w = medioAncho(lz.vueltas) * (1 + 0.9 * f)
    const c = centro(i, s.alza)
    if (m > 0) c.addScaledVector(ARRIBA, m * i * (2 * w + 0.3 - SEP))
    return {
      centro: c,
      eje: d.clone().multiplyScalar(Math.cos(a)).addScaledVector(ARRIBA, Math.sin(a)),
      arriba: ARRIBA.clone().multiplyScalar(Math.cos(a)).addScaledVector(d, -Math.sin(a)),
      radio: lerp(R_JUNTO, 0.36, Math.max(m, f)) + (asa ? 0.02 : 0),
      radioCorto: lerp(R_JUNTO, 0.02, m) + 0.18 * f,
      vueltas: lz.vueltas + 0.5,
      w,
      sentido: lz.sentido,
      conCorto: true,
    }
  }

  const hebraLarga = (c: EnCurso, arriba: Vector3) => trenza(c.centro, c.eje.clone().negate(), arriba, c.radio, c.vueltas, c.w, c.sentido)
  const hebraCorta = (c: EnCurso, arriba: Vector3, desvio: number) => trenza(c.centro, c.eje, arriba, c.radioCorto, c.vueltas, c.w, c.sentido, desvio)

  /** Une tramos ya colocados con curvas que respetan la dirección de cada extremo. */
  const unir = (desde: Vector3, da: Vector3 | null, tramos: Vector3[][], ejes: Vector3[]) => {
    const l: Vector3[] = [desde.clone()]
    let ultimo = desde
    let d = da
    tramos.forEach((t, i) => {
      const corta = ultimo.distanceTo(t[0]) < 1.5
      l.push(...hiloLibre(ultimo, t[0], d, ejes[i], corta ? 6 : 14, corta ? 1.3 : 0.3).slice(1, -1), ...t)
      ultimo = t[t.length - 1]
      d = ejes[i]
    })
    return { l, d }
  }

  const armar = (s: Estado): { trozos: TrozoHilo[]; hastaNudo: Vector3[]; corteCorto: Vector3; corteLargo: Vector3 } => {
    const lazos = Array.from({ length: s.hechas }, (_, i) => hecha(i, s))
    const todos = s.enCurso ? [...lazos, { ...s.enCurso, arriba: ARRIBA }] : lazos

    // Cabo largo: de la salida a cada lazada y de ahí a la mano.
    const apoyo = (desde: Vector3) => {
      const h = (todos[0]?.centro ?? s.mano).clone().sub(desde)
      return h.normalize().addScaledVector(ARRIBA, desde.y < -1 ? 0.2 : 0.7)
    }
    const largo = unir(o.salida, apoyo(o.salida), todos.map((c) => hebraLarga(c, c.arriba)), todos.map((c) => c.eje.clone().negate()))
    const nEnCurso = s.enCurso ? hebraLarga(s.enCurso, ARRIBA).length : 0
    const ultimoL = largo.l[largo.l.length - 1]
    const hastaMano = hiloLibre(ultimoL, s.mano, largo.d, null, 16, 0.22).slice(1)
    let largoFinal = [...largo.l, ...hastaMano]
    if (s.cortarLargo !== undefined) largoFinal = recortar(largoFinal, largoPoli(largo.l) + s.cortarLargo)
    const iMarca = s.enCurso ? largo.l.length - nEnCurso : Infinity
    const marcaLargo = largoFinal.map((_, i) => (i >= iMarca ? 1 : 0))

    // Cabo corto: sube desde la entrada, atraviesa las lazadas y sale hacia su extremo.
    const conCorto = todos.filter((c) => c.conCorto)
    const ejesC = conCorto.map((c) => c.eje)
    const hebra = (desde: Vector3, desvio: number) => {
      const c = unir(desde, apoyo(desde), conCorto.map((k) => hebraCorta(k, k.arriba, desvio)), ejesC)
      const fin = c.l[c.l.length - 1]
      let cola = hiloLibre(fin, s.extremoCorto, conCorto.length ? c.d : apoyo(desde), null, 14, 0.25)
      if (s.cortarCorto !== undefined) cola = recortar(cola, s.cortarCorto)
      return [...c.l, ...cola.slice(1)]
    }
    const previo = o.previo ?? []
    const tejidoYLargo = [...o.tejido, ...largoFinal.slice(1)]
    const marcaTL = [...o.tejido.map(() => 0), ...marcaLargo.slice(1)]
    const cero = (l: Vector3[]) => l.map(() => 0)
    const corteLargo = largoFinal[largoFinal.length - 1]

    if (o.corto.tipo === 'cabo') {
      const corto = hebra(o.corto.entrada, 0).reverse()
      return {
        trozos: [{ p: [...previo, ...corto, ...tejidoYLargo], r: [...cero(previo), ...cero(corto), ...marcaTL] }],
        hastaNudo: [...previo, ...corto, ...o.tejido, ...largo.l.slice(1)],
        corteCorto: corto[0],
        corteLargo,
      }
    }
    // Asa: las dos ramas atraviesan juntas las lazadas.
    const ida = [...previo, ...hebra(o.corto.desde, 0.17)]
    const vuelta = hebra(o.corto.entrada, -0.17).reverse()
    const corteCorto = vuelta[0]
    if (s.cortarCorto !== undefined) {
      return {
        trozos: [{ p: ida, r: cero(ida) }, { p: [...vuelta, ...tejidoYLargo], r: [...cero(vuelta), ...marcaTL] }],
        hastaNudo: [], corteCorto, corteLargo,
      }
    }
    return { trozos: [{ p: [...ida, ...vuelta, ...tejidoYLargo], r: [...cero(ida), ...cero(vuelta), ...marcaTL] }], hastaNudo: [], corteCorto, corteLargo }
  }

  // Posiciones de referencia.
  const enEjes = (lado: number, porta: number, y: number) => K.clone().setY(y).addScaledVector(Z, lado).addScaledVector(P, porta)
  const puntoCorto = (lado: number) => enEjes(lado * 13, -1, ySuelo)
  const manoEn = (lado: number) => enEjes(lado * 17, -5, altoCorte + 11)
  const conAguja = (mano: Vector3): Transformacion => {
    const d = mano.clone().sub(o.aguja.punto(0))
    return { p: o.aguja.t.p.clone().add(d), q: o.aguja.t.q }
  }
  const escenaNudo = (s: Estado, porta: Porta | null, cierre: number, marcas: Marca[], extra: Partial<Escena> = {}): Escena => ({
    aguja: conAguja(s.mano),
    porta,
    pinza: null,
    tijera: null,
    hilo: [...armar(s).trozos, ...sueltos],
    cierre: [...cierreMundo, { x: K.x, f: cierre }] as Cierre[],
    empuje: [],
    corte,
    marcas,
    ...extra,
  })

  let ladoCorto: 1 | -1 = o.ladoCorto
  let cierre = 0
  let mano = o.aguja.punto(0)
  let extremo = !asa && cx.mundo.hilo.length ? cx.mundo.hilo[0].clone() : puntoCorto(ladoCorto)
  if (asa) extremo = lerpV(o.corto.tipo === 'asa' ? o.corto.desde : K, o.corto.entrada, 0.5).addScaledVector(Z, ladoCorto * 5).setY(4)
  const pc = portaLibre(enEjes(0, 4, altoCorte + 8.5), 0, qPorta)
  let porta: Porta = portaLibre(pc.p.clone().addScaledVector(P, -9).addScaledVector(ARRIBA, 12), 0, qPorta)
  let alza = o.bajar?.altura ?? 0
  const enPorta = (p: Porta, i: number, progreso: number): EnCurso => {
    const lz = o.lazadas[i]
    const v = Math.max(0.04, lz.vueltas * progreso)
    return {
      centro: p.p.clone().addScaledVector(X, -DETRAS), eje: X.clone().negate(), radio: R_PORTA, vueltas: v, w: 0.3 * v + 0.1,
      sentido: lz.sentido, conCorto: false, radioCorto: 0,
    }
  }

  o.lazadas.forEach((lz, i) => {
    g.empezar(lz.paso)
    const ladoC = ladoCorto
    const c0 = cierre
    const elevada = Boolean(o.bajar) && i < 2
    const c1 = elevada ? c0 : Math.max(cierre, o.cierre[i] ?? cierre)
    const p0 = porta
    const m0 = mano
    const e0 = extremo
    const h = alza
    const ejeGiro = pc.p.clone().addScaledVector(X, -DETRAS)
    const anterior = o.lazadas[i - 1]
    const giro: Marca = {
      tipo: 'giro', centro: ejeGiro, eje: X.clone(), radio: 4.6, sentido: lz.sentido,
      texto: `Lazada ${i + 1}${lz.vueltas === 2 ? ' doble' : ''}${anterior ? (anterior.sentido !== lz.sentido ? ': sentido contrario a la anterior' : ': mismo sentido que la anterior') : ''}`,
      color: anterior && anterior.sentido === lz.sentido ? '#be123c' : i % 2 === 0 ? '#d97706' : '#2563eb',
    }

    // a) Enrollar el cabo largo alrededor del portaagujas.
    const mFin = manoEn(-ladoC)
    const durEnrollar = T('enrollar', i)
    const radial0 = mFin.clone().sub(ejeGiro)
    radial0.addScaledVector(X, -radial0.dot(X)).normalize().multiplyScalar(6.5)
    const enC = (w: number) => ejeGiro.clone().add(radial0.clone().applyAxisAngle(X, lz.sentido * w * lz.vueltas * 2 * Math.PI))
    const cerrarCorte = i === 0
    g.clip(durEnrollar, (u) => {
      const llegar = tramo(u, 0, 0.32)
      const p = mezclaPorta(p0, pc, llegar)
      const w = tramo(u, 0.32, 0.86)
      const manoAhora = u < 0.32 ? lerpV(m0, enC(0), llegar) : u < 0.86 ? enC(w) : lerpV(enC(1), mFin, tramo(u, 0.86, 1))
      return escenaNudo(
        { hechas: i, enCurso: w > 0.01 ? enPorta(p, i, w) : null, extremoCorto: lerpV(e0, puntoCorto(ladoC), llegar), mano: manoAhora, alza: h },
        p, c0, w > 0.02 ? [giro] : [],
        { corte: cerrarCorte ? apagar(corte0, tramo(u, 0, 0.6)) : corte },
      )
    })
    if (cerrarCorte) corte = apagar(corte0, 1)
    if (anterior) {
      g.critico({
        tipo: 'alternancia',
        texto: lz.repite ? `La lazada ${i + 1} repite el sentido de la ${i} (aquí a propósito).` : `La lazada ${i + 1} se enrolla en sentido contrario a la ${i}.`,
        medido: anterior.sentido !== lz.sentido ? 1 : 0,
        objetivo: lz.repite ? 0 : 1,
        tolerancia: 0,
        unidad: '',
      }, g.t - durEnrollar * 0.3)
    }

    // b) Tomar el cabo corto con la punta del portaagujas.
    const pTomar = portaLibre(puntoCorto(ladoC).add(V(0, 0.35, 0)), 0, qPorta)
    g.clip(T('tomar', i), (u) => {
      const k = tramo(u, 0, 0.72)
      const p = mezclaPorta(pc, pTomar, k)
      p.p.addScaledVector(ARRIBA, Math.sin(k * Math.PI) * 3)
      p.apertura = 0.5 * (tramo(u, 0.15, 0.55) - tramo(u, 0.78, 1))
      return escenaNudo({ hechas: i, enCurso: enPorta(p, i, 1), extremoCorto: puntoCorto(ladoC), mano: mFin, alza: h }, p, c0, [])
    })

    // c) El portaagujas se retira y trae el cabo corto por dentro de las vueltas; las manos se cruzan.
    const RETIRO = 9
    const pFuera = portaLibre(pTomar.p.clone().addScaledVector(X, -RETIRO), 0, qPorta)
    const pDestino = portaLibre(puntoCorto(-ladoC).add(V(0, 4, 0)), 0, qPorta)
    const manoCruzada = manoEn(ladoC)
    const inicioLazo = enPorta(pTomar, i, 1)
    const sobreNudo = centro(i, h + 1.6)
    g.clip(T('pasar', i), (u) => {
      const r = tramo(u, 0, 0.36)
      const v = tramo(u, 0.34, 1)
      const p = v > 0 ? mezclaPorta(pFuera, pDestino, v) : mezclaPorta(pTomar, pFuera, r)
      p.p.addScaledVector(ARRIBA, Math.sin(v * Math.PI) * 4)
      const k = tramo(u, 0.36, 0.98)
      const lazo: EnCurso = {
        centro: lerpV(inicioLazo.centro, sobreNudo, k).addScaledVector(ARRIBA, Math.sin(k * Math.PI) * 2.5),
        eje: lerpV(inicioLazo.eje, dir(i), k).normalize(),
        radio: lerp(R_PORTA, 1.05, k),
        vueltas: lz.vueltas + 0.5 * k,
        w: lerp(inicioLazo.w, medioAncho(lz.vueltas) * 1.3, k),
        sentido: lz.sentido,
        conCorto: r * RETIRO >= DETRAS,
        radioCorto: 0,
      }
      const manoAhora = lerpV(mFin, manoCruzada, v).add(V(0, Math.sin(v * Math.PI) * 5, 0))
      return escenaNudo({ hechas: i, enCurso: lazo, extremoCorto: p.p.clone(), mano: manoAhora, alza: h }, p, c0, [])
    })

    // d) Ajustar: lazada plana, tensión pareja, manos bajas.
    const manoBaja = manoCruzada.clone().setY(altoCorte + 3.5 + h * 0.6)
    const pSuelta = portaLibre(puntoCorto(-ladoC).addScaledVector(X, -5).add(V(0, 7, 0)), 0, qPorta)
    const pBaja = portaLibre(puntoCorto(-ladoC).add(V(0, 0.35, 0)), 0, qPorta)
    g.clip(T('ajustar', i), (u) => {
      const k = tramo(u, 0, 0.62)
      const p = u < 0.62 ? mezclaPorta(pDestino, pBaja, k) : mezclaPorta(pBaja, pSuelta, tramo(u, 0.72, 1))
      p.apertura = 0.5 * tramo(u, 0.62, 0.78)
      const fin = hecha(i, { hechas: 0, enCurso: null, extremoCorto: mano, mano, alza: h })
      const lazo: EnCurso = {
        ...fin,
        centro: lerpV(sobreNudo, fin.centro, k),
        radio: lerp(1.05, fin.radio, k),
        w: lerp(fin.w * 1.3, fin.w, k),
        radioCorto: lerp(0, fin.radioCorto, k),
      }
      return escenaNudo({ hechas: i, enCurso: lazo, extremoCorto: lerpV(pDestino.p, puntoCorto(-ladoC), k), mano: lerpV(manoCruzada, manoBaja, k), alza: h }, p, lerp(c0, c1, k), [])
    })

    cierre = c1
    ladoCorto = -ladoC as 1 | -1
    mano = manoBaja
    porta = pSuelta
    extremo = puntoCorto(ladoCorto)

    // Nudo corredizo: con el cabo corto tenso, las dos lazadas bajan juntas y cierran la herida.
    if (o.bajar && i === 1) {
      const b = o.bajar
      const lado = ladoCorto
      const mB = mano
      const pB = porta
      const arriba = K.clone().addScaledVector(ARRIBA, 17).addScaledVector(P, -2)
      const pArriba = portaLibre(arriba.clone(), 0, qPorta)
      const pTomado = portaLibre(puntoCorto(lado).add(V(0, 0.35, 0)), 0, qPorta)
      const mEmpuja = enEjes(-lado * 9, -4, altoCorte + 2.5)
      g.empezar(b.paso)
      g.clip(5.2 * cx.ritmo, (u) => {
        const toma = tramo(u, 0, 0.16)
        const sube = tramo(u, 0.16, 0.38)
        const corre = tramo(u, 0.4, 0.78)
        const vuelve = tramo(u, 0.82, 1)
        let p = mezclaPorta(pB, pTomado, toma)
        if (sube > 0) p = mezclaPorta(pTomado, pArriba, sube)
        if (vuelve > 0) p = mezclaPorta(pArriba, pTomado, vuelve)
        const tenso = sube * (1 - vuelve)
        return escenaNudo(
          { hechas: 2, enCurso: null, extremoCorto: p.p.clone().lerp(puntoCorto(lado), 1 - toma), mano: lerpV(mB, mEmpuja, corre), alza: b.altura * (1 - corre), tenso },
          p, lerp(0, b.cierre, corre),
          tenso > 0.5 && corre < 0.98 ? [{ tipo: 'nota', en: K.clone().add(V(0, b.altura * (1 - corre) + 4, 0)), texto: 'El cabo tenso hace de guía' }] : [],
        )
      })
      cierre = b.cierre
      alza = 0
      mano = mEmpuja
      porta = pTomado
    }
  })

  const n = o.lazadas.length
  let final: Estado = { hechas: n, enCurso: null, extremoCorto: puntoCorto(ladoCorto), mano }
  const portaFinal = porta

  if (o.correr) {
    const c = o.correr
    const c0 = cierre
    const f0 = final
    g.empezar(c.paso)
    g.clip(4.5 * cx.ritmo, (u) => {
      const k = tramo(u, 0.2, 0.85)
      const s = { ...f0, flojo: k, alza: 0.9 * k }
      return escenaNudo(s, u < 0.2 ? mezclaPorta(portaFinal, alejar(portaFinal, X), tramo(u, 0, 0.2)) : null, lerp(c0, c.cierre, k),
        k > 0.3 ? [{ tipo: 'nota', en: K.clone().add(V(0, 6, 0)), texto: 'El nudo se corre y la herida se abre' }] : [])
    })
    cierre = c.cierre
    final = { ...final, flojo: 1, alza: 0.9 }
  }

  const cierreFinal = cierre
  if (o.cortar) {
    const c = o.cortar
    g.empezar(c.paso)
    // La tijera entra por el mismo lado que el portaagujas y corta un cabo y después el otro.
    const listo = armar({ ...final, cortarCorto: c.largoCabo, cortarLargo: c.largoCabo })
    const cortes = [...(c.corto ? [listo.corteCorto] : []), ...(c.largo ? [listo.corteLargo] : [])]
    const xt = P.clone().addScaledVector(ARRIBA, -0.42).normalize()
    const qt: Quaternion = orientacion(xt, ARRIBA)
    const sobre = (q: Vector3): Porta => ({ p: q.clone(), q: qt, apertura: 0.5 })
    const fuera = (q: Vector3): Porta => ({ p: q.clone().addScaledVector(xt, -26).addScaledVector(ARRIBA, 6), q: qt, apertura: 0.5 })
    const dur = cortes.length * 1.9 + 0.5
    const parte = 1 / cortes.length
    const nota: Marca = { tipo: 'nota', en: K.clone().add(V(0, 5, 0)), texto: `Cabos de ${fmt(c.largoCabo)} mm` }
    g.clip(dur * cx.ritmo, (u) => {
      const i = Math.min(cortes.length - 1, Math.floor(u / parte))
      const v = (u - i * parte) / parte
      const desde = i === 0 ? fuera(cortes[0]) : sobre(cortes[i - 1])
      const ultimo = i === cortes.length - 1
      let t = mezclaPorta(desde, sobre(cortes[i]), tramo(v, 0, 0.45))
      if (i > 0) t.p.addScaledVector(ARRIBA, Math.sin(tramo(v, 0, 0.45) * Math.PI) * 4)
      if (ultimo && v > 0.75) t = mezclaPorta(sobre(cortes[i]), fuera(cortes[i]), tramo(v, 0.75, 1))
      else t.apertura = i > 0 && v < 0.2 ? 0.5 * tramo(v, 0, 0.2) : 0.5 * (1 - tramo(v, 0.48, 0.62)) + 0.5 * (ultimo ? 0 : tramo(v, 0.7, 1))
      const hechos = i + (v > 0.6 ? 1 : 0)
      const cortoHecho = c.corto && hechos >= 1
      const largoHecho = c.largo && hechos >= cortes.length
      const s: Estado = { ...final, cortarCorto: cortoHecho ? c.largoCabo : undefined, cortarLargo: largoHecho ? c.largoCabo : undefined }
      const sale = i === 0 && v < 0.35 ? mezclaPorta(portaFinal, alejar(portaFinal, X), tramo(v, 0, 0.35)) : null
      return escenaNudo(s, sale, cierreFinal, hechos > 0 ? [nota] : [], { tijera: t, ...(largoHecho ? { aguja: null } : {}) })
    })
  }

  cx.mundo.corte = corte
  cx.mundo.cierre.push({ x: K.x, f: cierreFinal })
  const fijo = armar({ ...final, cortarCorto: o.cortar?.corto ? o.cortar.largoCabo : undefined })
  cx.mundo.hilo = fijo.hastaNudo
  cx.mundo.resaltado = fijo.hastaNudo.map(() => 0)
  return { aguja: trasladar(o.aguja, mano.clone().sub(o.aguja.punto(0))), mano }
}

/** El portaagujas se aleja del campo, hacia la mano. */
function alejar(p: Porta, x: Vector3): Porta {
  return { ...p, p: p.p.clone().addScaledVector(x, -26).addScaledVector(ARRIBA, 10) }
}
