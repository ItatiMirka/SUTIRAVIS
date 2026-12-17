import { BufferGeometry, CatmullRomCurve3, TubeGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Estructura } from '../content/schema'

/**
 * Un tramo recto de hilo, a lo largo del eje X, construido por código.
 * Monofilamento: un solo cilindro liso. Trenzado: hebras que se cruzan por
 * encima y por debajo, como una trenza tubular. Torcido: pocas hebras
 * retorcidas en la misma dirección (el catgut).
 * El diámetro total es `diametro`, en las mismas unidades que `largo`.
 */
export function geometriaHilo(estructura: Estructura, diametro: number, largo: number): BufferGeometry {
  const R = diametro / 2
  if (estructura === 'monofilamento') {
    return tubo((t) => new Vector3(t * largo - largo / 2, 0, 0), R, 24)
  }

  const partes: BufferGeometry[] = []
  if (estructura === 'trenzado') {
    // n hebras en cada sentido; cada hebra sube y baja al cruzar a las del otro sentido.
    const n = 8
    const rHebra = R * 0.2
    const rMedio = R - rHebra * 1.9
    const paso = diametro * 3.2 // largo de una vuelta completa
    const w = (2 * Math.PI) / paso
    for (const sentido of [1, -1]) {
      for (let i = 0; i < n; i++) {
        const fase = (2 * Math.PI * i) / n
        partes.push(
          tubo((t) => {
            const x = t * largo - largo / 2
            const ang = fase + sentido * w * x
            // Las hebras se cruzan cada π/n de giro; el coseno cambia de signo
            // en cada cruce, así una pasa por encima y la siguiente por debajo.
            const r = rMedio + sentido * rHebra * 0.9 * Math.cos(n * w * x)
            return new Vector3(x, r * Math.cos(ang), r * Math.sin(ang))
          }, rHebra, 6, Math.ceil(largo / paso) * 64),
        )
      }
    }
  } else {
    const n = 3
    const rHebra = R * 0.5
    const paso = diametro * 4
    const w = (2 * Math.PI) / paso
    for (let i = 0; i < n; i++) {
      const fase = (2 * Math.PI * i) / n
      partes.push(
        tubo((t) => {
          const x = t * largo - largo / 2
          const ang = fase + w * x
          const r = R - rHebra
          return new Vector3(x, r * Math.cos(ang), r * Math.sin(ang))
        }, rHebra, 12, Math.ceil(largo / paso) * 48),
      )
    }
  }
  const g = mergeGeometries(partes)
  partes.forEach((p) => p.dispose())
  return g
}

/** Un tubo que sigue la curva f(t), con t de 0 a 1. */
function tubo(f: (t: number) => Vector3, radio: number, lados: number, tramos = 2): TubeGeometry {
  const muestras = Math.max(2, tramos)
  const puntos = Array.from({ length: muestras + 1 }, (_, i) => f(i / muestras))
  return new TubeGeometry(new CatmullRomCurve3(puntos), muestras, radio, lados, false)
}
