import { Vector3 } from 'three'
import { evaluar, pasoEn, type Animacion } from './motor'

/** Dirección desde la que mira la cámara que sigue el paso (desde el extremo +X, arriba y a la derecha). */
const DIRECCION = new Vector3(1, 1.05, 0.8).normalize()
const CERCA = 46
const LEJOS = 74
const MUESTRAS = 9
const VENTANA = 1.6

function objetivo(a: Animacion, t: number): { mira: Vector3; dist: number } {
  const h = a.herida
  const centro = new Vector3((h.desde + h.hasta) / 2, 0, 0)
  const paso = a.pasos[pasoEn(a, t)]
  if (paso.id === 'resultado') return { mira: centro, dist: LEJOS + (h.hasta - h.desde) * 0.4 }
  const e = evaluar(a, t)
  const p = e.porta?.p ?? e.aguja?.p
  if (!p) return { mira: centro, dist: LEJOS }
  // Se mira un poco más cerca de la piel que el portaagujas, y nunca fuera del campo.
  const mira = new Vector3(
    Math.min(h.hasta + 6, Math.max(h.desde - 6, p.x)),
    Math.min(10, Math.max(-2, p.y * 0.7)),
    Math.min(12, Math.max(-12, p.z * 0.6)),
  )
  // Si el portaagujas sube (al anudar), la cámara se aleja para que entre todo.
  return { mira, dist: CERCA + Math.max(0, p.y - 4) * 1.2 }
}

/**
 * Cámara que acompaña cada paso: de cerca donde trabaja el portaagujas y más
 * lejos en el resultado. Promedia el último segundo y medio para moverse suave,
 * y solo depende de t, así que el video y el reproductor muestran lo mismo.
 */
export function camaraQueSigue(a: Animacion, t: number): { pos: Vector3; mira: Vector3 } {
  const mira = new Vector3()
  let dist = 0
  for (let i = 0; i < MUESTRAS; i++) {
    const o = objetivo(a, Math.max(0, t - (VENTANA * i) / (MUESTRAS - 1)))
    mira.add(o.mira)
    dist += o.dist
  }
  mira.divideScalar(MUESTRAS)
  dist /= MUESTRAS
  return { pos: mira.clone().addScaledVector(DIRECCION, dist), mira }
}
