import type { Forma } from '../content/schema'

// Línea central de la aguja y sus medidas, sin Three.js: se puede usar en la
// interfaz sin descargar el motor 3D.
//
// La aguja se describe como una sucesión de tramos rectos y arcos, recorridos
// desde el extremo de unión (donde va el hilo) hasta la punta. Los arcos giran
// siempre hacia el mismo lado, así que el lado convexo queda "afuera".

export type Tramo =
  | { tipo: 'recta'; largo: number }
  | { tipo: 'arco'; largo: number; angulo: number }

const grados = (g: number) => (g * Math.PI) / 180

/** Fracción de círculo de cada forma curva simple. */
export const VUELTA: Partial<Record<Forma, number>> = {
  '1/4': 1 / 4,
  '3/8': 3 / 8,
  '1/2': 1 / 2,
  '5/8': 5 / 8,
}

/**
 * Tramos de cada forma para una aguja de largo `largoMm` medido sobre la curva,
 * que es como lo indica el envase.
 */
export function tramosDe(forma: Forma, largoMm: number): Tramo[] {
  const L = largoMm
  switch (forma) {
    case 'recta':
      return [{ tipo: 'recta', largo: L }]
    case 'esqui':
      // Semicurva ("ski"): cuerpo recto y la parte de la punta curvada.
      return [
        { tipo: 'recta', largo: 0.6 * L },
        { tipo: 'arco', largo: 0.4 * L, angulo: grados(70) },
      ]
    case 'compuesta':
      // Curva compuesta: curva suave en el cuerpo y más cerrada cerca de la punta.
      return [
        { tipo: 'arco', largo: 0.6 * L, angulo: grados(45) },
        { tipo: 'arco', largo: 0.4 * L, angulo: grados(80) },
      ]
    default:
      return [{ tipo: 'arco', largo: L, angulo: 2 * Math.PI * (VUELTA[forma] ?? 3 / 8) }]
  }
}

export interface PuntoCentral {
  x: number
  y: number
  /** Dirección de avance (radianes), del extremo de unión hacia la punta. */
  rumbo: number
}

/** Recorre los tramos y devuelve n + 1 puntos equiespaciados sobre la curva. */
export function lineaCentral(tramos: Tramo[], n: number): PuntoCentral[] {
  const total = tramos.reduce((s, t) => s + t.largo, 0)
  const puntos: PuntoCentral[] = []
  for (let i = 0; i <= n; i++) {
    let resto = (i / n) * total
    let x = 0
    let y = 0
    let rumbo = 0
    for (const t of tramos) {
      const d = Math.min(resto, t.largo)
      if (t.tipo === 'recta') {
        x += Math.cos(rumbo) * d
        y += Math.sin(rumbo) * d
      } else {
        // Giro en sentido horario: el centro del arco queda "adentro" (abajo).
        const R = t.largo / t.angulo
        const giro = d / R
        const cx = x + Math.sin(rumbo) * R
        const cy = y - Math.cos(rumbo) * R
        const nuevo = rumbo - giro
        x = cx - Math.sin(nuevo) * R
        y = cy + Math.cos(nuevo) * R
        rumbo = nuevo
      }
      resto -= d
      if (resto <= 1e-12) break
    }
    puntos.push({ x, y, rumbo })
  }
  return puntos
}

/**
 * Coloca la aguja para mostrarla: las formas que empiezan con un tramo recto
 * quedan con ese tramo horizontal; las curvas, con la cuerda horizontal y el
 * lado convexo hacia arriba. Al final se centra la caja que la contiene.
 */
export function colocar(puntos: PuntoCentral[], tramos: Tramo[]): PuntoCentral[] {
  const a = puntos[0]
  const b = puntos[puntos.length - 1]
  const giro = tramos[0].tipo === 'recta' ? 0 : -Math.atan2(b.y - a.y, b.x - a.x)
  const c = Math.cos(giro)
  const s = Math.sin(giro)
  const rotados = puntos.map((p) => ({
    x: p.x * c - p.y * s,
    y: p.x * s + p.y * c,
    rumbo: p.rumbo + giro,
  }))
  const xs = rotados.map((p) => p.x)
  const ys = rotados.map((p) => p.y)
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2
  const my = (Math.min(...ys) + Math.max(...ys)) / 2
  return rotados.map((p) => ({ ...p, x: p.x - mx, y: p.y - my }))
}

export interface MedidasAguja {
  /** Largo medido sobre la curva (el que figura en el envase), en mm. */
  largoMm: number
  /** Distancia en línea recta del extremo de unión a la punta, en mm. */
  cuerdaMm: number
  /** Radio de curvatura del tramo curvo principal; null si es recta. */
  radioMm: number | null
  /** Máxima separación de la curva respecto de la cuerda, en mm. */
  flechaMm: number
  /** Giro total de la aguja, en grados. */
  anguloGrados: number
}

/** Medidas de una aguja a partir de su forma y su largo sobre la curva. */
export function medidasAguja(forma: Forma, largoMm: number): MedidasAguja {
  const tramos = tramosDe(forma, largoMm)
  const p = lineaCentral(tramos, 240)
  const a = p[0]
  const b = p[p.length - 1]
  const cuerda = Math.hypot(b.x - a.x, b.y - a.y)
  let flecha = 0
  if (cuerda > 1e-9) {
    const ux = (b.x - a.x) / cuerda
    const uy = (b.y - a.y) / cuerda
    for (const q of p) flecha = Math.max(flecha, Math.abs((q.x - a.x) * uy - (q.y - a.y) * ux))
  }
  const arcos = tramos.filter((t) => t.tipo === 'arco')
  const principal = [...arcos].sort((x, y) => y.largo - x.largo)[0]
  const angulo = arcos.reduce((s, t) => s + t.angulo, 0)
  return {
    largoMm,
    cuerdaMm: cuerda,
    radioMm: principal ? principal.largo / principal.angulo : null,
    flechaMm: flecha,
    anguloGrados: (angulo * 180) / Math.PI,
  }
}
