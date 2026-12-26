import { BufferAttribute, BufferGeometry } from 'three'

// El puño del guante y la manga de la bata: tapan el final de la muñeca del
// modelo. Medidas en el sistema del modelo (metros): el antebrazo sigue hacia +Y.

/** Centro y semiejes de la muñeca del modelo (mm). */
const MUNECA = { x: -36, z: 9, rx: 19.5, rz: 26.5 }

/** Tubo de sección ovalada: por anillo, altura (mm) y semiejes agregados (mm). */
function anillos(perfil: [y: number, dx: number, dz: number][], arruga: (y: number, a: number) => number): BufferGeometry {
  const nu = 56
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  perfil.forEach(([y, dx, dz], j) => {
    for (let i = 0; i <= nu; i++) {
      const a = (i / nu) * Math.PI * 2
      const w = arruga(y, a)
      pos.push((MUNECA.x + Math.cos(a) * (MUNECA.rx + dx + w)) / 1000, y / 1000, (MUNECA.z + Math.sin(a) * (MUNECA.rz + dz + w)) / 1000)
      uv.push((i / nu) * 4, y / 40)
      const k = j * (nu + 1) + i
      if (i < nu && j < perfil.length - 1) idx.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2)
    }
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** El guante sigue sobre la manga, se ensancha y termina en un reborde enrollado. */
export function construirPuno(): BufferGeometry {
  const p: [number, number, number][] = [[58, -3, -3], [64, 0.4, 0.4], [70, 1.2, 1]]
  for (let y = 74; y <= 122; y += 4) p.push([y, 1.2 + (y - 70) * 0.09, 1 + (y - 70) * 0.07])
  for (let k = 0; k <= 8; k++) {
    const a = (k / 8) * Math.PI * 1.6
    p.push([124 + 1.9 * Math.sin(a), 5.8 + 1.9 * (1 - Math.cos(a)) - 0.4, 4.6 + 1.9 * (1 - Math.cos(a)) - 0.4])
  }
  // Pliegues del látex, a lo ancho.
  return anillos(p, (y, a) => (y > 68 && y < 122 ? 0.7 * Math.sin(y * 0.42 + 1.4 * Math.sin(a * 2)) * Math.sin(a * 1.5 + 0.6) ** 2 : 0))
}

/** La manga de la bata, floja, con pliegues que se van abriendo. */
export function construirManga(): BufferGeometry {
  const p: [number, number, number][] = []
  for (let y = 104; y <= 400; y += 6) {
    const t = Math.min(1, (y - 104) / 90)
    p.push([y, 1.5 + 21 * t * t * (3 - 2 * t), 1 + 20 * t * t * (3 - 2 * t)])
  }
  return anillos(p, (y, a) => {
    const t = Math.min(1, Math.max(0, (y - 112) / 60))
    return t * (2.4 * Math.sin(y * 0.09 + 2.1 * Math.sin(a + 0.6)) + 1.5 * Math.sin(a * 5 + y * 0.03) + 0.9 * Math.sin(y * 0.21 + a * 3))
  })
}
