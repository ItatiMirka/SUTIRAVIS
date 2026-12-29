import { Vector3 } from 'three'
import { instrumentos } from '../content'
import { construirInstrumento, type InstrumentoConstruido } from './instrumentoGeometry'

// Los instrumentos del catálogo que aparecen en las animaciones de nudos y suturas.

export interface Herramienta {
  m: InstrumentoConstruido
  /** Punto del instrumento que va donde dice la pose. */
  agarre: Vector3
  escala: number
}

function modeloDe(id: string) {
  return instrumentos.find((i) => i.id === id)!.modelo
}

/** Portaagujas de tipo Mayo-Hegar, de tamaño chico para que se vea lo que pasa detrás. */
export function hacerPortaagujas(): Herramienta {
  const m = construirInstrumento(modeloDe('portaagujas-mayo-hegar'))
  let zMin = Infinity
  let zMax = -Infinity
  for (const p of m.piezas) {
    p.geometria.computeBoundingBox()
    zMin = Math.min(zMin, p.geometria.boundingBox!.min.z)
    zMax = Math.max(zMax, p.geometria.boundingBox!.max.z)
  }
  const punta = m.anclas['punta'].pos
  // Punto de las mandíbulas que toma la aguja: un poco antes de la punta, en medio del espesor.
  return { m, agarre: new Vector3(punta[0] - 1.4, punta[1], (zMin + zMax) / 2), escala: 0.7 }
}

export function hacerPinza(): Herramienta {
  const m = construirInstrumento(modeloDe('pinza-adson'))
  const punta = m.anclas['puntas'].pos
  return { m, agarre: new Vector3(punta[0] + 1, 0, punta[2]), escala: 1 }
}

export function hacerTijera(): Herramienta {
  const modelo = modeloDe('tijera-hilo')
  const m = construirInstrumento(modelo)
  const hoja = modelo.tipo === 'anillas' ? modelo.largoMandibulaMm : 40
  // El hilo queda cerca de la punta de las hojas.
  return { m, agarre: new Vector3(hoja * 0.88, 0, 0), escala: 0.62 }
}

/** Pinza hemostática recta de tipo Crile, para el vaso de los nudos a mano. */
export function hacerHemostatica(): Herramienta {
  const modelo = modeloDe('pinza-crile')
  const m = construirInstrumento(modelo.tipo === 'anillas' ? { ...modelo, curva: false } : modelo)
  return { m, agarre: new Vector3(m.anclas['punta'].pos[0] - 3, m.anclas['punta'].pos[1], 0), escala: 0.28 }
}

/** Pinza en ángulo recto (Mixter): pasa el hilo por detrás de un vaso. */
export function hacerMixter(): Herramienta {
  const m = construirInstrumento(modeloDe('pinza-mixter'))
  const punta = m.anclas['punta'].pos
  return { m, agarre: new Vector3(punta[0], punta[1], punta[2]), escala: 0.3 }
}

/** Portaagujas, disector y tijera de laparoscopia: vástagos largos que llegan desde los trócares. */
export function herramientasLaparoscopicas(): { porta: Herramienta; pinza: Herramienta; tijera: Herramienta } {
  const hacer = (id: string, atras: number): Herramienta => {
    const m = construirInstrumento(modeloDe(id))
    const punta = m.anclas['punta-trabajo'].pos
    return { m, agarre: new Vector3(punta[0] - atras, 0, 0), escala: 0.62 }
  }
  return { porta: hacer('portaagujas-laparoscopico', 2), pinza: hacer('disector-maryland', 2), tijera: hacer('tijera-laparoscopica', 5) }
}
