import { Vector3 } from 'three'
import { evaluar, pasoEn, type Animacion } from './motor'

/** Al pasar la aguja se mira casi de frente al corte: desde +X, arriba y a la derecha. */
const AL_PASAR = new Vector3(1, 0.95, 0.75).normalize()
/** Al anudar, desde más arriba y de costado, para que el portaagujas no tape el nudo. */
const AL_ANUDAR = new Vector3(0.8, 1.25, 1).normalize()
const CERCA = 44
const LEJOS = 58
const MUESTRAS = 9
const VENTANA = 1.6

/** En los nudos a mano se mira desde los ojos de quien opera; al final, el nudo de cerca. */
const A_MANO = new Vector3(0, 0.78, 0.62).normalize()

function objetivoManos(a: Animacion, t: number): { mira: Vector3; dist: number; dir: Vector3 } {
  const { id: paso, inicio } = a.pasos[pasoEn(a, t)]
  // En profundidad las manos salen por arriba, justo por donde iría la cámara: se espera a que se retiren.
  const espera = a.escenario === 'profundo' ? 3.2 : 0
  if (paso === 'resultado' && t < inicio + espera) return { mira: new Vector3(0, 16, 0), dist: 60, dir: A_MANO }
  if (paso === 'resultado') return { mira: new Vector3(0, 11, 0), dist: 30, dir: new Vector3(0.75, 0.75, 0.62).normalize() }
  return paso.endsWith('ajustar') ? { mira: new Vector3(0, 14.5, 0.5), dist: 60, dir: a.herida.vistas?.[paso] ?? A_MANO } : { mira: new Vector3(0, 17, 0), dist: 56, dir: A_MANO }
}

function objetivo(a: Animacion, t: number): { mira: Vector3; dist: number; dir: Vector3 } {
  if (a.aMano) return objetivoManos(a, t)
  const h = a.herida
  const centro = new Vector3((h.desde + h.hasta) / 2, 0, 0)
  const paso = a.pasos[pasoEn(a, t)]
  const e = evaluar(a, t)
  const anuda = e.porta !== null && e.corte.f < 0.5
  const dir = h.vistas?.[paso.id] ?? h.vista ?? (anuda ? AL_ANUDAR : AL_PASAR)
  if (paso.id === 'resultado') return { mira: centro, dist: 40 + (h.hasta - h.desde) * 0.75, dir: h.vista ?? AL_PASAR }
  const p = e.tijera?.p ?? e.porta?.p ?? e.aguja?.p
  if (!p) return { mira: centro, dist: LEJOS, dir }
  // Se mira un poco más cerca de la piel que el portaagujas, y nunca fuera del campo.
  const mira = new Vector3(
    Math.min(h.hasta + 6, Math.max(h.desde - 6, p.x)),
    Math.min(8, Math.max(-2, p.y * 0.55)),
    Math.min(8, Math.max(-8, p.z * 0.45)),
  )
  return { mira, dist: CERCA + (anuda ? 6 : 0) + Math.max(0, p.y - 4) * 1.1, dir }
}

/**
 * Cámara que acompaña cada paso: de cerca donde trabaja el portaagujas y más
 * lejos en el resultado. Promedia el último segundo y medio para moverse suave,
 * y solo depende de t, así que el video y el reproductor muestran lo mismo.
 */
export function camaraQueSigue(a: Animacion, t: number): { pos: Vector3; mira: Vector3 } {
  const mira = new Vector3()
  const dir = new Vector3()
  let dist = 0
  for (let i = 0; i < MUESTRAS; i++) {
    const o = objetivo(a, Math.max(0, t - (VENTANA * i) / (MUESTRAS - 1)))
    mira.add(o.mira)
    dir.add(o.dir)
    dist += o.dist
  }
  mira.divideScalar(MUESTRAS)
  dist /= MUESTRAS
  return { pos: mira.clone().addScaledVector(dir.normalize(), dist), mira }
}
